-- =====================================================================
-- Cabang & transfer barang (menggantikan mode pratinjau di browser).
--   * product_variants.stok tetap = stok TOTAL semua lokasi (fitur lama tidak berubah).
--   * branch_stock = stok yang sedang berada di cabang/bazar.
--   * Stok Toko Utama = stok total - jumlah stok di semua cabang.
--   * Transfer memindahkan stok antar lokasi; stok total tidak berubah.
--   * Kasir memilih lokasi jualan (profiles.branch_id). Penjualan di cabang mengurangi
--     stok cabang itu, batal transaksi mengembalikannya, transaksi ditandai branch_id.
--   * Perubahan stok di Toko Utama (jual, opname, penyesuaian) tidak boleh memakai
--     stok yang sedang ada di cabang.
-- =====================================================================

create table if not exists public.branches (
  id uuid primary key default gen_random_uuid(),
  nama text not null unique,
  jenis text not null default 'cabang' check (jenis in ('bazar', 'cabang')),
  alamat text not null default '',
  mulai date,
  selesai date,
  aktif boolean not null default true,
  created_at timestamptz not null default now(),
  check (selesai is null or mulai is null or selesai >= mulai)
);

create table if not exists public.branch_stock (
  branch_id uuid not null references public.branches(id) on delete cascade,
  variant_id uuid not null references public.product_variants(id) on delete cascade,
  qty integer not null default 0 check (qty >= 0),
  primary key (branch_id, variant_id)
);
create index if not exists branch_stock_variant_idx on public.branch_stock (variant_id);

-- dari/ke null = Toko Utama
create table if not exists public.stock_transfers (
  id uuid primary key default gen_random_uuid(),
  no text not null unique,
  dari uuid references public.branches(id) on delete restrict,
  ke uuid references public.branches(id) on delete restrict,
  catatan text not null default '',
  staf text not null default '',
  user_id uuid references public.profiles(id) default auth.uid(),
  created_at timestamptz not null default now(),
  check (dari is distinct from ke)
);
create index if not exists stock_transfers_created_idx on public.stock_transfers (created_at desc);

create table if not exists public.stock_transfer_items (
  id bigint generated always as identity primary key,
  transfer_id uuid not null references public.stock_transfers(id) on delete cascade,
  variant_id uuid references public.product_variants(id) on delete set null,
  kode text not null default '',
  nama text not null default '',
  varian text not null default '',
  qty integer not null check (qty > 0)
);
create index if not exists stock_transfer_items_transfer_idx on public.stock_transfer_items (transfer_id);

alter table public.profiles add column if not exists branch_id uuid references public.branches(id) on delete set null;
alter table public.transactions add column if not exists branch_id uuid references public.branches(id) on delete set null;
create index if not exists transactions_branch_idx on public.transactions (branch_id);

-- ===== RLS =====
alter table public.branches enable row level security;
alter table public.branch_stock enable row level security;
alter table public.stock_transfers enable row level security;
alter table public.stock_transfer_items enable row level security;

drop policy if exists branches_select on public.branches;
create policy branches_select on public.branches for select to authenticated using ((select public.is_staff()));
drop policy if exists branches_insert on public.branches;
create policy branches_insert on public.branches for insert to authenticated with check ((select public.is_manager()));
drop policy if exists branches_update on public.branches;
create policy branches_update on public.branches for update to authenticated using ((select public.is_manager())) with check ((select public.is_manager()));
drop policy if exists branches_delete on public.branches;
create policy branches_delete on public.branches for delete to authenticated using ((select public.is_manager()));

drop policy if exists branch_stock_select on public.branch_stock;
create policy branch_stock_select on public.branch_stock for select to authenticated using ((select public.is_staff()));
drop policy if exists stock_transfers_select on public.stock_transfers;
create policy stock_transfers_select on public.stock_transfers for select to authenticated using ((select public.is_manager()));
drop policy if exists stock_transfer_items_select on public.stock_transfer_items;
create policy stock_transfer_items_select on public.stock_transfer_items for select to authenticated using ((select public.is_manager()));
-- branch_stock & transfer hanya diubah lewat RPC/trigger di bawah (tidak ada policy tulis)

-- Cabang yang masih menyimpan barang tidak boleh dihapus (arsipkan saja)
create or replace function public._guard_delete_branch() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.branch_stock where branch_id = old.id and qty > 0) then
    raise exception 'Cabang % masih menyimpan barang. Kirim barangnya kembali ke Toko Utama dulu, atau arsipkan cabangnya.', old.nama;
  end if;
  return old;
