-- Keepalive: project Supabase gratis dijeda bila tidak ada aktivitas selama 7 hari.
-- Penjadwal (Vercel Cron / GitHub Actions) memanggil RPC public.keepalive() secara berkala.
-- RPC ini benar-benar menulis ke database, jadi terhitung sebagai aktivitas.

create table public.app_heartbeat (
  id smallint primary key default 1 check (id = 1),
  last_ping timestamptz,
  sumber text,
  jumlah bigint not null default 0
);
insert into public.app_heartbeat (id) values (1);

alter table public.app_heartbeat enable row level security;
create policy heartbeat_select on public.app_heartbeat for select to authenticated
  using ((select public.is_manager()));

-- Bisa dipanggil tanpa login (anon), tapi hanya menyentuh satu baris ini.
-- Dibatasi: ping kedua dalam 60 detik tidak menulis apa pun.
create or replace function public.keepalive(p_sumber text default 'manual')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  h public.app_heartbeat;
begin
  update public.app_heartbeat
     set last_ping = now(),
         sumber = left(coalesce(nullif(trim(p_sumber), ''), 'manual'), 40),
         jumlah = jumlah + 1
   where id = 1 and (last_ping is null or last_ping < now() - interval '60 seconds')
  returning * into h;
  if h.id is null then
    select * into h from public.app_heartbeat where id = 1;
  end if;
  return jsonb_build_object('ok', true, 'last_ping', h.last_ping, 'sumber', h.sumber, 'jumlah', h.jumlah);
end;
$$;

revoke all on function public.keepalive(text) from public;
grant execute on function public.keepalive(text) to anon, authenticated;
