# Sweet Stockroom POS & Inventory

Web app kasir dan inventory toko kacamata Sweet Stockroom, sesuai `PRD-v2.0-Sweet-Stockroom-POS.md`.
Next.js 16 (App Router) + Supabase. Arah desain di `DESIGN.md`.

## Menjalankan

```powershell
npm install
npm run dev
```

Buka http://localhost:3000.

### Variabel lingkungan (`.env.local`, jangan di-commit)

| Nama | Isi |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | URL project Supabase (sudah terisi) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key (sudah terisi) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Wajib diisi manual** dari Supabase Dashboard > Project Settings > API Keys (secret). Hanya dipakai di server untuk menu User (tambah akun, reset password). |
| `CRON_SECRET` | Opsional, isi di Vercel. Bila diisi, `/api/keepalive` hanya menerima panggilan dari Vercel Cron. |

## Langkah pertama setelah deploy

1. Buka `/setup` dan buat akun Owner pertama. Halaman ini hanya bisa dipakai sekali (saat belum ada user).
2. Di Supabase Dashboard > Authentication > Sign In / Providers, **matikan "Allow new users to sign up"** supaya orang lain tidak bisa mendaftar lewat API. Akun staf dibuat dari menu User.
3. Pengaturan > Kasir: atur PIN persetujuan 6 digit (dipakai saat kasir memberi diskon di atas batas).
4. Pengaturan > Metode pembayaran: unggah gambar QRIS dan isi info rekening.
5. Produk > Import Kasir Pintar: unggah file `DATA_BARANG*.xls`, cek layar review, simpan. Lalu lengkapi harga beli (filter "Harga beli belum diisi").

## Data dummy

`supabase/seed/dummy.sql` mengisi 15 produk (frame, sunglasses, lensa, aksesoris, jasa), 8 pelanggan fiktif dengan resep,
2 voucher, dan 42 transaksi selama 21 hari terakhir (termasuk 3 pesanan kacamata dengan DP, 2 transaksi belum lunas, 1 batal).
Semua baris diberi penanda `DATA DUMMY`. Hapus dengan menjalankan `supabase/seed/hapus-dummy.sql` di SQL Editor Supabase
sebelum toko mulai dipakai sungguhan.

## Supabase tetap menyala (keepalive)

Project Supabase gratis dijeda bila 7 hari tidak ada aktivitas. Ada dua penjadwal yang memanggil RPC `keepalive()`
(menulis satu baris di `app_heartbeat`, maksimal sekali per menit):

1. **Vercel Cron** (`vercel.json`): tiap hari pukul 08.00 WIB ke `/api/keepalive`. Aktif otomatis setelah deploy ke Vercel.
2. **GitHub Actions** (`.github/workflows/keepalive.yml`): tiap 2 hari langsung ke Supabase, cadangan bila Vercel bermasalah.
   Isi secret `SUPABASE_URL` dan `SUPABASE_PUBLISHABLE_KEY` di repo GitHub (Settings > Secrets and variables > Actions).
   Catatan: GitHub mematikan jadwal workflow bila repo tidak ada commit selama 60 hari; aktifkan lagi dari tab Actions.

Status ping terakhir terlihat di **Pengaturan > Sistem**, lengkap dengan tombol "Ping sekarang".

## Struktur

| Folder | Isi |
| --- | --- |
| `app/(auth)` | Login dan setup Owner pertama |
| `app/(pos)/kasir` | Layar kasir, pelunasan, riwayat hari ini, pesanan |
| `app/(admin)/dashboard` | Beranda, produk, import, stok, pelanggan, pesanan, transaksi, laporan, user, pengaturan |
| `app/struk/[token]` | Struk digital publik (link WhatsApp) dan cetak thermal 58/80 mm |
| `components/` | UI bersama, kasir (`pos/`), transaksi (`trx/`), dashboard (`dash/`) |
| `lib/` | Supabase client, format rupiah/tanggal WIB, keranjang (zustand), pencarian katalog, parser Kasir Pintar |
| `supabase/migrations/` | Skema, RLS, RPC. Sudah diterapkan ke project Supabase. |

## Aturan penting di database

- Transaksi dibuat lewat RPC `create_transaction` (atomik): stok dicek dan dikunci, nomor nota `SS-YYYYMMDD-0001` per hari WIB, diskon produk dihitung di server, transaksi dengan id yang sama tidak tercatat dua kali.
- Stok hanya bisa berubah lewat RPC (penjualan, batal, stok masuk, penyesuaian, import); update langsung ditolak trigger. Semua tercatat di `stock_movements`.
- Harga beli disimpan terpisah (`variant_costs`, `transaction_item_costs`) dan hanya bisa dibaca Owner/Admin.
- Kasir tidak bisa membatalkan transaksi atau melihat laporan; pembatalan oleh Owner/Admin mengembalikan stok.

## Perintah

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Server pengembangan |
| `npm run build` | Build produksi |
| `npm run typecheck` | Cek TypeScript |
