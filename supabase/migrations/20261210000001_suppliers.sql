-- Supplier (lab lensa, distributor frame, dll). Dipakai nanti oleh menu Pembelian & Hutang.
create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  nama text not null check (length(btrim(nama)) > 0),
  kontak text,          -- nama sales / PIC
  telepon text,
  email text,
  alamat text,
  catatan text,
  aktif boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index suppliers_nama_key on public.suppliers (lower(btrim(nama)));

create trigger touch before update on public.suppliers
  for each row execute function public.trg_touch();

-- Data supplier & harga beli hanya untuk Owner/Admin
alter table public.suppliers enable row level security;
create policy suppliers_all on public.suppliers for all to authenticated
  using ((select public.is_manager())) with check ((select public.is_manager()));

grant select, insert, update, delete on public.suppliers to authenticated;
