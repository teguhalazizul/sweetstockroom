-- Stok hanya boleh berubah lewat fungsi RPC (security definer, berjalan sebagai pemilik fungsi)
-- supaya setiap perubahan tercatat di stock_movements.
create or replace function public.trg_variant_stock_guard() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' and new.stok <> 0 then
      raise exception 'Stok awal diisi lewat Stok Masuk, bukan langsung.';
    elsif tg_op = 'UPDATE' and new.stok <> old.stok then
      raise exception 'Stok hanya bisa diubah lewat Stok Masuk atau Penyesuaian.';
    end if;
  end if;
  return new;
end $$;
create trigger variant_stock_guard before insert or update on public.product_variants
  for each row execute function public.trg_variant_stock_guard();
