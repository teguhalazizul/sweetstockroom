-- =====================================================================
-- Nomor nota acak + data invoice baru
--   * 4 angka terakhir no. nota acak (SS-20261223-6868), tidak urut lagi.
--     Angkanya tidak berulang dalam satu tahun, jadi nomor invoice
--     INV-<tahun>-<4 angka> juga unik. Nota lama tidak berubah.
--   * Rekening toko untuk "Info Pembayaran" di invoice (Pengaturan > Struk).
--   * get_receipt: tambah resep pelanggan dan rekening.
-- =====================================================================

alter table public.store_settings
  add column if not exists rekening_no text,
  add column if not exists rekening_nama text,
  add column if not exists rekening_bank text;

-- 1000-9999 acak; bila habis dalam setahun, lanjut 5 angka.
-- Dipanggil setelah baris daily_counters terkunci, jadi dua kasir tidak bisa mendapat angka yang sama.
create or replace function public._nomor_nota(p_tanggal date) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_tahun text := to_char(p_tanggal, 'YYYY');
  v_batas int[];
  v_angka int;
begin
  foreach v_batas slice 1 in array array[[1000, 9999], [10000, 99999]] loop
    select g into v_angka
      from generate_series(v_batas[1], v_batas[2]) g
     where g::text not in (select split_part(t.no_nota, '-', 3) from public.transactions t where t.no_nota like 'SS-' || v_tahun || '%')
     order by random() limit 1;
    exit when v_angka is not null;
  end loop;
  if v_angka is null then raise exception 'Nomor nota tahun % sudah habis', v_tahun; end if;
  return 'SS-' || to_char(p_tanggal, 'YYYYMMDD') || '-' || v_angka;
end $$;
revoke execute on function public._nomor_nota(date) from public, anon, authenticated;

-- create_transaction (20261218000001): hanya baris pembuat nomor yang diganti
do $$
declare
  v_def text := pg_get_functiondef('public.create_transaction(jsonb)'::regprocedure);
  v_lama text := $q$v_no := 'SS-' || to_char(v_today, 'YYYYMMDD') || '-' || lpad(v_seq::text, 4, '0');$q$;
begin
  if position('_nomor_nota' in v_def) > 0 then return; end if;
  if position(v_lama in v_def) = 0 then raise exception 'Baris nomor nota di create_transaction tidak ditemukan'; end if;
  execute replace(v_def, v_lama, 'v_no := public._nomor_nota(v_today);');
end $$;

-- Struk/invoice (salinan dari 20261221000002 + 'resep' dan rekening)
create or replace function public.get_receipt(p_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'transaksi', jsonb_build_object('no_nota', t.no_nota, 'created_at', t.created_at, 'subtotal', t.subtotal,
       'diskon_item', t.diskon_item, 'diskon_transaksi', t.diskon_transaksi, 'diskon_voucher', t.diskon_voucher,
       'diskon_poin', t.diskon_poin, 'poin_dipakai', t.poin_dipakai, 'poin_didapat', t.poin_didapat,
       'pajak', t.pajak, 'biaya', t.biaya, 'pembulatan', t.pembulatan,
       'total', t.total, 'dibayar', t.dibayar, 'sisa', t.sisa, 'status_bayar', t.status_bayar, 'status', t.status,
       'catatan', t.catatan),
    'kasir', (select nama from public.profiles where id = t.kasir_id),
    'penjual', (select nama from public.profiles where id = coalesce(t.penjual_id, t.kasir_id)),
    'pelanggan', coalesce(
        (select jsonb_build_object('nama', c.nama, 'whatsapp', c.whatsapp, 'poin', c.poin, 'alamat', c.alamat) from public.customers c where c.id = t.customer_id),
        case when t.nama_pelanggan is not null then jsonb_build_object('nama', t.nama_pelanggan, 'whatsapp', null) end),
    'voucher', (select kode from public.vouchers where id = t.voucher_id),
    'charges', (select coalesce(jsonb_agg(jsonb_build_object('jenis', x.jenis, 'nama', x.nama, 'persen', x.persen, 'nominal', x.nominal)
        order by case x.jenis when 'biaya' then 1 when 'ongkir' then 2 else 3 end, x.nama), '[]')
        from public.transaction_charges x where x.transaction_id = t.id),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('nama', i.nama_produk, 'label', i.label_varian, 'qty', i.qty,
        'harga', i.harga_jual, 'diskon', i.diskon_item, 'total', i.total + i.diskon_alokasi, 'catatan', i.catatan) order by i.id), '[]')
        from public.transaction_items i where i.transaction_id = t.id),
    'payments', (select coalesce(jsonb_agg(jsonb_build_object('metode', py.metode, 'jumlah', py.jumlah, 'diterima', py.diterima,
        'kembalian', py.kembalian, 'jenis', py.jenis, 'referensi', py.referensi, 'created_at', py.created_at) order by py.created_at), '[]')
        from public.payments py where py.transaction_id = t.id),
    -- Resep dari pesanan lab, atau resep terakhir pelanggan sampai tanggal transaksi
    'resep', (select jsonb_build_object('od_sph', r.od_sph, 'od_cyl', r.od_cyl, 'od_axis', r.od_axis, 'od_add', r.od_add,
        'os_sph', r.os_sph, 'os_cyl', r.os_cyl, 'os_axis', r.os_axis, 'os_add', r.os_add, 'pd', r.pd)
        from public.prescriptions r
        left join public.orders o on o.prescription_id = r.id and o.transaction_id = t.id
        where r.customer_id = t.customer_id
          and (o.id is not null or r.tanggal <= (t.created_at at time zone 'Asia/Jakarta')::date)
        order by (o.id is not null) desc, r.tanggal desc, r.created_at desc limit 1),
    'pesanan', null,
    'toko', (select jsonb_build_object('nama', s.nama_toko, 'alamat', s.alamat, 'whatsapp', s.whatsapp,
        'instagram', s.instagram, 'logo_url', s.logo_url, 'footer', s.footer_struk, 'ukuran_kertas', s.ukuran_kertas,
        'rekening_no', s.rekening_no, 'rekening_nama', s.rekening_nama, 'rekening_bank', s.rekening_bank)
        from public.store_settings s where s.id = 1))
  from public.transactions t where t.struk_token = p_token
$$;
