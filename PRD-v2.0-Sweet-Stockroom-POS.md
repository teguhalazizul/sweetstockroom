# PRD v2.0 – Sweet Stockroom POS & Inventory (Next.js + Supabase)

6 Desember 2026 · Teguh Al Azizul

| Item | Detail |
| --- | --- |
| Versi | 2.0 (menggantikan PRD v1.0) |
| Klien | Sweet Stockroom – toko & brand kacamata, Jl. Soekarno Hatta No. 59A, Malang (sebelah Almas) |
| Jenis aplikasi | Web app POS & inventory, responsif di semua browser modern |
| Stack | Next.js (App Router) + Supabase |
| Font | Poppins |
| Deployment | Single outlet |
| Mata uang | Rupiah (IDR) |
| Target live Fase 1 | Sebelum 20 Desember 2026 |
| Budget Fase 1 | Rp1.800.000 |
| Status | Draft for Review |

## 1. Project Overview

Sweet Stockroom POS adalah web app kasir dan inventory untuk toko kacamata Sweet Stockroom, dengan alur kerja ala Kasir Pintar. Aplikasi dibagi menjadi dua area: layar kasir (`/kasir`) yang khusus untuk transaksi, dan dashboard owner (`/dashboard`) untuk manajemen produk, stok, dan laporan.

Semua pembayaran dicatat manual (tunai, QRIS statis, transfer, debit/kredit EDC). Tidak ada payment gateway.

### 1.1 Tujuan

1. Kasir menyelesaikan transaksi dengan cepat dari satu layar, tanpa menu yang tidak dibutuhkan.
2. Stok frame, sunglasses, lensa, dan aksesoris terpotong otomatis per varian setiap transaksi.
3. DP dan sisa tagihan pesanan kacamata resep tercatat dan bisa ditagih.
4. Owner memantau penjualan, laba kotor, dan stok kritis dari dashboard.
5. Aplikasi bisa dibuka dari PC, laptop, tablet, maupun HP lewat browser.

### 1.2 Kondisi Saat Ini: Data dari Kasir Pintar

Klien sudah memakai Kasir Pintar (ID toko 2582091). Dua file yang dikirim pada 6 Des 2026 adalah template export/edit massal Kasir Pintar: `DATA_BARANG` (data produk, 5 baris contoh) dan `DATA_STOK_BARANG` (stok, 9 baris contoh). Aplikasi baru harus bisa mengimpor data ini dan memperbaiki pola yang sekarang dipakai sebagai "akal-akalan".

**Arti kolom file DATA_BARANG**

| Kolom Kasir Pintar | Arti | Contoh |
| --- | --- | --- |
| `kode_barang` | SKU unik | `BRIEL04`, `156BCSD-800` |
| `nama_barang` | Nama produk (model + warna digabung) | `BRIEL - Hitam Clear` |
| `barang_jasa` | 0 = barang berstok, 1 = jasa (stok tak terbatas) | 0 |
| `show_toko` | 0 = tampil, 1 = sembunyi, 2 = menu favorit, 3 = tidak tampil di toko online | 0 |
| `harga_jual` / `harga_beli` | Harga jual dan harga beli/dasar | 249.900 / 1 |
| `minimum_stok` | Batas notifikasi stok | 0, 1, 10 |
| `stok` | Stok saat ini | 3 |
| `tipe_diskon` / `diskon` | Diskon bawaan per produk: 0 = persen, 1 = rupiah | 0 / 15 (15%) |
| `berat_dan_satuan`, `berat` | Untuk ongkir toko online | kosong |
| `letak_rak`, `keterangan`, `kategori` | Lokasi rak, catatan, kategori | semua kosong |
| `tipe_barang` | Default, Varian, Multisatuan, Add On | Default |

File DATA_STOK_BARANG berisi `stok_sekarang`, `minimum_stok`, dan kolom `stok_tambahan` (angka + atau −) untuk penyesuaian stok massal.

**Temuan dan dampaknya ke aplikasi baru**

