-- =====================================================================
-- Pembulatan total transaksi (rounding).
--   * Pengaturan: kelipatan 0 (mati) / 100 / 500 / 1000, arah bawah / atas / terdekat.
--   * Kasir boleh mematikan pembulatan per transaksi (p.bulatkan = false).
--   * Selisih disimpan di transactions.pembulatan (bisa minus) dan ikut total.
--   * create_transaction = salinan dari 20261215000002 + blok pembulatan;
--     get_receipt = salinan dari 20261216000001 + kunci 'pembulatan'.
-- =====================================================================

alter table public.store_settings
  add column if not exists pembulatan int not null default 0 check (pembulatan in (0, 100, 500, 1000)),
  add column if not exists pembulatan_mode text not null default 'bawah' check (pembulatan_mode in ('bawah', 'atas', 'terdekat'));
alter table public.transactions add column if not exists pembulatan numeric(14,0) not null default 0;

create or replace function public.create_transaction(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_role text := public._require_staff();
  v_id uuid := nullif(p->>'id','')::uuid;
  v_ex public.transactions;
  v_set public.store_settings;
  v_shift uuid;
  v_customer uuid := nullif(p->>'customer_id','')::uuid;
  v_cust public.customers;
  v_nama_pelanggan text := nullif(btrim(coalesce(p->>'nama_pelanggan', '')), '');
  v_item jsonb;
  v_var record;
  v_qty int;
  v_harga numeric;
  v_beli numeric;
  v_nama text;
  v_unit_disc numeric;
  v_manual numeric;
  v_line_gross numeric;
  v_line_disc numeric;
  v_tracked boolean;
  v_new_stok int;
  v_price_down boolean := false;
  v_lines jsonb := '[]'::jsonb;
  v_gross numeric := 0;
  v_item_disc numeric := 0;
  v_manual_total numeric := 0;
  v_default_total numeric := 0;
  v_subtotal numeric;
  v_trx_disc numeric := round(greatest(coalesce((p->>'diskon_transaksi')::numeric, 0), 0));
  v_voucher public.vouchers;
  v_voucher_id uuid := nullif(p->>'voucher_id','')::uuid;
  v_voucher_disc numeric := 0;
  v_poin_tukar int := greatest(coalesce((p->>'poin_tukar')::int, 0), 0);
  v_diskon_poin numeric := 0;
  v_poin_item int := 0;
  v_poin_dapat int := 0;
  v_base numeric;
  v_charges jsonb := '[]'::jsonb;
  v_fee public.fees;
  v_tax public.taxes;
  v_biaya numeric := 0;
  v_pajak numeric := 0;
  v_ongkir numeric := round(greatest(coalesce((p->>'ongkir')::numeric, 0), 0));
  v_nominal numeric;
  v_total numeric;
  v_paid numeric := 0;
  v_pay jsonb;
  v_method public.payment_methods;
  v_amount numeric;
  v_tendered numeric;
  v_change numeric := 0;
  v_total_change numeric := 0;
  v_approver uuid;
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_seq int;
  v_no text;
  v_alloc_pool numeric;
  v_alloc_left numeric;
  v_n int;
  v_i int := 0;
  v_alloc numeric;
  v_line jsonb;
  v_c jsonb;
  v_item_id uuid;
  v_token uuid;
  v_step int;
  v_pembulatan numeric := 0;
begin
  if v_id is null then raise exception 'ID transaksi wajib dikirim'; end if;

  -- Cegah kiriman ganda: kunci per ID, kembalikan transaksi yang sudah ada
  perform pg_advisory_xact_lock(hashtextextended(v_id::text, 0));
  select * into v_ex from public.transactions where id = v_id;
  if found then
    return jsonb_build_object('id', v_ex.id, 'no_nota', v_ex.no_nota, 'struk_token', v_ex.struk_token,
      'total', v_ex.total, 'dibayar', v_ex.dibayar, 'sisa', v_ex.sisa, 'kembalian', 0, 'duplikat', true);
  end if;

  if jsonb_typeof(p->'items') is distinct from 'array' or jsonb_array_length(p->'items') = 0 then
    raise exception 'Keranjang kosong';
  end if;

  select * into v_set from public.store_settings where id = 1;
  select id into v_shift from public.shifts where kasir_id = v_uid and ditutup is null;
  if v_set.shift_aktif and v_shift is null then
    raise exception 'Buka shift terlebih dahulu sebelum transaksi';
  end if;

  if v_customer is not null then
    select * into v_cust from public.customers where id = v_customer for update;
    if not found then raise exception 'Pelanggan tidak ditemukan'; end if;
    v_nama_pelanggan := null;
  end if;

  -- Kunci baris varian dengan urutan tetap agar tidak deadlock
  perform 1 from public.product_variants
   where id in (select nullif(x->>'variant_id','')::uuid from jsonb_array_elements(p->'items') x)
   order by id for update;

  for v_item in select * from jsonb_array_elements(p->'items') loop
    v_qty := (v_item->>'qty')::int;
    if v_qty is null or v_qty <= 0 then raise exception 'Qty harus lebih dari 0'; end if;
    v_manual := round(greatest(coalesce((v_item->>'diskon_manual')::numeric, 0), 0));

    if nullif(v_item->>'variant_id','') is null then
      -- Transaksi tambahan: barang/jasa manual, tanpa stok
      v_nama := nullif(btrim(coalesce(v_item->>'nama', '')), '');
      if v_nama is null then raise exception 'Nama barang tambahan wajib diisi'; end if;
      v_harga := round(coalesce((v_item->>'harga_jual')::numeric, -1));
      if v_harga < 0 then raise exception 'Harga jual % tidak valid', v_nama; end if;
      v_beli := round(greatest(coalesce((v_item->>'harga_beli')::numeric, 0), 0));
      v_line_gross := v_harga * v_qty;
      if v_manual > v_line_gross then raise exception 'Diskon item % melebihi harga', v_nama; end if;
      v_line_disc := v_manual;
      v_gross := v_gross + v_line_gross;
      v_item_disc := v_item_disc + v_line_disc;
      v_manual_total := v_manual_total + v_manual;
      v_lines := v_lines || jsonb_build_object(
        'variant_id', null, 'nama', v_nama, 'label', null,
        'sku', nullif(btrim(coalesce(v_item->>'sku', '')), ''), 'qty', v_qty, 'harga', v_harga, 'disc', v_line_disc,
        'net', v_line_gross - v_line_disc, 'beli', v_beli, 'catatan', nullif(v_item->>'catatan',''),
        'tracked', false, 'stok_sebelum', null, 'stok_sesudah', null);
      continue;
    end if;

    select v.id, v.sku, v.warna, v.ukuran, v.sph, v.cyl, v.is_rx, v.harga_jual, v.stok, v.aktif,
           pr.nama as p_nama, pr.tipe, pr.lacak_stok, pr.diskon_tipe, pr.diskon_nilai, pr.aktif as p_aktif, pr.poin as p_poin,
           coalesce(c.harga_beli, 0) as harga_beli
      into v_var
      from public.product_variants v
      join public.products pr on pr.id = v.product_id
      left join public.variant_costs c on c.variant_id = v.id
     where v.id = (v_item->>'variant_id')::uuid;
    if not found or not v_var.aktif or not v_var.p_aktif then
      raise exception 'Produk tidak ditemukan atau sudah nonaktif';
    end if;

    -- Harga sementara: bila dikirim dan beda dari harga jual, diskon bawaan produk tidak dipakai
    v_harga := v_var.harga_jual;
    if v_item ? 'harga_jual' and (v_item->>'harga_jual') is not null
       and round((v_item->>'harga_jual')::numeric) <> v_var.harga_jual then
      v_harga := round((v_item->>'harga_jual')::numeric);
      if v_harga < 0 then raise exception 'Harga % tidak valid', v_var.p_nama; end if;
      if v_harga < v_var.harga_jual then v_price_down := true; end if;
      v_unit_disc := 0;
    else
      v_unit_disc := case v_var.diskon_tipe
        when 'persen' then round(v_var.harga_jual * least(v_var.diskon_nilai, 100) / 100)
        when 'rupiah' then least(round(v_var.diskon_nilai), v_var.harga_jual)
        else 0 end;
    end if;

    v_line_gross := v_harga * v_qty;
    if v_manual > v_line_gross - v_unit_disc * v_qty then
      raise exception 'Diskon item % melebihi harga', v_var.p_nama;
    end if;
    v_line_disc := v_unit_disc * v_qty + v_manual;

    v_tracked := v_var.tipe = 'barang' and v_var.lacak_stok and not v_var.is_rx;
    v_new_stok := v_var.stok;
    if v_tracked then
      if v_var.stok < v_qty then
        raise exception 'Stok % tidak cukup (sisa %)', v_var.p_nama || coalesce(' ' || v_var.warna, ''), v_var.stok
          using errcode = 'P0002';
      end if;
      update public.product_variants set stok = stok - v_qty where id = v_var.id returning stok into v_new_stok;
    end if;

    v_gross := v_gross + v_line_gross;
    v_item_disc := v_item_disc + v_line_disc;
    v_manual_total := v_manual_total + v_manual;
    v_default_total := v_default_total + v_unit_disc * v_qty;
    v_poin_item := v_poin_item + coalesce(v_var.p_poin, 0) * v_qty;

    v_lines := v_lines || jsonb_build_object(
      'variant_id', v_var.id, 'nama', v_var.p_nama,
      'label', nullif(concat_ws(' / ', v_var.warna, v_var.ukuran,
                 case when v_var.sph is not null then 'SPH ' || to_char(v_var.sph, 'FMS90.00') end,
                 case when v_var.cyl is not null and v_var.cyl <> 0 then 'CYL ' || to_char(v_var.cyl, 'FMS90.00') end), ''),
      'sku', v_var.sku, 'qty', v_qty, 'harga', v_harga, 'disc', v_line_disc,
      'net', v_line_gross - v_line_disc, 'beli', v_var.harga_beli, 'catatan', nullif(v_item->>'catatan',''),
      'tracked', v_tracked, 'stok_sebelum', v_var.stok, 'stok_sesudah', v_new_stok);
  end loop;

  v_subtotal := v_gross - v_item_disc;
  if v_trx_disc > v_subtotal then raise exception 'Diskon transaksi melebihi subtotal'; end if;

  if v_voucher_id is not null then
    select * into v_voucher from public.vouchers where id = v_voucher_id for update;
    if not found or not v_voucher.aktif then raise exception 'Voucher tidak berlaku'; end if;
    if v_voucher.kuota is not null and v_voucher.terpakai >= v_voucher.kuota then
      raise exception 'Kuota voucher % sudah habis', v_voucher.kode;
    end if;
    v_voucher_disc := case v_voucher.tipe
      when 'persen' then round((v_subtotal - v_trx_disc) * least(v_voucher.nilai, 100) / 100)
      else least(round(v_voucher.nilai), v_subtotal - v_trx_disc) end;
    update public.vouchers set terpakai = terpakai + 1 where id = v_voucher_id;
  end if;

  v_base := v_subtotal - v_trx_disc - v_voucher_disc;

  -- Tukar poin jadi potongan harga
  if v_poin_tukar > 0 then
    if not v_set.poin_aktif then raise exception 'Fitur poin belum diaktifkan'; end if;
    if v_customer is null then raise exception 'Tukar poin wajib memilih pelanggan'; end if;
    if v_cust.poin < v_poin_tukar then raise exception 'Poin % tidak cukup (punya % poin)', v_cust.nama, v_cust.poin; end if;
    v_diskon_poin := v_poin_tukar * v_set.poin_nilai;
    if v_diskon_poin > v_base then raise exception 'Potongan poin melebihi total belanja'; end if;
    v_base := v_base - v_diskon_poin;
  end if;

  -- Kasir: PIN Admin bila diskon manual melebihi batas, atau bila ada harga yang diturunkan
  if v_role = 'kasir' then
    if v_price_down or ((v_manual_total + v_trx_disc) > 0
       and (v_manual_total + v_trx_disc) * 100 > v_set.batas_diskon * greatest(v_gross - v_default_total, 0)) then
      v_approver := public._check_pin(p->>'admin_pin');
      if v_approver is null then
        raise exception 'Diskon atau perubahan harga perlu PIN Admin. PIN salah atau belum diisi.' using errcode = 'P0003';
      end if;
    end if;
  end if;

  -- Biaya tambahan (dari daftar biaya) + ongkir, dihitung dari harga setelah semua potongan
  for v_fee in select f.* from public.fees f
                where f.aktif and f.id in (select (x #>> '{}')::uuid from jsonb_array_elements(coalesce(p->'biaya_ids', '[]'::jsonb)) x)
                order by f.created_at loop
    v_nominal := case v_fee.tipe when 'persen' then round(v_base * v_fee.nilai / 100) else round(v_fee.nilai) end;
    v_biaya := v_biaya + v_nominal;
    v_charges := v_charges || jsonb_build_object('jenis', 'biaya', 'ref_id', v_fee.id, 'nama', v_fee.nama,
      'persen', case when v_fee.tipe = 'persen' then v_fee.nilai end, 'dasar', v_base, 'nominal', v_nominal);
  end loop;
  if v_ongkir > 0 then
    v_biaya := v_biaya + v_ongkir;
    v_charges := v_charges || jsonb_build_object('jenis', 'ongkir', 'ref_id', null, 'nama', 'Ongkir', 'persen', null, 'dasar', 0, 'nominal', v_ongkir);
  end if;

  -- Pajak dari harga setelah potongan + biaya
  for v_tax in select t.* from public.taxes t
                where t.aktif and t.id in (select (x #>> '{}')::uuid from jsonb_array_elements(coalesce(p->'pajak_ids', '[]'::jsonb)) x)
                order by t.created_at loop
    v_nominal := round((v_base + v_biaya) * v_tax.persen / 100);
    v_pajak := v_pajak + v_nominal;
    v_charges := v_charges || jsonb_build_object('jenis', 'pajak', 'ref_id', v_tax.id, 'nama', v_tax.nama,
      'persen', v_tax.persen, 'dasar', v_base + v_biaya, 'nominal', v_nominal);
  end loop;

  v_total := v_base + v_biaya + v_pajak;

  -- Pembulatan total (Pengaturan > Pembayaran > Pembulatan), bila kasir mengaktifkannya
  v_step := coalesce(v_set.pembulatan, 0);
  if v_step > 0 and coalesce((p->>'bulatkan')::boolean, false) then
    v_pembulatan := case v_set.pembulatan_mode
      when 'atas' then ceil(v_total / v_step) * v_step
      when 'terdekat' then round(v_total / v_step) * v_step
      else floor(v_total / v_step) * v_step end - v_total;
    v_total := v_total + v_pembulatan;
  end if;

  -- Validasi pembayaran (wajib lunas)
  for v_pay in select * from jsonb_array_elements(coalesce(p->'payments', '[]'::jsonb)) loop
    v_amount := round((v_pay->>'jumlah')::numeric);
    if v_amount is null or v_amount <= 0 then raise exception 'Nominal pembayaran tidak valid'; end if;
    select * into v_method from public.payment_methods where id = (v_pay->>'method_id')::uuid and aktif;
    if not found then raise exception 'Metode pembayaran tidak aktif'; end if;
    if v_method.tipe = 'tunai' then
      v_tendered := round(coalesce((v_pay->>'diterima')::numeric, v_amount));
      if v_tendered < v_amount then raise exception 'Uang diterima kurang dari nominal'; end if;
    end if;
    v_paid := v_paid + v_amount;
  end loop;
  if v_paid > v_total then raise exception 'Total pembayaran melebihi tagihan'; end if;
  if v_paid < v_total then
    raise exception 'Pembayaran belum lunas. Kurang %', v_total - v_paid;
  end if;

  -- Poin didapat: poin barang berpoin + poin dari nilai belanja
  if v_customer is not null and v_set.poin_aktif then
    v_poin_dapat := v_poin_item + case when v_set.poin_per_belanja > 0 then floor(v_base / v_set.poin_per_belanja)::int else 0 end;
  end if;

  -- Nomor nota harian SS-YYYYMMDD-0001
  insert into public.daily_counters (tanggal, last) values (v_today, 1)
    on conflict (tanggal) do update set last = public.daily_counters.last + 1
    returning last into v_seq;
  v_no := 'SS-' || to_char(v_today, 'YYYYMMDD') || '-' || lpad(v_seq::text, 4, '0');

  insert into public.transactions (id, no_nota, kasir_id, customer_id, nama_pelanggan, shift_id, subtotal, diskon_item,
      diskon_transaksi, voucher_id, diskon_voucher, total, dibayar, sisa, status_bayar, catatan, diskon_disetujui_oleh,
      pajak, biaya, poin_dipakai, diskon_poin, poin_didapat, pembulatan)
  values (v_id, v_no, v_uid, v_customer, v_nama_pelanggan, v_shift, v_subtotal, v_item_disc, v_trx_disc, v_voucher_id,
      v_voucher_disc, v_total, v_paid, 0, 'lunas', nullif(p->>'catatan',''), v_approver,
      v_pajak, v_biaya, v_poin_tukar, v_diskon_poin, v_poin_dapat, v_pembulatan)
  returning struk_token into v_token;

  -- Item + alokasi proporsional diskon transaksi, voucher & poin (BR-08)
  v_alloc_pool := v_trx_disc + v_voucher_disc + v_diskon_poin;
  v_alloc_left := v_alloc_pool;
  v_n := jsonb_array_length(v_lines);
  for v_line in select * from jsonb_array_elements(v_lines) loop
    v_i := v_i + 1;
    if v_alloc_pool = 0 or v_subtotal = 0 then
      v_alloc := 0;
    elsif v_i = v_n then
      v_alloc := v_alloc_left;
    else
      v_alloc := least(round(v_alloc_pool * (v_line->>'net')::numeric / v_subtotal), v_alloc_left);
    end if;
    v_alloc_left := v_alloc_left - v_alloc;

    insert into public.transaction_items (transaction_id, variant_id, nama_produk, label_varian, sku, qty,
        harga_jual, diskon_item, diskon_alokasi, total, catatan)
    values (v_id, nullif(v_line->>'variant_id','')::uuid, v_line->>'nama', v_line->>'label', v_line->>'sku',
        (v_line->>'qty')::int, (v_line->>'harga')::numeric, (v_line->>'disc')::numeric, v_alloc,
        (v_line->>'net')::numeric - v_alloc, v_line->>'catatan')
    returning id into v_item_id;
    insert into public.transaction_item_costs (item_id, harga_beli) values (v_item_id, (v_line->>'beli')::numeric);

    if (v_line->>'tracked')::boolean then
      insert into public.stock_movements (variant_id, tipe, qty, stok_sebelum, stok_sesudah, ref_id, alasan)
      values ((v_line->>'variant_id')::uuid, 'sale', -(v_line->>'qty')::int, (v_line->>'stok_sebelum')::int,
          (v_line->>'stok_sesudah')::int, v_id, v_no);
    end if;
  end loop;

  for v_c in select * from jsonb_array_elements(v_charges) loop
    insert into public.transaction_charges (transaction_id, jenis, ref_id, nama, persen, dasar, nominal)
    values (v_id, v_c->>'jenis', nullif(v_c->>'ref_id','')::uuid, v_c->>'nama', nullif(v_c->>'persen','')::numeric,
        (v_c->>'dasar')::numeric, (v_c->>'nominal')::numeric);
  end loop;

  if v_customer is not null and (v_poin_tukar > 0 or v_poin_dapat > 0) then
    update public.customers set poin = poin - v_poin_tukar + v_poin_dapat where id = v_customer;
    if v_poin_tukar > 0 then
      insert into public.point_ledger (customer_id, transaction_id, tipe, poin, keterangan, created_by)
      values (v_customer, v_id, 'tukar', -v_poin_tukar, v_no, v_uid);
    end if;
    if v_poin_dapat > 0 then
      insert into public.point_ledger (customer_id, transaction_id, tipe, poin, keterangan, created_by)
      values (v_customer, v_id, 'dapat', v_poin_dapat, v_no, v_uid);
    end if;
  end if;

  for v_pay in select * from jsonb_array_elements(coalesce(p->'payments', '[]'::jsonb)) loop
    select * into v_method from public.payment_methods where id = (v_pay->>'method_id')::uuid;
    v_amount := round((v_pay->>'jumlah')::numeric);
    v_tendered := case when v_method.tipe = 'tunai' then round(coalesce((v_pay->>'diterima')::numeric, v_amount)) end;
    v_change := coalesce(v_tendered - v_amount, 0);
    v_total_change := v_total_change + v_change;
    insert into public.payments (transaction_id, method_id, metode, tipe_metode, jumlah, diterima, kembalian,
        referensi, jenis, kasir_id, shift_id)
    values (v_id, v_method.id, v_method.nama, v_method.tipe, v_amount, v_tendered, v_change,
        nullif(v_pay->>'referensi',''), 'bayar', v_uid, v_shift);
  end loop;

  return jsonb_build_object('id', v_id, 'no_nota', v_no, 'struk_token', v_token, 'total', v_total,
    'dibayar', v_paid, 'sisa', 0, 'kembalian', v_total_change, 'duplikat', false,
    'pajak', v_pajak, 'biaya', v_biaya, 'poin_didapat', v_poin_dapat, 'pembulatan', v_pembulatan);
end $$;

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
        (select jsonb_build_object('nama', c.nama, 'whatsapp', c.whatsapp, 'poin', c.poin) from public.customers c where c.id = t.customer_id),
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
    'pesanan', null,
    'toko', (select jsonb_build_object('nama', s.nama_toko, 'alamat', s.alamat, 'whatsapp', s.whatsapp,
        'instagram', s.instagram, 'logo_url', s.logo_url, 'footer', s.footer_struk, 'ukuran_kertas', s.ukuran_kertas)
        from public.store_settings s where s.id = 1))
  from public.transactions t where t.struk_token = p_token
$$;

revoke execute on function public.create_transaction(jsonb) from public, anon;
grant execute on function public.create_transaction(jsonb) to authenticated;
