-- Bucket publik product-photos (sudah ada) dipakai untuk foto produk, logo toko, dan gambar QRIS.
-- File dibaca lewat URL publik; hanya Owner/Admin yang boleh mengunggah, mengganti, atau menghapus.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-photos', 'product-photos', true, 1048576, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = true, file_size_limit = 1048576,
  allowed_mime_types = array['image/jpeg','image/png','image/webp'];

drop policy if exists "product photos read" on storage.objects;
create policy "assets insert manager" on storage.objects for insert to authenticated
  with check (bucket_id = 'product-photos' and (select public.is_manager()));
create policy "assets update manager" on storage.objects for update to authenticated
  using (bucket_id = 'product-photos' and (select public.is_manager()));
create policy "assets delete manager" on storage.objects for delete to authenticated
  using (bucket_id = 'product-photos' and (select public.is_manager()));
create policy "assets select manager" on storage.objects for select to authenticated
  using (bucket_id = 'product-photos' and (select public.is_manager()));
