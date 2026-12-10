-- Stok opname: hitung fisik, catat selisih, lalu sesuaikan stok (tercatat di stock_movements sebagai 'adjust').
create table public.stock_opnames (
  id uuid primary key default gen_random_uuid(),
  no_opname text not null unique,
  tanggal date not null default ((now() at time zone 'Asia/Jakarta')::date),
  catatan text,
  user_id uuid default auth.uid() references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.stock_opnames (tanggal);

create table public.stock_opname_items (
  id uuid primary key default gen_random_uuid(),
  opname_id uuid not null references public.stock_opnames(id) on delete cascade,
  variant_id uuid not null references public.product_variants(id),
  nama_produk text not null,
  label_varian text,
  sku text,
  stok_sistem int not null,
  stok_fisik int not null check (stok_fisik >= 0),
  selisih int not null,
  harga_beli numeric(14,0) not null default 0
);
create index on public.stock_opname_items (opname_id);

do $$ declare t text; begin
  foreach t in array array['stock_opnames','stock_opname_items'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select public.is_manager()))', t||'_select', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;

/* p = { tanggal, catatan, items: [{ variant_id, stok_fisik }] } */
create or replace function public.create_stock_opname(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid := gen_random_uuid();
  v_tgl date := coalesce(nullif(p->>'tanggal', '')::date, (now() at time zone 'Asia/Jakarta')::date);
  v_no text; v_n int;
  v_it jsonb; v_var public.product_variants; v_nama text; v_fisik int; v_after int; v_hb numeric;
begin
  perform public._require_manager();
  if jsonb_typeof(p->'items') <> 'array' or jsonb_array_length(p->'items') = 0 then
    raise exception 'Tambahkan minimal satu barang';
  end if;

  perform pg_advisory_xact_lock(hashtext('opname_no'));
  select count(*) + 1 into v_n from public.stock_opnames where tanggal = v_tgl;
  v_no := 'SO-' || to_char(v_tgl, 'YYMMDD') || '-' || lpad(v_n::text, 3, '0');
  while exists (select 1 from public.stock_opnames where no_opname = v_no) loop
    v_n := v_n + 1;
    v_no := 'SO-' || to_char(v_tgl, 'YYMMDD') || '-' || lpad(v_n::text, 3, '0');
  end loop;

  insert into public.stock_opnames (id, no_opname, tanggal, catatan)
  values (v_id, v_no, v_tgl, nullif(btrim(p->>'catatan'), ''));

  for v_it in select * from jsonb_array_elements(p->'items') loop
    v_fisik := (v_it->>'stok_fisik')::int;
    if v_fisik is null or v_fisik < 0 then raise exception 'Stok fisik harus diisi dan tidak boleh negatif'; end if;
    select * into v_var from public.product_variants where id = (v_it->>'variant_id')::uuid for update;
    if not found then raise exception 'Barang tidak ditemukan'; end if;
    if exists (select 1 from public.stock_opname_items where opname_id = v_id and variant_id = v_var.id) then
      raise exception 'Barang % tercantum dua kali', v_var.sku;
    end if;
    select nama into v_nama from public.products where id = v_var.product_id;
    select coalesce(harga_beli, 0) into v_hb from public.variant_costs where variant_id = v_var.id;

    insert into public.stock_opname_items (opname_id, variant_id, nama_produk, label_varian, sku, stok_sistem, stok_fisik, selisih, harga_beli)
    values (v_id, v_var.id, v_nama, public._variant_label(v_var), v_var.sku, v_var.stok, v_fisik, v_fisik - v_var.stok, coalesce(v_hb, 0));

    if v_fisik <> v_var.stok then
      update public.product_variants set stok = v_fisik where id = v_var.id returning stok into v_after;
      insert into public.stock_movements (variant_id, tipe, qty, stok_sebelum, stok_sesudah, ref_id, alasan)
      values (v_var.id, 'adjust', v_fisik - v_var.stok, v_var.stok, v_after, v_id, 'Stok opname ' || v_no);
    end if;
  end loop;
  return v_id;
end $$;

revoke execute on function public.create_stock_opname(jsonb) from public, anon;
grant execute on function public.create_stock_opname(jsonb) to authenticated;
