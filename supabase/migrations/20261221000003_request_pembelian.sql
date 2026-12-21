-- =====================================================================
-- Request Pembelian: pengajuan barang ke supplier sebelum barang datang.
--   1. Request dibuat (status 'diajukan'): barang, qty, perkiraan harga beli. Stok belum berubah.
--      Selama masih diajukan, request bisa diubah.
--   2. Barang datang: cek per barang (qty diterima dan harga beli bisa beda dari request,
--      barang tambahan boleh ditambah). Hasil cek menjadi Pembelian biasa lewat create_purchase,
--      jadi stok, harga beli, dan hutang supplier ikut tercatat. Status menjadi 'diterima'.
--   3. Request yang tidak jadi bisa dibatalkan (status 'batal').
-- Hanya Owner/Admin, sama seperti Pembelian.
-- =====================================================================

create table if not exists public.purchase_requests (
  id uuid primary key default gen_random_uuid(),
  no_request text not null unique,
  supplier_id uuid references public.suppliers(id),
  tanggal date not null default ((now() at time zone 'Asia/Jakarta')::date),
  catatan text,
  status text not null default 'diajukan' check (status in ('diajukan','diterima','batal')),
  purchase_id uuid references public.purchases(id) on delete set null,
  catatan_terima text,
  alasan_batal text,
  user_id uuid default auth.uid() references public.profiles(id) on delete set null,
  diterima_oleh uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  diterima_at timestamptz,
  dibatalkan_at timestamptz
);
create index if not exists purchase_requests_tanggal_idx on public.purchase_requests (tanggal);
create index if not exists purchase_requests_status_idx on public.purchase_requests (status);

create table if not exists public.purchase_request_items (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.purchase_requests(id) on delete cascade,
  variant_id uuid not null references public.product_variants(id),
  nama_produk text not null,
  label_varian text,
  sku text,
  qty_request int not null default 0 check (qty_request >= 0),
  harga_beli numeric(14,0) not null default 0 check (harga_beli >= 0),
  qty_diterima int check (qty_diterima >= 0),
  harga_diterima numeric(14,0) check (harga_diterima >= 0),
  tambahan boolean not null default false
);
create index if not exists purchase_request_items_request_idx on public.purchase_request_items (request_id);

do $$ declare t text; begin
  foreach t in array array['purchase_requests','purchase_request_items'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select public.is_manager()))', t || '_select', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;