| Temuan di data | Contoh | Dampak / keputusan |
| --- | --- | --- |
| Frame tidak memakai fitur varian; model dan warna ditulis di nama, kode = model + nomor | `BRIEL - Hitam Clear` (BRIEL04), `BRIEL SUN - Abu` (BRIEL03) | Saat impor, nama dipecah menjadi produk induk + varian warna, dengan layar review sebelum disimpan |
| Pemisah nama tidak konsisten | `BRIEL - Hitam Clear` vs `COREN / Hitam Gradasi` | Parser mengenali " - " dan " / "; sisanya dicek manual |
| Frame optik dan sunglasses model sama berbagi kode dasar | `BRIEL` (optik) dan `BRIEL SUN` | Sunglasses dibedakan lewat kategori, bukan kode |
| Lensa dicatat satu produk per ukuran (power) | `156 BLUECHROMIC SD -800`, `156BCSD-800C-2` (CYL -2) | Lensa menjadi produk induk (indeks + jenis) dengan varian per SPH/CYL; pencarian kasir bisa mengetik power |
| Format power tidak seragam | `-800`, `+400`, `-10.00 CYL -6`, `C-2` | Normalisasi ke format SPH/CYL desimal (−8.00, −2.00) saat impor |
| Lensa pesanan lab ditandai "(RX)" di nama | `(RX) 167 BLUERAY SD -10.00 CYL -6` | Atribut "Pesan lab" pada lensa; dihubungkan ke pesanan kacamata |
| Stok lensa diisi angka besar agar tidak habis | 999, 998, 968, 872 | Opsi "Tidak lacak stok" per produk, sehingga tidak perlu angka palsu |
| Harga beli diisi 1 atau 0 | Lensa, BRIEL, COREN, DANTE | Laba kotor salah bila dibiarkan; sistem menandai produk dengan harga beli ≤ 1 dan klien wajib melengkapinya |
| Kupon dijual sebagai barang berstok | `COUPON 20%` (COUPON20), stok 197 | Diganti fitur voucher diskon di kasir (perlu konfirmasi cara pakainya) |
| Diskon bawaan per produk | BRIEL diskon 15% | Diskon otomatis terpasang saat produk masuk keranjang; kasir tidak perlu input manual |
| Kategori kosong | Semua baris | Kategori dibuat baru: Frame Optik, Sunglasses, Lensa, Aksesoris, Jasa |
| Ada menu favorit (`show_toko` = 2) | — | Tab "Favorit" di layar kasir |
| Kode tidak konsisten huruf besar/kecil | `leathercase`, `LENSCLEANERSPRAY` | SKU dinormalisasi ke huruf besar; kode lama disimpan untuk pencarian |

## 2. Scope

### 2.1 Fase 1 – live sebelum 20 Desember 2026

- Login, role, dan pemisahan route `/kasir` dan `/dashboard`.
- Produk dengan varian (warna/ukuran), kategori, brand, SKU/barcode, harga beli & jual.
- Stok masuk, penyesuaian stok dengan alasan, notifikasi stok minimum.
- Layar kasir: cari/scan, keranjang, diskon, simpan transaksi (hold), pelanggan.
- Pembayaran manual: tunai + kembalian, QRIS statis, transfer, EDC, split payment, bayar sebagian (DP).
- Pelunasan piutang/DP.
- Struk thermal dan link struk digital.
- Riwayat transaksi; pembatalan oleh Admin dengan stok kembali.
- Resep & pesanan kacamata versi sederhana (bila disetujui klien).
- Shift & kas awal (bila klien memakai shift).
- Dashboard owner: ringkasan, laporan penjualan, laba kotor, stok.
- Pengaturan toko dan manajemen user.

### 2.2 Fase 2 – biaya dan jadwal terpisah

- PWA (install di Android) dan mode offline dengan sinkronisasi.
- Stock opname, supplier, pembelian, dan hutang supplier.
- Promosi, tipe harga, poin pelanggan.
- Pengeluaran dan laporan laba rugi.
- Laporan pajak/QRIS, log aktivitas, export Excel/PDF.
- Pencatatan pesanan online per kanal.

### 2.3 Out of Scope

- **Payment gateway** (Midtrans, Xendit, dll.) dan QRIS dinamis. Semua pembayaran dicatat manual oleh kasir.
- Integrasi mesin EDC.
- Sinkronisasi API marketplace.
- Multi-outlet dan transfer stok antar cabang.
- Aplikasi Android/iOS native.
- Fitur F&B (struk dapur, QR meja, bahan baku) dan PPOB.

## 3. User Roles & Routing

Setelah login, sistem mengarahkan user sesuai role: Kasir ke `/kasir`, Owner dan Admin ke `/dashboard`. Middleware Next.js mengatur pengalihan halaman, sedangkan Row Level Security (RLS) Supabase menjadi pengaman utama di level data.

