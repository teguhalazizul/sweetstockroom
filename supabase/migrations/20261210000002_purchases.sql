-- Pembelian barang ke supplier + hutang (pembayaran bertahap ke supplier).
-- Stok & harga beli berubah lewat RPC agar tercatat di stock_movements (lihat stock_guard).

create table public.purchases (
  id uuid primary key default gen_random_uuid(),
  no_pembelian text not null unique,
  supplier_id uuid not null references public.suppliers(id),
  tanggal date not null default ((now() at time zone 'Asia/Jakarta')::date),
  no_faktur text,                      -- nomor faktur/nota dari supplier
  subtotal numeric(14,0) not null default 0,
  diskon numeric(14,0) not null default 0 check (diskon >= 0),
  total numeric(14,0) not null default 0 check (total >= 0),
  dibayar numeric(14,0) not null default 0 check (dibayar >= 0),
  sisa numeric(14,0) not null default 0 check (sisa >= 0),
  status_bayar text not null check (status_bayar in ('lunas','belum_lunas')),
  jatuh_tempo date,
  catatan text,
  status text not null default 'selesai' check (status in ('selesai','batal')),
  alasan_batal text,
  user_id uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  dibatalkan_at timestamptz
);
create index on public.purchases (tanggal);
create index on public.purchases (supplier_id);
create index on public.purchases (status_bayar) where status = 'selesai';

create table public.purchase_items (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references public.purchases(id) on delete cascade,
  variant_id uuid not null references public.product_variants(id),
  nama_produk text not null,
  label_varian text,
  sku text,
  qty int not null check (qty > 0),
  harga_beli numeric(14,0) not null check (harga_beli >= 0),
  total numeric(14,0) not null
);
create index on public.purchase_items (purchase_id);
create index on public.purchase_items (variant_id);

create table public.purchase_payments (
  id uuid primary key default gen_random_uuid(),
  purchase_id uuid not null references public.purchases(id) on delete cascade,
  tanggal date not null default ((now() at time zone 'Asia/Jakarta')::date),
  jumlah numeric(14,0) not null check (jumlah > 0),
  metode text not null default 'Tunai',
  catatan text,
  user_id uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.purchase_payments (purchase_id);
create index on public.purchase_payments (tanggal);

-- RLS: hanya Owner/Admin, dan baca saja (tulis lewat RPC)
do $$ declare t text; begin
  foreach t in array array['purchases','purchase_items','purchase_payments'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select public.is_manager()))', t||'_select', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;

-- Label varian, sama seperti di create_transaction (warna / ukuran / SPH / CYL)
create or replace function public._variant_label(v public.product_variants) returns text
language sql immutable set search_path = '' as $$
  select nullif(concat_ws(' / ', v.warna, v.ukuran,
    case when v.sph is not null then 'SPH ' || to_char(v.sph, 'FMS90.00') end,
    case when v.cyl is not null and v.cyl <> 0 then 'CYL ' || to_char(v.cyl, 'FMS90.00') end), '')
$$;