end $$;
drop trigger if exists branches_guard_delete on public.branches;
create trigger branches_guard_delete before delete on public.branches
  for each row execute function public._guard_delete_branch();

-- ===== Transfer barang =====
-- p: { dari: uuid|null, ke: uuid|null, catatan, staf, items: [{variant_id, qty}] }
create or replace function public.create_transfer(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_dari uuid := nullif(p->>'dari', '')::uuid;
  v_ke uuid := nullif(p->>'ke', '')::uuid;
  v_id uuid := gen_random_uuid();
  v_no text;
  v_ymd text := to_char(now() at time zone 'Asia/Jakarta', 'YYYYMMDD');
  v_it jsonb;
  v_var record;
  v_qty int;
  v_avail int;
  v_n int := 0;
begin
  perform public._require_manager();
  if v_dari is not distinct from v_ke then raise exception 'Lokasi asal dan tujuan harus berbeda'; end if;
  if v_dari is not null and not exists (select 1 from public.branches where id = v_dari) then raise exception 'Cabang asal tidak ditemukan'; end if;
  if v_ke is not null and not exists (select 1 from public.branches where id = v_ke and aktif) then raise exception 'Cabang tujuan tidak ditemukan atau sudah diarsipkan'; end if;
  if jsonb_array_length(coalesce(p->'items', '[]'::jsonb)) = 0 then raise exception 'Belum ada barang yang dikirim'; end if;

  perform pg_advisory_xact_lock(hashtext('stock_transfer_no'));
  select 'TRF-' || v_ymd || '-' || lpad((count(*) + 1)::text, 3, '0') into v_no
    from public.stock_transfers where no like 'TRF-' || v_ymd || '-%';

  insert into public.stock_transfers (id, no, dari, ke, catatan, staf)
  values (v_id, v_no, v_dari, v_ke, coalesce(btrim(p->>'catatan'), ''), coalesce(btrim(p->>'staf'), ''));

  for v_it in select * from jsonb_array_elements(p->'items') loop
    v_qty := (v_it->>'qty')::int;
    if v_qty is null or v_qty <= 0 then raise exception 'Jumlah barang harus lebih dari 0'; end if;
    select pv.id, pv.sku, pv.stok, pr.nama, pr.tipe, pr.lacak_stok,
           nullif(concat_ws(' / ', pv.warna, pv.ukuran,
             case when pv.sph is not null then 'SPH ' || to_char(pv.sph, 'FMS90.00') end,
             case when pv.cyl is not null and pv.cyl <> 0 then 'CYL ' || to_char(pv.cyl, 'FMS90.00') end), '') as varian
      into v_var
      from public.product_variants pv join public.products pr on pr.id = pv.product_id
     where pv.id = (v_it->>'variant_id')::uuid
       for update of pv;
    if not found then raise exception 'Barang tidak ditemukan'; end if;
    if v_var.tipe <> 'barang' or not v_var.lacak_stok then raise exception '% tidak dilacak stoknya, tidak bisa ditransfer', v_var.nama; end if;

    -- stok tersedia di lokasi asal
    if v_dari is null then
      select v_var.stok - coalesce(sum(qty), 0) into v_avail from public.branch_stock where variant_id = v_var.id;
    else
      select coalesce((select qty from public.branch_stock where branch_id = v_dari and variant_id = v_var.id), 0) into v_avail;
    end if;
    if v_avail < v_qty then
      raise exception 'Stok % di lokasi asal tidak cukup (tersedia %)', v_var.nama || coalesce(' ' || v_var.varian, ''), v_avail
        using errcode = 'P0002';
    end if;

    if v_dari is not null then
      update public.branch_stock set qty = qty - v_qty where branch_id = v_dari and variant_id = v_var.id;
    end if;
    if v_ke is not null then
      insert into public.branch_stock (branch_id, variant_id, qty) values (v_ke, v_var.id, v_qty)
      on conflict (branch_id, variant_id) do update set qty = public.branch_stock.qty + excluded.qty;
    end if;

    insert into public.stock_transfer_items (transfer_id, variant_id, kode, nama, varian, qty)
    values (v_id, v_var.id, v_var.sku, v_var.nama, coalesce(v_var.varian, ''), v_qty);
    v_n := v_n + 1;
  end loop;

  return jsonb_build_object('id', v_id, 'no', v_no, 'items', v_n);
end $$;
revoke execute on function public.create_transfer(jsonb) from public, anon;
grant execute on function public.create_transfer(jsonb) to authenticated;

-- ===== Lokasi jualan kasir =====
create or replace function public.set_my_branch(p_branch uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._require_staff();
  if p_branch is not null and not exists (select 1 from public.branches where id = p_branch and aktif) then
    raise exception 'Cabang tidak ditemukan atau sudah diarsipkan';
  end if;
  update public.profiles set branch_id = p_branch where id = auth.uid();
end $$;
revoke execute on function public.set_my_branch(uuid) from public, anon;
grant execute on function public.set_my_branch(uuid) to authenticated;

-- Transaksi baru ditandai lokasi jualan kasirnya
create or replace function public._transaction_branch() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.branch_id is null then
    select p.branch_id into new.branch_id
      from public.profiles p join public.branches b on b.id = p.branch_id and b.aktif
     where p.id = auth.uid();
  end if;
  return new;
end $$;
drop trigger if exists transactions_branch on public.transactions;
create trigger transactions_branch before insert on public.transactions
  for each row execute function public._transaction_branch();

-- Setiap gerakan stok: penjualan/batal di cabang mengubah stok cabang;
-- gerakan di Toko Utama tidak boleh memakai stok yang ada di cabang.
create or replace function public._branch_stock_movement() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_branch uuid; v_nama text; v_left int; v_di_cabang int;
begin
  if new.ref_id is not null and new.tipe in ('sale', 'cancel') then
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
drop trigger if exists stock_movements_branch on public.stock_movements;
create trigger stock_movements_branch after insert on public.stock_movements
  for each row execute function public._branch_stock_movement();

-- Stok untuk layar kasir sesuai lokasi jualan user: { branch_id, nama, stok: {variant_id: qty} }
-- Toko Utama: hanya varian yang sebagian stoknya ada di cabang (sisanya pakai stok total).
create or replace function public.my_location_stock() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_branch uuid; v_nama text;
begin
  perform public._require_staff();
  select b.id, b.nama into v_branch, v_nama
    from public.profiles p join public.branches b on b.id = p.branch_id and b.aktif
   where p.id = auth.uid();
  if v_branch is not null then
    return jsonb_build_object('branch_id', v_branch, 'nama', v_nama, 'stok',
      coalesce((select jsonb_object_agg(variant_id, qty) from public.branch_stock where branch_id = v_branch), '{}'::jsonb));
  end if;
  return jsonb_build_object('branch_id', null, 'nama', 'Toko Utama', 'stok',
    coalesce((select jsonb_object_agg(s.variant_id, greatest(pv.stok - s.jml, 0))
                from (select variant_id, sum(qty) as jml from public.branch_stock group by variant_id having sum(qty) > 0) s
                join public.product_variants pv on pv.id = s.variant_id), '{}'::jsonb));
end $$;
revoke execute on function public.my_location_stock() from public, anon;
grant execute on function public.my_location_stock() to authenticated;

-- ===== Ganti akun di layar kasir =====
-- Daftar akun yang boleh dipilih: staf aktif yang bisa membuka layar kasir. Owner tidak pernah tampil.
create or replace function public.list_switch_accounts() returns table (id uuid, nama text, peran text)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._require_staff();
  return query
    select p.id, p.nama, coalesce(r.nama, 'Staf')
      from public.profiles p left join public.access_roles r on r.id = p.access_role_id
     where p.aktif and p.role <> 'owner' and p.id <> auth.uid()
       and coalesce(r.layar_kasir, true)
     order by p.nama;
end $$;
revoke execute on function public.list_switch_accounts() from public, anon;
grant execute on function public.list_switch_accounts() to authenticated;

-- Email login akun tujuan, hanya untuk server action ganti akun (tidak dikirim ke browser)
create or replace function public.switch_account_email(p_id uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare v_email text;
begin
  perform public._require_staff();
  select p.email into v_email
    from public.profiles p left join public.access_roles r on r.id = p.access_role_id
   where p.id = p_id and p.aktif and p.role <> 'owner' and coalesce(r.layar_kasir, true);
  if v_email is null then raise exception 'Akun tidak tersedia untuk layar kasir'; end if;
  return v_email;
end $$;
revoke execute on function public.switch_account_email(uuid) from public, anon;
grant execute on function public.switch_account_email(uuid) to authenticated;