| Role | Tugas | `/kasir` | `/dashboard` |
| --- | --- | --- | --- |
| Owner | Memantau performa bisnis, laporan, laba | Opsional | Semua menu |
| Admin | Kelola produk, stok, user, pembatalan, pengaturan | Ya | Semua menu kecuali pengaturan user Owner |
| Kasir | Transaksi, pembayaran, cetak struk, pelunasan | Ya | Tidak |

| Aksi | Owner | Admin | Kasir |
| --- | --- | --- | --- |
| Lihat harga beli & laba | Ya | Ya | Tidak |
| Tambah/ubah produk & harga | Ya | Ya | Tidak |
| Stok masuk & penyesuaian | Ya | Ya | Tidak |
| Transaksi & pelunasan | Ya | Ya | Ya |
| Diskon di atas batas | Ya | Ya | Perlu PIN Admin |
| Batalkan transaksi selesai | Ya | Ya | Tidak |
| Laporan penjualan & laba | Ya | Ya | Hanya rekap shift sendiri |
| Kelola user & pengaturan toko | Ya | Ya (kecuali akun Owner) | Tidak |

## 4. Tech Stack & UI Guidelines

### 4.1 Tech Stack

| Lapisan | Teknologi |
| --- | --- |
| Framework | Next.js (App Router, TypeScript) |
| Styling | Tailwind CSS + komponen shadcn/ui |
| Font | Poppins via `next/font/google` (400, 500, 600, 700) |
| Backend & database | Supabase Free plan, project `db_sweetstockroom` (ref `jszrxtauyfecmbwfakfi`): PostgreSQL, Auth, RLS, Storage, Postgres functions (RPC) |
| Akses data | `@supabase/ssr` untuk session di server & client |
| Form & validasi | React Hook Form + Zod |
| State keranjang | Zustand (disimpan juga di localStorage agar tidak hilang saat refresh) |
| Cetak struk | Halaman struk khusus + `window.print()` dengan CSS thermal 58/80 mm |
| Hosting | Vercel |
| Source code | `D:\sweetstockroom`, repository Git privat |

Struktur route:

```
app/
  (auth)/login
  (pos)/kasir            → layout layar penuh, tanpa sidebar
  (pos)/kasir/riwayat
  (admin)/dashboard      → layout dengan sidebar
  (admin)/dashboard/produk | stok | pelanggan | pesanan | transaksi | laporan | pengaturan | user
  struk/[id]             → halaman cetak & link struk digital
```

### 4.2 UI Guidelines

- **Font:** Poppins untuk seluruh aplikasi. Ukuran dasar 14 px di dashboard, 16 px di layar kasir agar mudah dibaca.
- **Warna:** mengikuti identitas Sweet Stockroom (menunggu logo & palet dari klien); hijau untuk sukses, merah untuk error/stok habis, kuning untuk stok menipis.
- **Target sentuh:** tombol minimal 44 × 44 px agar nyaman di tablet dan HP.
- **Angka uang:** format Rupiah `Rp1.250.000`, rata kanan di tabel.
- **Bahasa:** Bahasa Indonesia untuk semua label.

### 4.3 Responsif

| Lebar layar | `/kasir` | `/dashboard` |
| --- | --- | --- |
| Desktop ≥ 1024 px | Dua kolom: grid produk kiri, keranjang kanan (tetap terlihat) | Sidebar tetap di kiri, tabel penuh |
| Tablet 768–1023 px | Grid produk 3 kolom, keranjang sebagai panel samping yang bisa dibuka-tutup | Sidebar menjadi menu hamburger |
| HP < 768 px | Grid produk 2 kolom; bar total melayang di bawah, keranjang muncul sebagai bottom sheet | Tabel berubah menjadi kartu; filter di dalam drawer |

**Browser yang didukung:** Google Chrome, Microsoft Edge, Mozilla Firefox, Safari (macOS & iOS), dan Samsung Internet; dua versi terbaru masing-masing. Pengujian dilakukan minimal di Chrome desktop, Edge desktop, Safari iPhone, dan Chrome Android.

## 5. Functional Requirements – Route `/kasir`

Layar kasir berdiri sendiri: tidak ada sidebar, grafik, atau menu dashboard. Header hanya berisi nama toko, nama kasir, status shift, tombol Riwayat, dan Logout.