/*
 Simpan request baru atau ubah request yang masih diajukan.
 p = { id (opsional, untuk ubah), supplier_id (opsional), tanggal, catatan,
       items: [{ variant_id, qty, harga_beli }] }
*/
create or replace function public.save_purchase_request(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := nullif(p->>'id', '')::uuid;
  v_req public.purchase_requests;
  v_tgl date := coalesce(nullif(p->>'tanggal', '')::date, (now() at time zone 'Asia/Jakarta')::date);
  v_sup uuid := nullif(p->>'supplier_id', '')::uuid;
  v_no text; v_n int;
  v_it jsonb; v_var public.product_variants; v_nama text; v_qty int; v_hb numeric;
begin
  perform public._require_manager();
  if jsonb_typeof(p->'items') is distinct from 'array' or jsonb_array_length(p->'items') = 0 then
    raise exception 'Tambahkan minimal satu barang';
  end if;
  if v_sup is not null and not exists (select 1 from public.suppliers where id = v_sup) then
    raise exception 'Supplier tidak ditemukan';
  end if;

  if v_id is null then
    v_id := gen_random_uuid();
    perform pg_advisory_xact_lock(hashtext('purchase_request_no'));
    select count(*) + 1 into v_n from public.purchase_requests where tanggal = v_tgl;
    v_no := 'RQ-' || to_char(v_tgl, 'YYMMDD') || '-' || lpad(v_n::text, 3, '0');
    while exists (select 1 from public.purchase_requests where no_request = v_no) loop
      v_n := v_n + 1;
      v_no := 'RQ-' || to_char(v_tgl, 'YYMMDD') || '-' || lpad(v_n::text, 3, '0');
    end loop;
    insert into public.purchase_requests (id, no_request, supplier_id, tanggal, catatan)
    values (v_id, v_no, v_sup, v_tgl, nullif(btrim(p->>'catatan'), ''));
  else
    select * into v_req from public.purchase_requests where id = v_id for update;
    if not found then raise exception 'Request tidak ditemukan'; end if;
    if v_req.status <> 'diajukan' then raise exception 'Request % sudah % dan tidak bisa diubah', v_req.no_request, v_req.status; end if;
    update public.purchase_requests
       set supplier_id = v_sup, tanggal = v_tgl, catatan = nullif(btrim(p->>'catatan'), ''), updated_at = now()
     where id = v_id;
    delete from public.purchase_request_items where request_id = v_id;
  end if;

  for v_it in select * from jsonb_array_elements(p->'items') loop
    v_qty := (v_it->>'qty')::int;
    v_hb := round(coalesce((v_it->>'harga_beli')::numeric, 0));
    if v_qty is null or v_qty <= 0 then raise exception 'Qty setiap barang harus lebih dari 0'; end if;
    if v_hb < 0 then raise exception 'Harga beli tidak boleh negatif'; end if;
    select * into v_var from public.product_variants where id = (v_it->>'variant_id')::uuid;
    if not found then raise exception 'Barang tidak ditemukan'; end if;
    select nama into v_nama from public.products where id = v_var.product_id;
    insert into public.purchase_request_items (request_id, variant_id, nama_produk, label_varian, sku, qty_request, harga_beli)
    values (v_id, v_var.id, v_nama, public._variant_label(v_var), v_var.sku, v_qty, v_hb);
  end loop;
  return v_id;
end $$;

/*
 Barang datang: cek dan terima. Hasilnya dibuat menjadi Pembelian (create_purchase).
 p = { request_id, supplier_id, tanggal, no_faktur, diskon, dibayar, metode, jatuh_tempo, catatan,
       items:    [{ item_id, qty_diterima, harga_beli }]      -- barang dari request (qty 0 = tidak datang)
       tambahan: [{ variant_id, qty, harga_beli }] }          -- barang yang datang tapi tidak ada di request
 Mengembalikan id pembelian.
*/
create or replace function public.receive_purchase_request(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_req public.purchase_requests;
  v_item public.purchase_request_items;
  v_it jsonb; v_var public.product_variants; v_nama text;
  v_qty int; v_hb numeric;
  v_beli jsonb := '[]'::jsonb;
  v_purchase uuid;
  v_no text;
begin
  perform public._require_manager();
  select * into v_req from public.purchase_requests where id = (p->>'request_id')::uuid for update;
  if not found then raise exception 'Request tidak ditemukan'; end if;
  if v_req.status <> 'diajukan' then raise exception 'Request % sudah %', v_req.no_request, v_req.status; end if;

  -- Barang dari request: catat qty dan harga yang benar-benar diterima
  for v_it in select * from jsonb_array_elements(coalesce(p->'items', '[]'::jsonb)) loop
    select * into v_item from public.purchase_request_items
     where id = (v_it->>'item_id')::uuid and request_id = v_req.id and not tambahan;
    if not found then raise exception 'Barang tidak ada di request ini'; end if;
    v_qty := coalesce((v_it->>'qty_diterima')::int, 0);
    v_hb := round(coalesce((v_it->>'harga_beli')::numeric, v_item.harga_beli));
    if v_qty < 0 then raise exception 'Qty diterima % tidak boleh negatif', v_item.nama_produk; end if;
    if v_hb < 0 then raise exception 'Harga beli tidak boleh negatif'; end if;
    update public.purchase_request_items set qty_diterima = v_qty, harga_diterima = v_hb where id = v_item.id;
    if v_qty > 0 then
      v_beli := v_beli || jsonb_build_array(jsonb_build_object('variant_id', v_item.variant_id, 'qty', v_qty, 'harga_beli', v_hb));
    end if;
  end loop;
  -- Barang request yang tidak dikirim di daftar dianggap tidak datang
  update public.purchase_request_items set qty_diterima = 0, harga_diterima = harga_beli
   where request_id = v_req.id and not tambahan and qty_diterima is null;

  -- Barang tambahan yang ikut datang
  for v_it in select * from jsonb_array_elements(coalesce(p->'tambahan', '[]'::jsonb)) loop
    v_qty := coalesce((v_it->>'qty')::int, 0);
    v_hb := round(coalesce((v_it->>'harga_beli')::numeric, 0));
    if v_qty <= 0 then continue; end if;
    if v_hb < 0 then raise exception 'Harga beli tidak boleh negatif'; end if;
    select * into v_var from public.product_variants where id = (v_it->>'variant_id')::uuid;
    if not found then raise exception 'Barang tambahan tidak ditemukan'; end if;
    select nama into v_nama from public.products where id = v_var.product_id;
    insert into public.purchase_request_items (request_id, variant_id, nama_produk, label_varian, sku, qty_request, harga_beli, qty_diterima, harga_diterima, tambahan)
    values (v_req.id, v_var.id, v_nama, public._variant_label(v_var), v_var.sku, 0, v_hb, v_qty, v_hb, true);
    v_beli := v_beli || jsonb_build_array(jsonb_build_object('variant_id', v_var.id, 'qty', v_qty, 'harga_beli', v_hb));
  end loop;

  if jsonb_array_length(v_beli) = 0 then
    raise exception 'Belum ada barang yang diterima. Bila barang tidak jadi datang, batalkan request ini.';
  end if;

  -- Varian yang sama digabung supaya pembelian tidak punya baris dobel
  select jsonb_agg(jsonb_build_object('variant_id', variant_id, 'qty', qty, 'harga_beli', harga_beli))
    into v_beli
    from (select (x->>'variant_id') as variant_id, sum((x->>'qty')::int) as qty, max((x->>'harga_beli')::numeric) as harga_beli
            from jsonb_array_elements(v_beli) x group by x->>'variant_id') g;

  v_purchase := public.create_purchase(jsonb_build_object(
    'supplier_id', coalesce(nullif(p->>'supplier_id', ''), v_req.supplier_id::text),
    'tanggal', coalesce(nullif(p->>'tanggal', ''), to_char((now() at time zone 'Asia/Jakarta')::date, 'YYYY-MM-DD')),
    'no_faktur', p->>'no_faktur',
    'diskon', coalesce(p->'diskon', '0'::jsonb),
    'dibayar', coalesce(p->'dibayar', '0'::jsonb),
    'metode', p->>'metode',
    'jatuh_tempo', p->>'jatuh_tempo',
    'catatan', concat_ws(' · ', 'Dari request ' || v_req.no_request, nullif(btrim(p->>'catatan'), '')),
    'items', v_beli));

  select no_pembelian into v_no from public.purchases where id = v_purchase;
  update public.purchase_requests
     set status = 'diterima', purchase_id = v_purchase, diterima_oleh = auth.uid(), diterima_at = now(),
         supplier_id = coalesce(nullif(p->>'supplier_id', '')::uuid, supplier_id),
         catatan_terima = nullif(btrim(p->>'catatan'), ''), updated_at = now()
   where id = v_req.id;
  return v_purchase;
end $$;

create or replace function public.cancel_purchase_request(p_id uuid, p_alasan text) returns void
language plpgsql security definer set search_path = '' as $$
declare v public.purchase_requests;
begin
  perform public._require_manager();
  if coalesce(btrim(p_alasan), '') = '' then raise exception 'Alasan pembatalan wajib diisi'; end if;
  select * into v from public.purchase_requests where id = p_id for update;
  if not found then raise exception 'Request tidak ditemukan'; end if;
  if v.status <> 'diajukan' then raise exception 'Request % sudah %', v.no_request, v.status; end if;
  update public.purchase_requests set status = 'batal', alasan_batal = btrim(p_alasan), dibatalkan_at = now(), updated_at = now()
   where id = p_id;
end $$;

-- Peran yang sudah boleh membuka Pembelian otomatis boleh membuka Request Pembelian
update public.access_roles
   set menus = array_append(menus, '/dashboard/pembelian/request'), updated_at = now()
 where '/dashboard/pembelian' = any(menus) and not ('/dashboard/pembelian/request' = any(menus));

revoke execute on function public.save_purchase_request(jsonb) from public, anon;
revoke execute on function public.receive_purchase_request(jsonb) from public, anon;
revoke execute on function public.cancel_purchase_request(uuid, text) from public, anon;
grant execute on function public.save_purchase_request(jsonb) to authenticated;
grant execute on function public.receive_purchase_request(jsonb) to authenticated;
grant execute on function public.cancel_purchase_request(uuid, text) to authenticated;
