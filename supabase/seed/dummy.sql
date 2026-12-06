-- =====================================================================
-- DATA DUMMY untuk mencoba aplikasi Sweet Stockroom POS.
-- Semua baris diberi penanda "DATA DUMMY" (produk.keterangan, pelanggan.catatan,
-- transaksi.catatan, voucher.nama). Hapus dengan supabase/seed/hapus-dummy.sql.
--
-- Jalankan di SQL Editor Supabase SETELAH akun Owner dibuat (lewat /setup).
-- Transaksi dibuat lewat RPC yang sama dengan layar kasir (stok, nota, diskon, HPP),
-- lalu tanggalnya disebar ke 21 hari terakhir supaya grafik dan laporan berisi.
-- =====================================================================
do $$
declare
  v_owner uuid;
  c_frame uuid; c_sun uuid; c_lensa uuid; c_aks uuid; c_jasa uuid;
  b_house uuid;
  p uuid; v uuid;
  m_tunai uuid; m_qris uuid; m_tf uuid; m_edc uuid;
  v_cust uuid[] := '{}'; v_rx uuid[] := '{}';
  v_frames uuid[] := '{}'; v_lens uuid[] := '{}'; v_aks uuid[] := '{}'; v_jasa uuid[] := '{}';
  v_vouch uuid;
  r jsonb; v_items jsonb; v_pay jsonb; v_order jsonb;
  v_total numeric; v_line numeric; v_qty int; v_pick uuid; v_cid uuid;
  v_day date; v_ts timestamptz; v_seq int; v_trx uuid; v_method uuid;
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  i int; j int; k int; n int;
  sph numeric;