| ID | Requirement | Prioritas | Fase |
| --- | --- | --- | --- |
| KSR-01 | Cari produk berdasarkan nama, brand, warna, SKU, atau barcode | High | 1 |
| KSR-02 | Scan barcode dengan scanner USB (input keyboard) langsung menambah item ke keranjang | High | 1 |
| KSR-03 | Tab kategori dan grid produk berisi foto, nama, varian, harga, sisa stok | High | 1 |
| KSR-04 | Produk bervarian membuka pilihan warna/ukuran sebelum masuk keranjang | High | 1 |
| KSR-05 | Ubah qty, hapus item, dan beri catatan per item | High | 1 |
| KSR-06 | Diskon per item dan per transaksi (persen atau rupiah); di atas batas perlu PIN Admin | High | 1 |
| KSR-07 | Pilih atau tambah pelanggan cepat (nama + nomor WhatsApp) | High | 1 |
| KSR-08 | Simpan transaksi (hold) dan lanjutkan dari daftar transaksi tersimpan | Medium | 1 |
| KSR-09 | Modal bayar: Tunai, QRIS, Transfer, Debit/Kredit EDC; tombol Uang Pas, 50rb, 100rb | High | 1 |
| KSR-10 | Hitung kembalian otomatis untuk tunai | High | 1 |
| KSR-11 | Split payment: satu transaksi dibayar dengan beberapa metode | Medium | 1 |
| KSR-12 | Bayar sebagian (DP); sisa menjadi piutang dengan status Belum Lunas | High | 1 |
| KSR-13 | Catat nomor referensi untuk pembayaran non-tunai (opsional) | Medium | 1 |
| KSR-14 | Simpan transaksi dan potong stok secara atomik; tolak bila stok tidak cukup | High | 1 |
| KSR-15 | Cetak struk otomatis setelah bayar; cetak ulang dari riwayat | High | 1 |
| KSR-16 | Bagikan link struk digital (dan tombol kirim via WhatsApp click-to-chat) | Medium | 1 |
| KSR-17 | Riwayat transaksi kasir hari ini, dengan pencarian nomor nota | High | 1 |
| KSR-18 | Pelunasan: cari transaksi Belum Lunas, terima sisa pembayaran, cetak struk pelunasan | High | 1 |
| KSR-19 | Pesanan kacamata resep: pilih pelanggan, isi resep, estimasi tanggal ambil | High | 1 (bila disetujui) |
| KSR-20 | Buka shift dengan kas awal; tutup shift dengan hitung uang fisik dan rekap per metode | Medium | 1 (bila pakai shift) |
| KSR-21 | Mode offline dan PWA | — | 2 |

**Tambahan berdasarkan data Kasir Pintar klien (lihat 1.2):**

| ID | Requirement | Prioritas | Fase |
| --- | --- | --- | --- |
| KSR-22 | Tab **Favorit** berisi produk yang ditandai favorit oleh Admin | Medium | 1 |
| KSR-23 | Diskon bawaan produk (persen/rupiah) otomatis terpasang saat produk masuk keranjang; kasir bisa melihat harga normal dan harga setelah diskon | High | 1 |
| KSR-24 | Pencarian lensa dengan mengetik power, misalnya "-8", "-800", atau "cyl -2", menampilkan varian yang cocok | High | 1 |
| KSR-25 | Produk "Tidak lacak stok" (lensa pesan lab, jasa) bisa dijual tanpa cek stok | High | 1 |
| KSR-26 | Voucher/kupon diskon (misalnya Kupon 20%) dipilih di keranjang, menggantikan kupon sebagai barang | Medium | 1 (setelah aturan dikonfirmasi) |

### Alur kasir

1. Kasir login dan otomatis masuk ke `/kasir` (buka shift bila diaktifkan).
2. Scan atau pilih produk, pilih varian, atur qty.
3. Tambahkan pelanggan bila perlu (wajib untuk pesanan resep dan DP).
4. Tekan **Bayar**, pilih metode, masukkan nominal.
5. Sistem menyimpan transaksi, memotong stok, dan mencetak struk.
6. Layar kembali ke keranjang kosong, siap untuk pelanggan berikutnya.

## 6. Functional Requirements – Route `/dashboard`

Dashboard hanya untuk Owner dan Admin. Menu sidebar: Beranda, Produk, Stok, Pelanggan, Pesanan Kacamata, Transaksi, Laporan, User, Pengaturan.

### 6.1 Beranda

