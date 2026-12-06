-- Ubah nama/role/status user tanpa service role key (USR-01..03).
-- Aturan: Admin tidak bisa mengubah Owner atau menjadikan orang Owner; tidak bisa menonaktifkan / menurunkan diri sendiri;
-- harus tetap ada minimal satu Owner aktif.
create or replace function public.update_user(p_id uuid, p_nama text, p_role text, p_aktif boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me text; v_target public.profiles;
begin
  perform public._require_manager();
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
     set nama = coalesce(nullif(btrim(p_nama), ''), nama), role = p_role, aktif = p_aktif
   where id = p_id;
end $$;
revoke execute on function public.update_user(uuid, text, text, boolean) from public, anon;
grant execute on function public.update_user(uuid, text, text, boolean) to authenticated;
