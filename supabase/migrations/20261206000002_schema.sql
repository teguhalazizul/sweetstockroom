-- Sweet Stockroom POS: skema inti (PRD v2.0 bagian 9)
create extension if not exists pgcrypto with schema extensions;

create or replace function public.trg_touch() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

-- ===== Profil & role =====
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nama text not null default '',
  email text,
  role text not null default 'kasir' check (role in ('owner','admin','kasir')),
  pin_hash text,
  aktif boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.auth_role() returns text
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = auth.uid() and aktif
$$;
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select public.auth_role() is not null
$$;
create or replace function public.is_manager() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.auth_role() in ('owner','admin'), false)
$$;

-- User pertama otomatis menjadi Owner aktif. User berikutnya dibuat nonaktif
-- dan baru aktif setelah Owner/Admin mengaturnya (mencegah sign-up liar).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_first boolean;
begin
  perform pg_advisory_xact_lock(424242);
  select not exists (select 1 from public.profiles) into v_first;
  insert into public.profiles (id, nama, email, role, aktif)
  values (new.id,
          coalesce(nullif(new.raw_user_meta_data->>'nama',''), split_part(new.email,'@',1)),
          new.email,
          case when v_first then 'owner' else 'kasir' end,
          v_first);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ===== Pengaturan =====
