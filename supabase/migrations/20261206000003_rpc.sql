-- Sweet Stockroom POS: fungsi RPC. Semua validasi role & stok terjadi di database.

create or replace function public._require_staff() returns text
language plpgsql stable security definer set search_path = '' as $$
declare r text := public.auth_role();
begin
  if r is null then raise exception 'Akses ditolak. Silakan masuk kembali.' using errcode = '42501'; end if;
  return r;
end $$;

create or replace function public._require_manager() returns text
language plpgsql stable security definer set search_path = '' as $$
declare r text := public.auth_role();
begin
  if r is null or r not in ('owner','admin') then
    raise exception 'Hanya Owner atau Admin yang boleh melakukan ini.' using errcode = '42501';
  end if;
  return r;
end $$;

-- PIN Admin: cocokkan ke Owner/Admin aktif yang sudah menyetel PIN
create or replace function public._check_pin(p_pin text) returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.profiles
  where aktif and role in ('owner','admin') and pin_hash is not null
    and coalesce(p_pin,'') <> '' and pin_hash = extensions.crypt(p_pin, pin_hash)
  limit 1
$$;

create or replace function public.verify_admin_pin(p_pin text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._require_staff();
  return public._check_pin(p_pin) is not null;
end $$;

create or replace function public.set_my_pin(p_pin text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._require_manager();
  if p_pin !~ '^[0-9]{6}$' then raise exception 'PIN harus 6 digit angka'; end if;
  update public.profiles set pin_hash = extensions.crypt(p_pin, extensions.gen_salt('bf')) where id = auth.uid();
end $$;

-- Halaman setup awal: true bila belum ada user sama sekali
create or replace function public.setup_needed() returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.profiles)
$$;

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
  v_item jsonb;
  v_var record;
  v_qty int;
  v_unit_disc numeric;
  v_manual numeric;
  v_line_gross numeric;
  v_line_disc numeric;
  v_tracked boolean;
  v_new_stok int;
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
  v_item_id uuid;
  v_order jsonb := p->'order';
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

  if v_customer is not null and not exists (select 1 from public.customers where id = v_customer) then
    raise exception 'Pelanggan tidak ditemukan';
  end if;

  -- Kunci baris varian dengan urutan tetap agar tidak deadlock
  perform 1 from public.product_variants
   where id in (select (x->>'variant_id')::uuid from jsonb_array_elements(p->'items') x)
   order by id for update;

  for v_item in select * from jsonb_array_elements(p->'items') loop
    v_qty := (v_item->>'qty')::int;
    if v_qty is null or v_qty <= 0 then raise exception 'Qty harus lebih dari 0'; end if;

    select v.id, v.sku, v.warna, v.ukuran, v.sph, v.cyl, v.is_rx, v.harga_jual, v.stok, v.aktif,
           pr.nama as p_nama, pr.tipe, pr.lacak_stok, pr.diskon_tipe, pr.diskon_nilai, pr.aktif as p_aktif,
           coalesce(c.harga_beli, 0) as harga_beli
      into v_var
      from public.product_variants v
      join public.products pr on pr.id = v.product_id
      left join public.variant_costs c on c.variant_id = v.id
     where v.id = (v_item->>'variant_id')::uuid;
    if not found or not v_var.aktif or not v_var.p_aktif then
      raise exception 'Produk tidak ditemukan atau sudah nonaktif';
    end if;

    v_unit_disc := case v_var.diskon_tipe
      when 'persen' then round(v_var.harga_jual * least(v_var.diskon_nilai, 100) / 100)
      when 'rupiah' then least(round(v_var.diskon_nilai), v_var.harga_jual)
      else 0 end;
    v_line_gross := v_var.harga_jual * v_qty;
    v_manual := round(greatest(coalesce((v_item->>'diskon_manual')::numeric, 0), 0));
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

    v_lines := v_lines || jsonb_build_object(
      'variant_id', v_var.id, 'nama', v_var.p_nama,
      'label', nullif(concat_ws(' / ', v_var.warna, v_var.ukuran,
                 case when v_var.sph is not null then 'SPH ' || to_char(v_var.sph, 'FMS90.00') end,
                 case when v_var.cyl is not null and v_var.cyl <> 0 then 'CYL ' || to_char(v_var.cyl, 'FMS90.00') end), ''),
      'sku', v_var.sku, 'qty', v_qty, 'harga', v_var.harga_jual, 'disc', v_line_disc,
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

  v_total := v_subtotal - v_trx_disc - v_voucher_disc;

  -- Batas diskon kasir: diskon manual (item + transaksi) dibanding harga setelah diskon bawaan
  if v_role = 'kasir' and (v_manual_total + v_trx_disc) > 0 then
    if (v_manual_total + v_trx_disc) * 100 > v_set.batas_diskon * greatest(v_gross - v_default_total, 0) then
      v_approver := public._check_pin(p->>'admin_pin');
      if v_approver is null then
        raise exception 'Diskon melebihi batas kasir. PIN Admin salah atau belum diisi.' using errcode = 'P0003';
      end if;
    end if;
  end if;

  -- Validasi pembayaran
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
  if v_paid < v_total and v_customer is null then
    raise exception 'Pembayaran sebagian (DP) wajib memilih pelanggan';
  end if;
  if jsonb_typeof(v_order) = 'object' and v_customer is null then
    raise exception 'Pesanan kacamata wajib memilih pelanggan';
  end if;

  -- Nomor nota harian SS-YYYYMMDD-0001
  insert into public.daily_counters (tanggal, last) values (v_today, 1)
    on conflict (tanggal) do update set last = public.daily_counters.last + 1
    returning last into v_seq;
  v_no := 'SS-' || to_char(v_today, 'YYYYMMDD') || '-' || lpad(v_seq::text, 4, '0');

  insert into public.transactions (id, no_nota, kasir_id, customer_id, shift_id, subtotal, diskon_item,
      diskon_transaksi, voucher_id, diskon_voucher, total, dibayar, sisa, status_bayar, catatan, diskon_disetujui_oleh)
  values (v_id, v_no, v_uid, v_customer, v_shift, v_subtotal, v_item_disc, v_trx_disc, v_voucher_id,
      v_voucher_disc, v_total, v_paid, v_total - v_paid,
      case when v_paid >= v_total then 'lunas' else 'belum_lunas' end,
      nullif(p->>'catatan',''), v_approver)
  returning struk_token into v_token;

  -- Item + alokasi proporsional diskon transaksi & voucher (BR-08)
  v_alloc_pool := v_trx_disc + v_voucher_disc;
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
    values (v_id, (v_line->>'variant_id')::uuid, v_line->>'nama', v_line->>'label', v_line->>'sku',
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

  if jsonb_typeof(v_order) = 'object' then
    insert into public.orders (transaction_id, customer_id, prescription_id, estimasi_ambil, catatan_lab)
    values (v_id, v_customer, nullif(v_order->>'prescription_id','')::uuid,
        nullif(v_order->>'estimasi_ambil','')::date, nullif(v_order->>'catatan_lab',''));
  end if;

  return jsonb_build_object('id', v_id, 'no_nota', v_no, 'struk_token', v_token, 'total', v_total,
    'dibayar', v_paid, 'sisa', v_total - v_paid, 'kembalian', v_total_change, 'duplikat', false);
end $$;

-- Pelunasan piutang / DP (KSR-18)
create or replace function public.add_payment(p_transaction_id uuid, p_payments jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_trx public.transactions;
  v_shift uuid;
  v_set public.store_settings;
  v_pay jsonb;
  v_method public.payment_methods;
  v_amount numeric;
  v_tendered numeric;
  v_sum numeric := 0;
  v_change numeric := 0;
begin
  perform public._require_staff();
  select * into v_trx from public.transactions where id = p_transaction_id for update;
  if not found then raise exception 'Transaksi tidak ditemukan'; end if;
  if v_trx.status <> 'selesai' then raise exception 'Transaksi sudah dibatalkan'; end if;
  if v_trx.sisa <= 0 then raise exception 'Transaksi sudah lunas'; end if;

  select * into v_set from public.store_settings where id = 1;
  select id into v_shift from public.shifts where kasir_id = v_uid and ditutup is null;
  if v_set.shift_aktif and v_shift is null then raise exception 'Buka shift terlebih dahulu'; end if;

  if jsonb_typeof(p_payments) is distinct from 'array' or jsonb_array_length(p_payments) = 0 then
    raise exception 'Isi nominal pembayaran';
  end if;

  for v_pay in select * from jsonb_array_elements(p_payments) loop
    v_amount := round((v_pay->>'jumlah')::numeric);
    if v_amount is null or v_amount <= 0 then raise exception 'Nominal pembayaran tidak valid'; end if;
    select * into v_method from public.payment_methods where id = (v_pay->>'method_id')::uuid and aktif;
    if not found then raise exception 'Metode pembayaran tidak aktif'; end if;
    v_tendered := case when v_method.tipe = 'tunai' then round(coalesce((v_pay->>'diterima')::numeric, v_amount)) end;
    if v_tendered is not null and v_tendered < v_amount then raise exception 'Uang diterima kurang dari nominal'; end if;
    v_sum := v_sum + v_amount;
    if v_sum > v_trx.sisa then raise exception 'Pembayaran melebihi sisa tagihan'; end if;
    v_change := v_change + coalesce(v_tendered - v_amount, 0);
    insert into public.payments (transaction_id, method_id, metode, tipe_metode, jumlah, diterima, kembalian,
        referensi, jenis, kasir_id, shift_id)
    values (v_trx.id, v_method.id, v_method.nama, v_method.tipe, v_amount, v_tendered,
        coalesce(v_tendered - v_amount, 0), nullif(v_pay->>'referensi',''), 'pelunasan', v_uid, v_shift);
  end loop;

  update public.transactions
     set dibayar = dibayar + v_sum, sisa = sisa - v_sum,
         status_bayar = case when sisa - v_sum <= 0 then 'lunas' else 'belum_lunas' end
   where id = v_trx.id
   returning * into v_trx;

  return jsonb_build_object('id', v_trx.id, 'no_nota', v_trx.no_nota, 'struk_token', v_trx.struk_token,
    'dibayar', v_sum, 'sisa', v_trx.sisa, 'kembalian', v_change);
end $$;

-- Pembatalan oleh Owner/Admin (TRX-03, BR-09)
create or replace function public.cancel_transaction(p_id uuid, p_alasan text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_trx public.transactions;
  m record;
  v_after int;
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
  update public.orders set status = 'batal' where transaction_id = p_id;
  update public.transactions
     set status = 'batal', alasan_batal = p_alasan, dibatalkan_oleh = auth.uid(), dibatalkan_at = now()
   where id = p_id;
end $$;

create or replace function public.set_order_status(p_id uuid, p_status text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_sisa numeric; v_trx_status text;
begin
  perform public._require_staff();
  if p_status not in ('diproses','siap','selesai','batal') then raise exception 'Status tidak dikenal'; end if;
  select t.sisa, t.status into v_sisa, v_trx_status
    from public.orders o join public.transactions t on t.id = o.transaction_id where o.id = p_id;
  if not found then raise exception 'Pesanan tidak ditemukan'; end if;
  if v_trx_status = 'batal' then raise exception 'Transaksi pesanan ini sudah dibatalkan'; end if;
  if p_status = 'selesai' and v_sisa > 0 then
    raise exception 'Pesanan belum lunas. Terima pelunasan dulu sebelum menandai Selesai.';
  end if;
  if p_status = 'batal' and public.auth_role() = 'kasir' then
    raise exception 'Pembatalan pesanan dilakukan Admin lewat pembatalan transaksi';
  end if;
  update public.orders set status = p_status where id = p_id;
end $$;

-- ===== Stok =====
create or replace function public.stock_in(p_variant uuid, p_qty int, p_harga_beli numeric, p_catatan text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_before int; v_after int;
begin
  perform public._require_manager();
  if p_qty is null or p_qty <= 0 then raise exception 'Qty stok masuk harus lebih dari 0'; end if;
  if p_harga_beli is not null and p_harga_beli < 0 then raise exception 'Harga beli tidak boleh negatif'; end if;
  select stok into v_before from public.product_variants where id = p_variant for update;
  if not found then raise exception 'Varian tidak ditemukan'; end if;
  update public.product_variants set stok = stok + p_qty where id = p_variant returning stok into v_after;
  if p_harga_beli is not null then
    insert into public.variant_costs (variant_id, harga_beli) values (p_variant, round(p_harga_beli))
      on conflict (variant_id) do update set harga_beli = excluded.harga_beli;
  end if;
  insert into public.stock_movements (variant_id, tipe, qty, stok_sebelum, stok_sesudah, harga_beli, alasan)
  values (p_variant, 'in', p_qty, v_before, v_after, round(p_harga_beli), nullif(btrim(p_catatan), ''));
end $$;

create or replace function public.adjust_stock(p_variant uuid, p_delta int, p_alasan text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_before int; v_after int;
begin
  perform public._require_manager();
  if coalesce(btrim(p_alasan), '') = '' then raise exception 'Alasan penyesuaian wajib diisi'; end if;
  if p_delta is null or p_delta = 0 then raise exception 'Jumlah penyesuaian tidak boleh 0'; end if;
  select stok into v_before from public.product_variants where id = p_variant for update;
  if not found then raise exception 'Varian tidak ditemukan'; end if;
  if v_before + p_delta < 0 then raise exception 'Stok tidak boleh negatif (stok sekarang %)', v_before; end if;
  update public.product_variants set stok = stok + p_delta where id = p_variant returning stok into v_after;
  insert into public.stock_movements (variant_id, tipe, qty, stok_sebelum, stok_sesudah, alasan)
  values (p_variant, 'adjust', p_delta, v_before, v_after, p_alasan);
end $$;

-- Stok awal saat produk baru dibuat dari form (dicatat sebagai stok masuk)
create or replace function public.set_initial_stock(p_variant uuid, p_qty int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public._require_manager();
  if p_qty is null or p_qty <= 0 then return; end if;
  if exists (select 1 from public.stock_movements where variant_id = p_variant) then
    raise exception 'Varian sudah punya riwayat stok. Gunakan Stok Masuk.';
  end if;
  perform public.stock_in(p_variant, p_qty, null, 'Stok awal');
end $$;

create or replace function public.low_stock(p_limit int default 50)
returns table (variant_id uuid, product_id uuid, nama text, warna text, ukuran text, sku text, stok int, stok_min int)
language sql stable security definer set search_path = '' as $$
  select v.id, p.id, p.nama, v.warna, v.ukuran, v.sku, v.stok, v.stok_min
  from public.product_variants v join public.products p on p.id = v.product_id
  where public.is_staff() and v.aktif and p.aktif and p.tipe = 'barang' and p.lacak_stok and not v.is_rx
    and v.stok <= v.stok_min
  order by v.stok, p.nama
  limit p_limit
$$;

-- ===== Shift =====
create or replace function public.open_shift(p_kas_awal numeric) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform public._require_staff();
  if exists (select 1 from public.shifts where kasir_id = auth.uid() and ditutup is null) then
    raise exception 'Shift Anda masih terbuka';
  end if;
  insert into public.shifts (kasir_id, kas_awal) values (auth.uid(), round(greatest(coalesce(p_kas_awal, 0), 0)))
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.shift_recap(p_shift uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_s public.shifts; v_methods jsonb; v_cash numeric; v_count int; v_total numeric;
begin
  perform public._require_staff();
  select * into v_s from public.shifts where id = p_shift;
  if not found then raise exception 'Shift tidak ditemukan'; end if;
  if v_s.kasir_id <> auth.uid() and not public.is_manager() then raise exception 'Akses ditolak' using errcode = '42501'; end if;

  select coalesce(jsonb_agg(jsonb_build_object('metode', metode, 'tipe', tipe_metode, 'jumlah', jumlah, 'transaksi', n) order by metode), '[]'::jsonb)
    into v_methods
    from (select py.metode, py.tipe_metode, sum(py.jumlah) jumlah, count(distinct py.transaction_id) n
            from public.payments py join public.transactions t on t.id = py.transaction_id
           where py.shift_id = p_shift and t.status = 'selesai'
           group by py.metode, py.tipe_metode) x;
  select coalesce(sum(py.jumlah), 0) into v_cash
    from public.payments py join public.transactions t on t.id = py.transaction_id
   where py.shift_id = p_shift and t.status = 'selesai' and py.tipe_metode = 'tunai';
  select count(*), coalesce(sum(total), 0) into v_count, v_total
    from public.transactions where shift_id = p_shift and status = 'selesai';

  return jsonb_build_object('shift', to_jsonb(v_s), 'metode', v_methods, 'tunai', v_cash,
    'kas_seharusnya', v_s.kas_awal + v_cash, 'transaksi', v_count, 'penjualan', v_total);
end $$;

create or replace function public.close_shift(p_kas_fisik numeric, p_catatan text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_recap jsonb;
begin
  perform public._require_staff();
  select id into v_id from public.shifts where kasir_id = auth.uid() and ditutup is null for update;
  if v_id is null then raise exception 'Tidak ada shift yang terbuka'; end if;
  if p_kas_fisik is null or p_kas_fisik < 0 then raise exception 'Isi jumlah uang fisik di laci'; end if;
  v_recap := public.shift_recap(v_id);
  update public.shifts
     set ditutup = now(), kas_akhir_fisik = round(p_kas_fisik),
         kas_seharusnya = (v_recap->>'kas_seharusnya')::numeric, catatan = nullif(btrim(p_catatan), '')
   where id = v_id;
  return public.shift_recap(v_id);
end $$;

-- ===== Struk publik (link digital) =====
create or replace function public.get_receipt(p_token uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'transaksi', jsonb_build_object('no_nota', t.no_nota, 'created_at', t.created_at, 'subtotal', t.subtotal,
       'diskon_item', t.diskon_item, 'diskon_transaksi', t.diskon_transaksi, 'diskon_voucher', t.diskon_voucher,
       'total', t.total, 'dibayar', t.dibayar, 'sisa', t.sisa, 'status_bayar', t.status_bayar, 'status', t.status,
       'catatan', t.catatan),
    'kasir', (select nama from public.profiles where id = t.kasir_id),
    'pelanggan', (select jsonb_build_object('nama', c.nama, 'whatsapp', c.whatsapp) from public.customers c where c.id = t.customer_id),
    'voucher', (select kode from public.vouchers where id = t.voucher_id),
    'items', (select coalesce(jsonb_agg(jsonb_build_object('nama', i.nama_produk, 'label', i.label_varian, 'qty', i.qty,
        'harga', i.harga_jual, 'diskon', i.diskon_item, 'total', i.total + i.diskon_alokasi, 'catatan', i.catatan) order by i.id), '[]')
        from public.transaction_items i where i.transaction_id = t.id),
    'payments', (select coalesce(jsonb_agg(jsonb_build_object('metode', py.metode, 'jumlah', py.jumlah, 'diterima', py.diterima,
        'kembalian', py.kembalian, 'jenis', py.jenis, 'referensi', py.referensi, 'created_at', py.created_at) order by py.created_at), '[]')
        from public.payments py where py.transaction_id = t.id),
    'pesanan', (select jsonb_build_object('estimasi_ambil', o.estimasi_ambil, 'status', o.status) from public.orders o where o.transaction_id = t.id),
    'toko', (select jsonb_build_object('nama', s.nama_toko, 'alamat', s.alamat, 'whatsapp', s.whatsapp,
        'instagram', s.instagram, 'logo_url', s.logo_url, 'footer', s.footer_struk, 'ukuran_kertas', s.ukuran_kertas)
        from public.store_settings s where s.id = 1))
  from public.transactions t where t.struk_token = p_token
$$;

-- ===== Laporan (Owner/Admin) =====
-- Batas periode dikirim sebagai timestamptz (awal hari WIB s.d. awal hari berikutnya)
create or replace function public.report_summary(p_from timestamptz, p_to timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  perform public._require_manager();
  select jsonb_build_object(
    'transaksi', count(*),
    'penjualan_kotor', coalesce(sum(t.subtotal + t.diskon_item), 0),
    'diskon', coalesce(sum(t.diskon_item + t.diskon_transaksi + t.diskon_voucher), 0),
    'penjualan_bersih', coalesce(sum(t.total), 0),
    'item', coalesce((select sum(i.qty) from public.transaction_items i join public.transactions x on x.id = i.transaction_id
                 where x.status = 'selesai' and x.created_at >= p_from and x.created_at < p_to), 0),
    'hpp', coalesce((select sum(c.harga_beli * i.qty) from public.transaction_items i
                 join public.transaction_item_costs c on c.item_id = i.id
                 join public.transactions x on x.id = i.transaction_id
                 where x.status = 'selesai' and x.created_at >= p_from and x.created_at < p_to), 0),
    'piutang', (select coalesce(sum(sisa), 0) from public.transactions where status = 'selesai' and sisa > 0),
    'harga_beli_kosong', (select count(*) from public.product_variants v join public.products p on p.id = v.product_id
                 left join public.variant_costs c on c.variant_id = v.id
                 where v.aktif and p.aktif and p.tipe = 'barang' and coalesce(c.harga_beli, 0) <= 1))
  into r
  from public.transactions t
  where t.status = 'selesai' and t.created_at >= p_from and t.created_at < p_to;
  return r || jsonb_build_object('laba_kotor', (r->>'penjualan_bersih')::numeric - (r->>'hpp')::numeric);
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
      join public.transaction_item_costs c on c.item_id = i.id group by t.d)
  select t.d, count(*), sum(t.subtotal + t.diskon_item), sum(t.diskon_item + t.diskon_transaksi + t.diskon_voucher),
         sum(t.total), coalesce(max(h.hpp), 0), sum(t.total) - coalesce(max(h.hpp), 0)
  from t left join h on h.d = t.d group by t.d order by t.d;
end $$;

create or replace function public.report_items(p_from timestamptz, p_to timestamptz)
returns table (variant_id uuid, nama text, label text, kategori text, qty bigint, kotor numeric, bersih numeric, hpp numeric, laba numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._require_manager();
  return query
  select i.variant_id, max(i.nama_produk), max(i.label_varian), max(cat.nama), sum(i.qty)::bigint,
         sum(i.harga_jual * i.qty), sum(i.total), sum(c.harga_beli * i.qty), sum(i.total) - sum(c.harga_beli * i.qty)
  from public.transaction_items i
  join public.transactions t on t.id = i.transaction_id
  join public.transaction_item_costs c on c.item_id = i.id
  left join public.product_variants v on v.id = i.variant_id
  left join public.products p on p.id = v.product_id
  left join public.categories cat on cat.id = p.category_id
  where t.status = 'selesai' and t.created_at >= p_from and t.created_at < p_to
  group by i.variant_id
  order by sum(i.total) desc;
end $$;

create or replace function public.report_categories(p_from timestamptz, p_to timestamptz)
returns table (kategori text, qty bigint, bersih numeric, hpp numeric, laba numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._require_manager();
  return query
  select coalesce(r.kategori, 'Tanpa kategori'), sum(r.qty)::bigint, sum(r.bersih), sum(r.hpp), sum(r.laba)
  from public.report_items(p_from, p_to) r group by 1 order by 3 desc;
end $$;

create or replace function public.report_methods(p_from timestamptz, p_to timestamptz)
returns table (metode text, jenis text, transaksi bigint, jumlah numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._require_manager();
  return query
  select py.metode, py.jenis, count(distinct py.transaction_id), sum(py.jumlah)
  from public.payments py join public.transactions t on t.id = py.transaction_id
  where t.status = 'selesai' and py.created_at >= p_from and py.created_at < p_to
  group by py.metode, py.jenis order by sum(py.jumlah) desc;
end $$;

create or replace function public.report_cashiers(p_from timestamptz, p_to timestamptz)
returns table (kasir_id uuid, nama text, transaksi bigint, bersih numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public._require_manager();
  return query
  select t.kasir_id, max(pr.nama), count(*), sum(t.total)
  from public.transactions t left join public.profiles pr on pr.id = t.kasir_id
  where t.status = 'selesai' and t.created_at >= p_from and t.created_at < p_to
  group by t.kasir_id order by sum(t.total) desc;
end $$;

-- ===== Import Kasir Pintar (PRD-08..10, PRD-15) =====
create or replace function public.import_products(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_prod jsonb; v_var jsonb;
  v_cat uuid; v_brand uuid; v_pid uuid; v_vid uuid;
  v_ok int := 0; v_skip jsonb := '[]'::jsonb; v_stok int; v_batch uuid;
begin
  perform public._require_manager();
  for v_prod in select * from jsonb_array_elements(coalesce(p->'products', '[]'::jsonb)) loop
    v_cat := null; v_brand := null;
    if coalesce(v_prod->>'kategori', '') <> '' then
      insert into public.categories (nama) values (v_prod->>'kategori') on conflict (nama) do nothing;
      select id into v_cat from public.categories where nama = v_prod->>'kategori';
    end if;
    if coalesce(v_prod->>'brand', '') <> '' then
      insert into public.brands (nama) values (v_prod->>'brand') on conflict (nama) do nothing;
      select id into v_brand from public.brands where nama = v_prod->>'brand';
    end if;

    select id into v_pid from public.products
     where lower(nama) = lower(v_prod->>'nama') and category_id is not distinct from v_cat limit 1;
    if v_pid is null then
      insert into public.products (nama, category_id, brand_id, tipe, lacak_stok, favorit, aktif, diskon_tipe,
          diskon_nilai, letak_rak, keterangan, lensa_indeks, lensa_jenis)
      values (v_prod->>'nama', v_cat, v_brand, coalesce(v_prod->>'tipe', 'barang'),
          coalesce((v_prod->>'lacak_stok')::boolean, true), coalesce((v_prod->>'favorit')::boolean, false),
          coalesce((v_prod->>'aktif')::boolean, true), nullif(v_prod->>'diskon_tipe', ''),
          coalesce((v_prod->>'diskon_nilai')::numeric, 0), nullif(v_prod->>'letak_rak', ''),
          nullif(v_prod->>'keterangan', ''), nullif(v_prod->>'lensa_indeks', ''), nullif(v_prod->>'lensa_jenis', ''))
      returning id into v_pid;
    end if;

    for v_var in select * from jsonb_array_elements(coalesce(v_prod->'variants', '[]'::jsonb)) loop
      if exists (select 1 from public.product_variants where sku = upper(btrim(v_var->>'sku'))) then
        v_skip := v_skip || jsonb_build_object('sku', v_var->>'sku', 'alasan', 'SKU sudah ada');
        continue;
      end if;
      v_stok := greatest(coalesce((v_var->>'stok')::int, 0), 0);
      insert into public.product_variants (product_id, warna, ukuran, sku, barcode, kode_lama, sph, cyl, is_rx,
          harga_jual, stok, stok_min)
      values (v_pid, nullif(v_var->>'warna', ''), nullif(v_var->>'ukuran', ''), v_var->>'sku',
          nullif(v_var->>'barcode', ''), nullif(v_var->>'kode_lama', ''), (v_var->>'sph')::numeric,
          (v_var->>'cyl')::numeric, coalesce((v_var->>'is_rx')::boolean, false),
          greatest(coalesce((v_var->>'harga_jual')::numeric, 0), 0), v_stok,
          greatest(coalesce((v_var->>'stok_min')::int, 0), 0))
      returning id into v_vid;
      insert into public.variant_costs (variant_id, harga_beli)
      values (v_vid, greatest(coalesce((v_var->>'harga_beli')::numeric, 0), 0));
      if v_stok > 0 then
        insert into public.stock_movements (variant_id, tipe, qty, stok_sebelum, stok_sesudah, alasan)
        values (v_vid, 'import', v_stok, 0, v_stok, 'Import ' || coalesce(p->>'nama_file', 'file'));
      end if;
      v_ok := v_ok + 1;
    end loop;
  end loop;

  insert into public.import_batches (nama_file, jumlah_baris, berhasil, gagal, detail)
  values (p->>'nama_file', coalesce((p->>'jumlah_baris')::int, 0), v_ok,
      jsonb_array_length(v_skip) + coalesce((p->>'gagal_parse')::int, 0), jsonb_build_object('dilewati', v_skip))
  returning id into v_batch;

  return jsonb_build_object('batch_id', v_batch, 'berhasil', v_ok, 'dilewati', v_skip);
end $$;

-- ===== Hak eksekusi =====
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on function public.get_receipt(uuid) to anon;
grant execute on function public.setup_needed() to anon;
revoke execute on function public._check_pin(text) from authenticated;
revoke execute on function public.handle_new_user() from authenticated;
