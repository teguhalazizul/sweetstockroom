-- Pemasukan & pengeluaran di luar penjualan/pembelian (sewa, gaji, listrik, modal masuk, dll).
-- Dipakai Laporan Laba Rugi.
create table public.cash_entries (
  id uuid primary key default gen_random_uuid(),
  tanggal date not null default ((now() at time zone 'Asia/Jakarta')::date),
  jenis text not null check (jenis in ('masuk','keluar')),
  kategori text not null check (length(btrim(kategori)) > 0),
  nominal numeric(14,0) not null check (nominal > 0),
  metode text not null default 'Tunai',
  catatan text,
  user_id uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.cash_entries (tanggal);

create trigger touch before update on public.cash_entries
  for each row execute function public.trg_touch();

alter table public.cash_entries enable row level security;
create policy cash_entries_all on public.cash_entries for all to authenticated
  using ((select public.is_manager())) with check ((select public.is_manager()));
grant select, insert, update, delete on public.cash_entries to authenticated;
