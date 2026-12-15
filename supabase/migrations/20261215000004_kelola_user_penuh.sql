-- Hanya Owner atau Admin tanpa peran khusus (akses penuh) yang boleh mengelola user dan peran.
create or replace function public.is_full_manager() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.aktif and (p.role = 'owner' or (p.role = 'admin' and p.access_role_id is null))
                     from public.profiles p where p.id = auth.uid()), false)
$$;
revoke execute on function public.is_full_manager() from public, anon;
grant execute on function public.is_full_manager() to authenticated;

drop policy if exists access_roles_write on public.access_roles;
create policy access_roles_insert on public.access_roles for insert to authenticated with check ((select public.is_full_manager()));
create policy access_roles_update on public.access_roles for update to authenticated using ((select public.is_full_manager())) with check ((select public.is_full_manager()));
create policy access_roles_delete on public.access_roles for delete to authenticated using ((select public.is_full_manager()));

create or replace function public.set_user_access_role(p_id uuid, p_role_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_target public.profiles; v_role public.access_roles;
begin
  if not public.is_full_manager() then
    raise exception 'Hanya Owner atau Admin dengan akses penuh yang boleh mengatur peran user.' using errcode = '42501';
  end if;
  select * into v_target from public.profiles where id = p_id for update;
  if not found then raise exception 'User tidak ditemukan'; end if;
  if v_target.role = 'owner' then raise exception 'Owner selalu punya semua akses, tidak perlu peran'; end if;
  if p_id = auth.uid() then raise exception 'Tidak bisa mengganti peran akun sendiri'; end if;
  if public.auth_role() = 'admin' and v_target.role = 'admin' and v_target.access_role_id is null and p_role_id is not null then
    raise exception 'Admin tidak bisa membatasi Admin lain yang berakses penuh. Minta Owner.' using errcode = '42501';
  end if;
  if p_role_id is null then
    update public.profiles set access_role_id = null where id = p_id;
    return;
  end if;
  select * into v_role from public.access_roles where id = p_role_id;
  if not found then raise exception 'Peran tidak ditemukan'; end if;
  update public.profiles set access_role_id = v_role.id, role = v_role.dasar where id = p_id;
end $$;

create or replace function public.update_user(p_id uuid, p_nama text, p_role text, p_aktif boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me text; v_target public.profiles;
begin
  perform public._require_manager();
  if not public.is_full_manager() then
    raise exception 'Hanya Owner atau Admin dengan akses penuh yang boleh mengubah user.' using errcode = '42501';
  end if;
  v_me := public.auth_role();
  select * into v_target from public.profiles where id = p_id for update;
  if not found then raise exception 'User tidak ditemukan'; end if;
  if p_role not in ('owner','admin','kasir') then raise exception 'Role tidak dikenal'; end if;
  if v_me = 'admin' and (v_target.role = 'owner' or p_role = 'owner') then
    raise exception 'Admin tidak bisa mengubah akun Owner' using errcode = '42501';
  end if;
  if p_id = auth.uid() and (not p_aktif or p_role <> v_target.role) then
    raise exception 'Tidak bisa menonaktifkan atau mengganti role akun sendiri';
  end if;
  if v_target.role = 'owner' and (p_role <> 'owner' or not p_aktif)
     and not exists (select 1 from public.profiles where role = 'owner' and aktif and id <> p_id) then
    raise exception 'Harus ada minimal satu Owner aktif';
  end if;
  update public.profiles
     set nama = coalesce(nullif(btrim(p_nama), ''), nama), role = p_role, aktif = p_aktif,
         -- peran khusus hanya berlaku untuk role dasarnya; ganti role = lepas peran
         access_role_id = case when p_role = v_target.role then access_role_id end
   where id = p_id;
end $$;