| ID | Requirement | Fase |
| --- | --- | --- |
| DSB-01 | Kartu ringkasan: penjualan, jumlah transaksi, item terjual, laba kotor, total piutang | 1 |
| DSB-02 | Filter periode: hari ini, kemarin, 7 hari, 30 hari, bulan ini, custom | 1 |
| DSB-03 | Grafik penjualan harian | 1 |
| DSB-04 | 5 produk terlaris dan daftar varian stok menipis/habis | 1 |
| DSB-05 | Transaksi terbaru | 1 |

### 6.2 Produk & Kategori

| ID | Requirement | Fase |
| --- | --- | --- |
| PRD-01 | Tambah/ubah produk induk: nama, kategori, brand, material, bentuk, foto, status | 1 |
| PRD-02 | Tambah varian per produk: warna, ukuran, SKU, barcode, harga beli, harga jual, stok minimum | 1 |
| PRD-03 | Tolak SKU dan barcode duplikat | 1 |
| PRD-04 | Kelola kategori (Frame, Sunglasses, Lensa, Aksesoris, Jasa) dan brand | 1 |
| PRD-05 | Nonaktifkan produk yang sudah pernah terjual (tidak dihapus permanen) | 1 |
| PRD-06 | Import produk dari Excel/CSV untuk data awal | 1 |
| PRD-07 | Cetak label barcode | 2 |

**Tambahan berdasarkan data Kasir Pintar klien:**

| ID | Requirement | Fase |
| --- | --- | --- |
| PRD-08 | Import langsung file export Kasir Pintar (`DATA_BARANG*.xls`) tanpa diubah manual; baris instruksi di file dilewati | 1 |
| PRD-09 | Saat import, nama "MODEL - Warna" atau "MODEL / Warna" dipecah menjadi produk induk + varian; hasilnya ditampilkan di layar review sebelum disimpan | 1 |
| PRD-10 | Saat import, nama lensa diurai menjadi indeks (1.56/1.67), jenis (Blueray, Bluechromic, Night Drive), SPH, CYL, dan penanda RX | 1 |
| PRD-11 | Field tipe produk: Barang (berstok) atau Jasa; plus opsi "Tidak lacak stok" untuk lensa | 1 |
| PRD-12 | Field diskon bawaan per produk (tipe persen/rupiah + nilai) | 1 |
| PRD-13 | Penanda produk favorit, letak rak, dan keterangan | 1 |
| PRD-14 | Filter "Harga beli belum diisi" untuk produk dengan harga beli ≤ 1, ditampilkan juga sebagai peringatan di beranda | 1 |
| PRD-15 | Kode lama Kasir Pintar disimpan dan tetap bisa dicari | 1 |
| PRD-16 | Import penyesuaian stok massal dari file format `DATA_STOK_BARANG` (kolom stok tambahan +/−) | 2 |

### 6.3 Stok

| ID | Requirement | Fase |
| --- | --- | --- |
| STK-01 | Daftar stok per varian dengan nilai persediaan (stok × harga beli) | 1 |
| STK-02 | Stok masuk: varian, qty, harga beli, catatan/supplier | 1 |
| STK-03 | Penyesuaian stok (+/−) dengan alasan wajib | 1 |
| STK-04 | Riwayat pergerakan stok per varian | 1 |
| STK-05 | Stock opname, supplier, pembelian & hutang | 2 |

### 6.4 Pelanggan, Resep & Pesanan Kacamata

| ID | Requirement | Fase |
| --- | --- | --- |
| CST-01 | Daftar pelanggan dengan riwayat transaksi dan sisa tagihan | 1 |
| CST-02 | Resep per pelanggan: SPH, CYL, AXIS, ADD per mata, PD, tanggal, sumber | 1 (bila disetujui) |
| CST-03 | Daftar pesanan kacamata dengan status: Diproses, Siap Diambil, Selesai, Batal | 1 (bila disetujui) |
| CST-04 | Pesanan tidak bisa Selesai bila belum lunas | 1 |
| CST-05 | Penanda pesanan terlambat dari estimasi ambil | 2 |

### 6.5 Transaksi

| ID | Requirement | Fase |
| --- | --- | --- |
| TRX-01 | Daftar semua transaksi dengan filter tanggal, kasir, metode, status bayar | 1 |
| TRX-02 | Detail transaksi, pembayaran, dan cetak ulang struk | 1 |
| TRX-03 | Pembatalan oleh Admin/Owner dengan alasan; stok kembali; tercatat siapa dan kapan | 1 |
| TRX-04 | Retur sebagian dan tukar barang | 2 |