create table public.store_settings (
  id int primary key default 1 check (id = 1),
  nama_toko text not null default 'Sweet Stockroom',
  logo_url text,
  alamat text default 'Jl. Soekarno Hatta No. 59A, Malang',
  whatsapp text,
  instagram text,
  footer_struk text,
  ukuran_kertas text not null default '80' check (ukuran_kertas in ('58','80')),
  batas_diskon numeric(5,2) not null default 10 check (batas_diskon between 0 and 100),
  shift_aktif boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.store_settings (id) values (1);

create table public.payment_methods (
  id uuid primary key default gen_random_uuid(),
  nama text not null,
  tipe text not null check (tipe in ('tunai','qris','transfer','edc')),
  info text,
  gambar_url text,
  urutan int not null default 0,
  aktif boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
insert into public.payment_methods (nama, tipe, urutan) values
  ('Tunai','tunai',1), ('QRIS','qris',2), ('Transfer','transfer',3), ('Debit/Kredit (EDC)','edc',4);

-- ===== Master produk =====
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  nama text not null unique,
  aktif boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
insert into public.categories (nama) values ('Frame Optik'),('Sunglasses'),('Lensa'),('Aksesoris'),('Jasa');

create table public.brands (
  id uuid primary key default gen_random_uuid(),
  nama text not null unique,
  aktif boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  nama text not null,
  category_id uuid references public.categories(id),
  brand_id uuid references public.brands(id),
  material text,
  bentuk text,
  foto_url text,
  tipe text not null default 'barang' check (tipe in ('barang','jasa')),
  lacak_stok boolean not null default true,
  favorit boolean not null default false,
  diskon_tipe text check (diskon_tipe in ('persen','rupiah')),
  diskon_nilai numeric(14,2) not null default 0 check (diskon_nilai >= 0),
  letak_rak text,
  keterangan text,
  lensa_indeks text,
  lensa_jenis text,
  aktif boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.products (category_id);

create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  warna text,
  ukuran text,
  sku text not null,
  barcode text,
  kode_lama text,
  sph numeric(5,2),
  cyl numeric(5,2),
  is_rx boolean not null default false,
  harga_jual numeric(14,0) not null default 0 check (harga_jual >= 0),
  stok integer not null default 0 check (stok >= 0),
  stok_min integer not null default 0 check (stok_min >= 0),
  aktif boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index product_variants_sku_key on public.product_variants (sku);
create unique index product_variants_barcode_key on public.product_variants (barcode) where barcode is not null;
create index on public.product_variants (product_id);

create or replace function public.trg_variant_normalize() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.sku := upper(btrim(new.sku));
  new.barcode := nullif(btrim(coalesce(new.barcode,'')), '');
  if new.sku = '' then raise exception 'SKU wajib diisi'; end if;
  return new;
end $$;
create trigger variant_normalize before insert or update on public.product_variants
  for each row execute function public.trg_variant_normalize();

-- Harga beli dipisah agar tidak pernah terkirim ke session Kasir (RLS hanya Owner/Admin).
create table public.variant_costs (
  variant_id uuid primary key references public.product_variants(id) on delete cascade,
  harga_beli numeric(14,0) not null default 0 check (harga_beli >= 0),
  updated_at timestamptz not null default now()
);

-- ===== Pelanggan & resep =====
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  nama text not null,
  whatsapp text unique,
  catatan text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.prescriptions (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  tanggal date not null default current_date,
  sumber text not null default 'toko' check (sumber in ('toko','dokter','kacamata_lama','lainnya')),
  od_sph numeric(5,2), od_cyl numeric(5,2), od_axis int check (od_axis between 0 and 180), od_add numeric(4,2),
  os_sph numeric(5,2), os_cyl numeric(5,2), os_axis int check (os_axis between 0 and 180), os_add numeric(4,2),
  pd numeric(4,1),
  catatan text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.prescriptions (customer_id);

-- ===== Shift =====
create table public.shifts (
  id uuid primary key default gen_random_uuid(),
  kasir_id uuid not null references public.profiles(id),
  kas_awal numeric(14,0) not null default 0 check (kas_awal >= 0),
  kas_seharusnya numeric(14,0),
  kas_akhir_fisik numeric(14,0),
  catatan text,
  dibuka timestamptz not null default now(),
  ditutup timestamptz
);
create unique index shifts_one_open on public.shifts (kasir_id) where ditutup is null;

-- ===== Voucher =====
create table public.vouchers (
  id uuid primary key default gen_random_uuid(),
  kode text not null unique,
  nama text not null,
  tipe text not null check (tipe in ('persen','rupiah')),
  nilai numeric(14,2) not null check (nilai > 0),
  kuota int check (kuota is null or kuota >= 0),
  terpakai int not null default 0,
  aktif boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ===== Transaksi =====
create table public.daily_counters (
  tanggal date primary key,
  last int not null default 0
);

create table public.transactions (
  id uuid primary key,
  no_nota text not null unique,
  kasir_id uuid not null references public.profiles(id),
  customer_id uuid references public.customers(id),
  shift_id uuid references public.shifts(id),
  subtotal numeric(14,0) not null,          -- sum(harga x qty - diskon item)
  diskon_item numeric(14,0) not null default 0,
  diskon_transaksi numeric(14,0) not null default 0,
  voucher_id uuid references public.vouchers(id),
  diskon_voucher numeric(14,0) not null default 0,
  total numeric(14,0) not null,
  dibayar numeric(14,0) not null default 0,
  sisa numeric(14,0) not null default 0,
  status_bayar text not null check (status_bayar in ('lunas','belum_lunas')),
  status text not null default 'selesai' check (status in ('selesai','batal')),
  catatan text,
  diskon_disetujui_oleh uuid references public.profiles(id),
  alasan_batal text,
  dibatalkan_oleh uuid references public.profiles(id),
  dibatalkan_at timestamptz,
  struk_token uuid not null default gen_random_uuid() unique,
  created_at timestamptz not null default now()
);
create index on public.transactions (created_at);
create index on public.transactions (customer_id);
create index on public.transactions (status_bayar) where status = 'selesai';

create table public.transaction_items (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.transactions(id) on delete cascade,
  variant_id uuid not null references public.product_variants(id),
  nama_produk text not null,
  label_varian text,
  sku text,
  qty int not null check (qty > 0),
  harga_jual numeric(14,0) not null check (harga_jual >= 0),
  diskon_item numeric(14,0) not null default 0,     -- diskon bawaan + manual (per baris)
  diskon_alokasi numeric(14,0) not null default 0,  -- bagian proporsional diskon transaksi + voucher
  total numeric(14,0) not null,                     -- harga x qty - diskon_item - diskon_alokasi
  catatan text
);
create index on public.transaction_items (transaction_id);
create index on public.transaction_items (variant_id);

create table public.transaction_item_costs (
  item_id uuid primary key references public.transaction_items(id) on delete cascade,
  harga_beli numeric(14,0) not null default 0
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.transactions(id) on delete cascade,
  method_id uuid references public.payment_methods(id),
  metode text not null,
  tipe_metode text not null,
  jumlah numeric(14,0) not null,
  diterima numeric(14,0),
  kembalian numeric(14,0) not null default 0,
  referensi text,
  jenis text not null default 'bayar' check (jenis in ('bayar','pelunasan','refund')),
  kasir_id uuid references public.profiles(id),
  shift_id uuid references public.shifts(id),
  created_at timestamptz not null default now()
);
create index on public.payments (transaction_id);
create index on public.payments (shift_id);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null unique references public.transactions(id) on delete cascade,
  customer_id uuid not null references public.customers(id),
  prescription_id uuid references public.prescriptions(id),
  estimasi_ambil date,
  status text not null default 'diproses' check (status in ('diproses','siap','selesai','batal')),
  catatan_lab text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references public.product_variants(id) on delete cascade,
  tipe text not null check (tipe in ('in','sale','adjust','cancel','import')),
  qty int not null,
  stok_sebelum int not null,
  stok_sesudah int not null,
  ref_id uuid,
  harga_beli numeric(14,0),
  alasan text,
  user_id uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index on public.stock_movements (variant_id, created_at desc);
create index on public.stock_movements (ref_id);

create table public.held_carts (
  id uuid primary key default gen_random_uuid(),
  kasir_id uuid not null default auth.uid() references public.profiles(id),
  label text,
  data jsonb not null,
  created_at timestamptz not null default now()
);

create table public.import_batches (
  id uuid primary key default gen_random_uuid(),
  nama_file text,
  jumlah_baris int not null default 0,
  berhasil int not null default 0,
  gagal int not null default 0,
  detail jsonb,
  user_id uuid default auth.uid(),
  created_at timestamptz not null default now()
);

-- updated_at triggers
do $$ declare t text; begin
  foreach t in array array['profiles','store_settings','payment_methods','categories','brands','products',
    'product_variants','variant_costs','customers','prescriptions','vouchers','orders'] loop
    execute format('create trigger touch before update on public.%I for each row execute function public.trg_touch()', t);
  end loop;
end $$;

-- ===== RLS =====
do $$ declare t text; begin
  foreach t in array array['profiles','store_settings','payment_methods','categories','brands','products',
    'product_variants','variant_costs','customers','prescriptions','shifts','vouchers','daily_counters',
    'transactions','transaction_items','transaction_item_costs','payments','orders','stock_movements',
    'held_carts','import_batches'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_manager()));

create policy settings_select on public.store_settings for select to authenticated using ((select public.is_staff()));
create policy settings_update on public.store_settings for update to authenticated
  using ((select public.is_manager())) with check ((select public.is_manager()));

-- master data: semua staf baca, Owner/Admin tulis
do $$ declare t text; begin
  foreach t in array array['payment_methods','categories','brands','products','product_variants','vouchers'] loop
    execute format('create policy %I on public.%I for select to authenticated using ((select public.is_staff()))', t||'_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select public.is_manager()))', t||'_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select public.is_manager())) with check ((select public.is_manager()))', t||'_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select public.is_manager()))', t||'_delete', t);
  end loop;
end $$;

create policy variant_costs_all on public.variant_costs for all to authenticated
  using ((select public.is_manager())) with check ((select public.is_manager()));

do $$ declare t text; begin
  foreach t in array array['customers','prescriptions'] loop
    execute format('create policy %I on public.%I for select to authenticated using ((select public.is_staff()))', t||'_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select public.is_staff()))', t||'_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select public.is_staff())) with check ((select public.is_staff()))', t||'_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select public.is_manager()))', t||'_delete', t);
  end loop;
end $$;

create policy shifts_select on public.shifts for select to authenticated
  using (kasir_id = (select auth.uid()) or (select public.is_manager()));

do $$ declare t text; begin
  foreach t in array array['transactions','transaction_items','payments','orders'] loop
    execute format('create policy %I on public.%I for select to authenticated using ((select public.is_staff()))', t||'_select', t);
  end loop;
end $$;
create policy item_costs_select on public.transaction_item_costs for select to authenticated using ((select public.is_manager()));
create policy movements_select on public.stock_movements for select to authenticated using ((select public.is_manager()));

create policy held_select on public.held_carts for select to authenticated
  using ((kasir_id = (select auth.uid()) and (select public.is_staff())) or (select public.is_manager()));
create policy held_insert on public.held_carts for insert to authenticated
  with check (kasir_id = (select auth.uid()) and (select public.is_staff()));
create policy held_delete on public.held_carts for delete to authenticated
  using ((kasir_id = (select auth.uid()) and (select public.is_staff())) or (select public.is_manager()));

create policy import_batches_all on public.import_batches for all to authenticated
  using ((select public.is_manager())) with check ((select public.is_manager()));
