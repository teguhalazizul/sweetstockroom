-- =====================================================================
-- Peran jadi satu daftar yang semuanya bisa diedit. Role "Admin" dihapus dari aplikasi.
--   * Tipe akun tinggal Owner (semua akses) atau staf yang WAJIB memakai satu peran.
--   * Kolom profiles.role tetap ada sebagai penanda teknis: 'kasir' = hanya layar kasir,
--     'admin' = boleh membuka dashboard (ditentukan oleh jenis perannya, tidak dipilih manual).
--   * Jenis akses peran: dashboard_kasir, kasir, custom (custom boleh mematikan layar kasir).
--   * Peran "Kasir" dibuat sebagai peran biasa. Bawaannya TIDAK boleh ubah harga dan diskon.
--   * Ubah harga/diskon dicek juga di database, bukan hanya disembunyikan di layar.
--   * Kelola user & peran, serta PIN persetujuan, hanya untuk Owner.
-- =====================================================================

-- 1. Jenis akses + akses layar kasir
alter table public.access_roles add column if not exists jenis text not null default 'dashboard_kasir'
  check (jenis in ('dashboard_kasir', 'kasir', 'custom'));
alter table public.access_roles add column if not exists layar_kasir boolean not null default true;
update public.access_roles set jenis = case dasar when 'kasir' then 'kasir' else 'dashboard_kasir' end;

-- dasar mengikuti jenis; layar kasir hanya boleh mati di jenis custom
create or replace function public._access_role_jenis() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.dasar := case when new.jenis = 'kasir' then 'kasir' else 'admin' end;
  if new.jenis = 'kasir' then new.menus := '{}'; end if;
  if new.jenis <> 'custom' then new.layar_kasir := true; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists access_roles_jenis on public.access_roles;
create trigger access_roles_jenis before insert or update on public.access_roles
  for each row execute function public._access_role_jenis();

-- 2. Peran "Kasir" sebagai peran biasa (bisa diedit/dihapus). Default tanpa ubah harga & diskon.
insert into public.access_roles (nama, jenis, dasar, menus, aksi)
values ('Kasir', 'kasir', 'kasir', '{}', array['kasir.tambahan', 'kasir.tukar_poin', 'kasir.riwayat'])
on conflict (nama) do nothing;

-- Staf yang belum punya peran dipasangkan ke peran Kasir
update public.profiles p
   set access_role_id = (select id from public.access_roles where nama = 'Kasir'), role = 'kasir'
 where p.role <> 'owner' and p.access_role_id is null;

-- 3. Hak aksi: Owner semua; staf mengikuti perannya; staf tanpa peran tidak boleh ubah harga
create or replace function public.has_aksi(p_aksi text) returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is null or coalesce((
    select case when p.role = 'owner' then true
                when p.access_role_id is null then p_aksi <> 'kasir.ubah_harga'
                else exists (select 1 from public.access_roles r where r.id = p.access_role_id and p_aksi = any (r.aksi)) end
      from public.profiles p where p.id = auth.uid() and p.aktif), false)
$$;

-- 4. Kelola user & peran: hanya Owner
create or replace function public.is_full_manager() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.aktif and p.role = 'owner' from public.profiles p where p.id = auth.uid()), false)
$$;

