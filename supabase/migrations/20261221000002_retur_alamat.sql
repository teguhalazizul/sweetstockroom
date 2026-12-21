-- =====================================================================
-- Retur barang dan alamat pelanggan.
--   * customers.alamat: alamat pelanggan (opsional), tampil di invoice.
--   * returns / return_items: retur sebagian atau seluruh barang dari transaksi selesai.
--     - Barang kondisi "stok" kembali ke stok (toko utama atau cabang asal penjualan).
--     - Barang "rusak" tidak masuk stok; HPP-nya tetap dihitung sebagai kerugian.
--     - Uang kembali dicatat sebagai pembayaran jenis 'refund' (nilai negatif),
--       jadi laporan metode pembayaran dan kas shift ikut berkurang.
--     - Poin yang didapat dari transaksi ditarik sebanding nilai barang yang diretur.
--   * create_return(p jsonb): tanpa PIN wajib Owner/Admin; dengan PIN Owner untuk kasir.
--   * Laporan ringkasan, harian, dan per barang dikurangi nilai retur transaksinya.
--   * cancel_transaction menolak transaksi yang sudah punya retur (mencegah stok kembali dua kali).
-- =====================================================================

alter table public.customers add column if not exists alamat text;

-- Gerakan stok jenis 'retur'
do $$
declare c text;
begin
  for c in
    select con.conname from pg_constraint con
    where con.conrelid = 'public.stock_movements'::regclass and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%tipe%'
  loop
    execute format('alter table public.stock_movements drop constraint %I', c);
  end loop;
  for c in
    select con.conname from pg_constraint con
    where con.conrelid = 'public.point_ledger'::regclass and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%tipe%'
  loop
    execute format('alter table public.point_ledger drop constraint %I', c);
  end loop;
end $$;
alter table public.stock_movements
  add constraint stock_movements_tipe_check check (tipe in ('in','sale','adjust','cancel','import','retur'));
alter table public.point_ledger
  add constraint point_ledger_tipe_check check (tipe in ('dapat','tukar','batal','koreksi','hangus','retur'));

