-- Pajak, biaya tambahan/ongkir, poin pelanggan, dan peran (hak akses) user.
-- Total transaksi = harga barang setelah diskon - tukar poin + biaya + ongkir + pajak. Tetap wajib lunas.

-- ===== Pajak & biaya =====
create table public.taxes (
  id uuid primary key default gen_random_uuid(),
  nama text not null,
  persen numeric(5,2) not null check (persen > 0 and persen <= 100),
  otomatis boolean not null default true,  -- langsung terpilih di kasir
  aktif boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.fees (
  id uuid primary key default gen_random_uuid(),
  nama text not null,
  tipe text not null check (tipe in ('persen','rupiah')),
  nilai numeric(14,2) not null check (nilai > 0),
  otomatis boolean not null default false,
  aktif boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.transactions
  add column if not exists pajak numeric(14,0) not null default 0,
  add column if not exists biaya numeric(14,0) not null default 0,
  add column if not exists poin_dipakai int not null default 0,
  add column if not exists diskon_poin numeric(14,0) not null default 0,
  add column if not exists poin_didapat int not null default 0;

create table public.transaction_charges (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.transactions(id) on delete cascade,
  jenis text not null check (jenis in ('pajak','biaya','ongkir')),
  ref_id uuid,
  nama text not null,
  persen numeric(5,2),
  dasar numeric(14,0) not null default 0,
  nominal numeric(14,0) not null check (nominal >= 0)
);
create index on public.transaction_charges (transaction_id);

-- ===== Poin =====
alter table public.store_settings
  add column if not exists poin_aktif boolean not null default false,
  add column if not exists poin_per_belanja numeric(14,0) not null default 0 check (poin_per_belanja >= 0), -- tiap Rp X belanja = 1 poin (0 = tidak dipakai)
  add column if not exists poin_nilai numeric(14,0) not null default 100 check (poin_nilai > 0);           -- 1 poin = Rp X saat ditukar
alter table public.products add column if not exists poin int not null default 0 check (poin >= 0);       -- poin per unit (barang berpoin)
alter table public.customers add column if not exists poin int not null default 0 check (poin >= 0);

create table public.point_ledger (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers(id) on delete cascade,
  transaction_id uuid references public.transactions(id) on delete set null,
  tipe text not null check (tipe in ('dapat','tukar','batal','koreksi')),
  poin int not null,
  keterangan text,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);
create index on public.point_ledger (customer_id);
create index on public.point_ledger (created_at);

-- ===== Peran / hak akses =====
create table public.access_roles (
  id uuid primary key default gen_random_uuid(),
  nama text not null unique,
  dasar text not null check (dasar in ('admin','kasir')),
  menus text[] not null default '{}',
  aksi text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.profiles add column if not exists access_role_id uuid references public.access_roles(id) on delete set null;

-- ===== RLS =====
alter table public.taxes enable row level security;
alter table public.fees enable row level security;
alter table public.transaction_charges enable row level security;
alter table public.point_ledger enable row level security;
alter table public.access_roles enable row level security;

create policy taxes_select on public.taxes for select to authenticated using ((select public.is_staff()));
create policy taxes_write on public.taxes for all to authenticated using ((select public.is_manager())) with check ((select public.is_manager()));
create policy fees_select on public.fees for select to authenticated using ((select public.is_staff()));
create policy fees_write on public.fees for all to authenticated using ((select public.is_manager())) with check ((select public.is_manager()));
create policy transaction_charges_select on public.transaction_charges for select to authenticated using ((select public.is_staff()));
create policy point_ledger_select on public.point_ledger for select to authenticated using ((select public.is_manager()));
create policy access_roles_select on public.access_roles for select to authenticated using ((select public.is_staff()));
create policy access_roles_write on public.access_roles for all to authenticated using ((select public.is_manager())) with check ((select public.is_manager()));

-- ===== Atur peran user =====
create or replace function public.set_user_access_role(p_id uuid, p_role_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me text; v_target public.profiles; v_role public.access_roles;
begin
  perform public._require_manager();
  v_me := public.auth_role();
  select * into v_target from public.profiles where id = p_id for update;
  if not found then raise exception 'User tidak ditemukan'; end if;
  if v_target.role = 'owner' then raise exception 'Owner selalu punya semua akses, tidak perlu peran'; end if;
  if p_id = auth.uid() then raise exception 'Tidak bisa mengganti peran akun sendiri'; end if;
  if p_role_id is null then
    update public.profiles set access_role_id = null where id = p_id;
    return;
  end if;
  select * into v_role from public.access_roles where id = p_role_id;
  if not found then raise exception 'Peran tidak ditemukan'; end if;
  update public.profiles set access_role_id = v_role.id, role = v_role.dasar where id = p_id;
end $$;
revoke execute on function public.set_user_access_role(uuid, uuid) from public, anon;
grant execute on function public.set_user_access_role(uuid, uuid) to authenticated;

-- Peran yang dipakai user mengikuti role dasar bila peran diubah
create or replace function public._sync_access_role() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.updated_at := now();
  if new.dasar is distinct from old.dasar then
    update public.profiles set role = new.dasar where access_role_id = new.id and role <> 'owner';
  end if;
  return new;
end $$;
create trigger access_roles_sync before update on public.access_roles for each row execute function public._sync_access_role();

-- ===== Koreksi poin manual (Owner/Admin) =====
create or replace function public.adjust_points(p_customer uuid, p_poin int, p_keterangan text) returns int
language plpgsql security definer set search_path = '' as $$
declare v_after int;
begin
  perform public._require_manager();
  if p_poin = 0 then raise exception 'Jumlah poin tidak boleh 0'; end if;
  update public.customers set poin = poin + p_poin where id = p_customer returning poin into v_after;
  if not found then raise exception 'Pelanggan tidak ditemukan'; end if;
  if v_after < 0 then raise exception 'Poin pelanggan tidak cukup'; end if;
  insert into public.point_ledger (customer_id, tipe, poin, keterangan, created_by)
  values (p_customer, 'koreksi', p_poin, nullif(btrim(coalesce(p_keterangan,'')), ''), auth.uid());
  return v_after;
end $$;
revoke execute on function public.adjust_points(uuid, int, text) from public, anon;
grant execute on function public.adjust_points(uuid, int, text) to authenticated;

-- ===== Transaksi =====
create or replace function public.create_transaction(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_role text := public._require_staff();
  v_id uuid := nullif(p->>'id','')::uuid;
  v_ex public.transactions;
  v_set public.store_settings;
  v_shift uuid;
  v_customer uuid := nullif(p->>'customer_id','')::uuid;
  v_cust public.customers;
  v_nama_pelanggan text := nullif(btrim(coalesce(p->>'nama_pelanggan', '')), '');
  v_item jsonb;
  v_var record;
  v_qty int;
  v_harga numeric;
  v_beli numeric;
  v_nama text;
  v_unit_disc numeric;
  v_manual numeric;
  v_line_gross numeric;
  v_line_disc numeric;
  v_tracked boolean;
  v_new_stok int;
  v_price_down boolean := false;
  v_lines jsonb := '[]'::jsonb;
  v_gross numeric := 0;
  v_item_disc numeric := 0;
  v_manual_total numeric := 0;
  v_default_total numeric := 0;
  v_subtotal numeric;
  v_trx_disc numeric := round(greatest(coalesce((p->>'diskon_transaksi')::numeric, 0), 0));
  v_voucher public.vouchers;
  v_voucher_id uuid := nullif(p->>'voucher_id','')::uuid;
  v_voucher_disc numeric := 0;
  v_poin_tukar int := greatest(coalesce((p->>'poin_tukar')::int, 0), 0);
  v_diskon_poin numeric := 0;
  v_poin_item int := 0;
  v_poin_dapat int := 0;
  v_base numeric;
  v_charges jsonb := '[]'::jsonb;
  v_fee public.fees;
  v_tax public.taxes;
  v_biaya numeric := 0;
  v_pajak numeric := 0;
  v_ongkir numeric := round(greatest(coalesce((p->>'ongkir')::numeric, 0), 0));
  v_nominal numeric;
  v_total numeric;
  v_paid numeric := 0;
  v_pay jsonb;
  v_method public.payment_methods;
  v_amount numeric;
  v_tendered numeric;
  v_change numeric := 0;
  v_total_change numeric := 0;
  v_approver uuid;
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_seq int;
  v_no text;
  v_alloc_pool numeric;
  v_alloc_left numeric;
  v_n int;
  v_i int := 0;
  v_alloc numeric;
  v_line jsonb;
  v_c jsonb;
  v_item_id uuid;
  v_token uuid;
begin
  if v_id is null then raise exception 'ID transaksi wajib dikirim'; end if;

  -- Cegah kiriman ganda: kunci per ID, kembalikan transaksi yang sudah ada
  perform pg_advisory_xact_lock(hashtextextended(v_id::text, 0));
  select * into v_ex from public.transactions where id = v_id;
  if found then
    return jsonb_build_object('id', v_ex.id, 'no_nota', v_ex.no_nota, 'struk_token', v_ex.struk_token,
      'total', v_ex.total, 'dibayar', v_ex.dibayar, 'sisa', v_ex.sisa, 'kembalian', 0, 'duplikat', true);
  end if;

  if jsonb_typeof(p->'items') is distinct from 'array' or jsonb_array_length(p->'items') = 0 then
    raise exception 'Keranjang kosong';
  end if;

  select * into v_set from public.store_settings where id = 1;
  select id into v_shift from public.shifts where kasir_id = v_uid and ditutup is null;
  if v_set.shift_aktif and v_shift is null then
    raise exception 'Buka shift terlebih dahulu sebelum transaksi';
  end if;

  if v_customer is not null then
    select * into v_cust from public.customers where id = v_customer for update;
    if not found then raise exception 'Pelanggan tidak ditemukan'; end if;
    v_nama_pelanggan := null;
  end if;

  -- Kunci baris varian dengan urutan tetap agar tidak deadlock
  perform 1 from public.product_variants
   where id in (select nullif(x->>'variant_id','')::uuid from jsonb_array_elements(p->'items') x)
   order by id for update;

  for v_item in select * from jsonb_array_elements(p->'items') loop
    v_qty := (v_item->>'qty')::int;
    if v_qty is null or v_qty <= 0 then raise exception 'Qty harus lebih dari 0'; end if;
    v_manual := round(greatest(coalesce((v_item->>'diskon_manual')::numeric, 0), 0));

    if nullif(v_item->>'variant_id','') is null then
      -- Transaksi tambahan: barang/jasa manual, tanpa stok
      v_nama := nullif(btrim(coalesce(v_item->>'nama', '')), '');
      if v_nama is null then raise exception 'Nama barang tambahan wajib diisi'; end if;
      v_harga := round(coalesce((v_item->>'harga_jual')::numeric, -1));
      if v_harga < 0 then raise exception 'Harga jual % tidak valid', v_nama; end if;
      v_beli := round(greatest(coalesce((v_item->>'harga_beli')::numeric, 0), 0));
      v_line_gross := v_harga * v_qty;
      if v_manual > v_line_gross then raise exception 'Diskon item % melebihi harga', v_nama; end if;
      v_line_disc := v_manual;
      v_gross := v_gross + v_line_gross;
      v_item_disc := v_item_disc + v_line_disc;
      v_manual_total := v_manual_total + v_manual;
      v_lines := v_lines || jsonb_build_object(
        'variant_id', null, 'nama', v_nama, 'label', null,
        'sku', nullif(btrim(coalesce(v_item->>'sku', '')), ''), 'qty', v_qty, 'harga', v_harga, 'disc', v_line_disc,
        'net', v_line_gross - v_line_disc, 'beli', v_beli, 'catatan', nullif(v_item->>'catatan',''),
        'tracked', false, 'stok_sebelum', null, 'stok_sesudah', null);
      continue;
    end if;

    select v.id, v.sku, v.warna, v.ukuran, v.sph, v.cyl, v.is_rx, v.harga_jual, v.stok, v.aktif,
           pr.nama as p_nama, pr.tipe, pr.lacak_stok, pr.diskon_tipe, pr.diskon_nilai, pr.aktif as p_aktif, pr.poin as p_poin,
           coalesce(c.harga_beli, 0) as harga_beli
      into v_var
      from public.product_variants v
      join public.products pr on pr.id = v.product_id
      left join public.variant_costs c on c.variant_id = v.id
     where v.id = (v_item->>'variant_id')::uuid;
    if not found or not v_var.aktif or not v_var.p_aktif then
      raise exception 'Produk tidak ditemukan atau sudah nonaktif';
    end if;

    -- Harga sementara: bila dikirim dan beda dari harga jual, diskon bawaan produk tidak dipakai
    v_harga := v_var.harga_jual;
    if v_item ? 'harga_jual' and (v_item->>'harga_jual') is not null
       and round((v_item->>'harga_jual')::numeric) <> v_var.harga_jual then
      v_harga := round((v_item->>'harga_jual')::numeric);
      if v_harga < 0 then raise exception 'Harga % tidak valid', v_var.p_nama; end if;
      if v_harga < v_var.harga_jual then v_price_down := true; end if;
      v_unit_disc := 0;
    else
      v_unit_disc := case v_var.diskon_tipe
        when 'persen' then round(v_var.harga_jual * least(v_var.diskon_nilai, 100) / 100)
        when 'rupiah' then least(round(v_var.diskon_nilai), v_var.harga_jual)
        else 0 end;
    end if;

    v_line_gross := v_harga * v_qty;
    if v_manual > v_line_gross - v_unit_disc * v_qty then
      raise exception 'Diskon item % melebihi harga', v_var.p_nama;
    end if;
    v_line_disc := v_unit_disc * v_qty + v_manual;

    v_tracked := v_var.tipe = 'barang' and v_var.lacak_stok and not v_var.is_rx;
    v_new_stok := v_var.stok;
    if v_tracked then
      if v_var.stok < v_qty then
        raise exception 'Stok % tidak cukup (sisa %)', v_var.p_nama || coalesce(' ' || v_var.warna, ''), v_var.stok
          using errcode = 'P0002';
      end if;
      update public.product_variants set stok = stok - v_qty where id = v_var.id returning stok into v_new_stok;
    end if;

    v_gross := v_gross + v_line_gross;
    v_item_disc := v_item_disc + v_line_disc;
    v_manual_total := v_manual_total + v_manual;
    v_default_total := v_default_total + v_unit_disc * v_qty;
    v_poin_item := v_poin_item + coalesce(v_var.p_poin, 0) * v_qty;

    v_lines := v_lines || jsonb_build_object(
      'variant_id', v_var.id, 'nama', v_var.p_nama,
      'label', nullif(concat_ws(' / ', v_var.warna, v_var.ukuran,
                 case when v_var.sph is not null then 'SPH ' || to_char(v_var.sph, 'FMS90.00') end,
                 case when v_var.cyl is not null and v_var.cyl <> 0 then 'CYL ' || to_char(v_var.cyl, 'FMS90.00') end), ''),
      'sku', v_var.sku, 'qty', v_qty, 'harga', v_harga, 'disc', v_line_disc,
      'net', v_line_gross - v_line_disc, 'beli', v_var.harga_beli, 'catatan', nullif(v_item->>'catatan',''),
      'tracked', v_tracked, 'stok_sebelum', v_var.stok, 'stok_sesudah', v_new_stok);
  end loop;

  v_subtotal := v_gross - v_item_disc;
  if v_trx_disc > v_subtotal then raise exception 'Diskon transaksi melebihi subtotal'; end if;

  if v_voucher_id is not null then
    select * into v_voucher from public.vouchers where id = v_voucher_id for update;
    if not found or not v_voucher.aktif then raise exception 'Voucher tidak berlaku'; end if;
    if v_voucher.kuota is not null and v_voucher.terpakai >= v_voucher.kuota then
      raise exception 'Kuota voucher % sudah habis', v_voucher.kode;
    end if;
    v_voucher_disc := case v_voucher.tipe
      when 'persen' then round((v_subtotal - v_trx_disc) * least(v_voucher.nilai, 100) / 100)
      else least(round(v_voucher.nilai), v_subtotal - v_trx_disc) end;
    update public.vouchers set terpakai = terpakai + 1 where id = v_voucher_id;
  end if;

  v_base := v_subtotal - v_trx_disc - v_voucher_disc;

  -- Tukar poin jadi potongan harga
  if v_poin_tukar > 0 then
    if not v_set.poin_aktif then raise exception 'Fitur poin belum diaktifkan'; end if;
    if v_customer is null then raise exception 'Tukar poin wajib memilih pelanggan'; end if;
    if v_cust.poin < v_poin_tukar then raise exception 'Poin % tidak cukup (punya % poin)', v_cust.nama, v_cust.poin; end if;
    v_diskon_poin := v_poin_tukar * v_set.poin_nilai;
    if v_diskon_poin > v_base then raise exception 'Potongan poin melebihi total belanja'; end if;
    v_base := v_base - v_diskon_poin;
  end if;

  -- Kasir: PIN Admin bila diskon manual melebihi batas, atau bila ada harga yang diturunkan
  if v_role = 'kasir' then
    if v_price_down or ((v_manual_total + v_trx_disc) > 0
       and (v_manual_total + v_trx_disc) * 100 > v_set.batas_diskon * greatest(v_gross - v_default_total, 0)) then
      v_approver := public._check_pin(p->>'admin_pin');
      if v_approver is null then
        raise exception 'Diskon atau perubahan harga perlu PIN Admin. PIN salah atau belum diisi.' using errcode = 'P0003';
      end if;
    end if;
  end if;

  -- Biaya tambahan (dari daftar biaya) + ongkir, dihitung dari harga setelah semua potongan
  for v_fee in select f.* from public.fees f
                where f.aktif and f.id in (select (x #>> '{}')::uuid from jsonb_array_elements(coalesce(p->'biaya_ids', '[]'::jsonb)) x)
                order by f.created_at loop
    v_nominal := case v_fee.tipe when 'persen' then round(v_base * v_fee.nilai / 100) else round(v_fee.nilai) end;
    v_biaya := v_biaya + v_nominal;
    v_charges := v_charges || jsonb_build_object('jenis', 'biaya', 'ref_id', v_fee.id, 'nama', v_fee.nama,
      'persen', case when v_fee.tipe = 'persen' then v_fee.nilai end, 'dasar', v_base, 'nominal', v_nominal);
  end loop;
  if v_ongkir > 0 then
    v_biaya := v_biaya + v_ongkir;
    v_charges := v_charges || jsonb_build_object('jenis', 'ongkir', 'ref_id', null, 'nama', 'Ongkir', 'persen', null, 'dasar', 0, 'nominal', v_ongkir);
  end if;

  -- Pajak dari harga setelah potongan + biaya
  for v_tax in select t.* from public.taxes t
                where t.aktif and t.id in (select (x #>> '{}')::uuid from jsonb_array_elements(coalesce(p->'pajak_ids', '[]'::jsonb)) x)
                order by t.created_at loop
    v_nominal := round((v_base + v_biaya) * v_tax.persen / 100);
    v_pajak := v_pajak + v_nominal;
    v_charges := v_charges || jsonb_build_object('jenis', 'pajak', 'ref_id', v_tax.id, 'nama', v_tax.nama,
      'persen', v_tax.persen, 'dasar', v_base + v_biaya, 'nominal', v_nominal);
  end loop;

  v_total := v_base + v_biaya + v_pajak;

  -- Validasi pembayaran (wajib lunas)
  for v_pay in select * from jsonb_array_elements(coalesce(p->'payments', '[]'::jsonb)) loop
    v_amount := round((v_pay->>'jumlah')::numeric);
    if v_amount is null or v_amount <= 0 then raise exception 'Nominal pembayaran tidak valid'; end if;
    select * into v_method from public.payment_methods where id = (v_pay->>'method_id')::uuid and aktif;
    if not found then raise exception 'Metode pembayaran tidak aktif'; end if;
    if v_method.tipe = 'tunai' then
      v_tendered := round(coalesce((v_pay->>'diterima')::numeric, v_amount));
      if v_tendered < v_amount then raise exception 'Uang diterima kurang dari nominal'; end if;
    end if;
    v_paid := v_paid + v_amount;
  end loop;
  if v_paid > v_total then raise exception 'Total pembayaran melebihi tagihan'; end if;
  if v_paid < v_total then
    raise exception 'Pembayaran belum lunas. Kurang %', v_total - v_paid;
  end if;

  -- Poin didapat: poin barang berpoin + poin dari nilai belanja
  if v_customer is not null and v_set.poin_aktif then
    v_poin_dapat := v_poin_item + case when v_set.poin_per_belanja > 0 then floor(v_base / v_set.poin_per_belanja)::int else 0 end;
  end if;

  -- Nomor nota harian SS-YYYYMMDD-0001
  insert into public.daily_counters (tanggal, last) values (v_today, 1)
    on conflict (tanggal) do update set last = public.daily_counters.last + 1
    returning last into v_seq;
  v_no := 'SS-' || to_char(v_today, 'YYYYMMDD') || '-' || lpad(v_seq::text, 4, '0');

  insert into public.transactions (id, no_nota, kasir_id, customer_id, nama_pelanggan, shift_id, subtotal, diskon_item,
      diskon_transaksi, voucher_id, diskon_voucher, total, dibayar, sisa, status_bayar, catatan, diskon_disetujui_oleh,
      pajak, biaya, poin_dipakai, diskon_poin, poin_didapat)
  values (v_id, v_no, v_uid, v_customer, v_nama_pelanggan, v_shift, v_subtotal, v_item_disc, v_trx_disc, v_voucher_id,
      v_voucher_disc, v_total, v_paid, 0, 'lunas', nullif(p->>'catatan',''), v_approver,
      v_pajak, v_biaya, v_poin_tukar, v_diskon_poin, v_poin_dapat)
  returning struk_token into v_token;

  -- Item + alokasi proporsional diskon transaksi, voucher & poin (BR-08)
  v_alloc_pool := v_trx_disc + v_voucher_disc + v_diskon_poin;
  v_alloc_left := v_alloc_pool;
  v_n := jsonb_array_length(v_lines);
  for v_line in select * from jsonb_array_elements(v_lines) loop
    v_i := v_i + 1;
    if v_alloc_pool = 0 or v_subtotal = 0 then
      v_alloc := 0;
    elsif v_i = v_n then
      v_alloc := v_alloc_left;
    else
      v_alloc := least(round(v_alloc_pool * (v_line->>'net')::numeric / v_subtotal), v_alloc_left);
    end if;
    v_alloc_left := v_alloc_left - v_alloc;

    insert into public.transaction_items (transaction_id, variant_id, nama_produk, label_varian, sku, qty,
        harga_jual, diskon_item, diskon_alokasi, total, catatan)
    values (v_id, nullif(v_line->>'variant_id','')::uuid, v_line->>'nama', v_line->>'label', v_line->>'sku',
        (v_line->>'qty')::int, (v_line->>'harga')::numeric, (v_line->>'disc')::numeric, v_alloc,
        (v_line->>'net')::numeric - v_alloc, v_line->>'catatan')
    returning id into v_item_id;
    insert into public.transaction_item_costs (item_id, harga_beli) values (v_item_id, (v_line->>'beli')::numeric);

    if (v_line->>'tracked')::boolean then
      insert into public.stock_movements (variant_id, tipe, qty, stok_sebelum, stok_sesudah, ref_id, alasan)
      values ((v_line->>'variant_id')::uuid, 'sale', -(v_line->>'qty')::int, (v_line->>'stok_sebelum')::int,
          (v_line->>'stok_sesudah')::int, v_id, v_no);
    end if;
  end loop;

  for v_c in select * from jsonb_array_elements(v_charges) loop
    insert into public.transaction_charges (transaction_id, jenis, ref_id, nama, persen, dasar, nominal)
    values (v_id, v_c->>'jenis', nullif(v_c->>'ref_id','')::uuid, v_c->>'nama', nullif(v_c->>'persen','')::numeric,
        (v_c->>'dasar')::numeric, (v_c->>'nominal')::numeric);
  end loop;

  if v_customer is not null and (v_poin_tukar > 0 or v_poin_dapat > 0) then
    update public.customers set poin = poin - v_poin_tukar + v_poin_dapat where id = v_customer;
    if v_poin_tukar > 0 then
      insert into public.point_ledger (customer_id, transaction_id, tipe, poin, keterangan, created_by)
      values (v_customer, v_id, 'tukar', -v_poin_tukar, v_no, v_uid);
    end if;
    if v_poin_dapat > 0 then
      insert into public.point_ledger (customer_id, transaction_id, tipe, poin, keterangan, created_by)
      values (v_customer, v_id, 'dapat', v_poin_dapat, v_no, v_uid);
    end if;
  end if;

  for v_pay in select * from jsonb_array_elements(coalesce(p->'payments', '[]'::jsonb)) loop
    select * into v_method from public.payment_methods where id = (v_pay->>'method_id')::uuid;
    v_amount := round((v_pay->>'jumlah')::numeric);
    v_tendered := case when v_method.tipe = 'tunai' then round(coalesce((v_pay->>'diterima')::numeric, v_amount)) end;
    v_change := coalesce(v_tendered - v_amount, 0);
    v_total_change := v_total_change + v_change;
    insert into public.payments (transaction_id, method_id, metode, tipe_metode, jumlah, diterima, kembalian,
        referensi, jenis, kasir_id, shift_id)
    values (v_id, v_method.id, v_method.nama, v_method.tipe, v_amount, v_tendered, v_change,
        nullif(v_pay->>'referensi',''), 'bayar', v_uid, v_shift);
  end loop;

  return jsonb_build_object('id', v_id, 'no_nota', v_no, 'struk_token', v_token, 'total', v_total,
    'dibayar', v_paid, 'sisa', 0, 'kembalian', v_total_change, 'duplikat', false,
    'pajak', v_pajak, 'biaya', v_biaya, 'poin_didapat', v_poin_dapat);
end $$;

-- Batal transaksi: kembalikan stok, voucher, dan poin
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

-- Ringkasan: penjualan bersih tanpa pajak & biaya (keduanya dilaporkan terpisah)
create or replace function public.report_summary(p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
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
  return r || jsonb_build_object('laba_kotor', (r->>'penjualan_bersih')::numeric - (r->>'hpp')::numeric);
end $$;

-- Struk: rincian pajak, biaya, poin
create or replace function public.get_receipt(p_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'transaksi', jsonb_build_object('no_nota', t.no_nota, 'created_at', t.created_at, 'subtotal', t.subtotal,
       'diskon_item', t.diskon_item, 'diskon_transaksi', t.diskon_transaksi, 'diskon_voucher', t.diskon_voucher,
       'diskon_poin', t.diskon_poin, 'poin_dipakai', t.poin_dipakai, 'poin_didapat', t.poin_didapat,
       'pajak', t.pajak, 'biaya', t.biaya,
       'total', t.total, 'dibayar', t.dibayar, 'sisa', t.sisa, 'status_bayar', t.status_bayar, 'status', t.status,
       'catatan', t.catatan),
    'kasir', (select nama from public.profiles where id = t.kasir_id),
    'pelanggan', coalesce(
        (select jsonb_build_object('nama', c.nama, 'whatsapp', c.whatsapp, 'poin', c.poin) from public.customers c where c.id = t.customer_id),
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
