-- =====================================================================
-- Riwayat pergantian penjual di layar kasir.
--   * Setiap kali penjual di sebuah akun kasir diganti (lewat set_penjual),
--     dicatat: akun yang login, penjual sebelumnya, penjual baru, dan waktunya.
--   * Hanya Owner/manajer yang boleh membaca; tidak ada yang boleh menulis
--     langsung, baris hanya dibuat oleh set_penjual (security definer).
-- =====================================================================

create table if not exists public.penjual_log (
  id bigint generated always as identity primary key,
  akun_id uuid not null references public.profiles(id) on delete cascade,
  dari_id uuid references public.profiles(id) on delete set null,
  ke_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists penjual_log_created_idx on public.penjual_log (created_at desc);

alter table public.penjual_log enable row level security;
drop policy if exists penjual_log_select on public.penjual_log;
create policy penjual_log_select on public.penjual_log for select to authenticated using ((select public.is_manager()));

-- set_penjual sama seperti di 20261216000001, ditambah pencatatan riwayat
create or replace function public.set_penjual(p_id uuid, p_pin text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare v_hash text; v_lama uuid;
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
  select p.penjual_id into v_lama from public.profiles p where p.id = auth.uid();
  update public.profiles set penjual_id = p_id where id = auth.uid();
  if v_lama is distinct from p_id then
    insert into public.penjual_log (akun_id, dari_id, ke_id) values (auth.uid(), v_lama, p_id);
  end if;
end $$;

revoke execute on function public.set_penjual(uuid, text) from public, anon;
grant execute on function public.set_penjual(uuid, text) to authenticated;