create or replace function public.set_user_access_role(p_id uuid, p_role_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_target public.profiles; v_role public.access_roles;
begin
  if not public.is_full_manager() then
    raise exception 'Hanya Owner yang boleh mengatur peran user.' using errcode = '42501';
  end if;
  select * into v_target from public.profiles where id = p_id for update;
  if not found then raise exception 'User tidak ditemukan'; end if;
  if v_target.role = 'owner' then raise exception 'Owner selalu punya semua akses, tidak perlu peran'; end if;
  if p_id = auth.uid() then raise exception 'Tidak bisa mengganti peran akun sendiri'; end if;
  if p_role_id is null then raise exception 'Pilih salah satu peran'; end if;
  select * into v_role from public.access_roles where id = p_role_id;
  if not found then raise exception 'Peran tidak ditemukan'; end if;
  update public.profiles set access_role_id = v_role.id, role = v_role.dasar where id = p_id;
end $$;

create or replace function public.update_user(p_id uuid, p_nama text, p_role text, p_aktif boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_target public.profiles;
begin
  perform public._require_staff();
  select * into v_target from public.profiles where id = p_id for update;
  if not found then raise exception 'User tidak ditemukan'; end if;
  -- ganti nama sendiri boleh untuk siapa saja; selebihnya hanya Owner
  if not public.is_full_manager() then
    if p_id <> auth.uid() or p_role <> v_target.role or not p_aktif then
      raise exception 'Hanya Owner yang boleh mengubah user.' using errcode = '42501';
    end if;
  end if;
  if p_role not in ('owner', 'admin', 'kasir') then raise exception 'Role tidak dikenal'; end if;
  if p_id = auth.uid() and (not p_aktif or p_role <> v_target.role) then
    raise exception 'Tidak bisa menonaktifkan atau mengganti role akun sendiri';
  end if;
  if v_target.role = 'owner' and (p_role <> 'owner' or not p_aktif)
     and not exists (select 1 from public.profiles where role = 'owner' and aktif and id <> p_id) then
    raise exception 'Harus ada minimal satu Owner aktif';
  end if;
  -- staf (bukan Owner) wajib punya peran: role teknisnya mengikuti peran, bukan dipilih manual
  update public.profiles
     set nama = coalesce(nullif(btrim(p_nama), ''), nama),
         aktif = p_aktif,
         role = case when p_role = 'owner' then 'owner'
                     when v_target.role = 'owner' then 'kasir'
                     else v_target.role end,
         access_role_id = case when p_role = 'owner' then null
                               when v_target.role = 'owner' then (select id from public.access_roles where nama = 'Kasir')
                               else access_role_id end
   where id = p_id;
end $$;

-- 5. PIN persetujuan hanya milik Owner
create or replace function public._check_pin(p_pin text) returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.profiles
  where aktif and role = 'owner' and pin_hash is not null
    and coalesce(p_pin,'') <> '' and pin_hash = extensions.crypt(p_pin, pin_hash)
  limit 1
$$;

create or replace function public.set_my_pin(p_pin text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if public.auth_role() is distinct from 'owner' then
    raise exception 'PIN persetujuan hanya untuk Owner.' using errcode = '42501';
  end if;
  if p_pin !~ '^[0-9]{6}$' then raise exception 'PIN harus 6 digit angka'; end if;
  update public.profiles set pin_hash = extensions.crypt(p_pin, extensions.gen_salt('bf')) where id = auth.uid();
end $$;

-- 6. Ubah harga & diskon dicek di database
create or replace function public._guard_ubah_harga_item() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v record; v_default numeric;
begin
  if new.variant_id is null or public.has_aksi('kasir.ubah_harga') then return new; end if;
  select pv.harga_jual, pr.diskon_tipe, pr.diskon_nilai into v
    from public.product_variants pv join public.products pr on pr.id = pv.product_id where pv.id = new.variant_id;
  if not found then return new; end if;
  if new.harga_jual <> v.harga_jual then
    raise exception 'Peran Anda tidak boleh mengubah harga barang.' using errcode = '42501';
  end if;
  v_default := case v.diskon_tipe
    when 'persen' then round(v.harga_jual * least(v.diskon_nilai, 100) / 100)
    when 'rupiah' then least(round(v.diskon_nilai), v.harga_jual) else 0 end * new.qty;
  if new.diskon_item > v_default then
    raise exception 'Peran Anda tidak boleh memberi diskon.' using errcode = '42501';
  end if;
  return new;
end $$;
revoke execute on function public._guard_ubah_harga_item() from public, anon, authenticated;
drop trigger if exists transaction_items_guard_harga on public.transaction_items;
create trigger transaction_items_guard_harga before insert on public.transaction_items
  for each row execute function public._guard_ubah_harga_item();

create or replace function public._guard_ubah_harga_trx() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(new.diskon_transaksi, 0) > 0 and not public.has_aksi('kasir.ubah_harga') then
    raise exception 'Peran Anda tidak boleh memberi diskon.' using errcode = '42501';
  end if;
  return new;
end $$;
revoke execute on function public._guard_ubah_harga_trx() from public, anon, authenticated;
drop trigger if exists transactions_guard_harga on public.transactions;
create trigger transactions_guard_harga before insert on public.transactions
  for each row execute function public._guard_ubah_harga_trx();
