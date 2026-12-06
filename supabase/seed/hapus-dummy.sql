-- Menghapus semua DATA DUMMY dari supabase/seed/dummy.sql.
-- Data asli (tanpa penanda "DATA DUMMY") tidak disentuh.
begin;
delete from public.payments where transaction_id in (select id from public.transactions where catatan = 'DATA DUMMY');
delete from public.orders where transaction_id in (select id from public.transactions where catatan = 'DATA DUMMY');
delete from public.transaction_item_costs where item_id in (
  select i.id from public.transaction_items i join public.transactions t on t.id = i.transaction_id where t.catatan = 'DATA DUMMY');
delete from public.transaction_items where transaction_id in (select id from public.transactions where catatan = 'DATA DUMMY');
delete from public.stock_movements where variant_id in (
  select v.id from public.product_variants v join public.products p on p.id = v.product_id where p.keterangan = 'DATA DUMMY');
delete from public.transactions where catatan = 'DATA DUMMY';
delete from public.products where keterangan = 'DATA DUMMY';           -- varian & harga beli ikut terhapus (cascade)
delete from public.prescriptions where catatan = 'DATA DUMMY';
delete from public.customers where catatan = 'DATA DUMMY';
delete from public.vouchers where nama like '%(dummy)';
delete from public.brands b where b.nama = 'Sweet Stockroom' and not exists (select 1 from public.products p where p.brand_id = b.id);
-- hitung ulang nomor nota harian dari transaksi yang tersisa
delete from public.daily_counters;
insert into public.daily_counters (tanggal, last)
select (created_at at time zone 'Asia/Jakarta')::date, max(right(no_nota, 4)::int) from public.transactions group by 1;
commit;