create table if not exists public.returns (
  id uuid primary key default gen_random_uuid(),
  no_retur text not null unique,
  transaction_id uuid not null references public.transactions(id) on delete cascade,
  alasan text not null,
  refund_metode text not null,
  nilai_barang numeric(14,0) not null default 0,
  pajak numeric(14,0) not null default 0,
  refund numeric(14,0) not null default 0,
  poin_ditarik int not null default 0,
  dibuat_oleh uuid references public.profiles(id) default auth.uid(),
  disetujui_oleh uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
create index if not exists returns_transaction_idx on public.returns (transaction_id);
create index if not exists returns_created_idx on public.returns (created_at);

create table if not exists public.return_items (
  id uuid primary key default gen_random_uuid(),
  return_id uuid not null references public.returns(id) on delete cascade,
  transaction_item_id uuid not null references public.transaction_items(id) on delete cascade,
  variant_id uuid references public.product_variants(id),
  qty int not null check (qty > 0),
  kondisi text not null check (kondisi in ('stok','rusak')),
  nilai numeric(14,0) not null,
  harga_beli numeric(14,0) not null default 0
);
create index if not exists return_items_return_idx on public.return_items (return_id);
create index if not exists return_items_item_idx on public.return_items (transaction_item_id);

-- Dibaca semua staf (detail nota), ditulis hanya lewat create_return
alter table public.returns enable row level security;
alter table public.return_items enable row level security;
drop policy if exists returns_select on public.returns;
create policy returns_select on public.returns for select to authenticated using ((select public.is_staff()));
drop policy if exists return_items_select on public.return_items;
create policy return_items_select on public.return_items for select to authenticated using ((select public.is_staff()));

create or replace function public.create_return(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_trx public.transactions;
  v_ret uuid := gen_random_uuid();
  v_pin text := nullif(btrim(coalesce(p->>'pin', '')), '');
  v_alasan text := btrim(coalesce(p->>'alasan', ''));
  v_metode text := coalesce(nullif(btrim(p->>'refund_metode'), ''), 'tunai');
  v_approver uuid;
  it jsonb;
  v_item public.transaction_items;
  v_qty int;
  v_sudah int;
  v_kondisi text;
  v_nilai numeric;
  v_hb numeric;
  v_after int;
  v_total_items numeric;
  v_barang numeric := 0;
  v_pajak numeric := 0;
  v_refund numeric;
  v_poin int := 0;
  v_no text;
  v_n int;
  v_method_id uuid;
  v_method_nama text;
  v_method_tipe text;
  v_shift uuid;
begin
  if v_pin is null then
    perform public._require_manager();
    v_approver := auth.uid();
  else
    perform public._require_staff();
    v_approver := public._check_pin(v_pin);
    if v_approver is null then raise exception 'PIN Owner salah' using errcode = '42501'; end if;
  end if;
  if v_alasan = '' then raise exception 'Alasan retur wajib diisi'; end if;
  if jsonb_typeof(p->'items') is distinct from 'array' or jsonb_array_length(p->'items') = 0 then
    raise exception 'Pilih minimal 1 barang yang diretur';
  end if;

  select * into v_trx from public.transactions where id = (p->>'transaction_id')::uuid for update;
  if not found then raise exception 'Transaksi tidak ditemukan'; end if;
  if v_trx.status <> 'selesai' then raise exception 'Hanya transaksi selesai yang bisa diretur'; end if;

  select count(*) into v_n from public.returns where transaction_id = v_trx.id;
  v_no := 'RT-' || substr(v_trx.no_nota, 4) || '-' || (v_n + 1);
  select coalesce(sum(total), 0) into v_total_items from public.transaction_items where transaction_id = v_trx.id;

  insert into public.returns (id, no_retur, transaction_id, alasan, refund_metode, disetujui_oleh)
  values (v_ret, v_no, v_trx.id, v_alasan, v_metode, v_approver);

  for it in select * from jsonb_array_elements(p->'items') loop
    v_qty := coalesce((it->>'qty')::int, 0);
    if v_qty <= 0 then continue; end if;
    v_kondisi := case when it->>'kondisi' = 'rusak' then 'rusak' else 'stok' end;
    select * into v_item from public.transaction_items
     where id = (it->>'transaction_item_id')::uuid and transaction_id = v_trx.id for update;
    if not found then raise exception 'Barang tidak ada di transaksi ini'; end if;
    select coalesce(sum(ri.qty), 0) into v_sudah from public.return_items ri where ri.transaction_item_id = v_item.id;
    if v_qty > v_item.qty - v_sudah then
      raise exception '% hanya bisa diretur % unit lagi', v_item.nama_produk, v_item.qty - v_sudah;
    end if;
    v_nilai := round(v_item.total * v_qty / v_item.qty);
    select coalesce(max(c.harga_beli), 0) into v_hb from public.transaction_item_costs c where c.item_id = v_item.id;
    insert into public.return_items (return_id, transaction_item_id, variant_id, qty, kondisi, nilai, harga_beli)
    values (v_ret, v_item.id, v_item.variant_id, v_qty, v_kondisi, v_nilai, v_hb);
    v_barang := v_barang + v_nilai;

    -- Barang baik kembali ke stok, hanya bila penjualannya memang mengurangi stok (lacak stok)
    if v_kondisi = 'stok' and v_item.variant_id is not null and exists (
      select 1 from public.stock_movements m where m.ref_id = v_trx.id and m.tipe = 'sale' and m.variant_id = v_item.variant_id
    ) then
      update public.product_variants set stok = stok + v_qty where id = v_item.variant_id returning stok into v_after;
      insert into public.stock_movements (variant_id, tipe, qty, stok_sebelum, stok_sesudah, ref_id, alasan)
      values (v_item.variant_id, 'retur', v_qty, v_after - v_qty, v_after, v_trx.id, v_no || ' (' || v_trx.no_nota || '): ' || v_alasan);
    end if;
  end loop;

  if v_barang <= 0 then raise exception 'Pilih minimal 1 barang yang diretur'; end if;
  if v_total_items > 0 then v_pajak := round(coalesce(v_trx.pajak, 0) * v_barang / v_total_items); end if;
  v_refund := v_barang + v_pajak;

  -- Tarik poin yang didapat dari transaksi ini, sebanding nilai barang yang diretur
  if v_trx.customer_id is not null and coalesce(v_trx.poin_didapat, 0) > 0 and v_total_items > 0 then
    v_poin := least(v_trx.poin_didapat, floor(v_trx.poin_didapat * v_barang / v_total_items)::int);
    if v_poin > 0 then
      update public.customers set poin = greatest(poin - v_poin, 0) where id = v_trx.customer_id;
      insert into public.point_ledger (customer_id, transaction_id, tipe, poin, keterangan, created_by)
      values (v_trx.customer_id, v_trx.id, 'retur', -v_poin, v_no || ' (' || v_trx.no_nota || ')', auth.uid());
    end if;
  end if;

  update public.returns set nilai_barang = v_barang, pajak = v_pajak, refund = v_refund, poin_ditarik = v_poin where id = v_ret;

  -- Uang kembali: pembayaran jenis refund bernilai negatif
  select pm.id, pm.nama, pm.tipe into v_method_id, v_method_nama, v_method_tipe
    from public.payment_methods pm where lower(pm.nama) = lower(v_metode) or (v_metode = 'tunai' and pm.tipe = 'tunai')
   order by (lower(pm.nama) = lower(v_metode)) desc limit 1;
  select s.id into v_shift from public.shifts s where s.kasir_id = auth.uid() and s.ditutup is null order by s.dibuka desc limit 1;
  insert into public.payments (transaction_id, method_id, metode, tipe_metode, jumlah, jenis, referensi, kasir_id, shift_id)
  values (v_trx.id, v_method_id, coalesce(v_method_nama, initcap(v_metode)), coalesce(v_method_tipe, 'tunai'), -v_refund, 'refund', v_no, auth.uid(), v_shift);

  return jsonb_build_object('id', v_ret, 'no_retur', v_no, 'nilai_barang', v_barang, 'pajak', v_pajak, 'refund', v_refund, 'poin_ditarik', v_poin);
end $$;

-- ===== Laporan dikurangi retur =====
create or replace function public.report_summary(p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb; v_ret numeric; v_ret_qty numeric; v_ret_hpp numeric;
begin
  perform public._require_manager();
  select jsonb_build_object(
    'transaksi', count(*),
    'penjualan_kotor', coalesce(sum(t.subtotal + t.diskon_item), 0),
    'diskon', coalesce(sum(t.diskon_item + t.diskon_transaksi + t.diskon_voucher + t.diskon_poin), 0),
    'penjualan_bersih', coalesce(sum(t.total - t.pajak - t.biaya), 0),
    'pajak', coalesce(sum(t.pajak), 0),
    'biaya', coalesce(sum(t.biaya), 0),
    'item', coalesce((select sum(i.qty) from public.transaction_items i join public.transactions x on x.id = i.transaction_id
                 where x.status = 'selesai' and x.created_at >= p_from and x.created_at < p_to), 0),
    'hpp', coalesce((select sum(c.harga_beli * i.qty) from public.transaction_items i
                 join public.transaction_item_costs c on c.item_id = i.id
                 join public.transactions x on x.id = i.transaction_id
                 where x.status = 'selesai' and x.created_at >= p_from and x.created_at < p_to), 0),
    'piutang', 0,
    'harga_beli_kosong', (select count(*) from public.product_variants v join public.products p on p.id = v.product_id
                 left join public.variant_costs c on c.variant_id = v.id
                 where v.aktif and p.aktif and p.tipe = 'barang' and coalesce(c.harga_beli, 0) <= 1))
  into r
  from public.transactions t
  where t.status = 'selesai' and t.created_at >= p_from and t.created_at < p_to;

  -- retur dari transaksi di periode ini; HPP barang rusak tetap dihitung (kerugian)
  select coalesce(sum(ri.nilai), 0), coalesce(sum(ri.qty), 0),
         coalesce(sum(case when ri.kondisi = 'stok' then ri.harga_beli * ri.qty else 0 end), 0)
    into v_ret, v_ret_qty, v_ret_hpp
    from public.return_items ri join public.returns rt on rt.id = ri.return_id
    join public.transactions x on x.id = rt.transaction_id
   where x.status = 'selesai' and x.created_at >= p_from and x.created_at < p_to;

  r := r || jsonb_build_object(
    'retur', v_ret,
    'penjualan_bersih', (r->>'penjualan_bersih')::numeric - v_ret,
    'item', (r->>'item')::numeric - v_ret_qty,
    'hpp', (r->>'hpp')::numeric - v_ret_hpp);
  return r || jsonb_build_object('laba_kotor', (r->>'penjualan_bersih')::numeric - (r->>'hpp')::numeric);
end $$;

create or replace function public.report_items(p_from timestamptz, p_to timestamptz)
returns table (variant_id uuid, nama text, label text, kategori text, qty bigint, kotor numeric, bersih numeric, hpp numeric, laba numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._require_manager();
  return query
  select i.variant_id, max(i.nama_produk), max(i.label_varian),
         case when i.variant_id is null then 'Transaksi tambahan' else max(cat.nama) end,
         sum(i.qty - rr.qty)::bigint, sum(i.harga_jual * (i.qty - rr.qty)), sum(i.total - rr.nilai),
         sum(c.harga_beli * i.qty - rr.hpp),
         sum(i.total - rr.nilai) - sum(c.harga_beli * i.qty - rr.hpp)
  from public.transaction_items i
  join public.transactions t on t.id = i.transaction_id
  join public.transaction_item_costs c on c.item_id = i.id
  cross join lateral (
    select coalesce(sum(ri.qty), 0)::int as qty, coalesce(sum(ri.nilai), 0) as nilai,
           coalesce(sum(case when ri.kondisi = 'stok' then ri.harga_beli * ri.qty else 0 end), 0) as hpp
      from public.return_items ri where ri.transaction_item_id = i.id
  ) rr
  left join public.product_variants v on v.id = i.variant_id
  left join public.products p on p.id = v.product_id
  left join public.categories cat on cat.id = p.category_id
  where t.status = 'selesai' and t.created_at >= p_from and t.created_at < p_to
  group by i.variant_id, case when i.variant_id is null then lower(i.nama_produk) end
  having sum(i.qty - rr.qty) > 0 or sum(i.total - rr.nilai) <> 0
  order by sum(i.total - rr.nilai) desc;
end $$;

create or replace function public.report_daily(p_from timestamptz, p_to timestamptz)
returns table (tanggal date, transaksi bigint, kotor numeric, diskon numeric, bersih numeric, hpp numeric, laba numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._require_manager();
  return query
  with t as (
    select (x.created_at at time zone 'Asia/Jakarta')::date d, x.*
    from public.transactions x where x.status = 'selesai' and x.created_at >= p_from and x.created_at < p_to),
  h as (
    select t.d, sum(c.harga_beli * i.qty) hpp from t
      join public.transaction_items i on i.transaction_id = t.id
      join public.transaction_item_costs c on c.item_id = i.id group by t.d),
  rt as (
    select t.d, sum(ri.nilai) nilai, sum(case when ri.kondisi = 'stok' then ri.harga_beli * ri.qty else 0 end) hpp
      from t join public.returns r on r.transaction_id = t.id
      join public.return_items ri on ri.return_id = r.id group by t.d),
  rp as (
    select t.d, sum(r.pajak) pajak from t join public.returns r on r.transaction_id = t.id group by t.d)
  select t.d, count(*), sum(t.subtotal + t.diskon_item), sum(t.diskon_item + t.diskon_transaksi + t.diskon_voucher),
         sum(t.total) - coalesce(max(rt.nilai), 0) - coalesce(max(rp.pajak), 0),
         coalesce(max(h.hpp), 0) - coalesce(max(rt.hpp), 0),
         sum(t.total) - coalesce(max(rt.nilai), 0) - coalesce(max(rp.pajak), 0) - (coalesce(max(h.hpp), 0) - coalesce(max(rt.hpp), 0))
  from t left join h on h.d = t.d left join rt on rt.d = t.d left join rp on rp.d = t.d
  group by t.d order by t.d;
end $$;

-- Batal transaksi ditolak bila sudah ada retur (salinan dari 20261215000002 + pengecekan retur)
create or replace function public.cancel_transaction(p_id uuid, p_alasan text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_trx public.transactions;
  m record;
  v_after int;
  v_delta int;
begin
  perform public._require_manager();
  if coalesce(btrim(p_alasan), '') = '' then raise exception 'Alasan pembatalan wajib diisi'; end if;
  select * into v_trx from public.transactions where id = p_id for update;
  if not found then raise exception 'Transaksi tidak ditemukan'; end if;
  if v_trx.status = 'batal' then raise exception 'Transaksi sudah dibatalkan'; end if;
  if exists (select 1 from public.returns r where r.transaction_id = p_id) then
    raise exception 'Transaksi ini sudah punya retur, jadi tidak bisa dibatalkan. Retur sisa barangnya bila perlu.';
  end if;

  for m in select variant_id, sum(-qty)::int as qty from public.stock_movements
            where ref_id = p_id and tipe = 'sale' group by variant_id order by variant_id loop
    update public.product_variants set stok = stok + m.qty where id = m.variant_id returning stok into v_after;
    insert into public.stock_movements (variant_id, tipe, qty, stok_sebelum, stok_sesudah, ref_id, alasan)
    values (m.variant_id, 'cancel', m.qty, v_after - m.qty, v_after, p_id, 'Batal ' || v_trx.no_nota || ': ' || p_alasan);
  end loop;

  if v_trx.voucher_id is not null then
    update public.vouchers set terpakai = greatest(terpakai - 1, 0) where id = v_trx.voucher_id;
  end if;

  if v_trx.customer_id is not null and (v_trx.poin_dipakai > 0 or v_trx.poin_didapat > 0) then
    v_delta := v_trx.poin_dipakai - v_trx.poin_didapat;
    update public.customers set poin = greatest(poin + v_delta, 0) where id = v_trx.customer_id;
    insert into public.point_ledger (customer_id, transaction_id, tipe, poin, keterangan, created_by)
    values (v_trx.customer_id, p_id, 'batal', v_delta, 'Batal ' || v_trx.no_nota, auth.uid());
  end if;

  update public.orders set status = 'batal' where transaction_id = p_id;
  update public.transactions
     set status = 'batal', alasan_batal = p_alasan, dibatalkan_oleh = auth.uid(), dibatalkan_at = now()
   where id = p_id;
end $$;

-- Gerakan stok retur di cabang ikut mengubah stok cabang (salinan dari 20261215000006 + tipe 'retur')
create or replace function public._branch_stock_movement() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_branch uuid; v_nama text; v_left int; v_di_cabang int;
begin
  if new.ref_id is not null and new.tipe in ('sale', 'cancel', 'retur') then
    select branch_id into v_branch from public.transactions where id = new.ref_id;
  end if;

  if v_branch is not null then
    insert into public.branch_stock (branch_id, variant_id, qty) values (v_branch, new.variant_id, 0)
    on conflict (branch_id, variant_id) do nothing;
    select qty + new.qty into v_left from public.branch_stock
     where branch_id = v_branch and variant_id = new.variant_id for update;
    if v_left < 0 then
      select b.nama into v_nama from public.branches b where b.id = v_branch;
      raise exception 'Stok di % tidak cukup (tersisa % pcs)', v_nama, v_left - new.qty using errcode = 'P0002';
    end if;
    update public.branch_stock set qty = v_left where branch_id = v_branch and variant_id = new.variant_id;
    return new;
  end if;

  if new.qty < 0 then
    select coalesce(sum(qty), 0) into v_di_cabang from public.branch_stock where variant_id = new.variant_id;
    if v_di_cabang > 0 and new.stok_sesudah < v_di_cabang then
      raise exception 'Stok Toko Utama tidak cukup: % pcs barang ini sedang berada di cabang', v_di_cabang using errcode = 'P0002';
    end if;
  end if;
  return new;
end $$;

-- Struk/invoice: alamat pelanggan (salinan dari 20261218000001 + 'alamat')
create or replace function public.get_receipt(p_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'transaksi', jsonb_build_object('no_nota', t.no_nota, 'created_at', t.created_at, 'subtotal', t.subtotal,
       'diskon_item', t.diskon_item, 'diskon_transaksi', t.diskon_transaksi, 'diskon_voucher', t.diskon_voucher,
       'diskon_poin', t.diskon_poin, 'poin_dipakai', t.poin_dipakai, 'poin_didapat', t.poin_didapat,
       'pajak', t.pajak, 'biaya', t.biaya, 'pembulatan', t.pembulatan,
       'total', t.total, 'dibayar', t.dibayar, 'sisa', t.sisa, 'status_bayar', t.status_bayar, 'status', t.status,
       'catatan', t.catatan),
    'kasir', (select nama from public.profiles where id = t.kasir_id),
    'penjual', (select nama from public.profiles where id = coalesce(t.penjual_id, t.kasir_id)),
    'pelanggan', coalesce(
        (select jsonb_build_object('nama', c.nama, 'whatsapp', c.whatsapp, 'poin', c.poin, 'alamat', c.alamat) from public.customers c where c.id = t.customer_id),
        case when t.nama_pelanggan is not null then jsonb_build_object('nama', t.nama_pelanggan, 'whatsapp', null) end),
    'voucher', (select kode from public.vouchers where id = t.voucher_id),
    'charges', (select coalesce(jsonb_agg(jsonb_build_object('jenis', x.jenis, 'nama', x.nama, 'persen', x.persen, 'nominal', x.nominal)
        order by case x.jenis when 'biaya' then 1 when 'ongkir' then 2 else 3 end, x.nama), '[]')
        from public.transaction_charges x where x.transaction_id = t.id),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('nama', i.nama_produk, 'label', i.label_varian, 'qty', i.qty,
        'harga', i.harga_jual, 'diskon', i.diskon_item, 'total', i.total + i.diskon_alokasi, 'catatan', i.catatan) order by i.id), '[]')
        from public.transaction_items i where i.transaction_id = t.id),
    'payments', (select coalesce(jsonb_agg(jsonb_build_object('metode', py.metode, 'jumlah', py.jumlah, 'diterima', py.diterima,
        'kembalian', py.kembalian, 'jenis', py.jenis, 'referensi', py.referensi, 'created_at', py.created_at) order by py.created_at), '[]')
        from public.payments py where py.transaction_id = t.id),
    'pesanan', null,
    'toko', (select jsonb_build_object('nama', s.nama_toko, 'alamat', s.alamat, 'whatsapp', s.whatsapp,
        'instagram', s.instagram, 'logo_url', s.logo_url, 'footer', s.footer_struk, 'ukuran_kertas', s.ukuran_kertas)
        from public.store_settings s where s.id = 1))
  from public.transactions t where t.struk_token = p_token
$$;

revoke execute on function public.create_return(jsonb) from public, anon;
grant execute on function public.create_return(jsonb) to authenticated;