### 6.6 Laporan

| ID | Requirement | Fase |
| --- | --- | --- |
| RPT-01 | Laporan penjualan harian, bulanan, custom: gross sales, diskon, net sales, jumlah transaksi | 1 |
| RPT-02 | Penjualan per produk/varian dan per kategori | 1 |
| RPT-03 | Penjualan per metode bayar dan per kasir | 1 |
| RPT-04 | Laba kotor per produk dan total (memakai harga beli saat transaksi) | 1 |
| RPT-05 | Laporan piutang (sisa tagihan) | 1 |
| RPT-06 | Rekap shift | 1 (bila pakai shift) |
| RPT-07 | Export Excel/PDF, laba rugi, pajak/QRIS | 2 |

### 6.7 User & Pengaturan

| ID | Requirement | Fase |
| --- | --- | --- |
| SET-01 | Tambah, ubah, nonaktifkan user dan atur role | 1 |
| SET-02 | Identitas toko: nama, logo, alamat, WhatsApp, Instagram, footer struk | 1 |
| SET-03 | Ukuran kertas struk (58/80 mm), batas diskon kasir, PIN Admin, aktif/nonaktif shift | 1 |
| SET-04 | Daftar metode pembayaran dan rekening tujuan transfer | 1 |

## 7. Business Rules & Perhitungan

| ID | Aturan |
| --- | --- |
| BR-01 | SKU dan barcode setiap varian unik |
| BR-02 | Harga beli, harga jual, dan qty tidak boleh negatif; qty transaksi > 0 |
| BR-03 | Stok tidak boleh negatif; transaksi ditolak bila stok kurang |
| BR-04 | Stok terpotong saat transaksi disimpan, termasuk transaksi DP |
| BR-05 | Setiap perubahan stok tercatat di riwayat pergerakan stok |
| BR-06 | Penyesuaian stok wajib memiliki alasan |
| BR-07 | Harga beli disimpan sebagai snapshot di detail transaksi |
| BR-08 | Diskon transaksi dibagi proporsional ke tiap item untuk perhitungan laba |
| BR-09 | Transaksi tidak pernah dihapus; pembatalan mengubah status menjadi Batal dan mengembalikan stok |
| BR-10 | Transaksi batal tidak dihitung di laporan |
| BR-11 | Nomor nota unik dengan format `SS-YYYYMMDD-0001`, reset nomor urut setiap hari |
| BR-12 | Setiap transaksi mencatat kasir yang memproses |
| BR-13 | Transaksi DP berstatus Belum Lunas sampai total pembayaran = total transaksi |
| BR-14 | Pendapatan diakui saat transaksi dibuat; sisa DP dilaporkan sebagai piutang |
| BR-15 | Diskon kasir di atas batas (diatur di pengaturan) memerlukan PIN Admin |

### Rumus

- Subtotal = Σ (harga jual × qty − diskon item)
- Total = Subtotal − diskon transaksi (+ pajak/biaya bila diaktifkan)
- Kembalian = uang diterima − total (tunai)
- Sisa tagihan = total − Σ pembayaran
- Laba kotor = net sales − Σ (harga beli snapshot × qty)

**Contoh:** frame Rp450.000 (beli Rp200.000) + lensa Rp350.000 (beli Rp150.000), diskon transaksi Rp50.000. Total Rp750.000, DP Rp400.000, sisa tagihan Rp350.000. Laba kotor Rp750.000 − Rp350.000 = Rp400.000.

## 8. Non-Functional Requirements

| Aspek | Requirement |
| --- | --- |
| Performa | Hasil pencarian produk < 1 detik untuk 5.000 varian; simpan transaksi < 2 detik; halaman pertama dimuat < 3 detik di koneksi 4G |
| Responsif | Tampilan rapi di lebar 360 px hingga 1920 px; tidak ada scroll horizontal di HP |
| Kompatibilitas | Chrome, Edge, Firefox, Safari, Samsung Internet (dua versi terbaru) |
| Keamanan | Supabase Auth; RLS di setiap tabel; harga beli tidak dikirim ke session Kasir; service role key hanya di server |
| Konsistensi data | Simpan transaksi, pembayaran, dan potong stok dalam satu Postgres function (RPC) agar atomik |
| Pencegahan double submit | Tombol Bayar dinonaktifkan saat proses; setiap transaksi memakai UUID dari client sehingga kiriman ganda ditolak |
| Backup | Supabase Free tidak menyediakan backup otomatis; export database harian via Supabase CLI ke penyimpanan terpisah |
| Aksesibilitas | Kontras teks cukup, fokus keyboard terlihat, form bisa dioperasikan dengan keyboard + scanner |
| Batas Free plan | Database 500 MB, storage 1 GB (foto produk dikompres ≤ 200 KB), project di-pause bila tidak aktif seminggu |

