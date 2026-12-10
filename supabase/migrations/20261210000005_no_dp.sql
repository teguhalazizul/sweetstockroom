-- Toko tidak lagi menerima DP / pembayaran sebagian: setiap transaksi wajib lunas.
-- Menu Pelunasan di kasir dihapus. Pesanan kacamata bisa ditandai Selesai tanpa syarat lunas
-- (transaksi DP lama tetap tersimpan apa adanya).

do $$
declare
  v_old text := pg_get_functiondef('public.create_transaction(jsonb)'::regprocedure);
  v_new text;
begin
  v_new := regexp_replace(
    v_old,
    'if v_paid < v_total and v_customer is null then\s+raise exception ''Pembayaran sebagian \(DP\) wajib memilih pelanggan'';',
    'if v_paid < v_total then
    raise exception ''Pembayaran belum lunas. Kurang %'', v_total - v_paid;'
  );
  if v_new = v_old then
    raise exception 'create_transaction: pemeriksaan DP tidak ditemukan, migrasi dibatalkan';
  end if;
  execute v_new;
end $$;

create or replace function public.set_order_status(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_trx_status text;
begin
  perform public._require_staff();
  if p_status not in ('diproses','siap','selesai','batal') then raise exception 'Status tidak dikenal'; end if;
  select t.status into v_trx_status
    from public.orders o join public.transactions t on t.id = o.transaction_id where o.id = p_id;
  if not found then raise exception 'Pesanan tidak ditemukan'; end if;
  if v_trx_status = 'batal' then raise exception 'Transaksi pesanan ini sudah dibatalkan'; end if;
  if p_status = 'batal' and public.auth_role() = 'kasir' then
    raise exception 'Pembatalan pesanan dilakukan Admin lewat pembatalan transaksi';
  end if;
  update public.orders set status = p_status where id = p_id;
end $$;
