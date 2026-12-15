-- =====================================================================
-- Penjual di layar kasir: satu akun kasir dipakai bersama, tetapi setiap
-- transaksi dicatat atas nama karyawan yang melayani (dari Data Staff).
--   * profiles.penjual_id  = penjual yang sedang dipilih di akun kasir ini.
--   * transactions.penjual_id diisi otomatis oleh trigger saat transaksi dibuat,
--     jadi create_transaction tidak perlu diubah. Bila belum dipilih, penjual =
--     akun yang login (kasir_id).
--   * Memilih penjual lain wajib PIN penjual 4 angka milik orang itu.
--     Memilih diri sendiri tidak perlu PIN.
--   * Hash PIN disimpan di tabel terpisah tanpa policy baca, supaya tidak ikut
--     terbaca lewat tabel profiles (PIN 4 angka mudah ditebak bila hash-nya bocor).
-- =====================================================================

alter table public.profiles add column if not exists penjual_id uuid references public.profiles(id) on delete set null;
alter table public.transactions add column if not exists penjual_id uuid references public.profiles(id) on delete set null;
create index if not exists transactions_penjual_idx on public.transactions (penjual_id, created_at);

-- Transaksi lama: penjualnya adalah kasir yang login saat itu
update public.transactions set penjual_id = kasir_id where penjual_id is null;

-- ===== PIN penjual =====
create table if not exists public.staff_pins (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  pin_hash text not null,
  updated_at timestamptz not null default now()
);
alter table public.staff_pins enable row level security;
-- sengaja tanpa policy: hanya dibaca/ditulis fungsi security definer di bawah

-- Owner mengatur PIN siapa saja; staf boleh mengatur PIN-nya sendiri
create or replace function public.set_pin_penjual(p_id uuid, p_pin text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._require_staff();
  if p_id <> auth.uid() and not public.is_full_manager() then
    raise exception 'Hanya Owner yang boleh mengatur PIN penjual staf lain.' using errcode = '42501';
  end if;
  if coalesce(p_pin, '') !~ '^[0-9]{4}$' then raise exception 'PIN penjual harus 4 digit angka'; end if;
  if not exists (select 1 from public.profiles where id = p_id) then raise exception 'User tidak ditemukan'; end if;
  insert into public.staff_pins (user_id, pin_hash, updated_at)
  values (p_id, extensions.crypt(p_pin, extensions.gen_salt('bf')), now())
  on conflict (user_id) do update set pin_hash = excluded.pin_hash, updated_at = now();
end $$;

-- Daftar penjual untuk layar kasir: staf aktif, ditandai yang sedang dipilih
create or replace function public.list_penjual()
returns table (id uuid, nama text, punya_pin boolean, dipilih boolean, saya boolean)
language plpgsql stable security definer set search_path = '' as $$
declare v_pilih uuid;
begin
  perform public._require_staff();
  select p.penjual_id into v_pilih from public.profiles p where p.id = auth.uid();
  return query
  select p.id, p.nama,
         exists (select 1 from public.staff_pins s where s.user_id = p.id),
         p.id = coalesce(v_pilih, '00000000-0000-0000-0000-000000000000'::uuid),
         p.id = auth.uid()
    from public.profiles p
   where p.aktif
   order by p.nama;
end $$;

-- Pilih penjual di akun yang sedang login. p_id null = lepas pilihan.
create or replace function public.set_penjual(p_id uuid, p_pin text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_hash text;
begin
  perform public._require_staff();
  if p_id is not null and p_id <> auth.uid() then
    if not exists (select 1 from public.profiles where id = p_id and aktif) then
      raise exception 'Staf tidak ditemukan atau sudah nonaktif';
    end if;
    select s.pin_hash into v_hash from public.staff_pins s where s.user_id = p_id;
    if v_hash is null then raise exception 'PIN penjual staf ini belum diatur. Minta Owner mengaturnya di Data Staff.'; end if;
    if coalesce(p_pin, '') = '' or v_hash <> extensions.crypt(p_pin, v_hash) then
      raise exception 'PIN salah' using errcode = '28000';
    end if;
  end if;
  update public.profiles set penjual_id = p_id where id = auth.uid();
end $$;

-- Transaksi baru ditandai penjual yang sedang dipilih (bila masih aktif)
create or replace function public._transaction_penjual() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select p.penjual_id into new.penjual_id
    from public.profiles p join public.profiles s on s.id = p.penjual_id and s.aktif
   where p.id = auth.uid();
  new.penjual_id := coalesce(new.penjual_id, new.kasir_id);
  return new;
end $$;
drop trigger if exists transactions_penjual on public.transactions;
create trigger transactions_penjual before insert on public.transactions
  for each row execute function public._transaction_penjual();

-- Laporan penjualan per penjual
create or replace function public.report_penjual(p_from timestamptz, p_to timestamptz)
returns table (penjual_id uuid, nama text, transaksi bigint, bersih numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._require_manager();
  return query
  select coalesce(t.penjual_id, t.kasir_id), max(pr.nama), count(*), sum(t.total)
  from public.transactions t left join public.profiles pr on pr.id = coalesce(t.penjual_id, t.kasir_id)
  where t.status = 'selesai' and t.created_at >= p_from and t.created_at < p_to
  group by coalesce(t.penjual_id, t.kasir_id) order by sum(t.total) desc;
end $$;

-- Struk menampilkan nama penjual (salinan get_receipt dari 20261215000002 + kunci 'penjual')
create or replace function public.get_receipt(p_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'transaksi', jsonb_build_object('no_nota', t.no_nota, 'created_at', t.created_at, 'subtotal', t.subtotal,
       'diskon_item', t.diskon_item, 'diskon_transaksi', t.diskon_transaksi, 'diskon_voucher', t.diskon_voucher,
       'diskon_poin', t.diskon_poin, 'poin_dipakai', t.poin_dipakai, 'poin_didapat', t.poin_didapat,
       'pajak', t.pajak, 'biaya', t.biaya,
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

revoke execute on function public.set_pin_penjual(uuid, text) from public, anon;
revoke execute on function public.list_penjual() from public, anon;
revoke execute on function public.set_penjual(uuid, text) from public, anon;
revoke execute on function public.report_penjual(timestamptz, timestamptz) from public, anon;
revoke execute on function public._transaction_penjual() from public, anon;
grant execute on function public.set_pin_penjual(uuid, text) to authenticated;
grant execute on function public.list_penjual() to authenticated;
grant execute on function public.set_penjual(uuid, text) to authenticated;
grant execute on function public.report_penjual(timestamptz, timestamptz) to authenticated;
