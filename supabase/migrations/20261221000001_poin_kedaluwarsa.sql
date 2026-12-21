-- Masa berlaku poin pelanggan.
--   * store_settings.poin_masa_berlaku: jumlah bulan (0 = poin tidak pernah hangus).
--   * Poin pelanggan hangus seluruhnya bila tidak ada poin baru selama N bulan
--     sejak terakhir mendapat poin (dapat dari transaksi atau koreksi tambah).
--   * poin_kedaluwarsa(): daftar saldo poin + tanggal hangus, dipakai laporan dan
--     tombol kirim pengingat WhatsApp.
--   * hanguskan_poin(): menolkan saldo yang lewat masa berlaku dan mencatatnya di
--     buku poin (tipe 'hangus'). Dijalankan oleh keepalive (Vercel Cron harian)
--     dan saat laporan poin kedaluwarsa dibuka.
-- Aman dijalankan ulang.


alter table public.store_settings
  add column if not exists poin_masa_berlaku int not null default 0;
alter table public.store_settings drop constraint if exists store_settings_poin_masa_berlaku_check;
alter table public.store_settings
  add constraint store_settings_poin_masa_berlaku_check check (poin_masa_berlaku between 0 and 120);

-- Tambah tipe 'hangus' di buku poin
do $$
declare c text;
begin
  for c in
    select con.conname from pg_constraint con
    where con.conrelid = 'public.point_ledger'::regclass and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%tipe%'
  loop
    execute format('alter table public.point_ledger drop constraint %I', c);
  end loop;
end $$;
alter table public.point_ledger
  add constraint point_ledger_tipe_check check (tipe in ('dapat','tukar','batal','koreksi','hangus'));

-- Saldo poin dan tanggal hangusnya. p_customer null = semua pelanggan bersaldo.
create or replace function public.poin_kedaluwarsa(p_customer uuid default null)
returns table (customer_id uuid, nama text, whatsapp text, poin int, terakhir timestamptz, kedaluwarsa timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare v_bulan int;
begin
  if auth.uid() is null then raise exception 'Harus login'; end if;
  select coalesce(s.poin_masa_berlaku, 0) into v_bulan from public.store_settings s where s.id = 1;
  return query
  select c.id, c.nama, c.whatsapp, c.poin, x.terakhir,
         case when coalesce(v_bulan, 0) > 0 then x.terakhir + make_interval(months => v_bulan) end
  from public.customers c
  cross join lateral (
    select coalesce(
      (select max(l.created_at) from public.point_ledger l
        where l.customer_id = c.id and l.poin > 0 and l.tipe in ('dapat', 'koreksi')),
      c.created_at) as terakhir
  ) x
  where c.poin > 0 and (p_customer is null or c.id = p_customer)
  order by 6 nulls last, c.nama;
end $$;

-- Nolkan saldo yang lewat masa berlaku. Mengembalikan jumlah pelanggan yang poinnya hangus.
create or replace function public.hanguskan_poin() returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_bulan int;
  r record;
  n int := 0;
begin
  select coalesce(s.poin_masa_berlaku, 0) into v_bulan from public.store_settings s where s.id = 1;
  if coalesce(v_bulan, 0) <= 0 then return 0; end if;
  for r in
    select c.id, c.poin from public.customers c
    where c.poin > 0
      and coalesce(
            (select max(l.created_at) from public.point_ledger l
              where l.customer_id = c.id and l.poin > 0 and l.tipe in ('dapat', 'koreksi')),
            c.created_at) + make_interval(months => v_bulan) < now()
    for update of c
  loop
    update public.customers set poin = 0 where id = r.id;
    insert into public.point_ledger (customer_id, tipe, poin, keterangan)
    values (r.id, 'hangus', -r.poin, 'Poin hangus: ' || v_bulan || ' bulan tanpa poin baru');
    n := n + 1;
  end loop;
  return n;
end $$;

-- keepalive (dipanggil Vercel Cron tiap hari) sekalian menghanguskan poin yang lewat masa berlaku
create or replace function public.keepalive(p_sumber text default 'manual')
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  h public.app_heartbeat;
  v_hangus int := 0;
begin
  update public.app_heartbeat
     set last_ping = now(),
         sumber = left(coalesce(nullif(trim(p_sumber), ''), 'manual'), 40),
         jumlah = jumlah + 1
   where id = 1 and (last_ping is null or last_ping < now() - interval '60 seconds')
  returning * into h;
  if h.id is null then
    select * into h from public.app_heartbeat where id = 1;
  else
    v_hangus := public.hanguskan_poin();
  end if;
  return jsonb_build_object('ok', true, 'last_ping', h.last_ping, 'sumber', h.sumber, 'jumlah', h.jumlah, 'poin_hangus', v_hangus);
end;
$$;

revoke all on function public.keepalive(text) from public;
grant execute on function public.keepalive(text) to anon, authenticated;
revoke execute on function public.poin_kedaluwarsa(uuid) from public, anon;
grant execute on function public.poin_kedaluwarsa(uuid) to authenticated;
revoke execute on function public.hanguskan_poin() from public, anon;
grant execute on function public.hanguskan_poin() to authenticated;