## 9. Data Model (Supabase)

Semua tabel memakai `id uuid`, `created_at`, `updated_at`, dan RLS aktif.

| Tabel | Kolom utama | Relasi |
| --- | --- | --- |
| `profiles` | user_id, nama, role (owner/admin/kasir), pin_hash, aktif | 1:1 dengan `auth.users` |
| `store_settings` | nama toko, logo_url, alamat, whatsapp, instagram, footer_struk, ukuran_kertas, batas_diskon, shift_aktif | satu baris |
| `payment_methods` | nama, tipe (tunai/qris/transfer/edc), info rekening, aktif | — |
| `categories`, `brands` | nama, aktif | → products |
| `products` | nama, category_id, brand_id, material, bentuk, foto_url, aktif | 1 → banyak varian |
| `product_variants` | product_id, warna, ukuran, sku, barcode, harga_beli, harga_jual, stok, stok_min, aktif | ← products |
| `customers` | nama, whatsapp (unik), catatan | 1 → banyak resep & transaksi |
| `prescriptions` | customer_id, od/os sph, cyl, axis, add, pd, tanggal, sumber | ← customers |
| `shifts` | kasir_id, kas_awal, kas_akhir_fisik, dibuka, ditutup | 1 → banyak transaksi |
| `transactions` | no_nota, kasir_id, customer_id, shift_id, subtotal, diskon, total, dibayar, sisa, status_bayar, status (selesai/batal/tersimpan), alasan_batal | 1 → banyak item & pembayaran |
| `transaction_items` | transaction_id, variant_id, qty, harga_jual, harga_beli_snapshot, diskon_item, diskon_alokasi | ← transactions |
| `payments` | transaction_id, method_id, jumlah, referensi, tipe (bayar/pelunasan/refund), kasir_id | ← transactions |
| `orders` | transaction_id, prescription_id, estimasi_ambil, status | 1:1 transaksi pesanan |
| `stock_movements` | variant_id, tipe (in/sale/adjust/cancel), qty, stok_sebelum, stok_sesudah, ref_id, alasan, user_id | ← variants |

Fungsi RPC utama: `create_transaction`, `add_payment`, `cancel_transaction`, `stock_in`, `adjust_stock`. Semua memvalidasi role dan stok di dalam database.

**Kolom tambahan dari data Kasir Pintar:**

- `products`: `tipe` (barang/jasa), `lacak_stok` (boolean), `favorit` (boolean), `diskon_tipe` (persen/rupiah), `diskon_nilai`, `letak_rak`, `keterangan`.
- `product_variants`: `kode_lama` (kode Kasir Pintar), `sph`, `cyl`, `is_rx` (khusus lensa).
- Tabel baru `vouchers`: kode, nama, tipe (persen/rupiah), nilai, kuota, aktif — menggantikan kupon yang sekarang dicatat sebagai barang.
- Tabel `import_batches`: nama file, jumlah baris, jumlah berhasil/gagal, user, waktu — untuk jejak migrasi.

**Pemetaan import dari Kasir Pintar**

| Kolom Kasir Pintar | Field aplikasi baru |
| --- | --- |
| `kode_barang` | `product_variants.sku` (huruf besar) + `kode_lama` |
| `nama_barang` | diurai → `products.nama` + `product_variants.warna` (frame) atau `sph`/`cyl`/`is_rx` (lensa) |
| `barang_jasa` | `products.tipe` |
| `show_toko` = 1 | `products.aktif` = false; `show_toko` = 2 → `favorit` = true |
| `harga_jual`, `harga_beli` | `product_variants.harga_jual`, `harga_beli` (≤ 1 ditandai "belum diisi") |
| `minimum_stok`, `stok` | `stok_min`, `stok` (stok ≥ 900 pada lensa → `lacak_stok` = false, perlu konfirmasi) |
| `tipe_diskon`, `diskon` | `diskon_tipe`, `diskon_nilai` |
| `letak_rak`, `keterangan`, `kategori` | field yang sama; kategori kosong ditetapkan saat review |
| `berat`, `berat_dan_satuan` | tidak dipakai (khusus toko online Kasir Pintar) |