begin
  select id into v_owner from public.profiles where role = 'owner' and aktif order by created_at limit 1;
  if v_owner is null then raise exception 'Buat akun Owner dulu lewat /setup, lalu jalankan seed ini.'; end if;
  if exists (select 1 from public.products where keterangan = 'DATA DUMMY') then
    raise exception 'Data dummy sudah ada. Jalankan hapus-dummy.sql dulu bila ingin mengulang.';
  end if;
  -- jalankan RPC sebagai Owner
  perform set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  perform setseed(0.42);

  select id into c_frame from public.categories where nama = 'Frame Optik';
  select id into c_sun from public.categories where nama = 'Sunglasses';
  select id into c_lensa from public.categories where nama = 'Lensa';
  select id into c_aks from public.categories where nama = 'Aksesoris';
  select id into c_jasa from public.categories where nama = 'Jasa';
  insert into public.brands (nama) values ('Sweet Stockroom') on conflict (nama) do nothing;
  select id into b_house from public.brands where nama = 'Sweet Stockroom';
  select id into m_tunai from public.payment_methods where tipe = 'tunai' order by urutan limit 1;
  select id into m_qris from public.payment_methods where tipe = 'qris' order by urutan limit 1;
  select id into m_tf from public.payment_methods where tipe = 'transfer' order by urutan limit 1;
  select id into m_edc from public.payment_methods where tipe = 'edc' order by urutan limit 1;

  -- ---------- Frame & sunglasses: model + varian warna ----------
  for r in select * from jsonb_array_elements('[
    {"nama":"BRIEL","cat":"frame","bentuk":"Kotak","material":"Acetate","jual":249900,"beli":120000,"disk":15,"fav":true,"rak":"Etalase A1",
     "var":[["Hitam Clear","BRIEL04",8],["Coklat","BRIEL05",6],["Tortoise","BRIEL06",4]]},
    {"nama":"COREN","cat":"frame","bentuk":"Bulat","material":"Metal","jual":289900,"beli":140000,"disk":0,"fav":true,"rak":"Etalase A2",
     "var":[["Hitam Gradasi","COREN01",5],["Gold","COREN02",3]]},
    {"nama":"DANTE","cat":"frame","bentuk":"Persegi panjang","material":"TR90","jual":199900,"beli":95000,"disk":0,"fav":false,"rak":"Etalase A3",
     "var":[["Silver","DANTE01",7],["Hitam Doff","DANTE02",9]]},
    {"nama":"MIRA","cat":"frame","bentuk":"Bulat","material":"Titanium","jual":349900,"beli":175000,"disk":10,"fav":false,"rak":"Etalase B1",
     "var":[["Rose Gold","MIRA01",4],["Gold","MIRA02",2]]},
    {"nama":"BRIEL SUN","cat":"sun","bentuk":"Kotak","material":"Acetate","jual":299900,"beli":150000,"disk":0,"fav":false,"rak":"Etalase C1",
     "var":[["Abu","BRIEL03",5],["Hitam","BRIEL07",6]]},
    {"nama":"KAIRO SUN Polarized","cat":"sun","bentuk":"Aviator","material":"Metal","jual":379900,"beli":190000,"disk":0,"fav":true,"rak":"Etalase C2",
     "var":[["Hitam","KAIRO01",4],["Hijau","KAIRO02",3]]}
  ]'::jsonb) loop
    insert into public.products (nama, category_id, brand_id, bentuk, material, favorit, diskon_tipe, diskon_nilai, letak_rak, keterangan)
    values (r->>'nama', case when r->>'cat' = 'sun' then c_sun else c_frame end, b_house, r->>'bentuk', r->>'material',
            (r->>'fav')::boolean, case when (r->>'disk')::int > 0 then 'persen' end, (r->>'disk')::numeric, r->>'rak', 'DATA DUMMY')
    returning id into p;
    for j in 0 .. jsonb_array_length(r->'var') - 1 loop
      insert into public.product_variants (product_id, warna, sku, kode_lama, harga_jual, stok_min)
      values (p, r->'var'->j->>0, r->'var'->j->>1, r->'var'->j->>1, (r->>'jual')::numeric, 2)
      returning id into v;
      insert into public.variant_costs (variant_id, harga_beli) values (v, (r->>'beli')::numeric);
      perform public.stock_in(v, (r->'var'->j->>2)::int, null, 'Stok awal (dummy)');
      v_frames := v_frames || v;
    end loop;
  end loop;

  -- ---------- Lensa: induk per indeks + jenis, varian per SPH/CYL, tidak lacak stok ----------
  insert into public.products (nama, category_id, lacak_stok, favorit, lensa_indeks, lensa_jenis, keterangan)
  values ('Lensa 1.56 Bluechromic SD', c_lensa, false, true, '1.56', 'Bluechromic SD', 'DATA DUMMY') returning id into p;
  for i in 0 .. 12 loop
    sph := -0.5 * i;
    insert into public.product_variants (product_id, sku, kode_lama, sph, harga_jual)
    values (p, '156BCSD' || to_char(sph * 100, 'FMS000'), '156BCSD' || to_char(sph * 100, 'FMS000'), sph, 350000) returning id into v;
    insert into public.variant_costs values (v, 150000);
    v_lens := v_lens || v;
  end loop;
  for i in 1 .. 4 loop
    sph := -1.0 * i;
    insert into public.product_variants (product_id, sku, sph, cyl, harga_jual)
    values (p, '156BCSD' || to_char(sph * 100, 'FMS000') || 'C-1', sph, -1, 400000) returning id into v;
    insert into public.variant_costs values (v, 170000);
  end loop;

  insert into public.products (nama, category_id, lacak_stok, lensa_indeks, lensa_jenis, keterangan)
  values ('Lensa 1.61 Blueray', c_lensa, false, '1.61', 'Blueray', 'DATA DUMMY') returning id into p;
  for i in 0 .. 6 loop
    sph := -1.0 * i;
    insert into public.product_variants (product_id, sku, sph, harga_jual)
    values (p, '161BR' || to_char(sph * 100, 'FMS000'), sph, 450000) returning id into v;
    insert into public.variant_costs values (v, 200000);
    v_lens := v_lens || v;
  end loop;

  insert into public.products (nama, category_id, lacak_stok, lensa_indeks, lensa_jenis, keterangan)
  values ('Lensa 1.67 Blueray SD', c_lensa, false, '1.67', 'Blueray SD', 'DATA DUMMY') returning id into p;
  for r in select * from jsonb_array_elements('[[-8,0,false],[-10,-6,true],[-12,-2,true]]'::jsonb) loop
    insert into public.product_variants (product_id, sku, sph, cyl, is_rx, harga_jual)
    values (p, '167BRSD' || ((r->>0)::int * 100)::text || case when (r->>1)::int <> 0 then 'C' || (r->>1) else '' end
               || case when (r->>2)::boolean then 'RX' else '' end,
            (r->>0)::numeric, nullif((r->>1)::numeric, 0), (r->>2)::boolean, case when (r->>2)::boolean then 850000 else 650000 end)
    returning id into v;
    insert into public.variant_costs values (v, case when (r->>2)::boolean then 400000 else 300000 end);
  end loop;

  -- ---------- Aksesoris (ada yang menipis & habis) ----------
  for r in select * from jsonb_array_elements('[
    ["Leather Case","LEATHERCASE",25000,10000,30,5],
    ["Lens Cleaner Spray","LENSCLEANERSPRAY",20000,7000,40,5],
    ["Tali Kacamata","TALIKACAMATA",15000,5000,3,5],
    ["Kain Microfiber","MICROFIBER",10000,3000,0,10]
  ]'::jsonb) loop
    insert into public.products (nama, category_id, keterangan) values (r->>0, c_aks, 'DATA DUMMY') returning id into p;
    insert into public.product_variants (product_id, sku, kode_lama, harga_jual, stok_min)
    values (p, r->>1, lower(r->>1), (r->>2)::numeric, (r->>5)::int) returning id into v;
    insert into public.variant_costs values (v, (r->>3)::numeric);
    if (r->>4)::int > 0 then perform public.stock_in(v, (r->>4)::int, null, 'Stok awal (dummy)'); end if;
    v_aks := v_aks || v;
  end loop;

  -- ---------- Jasa ----------
  for r in select * from jsonb_array_elements('[["Jasa Pasang Lensa","JASAPASANG",50000],["Servis & Setel Frame","JASASERVIS",35000]]'::jsonb) loop
    insert into public.products (nama, category_id, tipe, lacak_stok, keterangan) values (r->>0, c_jasa, 'jasa', false, 'DATA DUMMY') returning id into p;
    insert into public.product_variants (product_id, sku, harga_jual) values (p, r->>1, (r->>2)::numeric) returning id into v;
    insert into public.variant_costs values (v, 0);
    v_jasa := v_jasa || v;
  end loop;

  -- ---------- Pelanggan + resep (nama fiktif, nomor 0811-0000-00xx tidak aktif) ----------
  for r in select * from jsonb_array_elements('["Rina Kartika","Bayu Pratama","Sari Wulandari","Dimas Anggara","Nadia Putri","Hendra Wijaya","Ayu Lestari","Fajar Nugroho"]'::jsonb) loop
    insert into public.customers (nama, whatsapp, catatan)
    values (r #>> '{}', '628110000' || lpad((coalesce(array_length(v_cust, 1), 0) + 1)::text, 4, '0') , 'DATA DUMMY')
    returning id into v_cid;
    v_cust := v_cust || v_cid;
  end loop;
  for i in 1 .. 5 loop
    insert into public.prescriptions (customer_id, tanggal, sumber, od_sph, od_cyl, od_axis, os_sph, os_cyl, os_axis, pd, catatan, created_by)
    values (v_cust[i], v_today - (i * 3), (array['toko','dokter','toko','kacamata_lama','toko'])[i],
            -0.25 * (i + 3), case when i % 2 = 0 then -0.5 end, case when i % 2 = 0 then 90 + i * 10 end,
            -0.25 * (i + 2), case when i % 2 = 0 then -0.75 end, case when i % 2 = 0 then 80 + i * 10 end,
            60 + i, 'DATA DUMMY', v_owner)
    returning id into v_pick;
    v_rx := v_rx || v_pick;
  end loop;

  -- ---------- Voucher ----------
  insert into public.vouchers (kode, nama, tipe, nilai, kuota) values ('COUPON20', 'Potongan 20% (dummy)', 'persen', 20, 197) returning id into v_vouch;
  insert into public.vouchers (kode, nama, tipe, nilai, kuota) values ('HEMAT50K', 'Potongan Rp50.000 (dummy)', 'rupiah', 50000, null);

  -- ---------- Transaksi 21 hari terakhir ----------
  for n in 1 .. 42 loop
    v_day := v_today - (20 - ((n - 1) / 2));
    v_ts := (v_day::timestamp + make_interval(hours => 9 + floor(random() * 11)::int, mins => floor(random() * 60)::int)) at time zone 'Asia/Jakarta';
    v_items := '[]'; v_total := 0; v_order := null; v_cid := null;

    -- 1 frame atau sunglasses (bila stok ada) + kadang lensa/aksesoris/jasa
    v_pick := v_frames[1 + floor(random() * array_length(v_frames, 1))::int];
    if (select stok from public.product_variants where id = v_pick) > 0 and random() < 0.85 then
      v_items := v_items || jsonb_build_object('variant_id', v_pick, 'qty', 1, 'diskon_manual', 0);
    end if;
    if random() < 0.6 then
      v_items := v_items || jsonb_build_object('variant_id', v_lens[1 + floor(random() * array_length(v_lens, 1))::int], 'qty', 2, 'diskon_manual', 0);
    end if;
    if random() < 0.4 then
      v_pick := v_aks[1 + floor(random() * 2)::int];
      v_items := v_items || jsonb_build_object('variant_id', v_pick, 'qty', 1, 'diskon_manual', 0);
    end if;
    if random() < 0.3 or jsonb_array_length(v_items) = 0 then
      v_items := v_items || jsonb_build_object('variant_id', v_jasa[1 + floor(random() * 2)::int], 'qty', 1, 'diskon_manual', 0);
    end if;

    -- total sesuai aturan server: harga - diskon produk bawaan
    for k in 0 .. jsonb_array_length(v_items) - 1 loop
      select pv.harga_jual - case pr.diskon_tipe
               when 'persen' then round(pv.harga_jual * least(pr.diskon_nilai, 100) / 100)
               when 'rupiah' then least(round(pr.diskon_nilai), pv.harga_jual) else 0 end
        into v_line
        from public.product_variants pv join public.products pr on pr.id = pv.product_id
       where pv.id = (v_items->k->>'variant_id')::uuid;
      v_total := v_total + v_line * (v_items->k->>'qty')::int;
    end loop;

    if random() < 0.5 then v_cid := v_cust[1 + floor(random() * array_length(v_cust, 1))::int]; end if;
    v_method := (array[m_tunai, m_tunai, m_qris, m_qris, m_tf, m_edc])[1 + floor(random() * 6)::int];

    -- beberapa transaksi terakhir: pesanan kacamata resep dengan DP
    if n in (36, 39, 41) then
      v_cid := v_cust[1 + (n % 5)];
      v_order := jsonb_build_object('prescription_id', v_rx[1 + (n % 5)], 'estimasi_ambil', v_today + (n % 4),
                                    'catatan_lab', 'Lensa dipesan ke lab (dummy)');
      v_pay := jsonb_build_array(jsonb_build_object('method_id', v_method, 'jumlah', round(v_total / 2, -3)));
    elsif v_cid is not null and n in (30, 34) then
      v_pay := jsonb_build_array(jsonb_build_object('method_id', m_tunai, 'jumlah', least(100000, round(v_total / 2, -3)), 'diterima', least(100000, round(v_total / 2, -3))));
    else
      v_pay := jsonb_build_array(jsonb_build_object('method_id', v_method, 'jumlah', v_total,
                 'diterima', case when v_method = m_tunai then ceil(v_total / 50000) * 50000 end));
    end if;

    v_trx := gen_random_uuid();
    r := public.create_transaction(jsonb_build_object('id', v_trx, 'customer_id', v_cid, 'items', v_items,
           'payments', v_pay, 'catatan', 'DATA DUMMY', 'order', v_order));

    -- pindahkan ke tanggal dummy + nomor nota harian yang urut
    select count(*) + 1 into v_seq from public.transactions where no_nota like 'SS-' || to_char(v_day, 'YYYYMMDD') || '-%D';
    update public.transactions set created_at = v_ts, no_nota = 'SS-' || to_char(v_day, 'YYYYMMDD') || '-' || lpad(v_seq::text, 4, '0') || 'D'
     where id = v_trx;
    update public.payments set created_at = v_ts where transaction_id = v_trx;
    update public.stock_movements set created_at = v_ts where ref_id = v_trx;
    update public.orders set created_at = v_ts, updated_at = v_ts where transaction_id = v_trx;
  end loop;

  -- akhiran 'D' hanya penanda sementara agar tidak bentrok saat renumber; hapus
  update public.transactions set no_nota = left(no_nota, length(no_nota) - 1) where no_nota like 'SS-%D';
  -- counter harian ditulis ulang supaya nota asli berikutnya tidak bentrok
  insert into public.daily_counters (tanggal, last)
  select (created_at at time zone 'Asia/Jakarta')::date, max(right(no_nota, 4)::int) from public.transactions group by 1
  on conflict (tanggal) do update set last = excluded.last;

  -- satu pesanan sudah siap diambil, satu transaksi dibatalkan
  select o.id into v_pick from public.orders o join public.transactions t on t.id = o.transaction_id
   where t.catatan = 'DATA DUMMY' order by t.created_at limit 1;
  if v_pick is not null then perform public.set_order_status(v_pick, 'siap'); end if;
  select id into v_pick from public.transactions where catatan = 'DATA DUMMY' and status_bayar = 'lunas' and customer_id is null
   order by created_at limit 1 offset 5;
  if v_pick is not null then perform public.cancel_transaction(v_pick, 'Pelanggan batal beli (dummy)'); end if;
end $$;