/*
 p = {
   supplier_id, tanggal (yyyy-mm-dd, opsional), no_faktur, diskon, catatan, jatuh_tempo,
   dibayar, metode,
   items: [{ variant_id, qty, harga_beli }]
 }
*/
create or replace function public.create_purchase(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := gen_random_uuid();
  v_tgl date := coalesce(nullif(p->>'tanggal', '')::date, (now() at time zone 'Asia/Jakarta')::date);
  v_no text; v_n int;
  v_it jsonb; v_var public.product_variants; v_nama text; v_before int; v_after int;
  v_qty int; v_hb numeric; v_sub numeric := 0;
  v_diskon numeric := round(greatest(coalesce((p->>'diskon')::numeric, 0), 0));
  v_bayar numeric := round(greatest(coalesce((p->>'dibayar')::numeric, 0), 0));
  v_total numeric;
begin
  perform public._require_manager();
  if not exists (select 1 from public.suppliers where id = (p->>'supplier_id')::uuid) then
    raise exception 'Pilih supplier terlebih dahulu';
  end if;
  if jsonb_typeof(p->'items') <> 'array' or jsonb_array_length(p->'items') = 0 then
    raise exception 'Tambahkan minimal satu barang';
  end if;

  perform pg_advisory_xact_lock(hashtext('purchase_no'));
  select count(*) + 1 into v_n from public.purchases where tanggal = v_tgl;
  v_no := 'PB-' || to_char(v_tgl, 'YYMMDD') || '-' || lpad(v_n::text, 3, '0');
  while exists (select 1 from public.purchases where no_pembelian = v_no) loop
    v_n := v_n + 1;
    v_no := 'PB-' || to_char(v_tgl, 'YYMMDD') || '-' || lpad(v_n::text, 3, '0');
  end loop;

  insert into public.purchases (id, no_pembelian, supplier_id, tanggal, no_faktur, catatan, jatuh_tempo, status_bayar)
  values (v_id, v_no, (p->>'supplier_id')::uuid, v_tgl, nullif(btrim(p->>'no_faktur'), ''),
          nullif(btrim(p->>'catatan'), ''), nullif(p->>'jatuh_tempo', '')::date, 'belum_lunas');

  for v_it in select * from jsonb_array_elements(p->'items') loop
    v_qty := (v_it->>'qty')::int;
    v_hb := round(coalesce((v_it->>'harga_beli')::numeric, 0));
    if v_qty is null or v_qty <= 0 then raise exception 'Qty harus lebih dari 0'; end if;
    if v_hb < 0 then raise exception 'Harga beli tidak boleh negatif'; end if;

    select * into v_var from public.product_variants where id = (v_it->>'variant_id')::uuid for update;
    if not found then raise exception 'Barang tidak ditemukan'; end if;
    select nama into v_nama from public.products where id = v_var.product_id;

    insert into public.purchase_items (purchase_id, variant_id, nama_produk, label_varian, sku, qty, harga_beli, total)
    values (v_id, v_var.id, v_nama, public._variant_label(v_var), v_var.sku, v_qty, v_hb, v_qty * v_hb);
    v_sub := v_sub + v_qty * v_hb;

    v_before := v_var.stok;
    update public.product_variants set stok = stok + v_qty where id = v_var.id returning stok into v_after;
    insert into public.variant_costs (variant_id, harga_beli) values (v_var.id, v_hb)
      on conflict (variant_id) do update set harga_beli = excluded.harga_beli;
    insert into public.stock_movements (variant_id, tipe, qty, stok_sebelum, stok_sesudah, ref_id, harga_beli, alasan)
    values (v_var.id, 'in', v_qty, v_before, v_after, v_id, v_hb, 'Pembelian ' || v_no);
  end loop;

  if v_diskon > v_sub then raise exception 'Diskon melebihi subtotal'; end if;
  v_total := v_sub - v_diskon;
  v_bayar := least(v_bayar, v_total);
  if v_bayar < v_total and nullif(p->>'jatuh_tempo', '') is null then
    raise exception 'Isi tanggal jatuh tempo untuk pembelian yang belum lunas';
  end if;

  update public.purchases set subtotal = v_sub, diskon = v_diskon, total = v_total, dibayar = v_bayar,
    sisa = v_total - v_bayar, status_bayar = case when v_bayar >= v_total then 'lunas' else 'belum_lunas' end
  where id = v_id;

  if v_bayar > 0 then
    insert into public.purchase_payments (purchase_id, tanggal, jumlah, metode, catatan)
    values (v_id, v_tgl, v_bayar, coalesce(nullif(btrim(p->>'metode'), ''), 'Tunai'), 'Pembayaran awal');
  end if;
  return v_id;
end $$;

-- Bayar hutang ke supplier (cicilan / pelunasan)
create or replace function public.pay_purchase(p_id uuid, p_jumlah numeric, p_metode text, p_catatan text, p_tanggal date default null)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.purchases; v_jml numeric := round(coalesce(p_jumlah, 0));
begin
  perform public._require_manager();
  select * into v from public.purchases where id = p_id for update;
  if not found then raise exception 'Pembelian tidak ditemukan'; end if;
  if v.status <> 'selesai' then raise exception 'Pembelian sudah dibatalkan'; end if;
  if v.sisa <= 0 then raise exception 'Pembelian ini sudah lunas'; end if;
  if v_jml <= 0 then raise exception 'Jumlah bayar harus lebih dari 0'; end if;
  if v_jml > v.sisa then raise exception 'Jumlah bayar melebihi sisa hutang (%)', v.sisa; end if;
  insert into public.purchase_payments (purchase_id, tanggal, jumlah, metode, catatan)
  values (p_id, coalesce(p_tanggal, (now() at time zone 'Asia/Jakarta')::date), v_jml,
          coalesce(nullif(btrim(p_metode), ''), 'Tunai'), nullif(btrim(p_catatan), ''));
  update public.purchases set dibayar = dibayar + v_jml, sisa = sisa - v_jml,
    status_bayar = case when sisa - v_jml <= 0 then 'lunas' else 'belum_lunas' end
  where id = p_id;
end $$;

-- Batalkan pembelian: stok dikurangi kembali (harga beli terakhir tidak dikembalikan)
create or replace function public.cancel_purchase(p_id uuid, p_alasan text)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.purchases; v_it public.purchase_items; v_before int; v_after int;
begin
  perform public._require_manager();
  if coalesce(btrim(p_alasan), '') = '' then raise exception 'Alasan pembatalan wajib diisi'; end if;
  select * into v from public.purchases where id = p_id for update;
  if not found then raise exception 'Pembelian tidak ditemukan'; end if;
  if v.status = 'batal' then raise exception 'Pembelian sudah dibatalkan'; end if;
  for v_it in select * from public.purchase_items where purchase_id = p_id loop
    select stok into v_before from public.product_variants where id = v_it.variant_id for update;
    if v_before - v_it.qty < 0 then
      raise exception 'Stok % tinggal %, tidak cukup untuk membatalkan % pcs', v_it.nama_produk, v_before, v_it.qty;
    end if;
    update public.product_variants set stok = stok - v_it.qty where id = v_it.variant_id returning stok into v_after;
    insert into public.stock_movements (variant_id, tipe, qty, stok_sebelum, stok_sesudah, ref_id, alasan)
    values (v_it.variant_id, 'cancel', -v_it.qty, v_before, v_after, p_id, 'Batal pembelian ' || v.no_pembelian || ': ' || btrim(p_alasan));
  end loop;
  update public.purchases set status = 'batal', alasan_batal = btrim(p_alasan), dibatalkan_at = now() where id = p_id;
end $$;

revoke execute on function public.create_purchase(jsonb) from public, anon;
revoke execute on function public.pay_purchase(uuid, numeric, text, text, date) from public, anon;
revoke execute on function public.cancel_purchase(uuid, text) from public, anon;
revoke execute on function public._variant_label(public.product_variants) from public, anon, authenticated;
grant execute on function public.create_purchase(jsonb) to authenticated;
grant execute on function public.pay_purchase(uuid, numeric, text, text, date) to authenticated;
grant execute on function public.cancel_purchase(uuid, text) to authenticated;
