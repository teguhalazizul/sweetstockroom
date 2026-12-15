-- Hak aksi per peran. Owner dan user tanpa peran boleh semua aksi (perilaku lama).
-- Tanpa sesi login (SQL Editor / service role) dianggap boleh; akses anon sudah ditolak oleh RLS dan RPC.
create or replace function public.has_aksi(p_aksi text) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is null or coalesce((
    select case when p.role = 'owner' or p.access_role_id is null then true
                else exists (select 1 from public.access_roles r where r.id = p.access_role_id and p_aksi = any (r.aksi)) end
      from public.profiles p where p.id = auth.uid() and p.aktif), false)
$$;
revoke execute on function public.has_aksi(text) from public, anon;
grant execute on function public.has_aksi(text) to authenticated;

-- Kelola barang: tambah, ubah, hapus barang & varian & harga dasar
do $$ declare t text; begin
  foreach t in array array['products','product_variants'] loop
    execute format('drop policy if exists %I on public.%I', t||'_insert', t);
    execute format('drop policy if exists %I on public.%I', t||'_update', t);
    execute format('drop policy if exists %I on public.%I', t||'_delete', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select public.is_manager()) and (select public.has_aksi(''produk.kelola'')))', t||'_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select public.is_manager()) and (select public.has_aksi(''produk.kelola''))) with check ((select public.is_manager()) and (select public.has_aksi(''produk.kelola'')))', t||'_update', t);
    execute format('create policy %I on public.%I for delete to authenticated using ((select public.is_manager()) and (select public.has_aksi(''produk.kelola'')))', t||'_delete', t);
  end loop;
end $$;

drop policy if exists variant_costs_all on public.variant_costs;
create policy variant_costs_select on public.variant_costs for select to authenticated using ((select public.is_manager()));
create policy variant_costs_write on public.variant_costs for all to authenticated
  using ((select public.is_manager()) and (select public.has_aksi('produk.kelola')))
  with check ((select public.is_manager()) and (select public.has_aksi('produk.kelola')));

-- Batalkan transaksi
create or replace function public._require_aksi(p_aksi text, p_label text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_aksi(p_aksi) then
    raise exception 'Peran Anda tidak punya izin untuk %.', p_label using errcode = '42501';
  end if;
end $$;
revoke execute on function public._require_aksi(text, text) from public, anon, authenticated;

create or replace function public._guard_cancel() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'batal' and old.status <> 'batal' then
    perform public._require_aksi('transaksi.batal', 'membatalkan transaksi');
  end if;
  return new;
end $$;
drop trigger if exists transactions_guard_cancel on public.transactions;
create trigger transactions_guard_cancel before update of status on public.transactions
  for each row execute function public._guard_cancel();

-- Ubah stok manual (penyesuaian)
create or replace function public._guard_adjust() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.tipe = 'adjust' and new.ref_id is null then  -- penyesuaian manual (stok opname punya ref_id)
    perform public._require_aksi('stok.ubah', 'mengubah stok');
  end if;
  return new;
end $$;
drop trigger if exists movements_guard_adjust on public.stock_movements;
create trigger movements_guard_adjust before insert on public.stock_movements
  for each row execute function public._guard_adjust();