## 10. Acceptance Criteria

| ID | Kriteria |
| --- | --- |
| AC-01 | Kasir yang login langsung masuk `/kasir` dan tidak bisa membuka `/dashboard` (lewat URL pun ditolak) |
| AC-02 | Owner/Admin masuk `/dashboard` dan melihat semua menu sesuai role |
| AC-03 | Admin bisa menambah produk bervarian dan mengimpor produk dari Excel/CSV |
| AC-04 | Transaksi tunai dengan 3 item selesai dalam < 1 menit, kembalian benar |
| AC-05 | Split payment dan DP menghasilkan sisa tagihan yang benar; pelunasan mengubah status menjadi Lunas |
| AC-06 | Stok varian berkurang tepat satu kali per transaksi, termasuk saat tombol Bayar ditekan dua kali |
| AC-07 | Stok tidak bisa menjadi negatif |
| AC-08 | Pembatalan mengembalikan stok dan transaksi hilang dari laporan |
| AC-09 | Struk tercetak rapi di printer 58/80 mm dan link struk digital bisa dibuka di HP |
| AC-10 | Laporan penjualan dan laba kotor sesuai data transaksi untuk periode yang dipilih |
| AC-11 | Laba transaksi lama tidak berubah saat harga beli produk diubah |
| AC-12 | Semua halaman memakai Poppins dan tampil rapi di Chrome, Edge, Firefox, Safari iPhone, dan Chrome Android, pada lebar 360–1920 px |

## 11. Timeline Fase 1

| Tanggal | Kegiatan |
| --- | --- |
| 7–8 Des | Setup dan database |
| 9 Des | Deadline data klien |
| 9–11 Des | Produk, varian, stok |
| 12–15 Des | Layar kasir dan pembayaran |
| 16–17 Des | Dashboard dan laporan |
| 18–19 Des | Uji browser dan UAT |
| 20 Des | Go-live dan training |

Layar kasir mendapat porsi waktu terbesar (4 hari). Bila data produk terlambat dari 9 Desember, pengujian dilakukan dengan data contoh dan go-live bisa mundur.

## 12. Asumsi, Pertanyaan Terbuka & Approval

### Asumsi

- Satu outlet, satu database Supabase (Free plan).
- Semua pembayaran dicatat manual; tidak ada payment gateway atau integrasi EDC.
- Laporan Fase 1 menghitung laba kotor, belum laba bersih.
- Klien mengirim data produk dan aset branding paling lambat 9 Desember 2026.
- Perubahan scope setelah PRD disetujui dihitung sebagai biaya tambahan atau masuk Fase 2.

### Pertanyaan terbuka

Daftar lengkap pertanyaan untuk klien ada di dokumen terpisah: Pertanyaan Development – Sweet Stockroom POS. Yang paling memengaruhi Fase 1:

- [ ] Resep & pesanan kacamata masuk Fase 1 atau tidak?
- [ ] Apakah toko memakai shift kasir?
- [ ] Merek/model printer dan ukuran kertas struk.
- [ ] Kirim export **lengkap** DATA_BARANG dan DATA_STOK_BARANG (file sekarang hanya 5 dan 9 baris contoh).
- [ ] Lengkapi harga beli asli untuk produk yang harga belinya 1 atau 0.
- [ ] Stok lensa 999/998/968/872 itu stok fisik atau hanya angka agar tidak habis?
- [ ] Apa arti "SD" dan "NORMAL" pada nama lensa, dan apa beda lensa "(RX)" dengan lensa biasa?
- [ ] Bagaimana "COUPON 20%" dipakai: dijual, dibagikan, atau sebagai potongan? Apa arti stok 197?
- [ ] Apakah diskon 15% pada BRIEL selalu berlaku, atau hanya promo sementara?
- [ ] Metode harga beli di Kasir Pintar: Default, FIFO, LIFO, atau Average?
- [ ] Apakah riwayat transaksi lama di Kasir Pintar perlu dipindahkan, atau cukup data produk dan stok?
- [ ] Kapan Kasir Pintar berhenti dipakai (tanggal cut-off stok untuk import final)?

### Approval

| Item | Detail |
| --- | --- |
| Disusun oleh | Developer |
| Disetujui oleh | Owner Sweet Stockroom |
| Versi | 2.0 |
| Status | Draft for Review |
