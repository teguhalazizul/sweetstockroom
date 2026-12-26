# Log Aktivitas Perubahan – Sweet Stockroom POS

Catatan setiap perubahan yang masuk ke branch `main`, terbaru di atas. Setiap entri memuat kode commit, pembuat, dan ringkasan perubahannya.
Kolom **Migrasi** menandai perubahan yang butuh file SQL dijalankan di Supabase (SQL Editor) sebelum kodenya dipakai.

| Tanggal | Commit | Pembuat | Ringkasan | Migrasi |
|---|---|---|---|---|
| 26 Des 2026 | `6fff3a3` | teguh23ti | Cetak daftar Request Pembelian, Penjualan Penjual menjadi Penjualan Staff | - |
| 26 Des 2026 | `0779ff9` | teguh23ti | Hapus resep pelanggan di Dashboard, teks baru pengingat poin | - |
| 26 Des 2026 | `7da3cc0` | teguh23ti | Beranda bisa dilihat per lokasi atau semua lokasi | - |
| 23 Des 2026 | `1cf2036` | teguhalazizul | Nama pelanggan dari Nama Saja tampil di Riwayat dan Data Transaksi | - |
| 23 Des 2026 | `24de025` | teguhalazizul | Template nota dan invoice baru, 4 angka terakhir no. transaksi acak, rekening toko di invoice | 20261223000001 (sudah dijalankan) |
| 23 Des 2026 | `3e0f276` | teguh23ti | Logo baru, halaman Login, warna tombol dan hover, Keluar hanya di perangkat ini | - |
| 23 Des 2026 | `7b6fe8a` | teguh23ti | Ganti email Owner tidak lagi memutus sesi di semua perangkat | - |
| 22 Des 2026 | `a6414b6` | teguh23ti | Riwayat Transaksi kasir dibagi per halaman | - |
| 22 Des 2026 | `66df902` | teguh23ti | Tombol di detail transaksi dirapikan dua kolom | - |
| 22 Des 2026 | `84840d4` | teguh23ti | Istilah retur disederhanakan di popup Retur dan Laporan Retur | - |
| 22 Des 2026 | `7eb22c4` | teguh23ti | Detail transaksi: QR code di tengah, kalimat pindai dihapus | - |
| 22 Des 2026 | `e2a4c6d` | teguh23ti | Palet warna baru di Dashboard dan kasir, tombol utama & tab aktif abu, badge satu warna | - |
| 22 Des 2026 | `4f050ae` | teguh23ti | Laporan Retur, Import Stok dengan template Excel, alamat di daftar pelanggan, urutan menu Penjualan, tombol Terapkan | - |
| 21 Des 2026 | `d7176bf` | teguhalazizul | Request Pembelian: ajukan barang, cek saat barang datang (qty/harga bisa diubah, barang tambahan), jadi Pembelian | 20261221000003 (sudah dijalankan) |
| 21 Des 2026 | `d7176bf` | teguhalazizul | Retur barang & alamat pelanggan (backend), QR code ke invoice di struk & detail transaksi, catatan di sebelah nama barang, persen diskon di struk, keterangan pembulatan terdekat, filter Lokasi di Data Transaksi | 20261221000002 (sudah dijalankan) |
| 21 Des 2026 | `d7176bf` | teguhalazizul | Beranda: Daftar Transaksi & urutan baru, filter periode Pelanggan, urutkan kolom Laporan tanpa kata Per, poin kedaluwarsa & pengingat WA, label peran | 20261221000001 (sudah dijalankan) |
| 19 Des 2026 | `c81c11f` | teguh23ti | Label huruf besar tiap kata, popup batal transaksi, pilihan retur (tampilan) | - |
| 18 Des 2026 | `c0f940c` | teguh23ti | Kasir: hapus Ganti akun, Pilih Pelanggan lebih ringkas | - |
| 18 Des 2026 | `54235b1` | teguhalazizul | Revisi owner: pembulatan, struk & invoice, barcode, detail member, input stok, label & nama file | 20261218000001 (sudah dijalankan) |
| 18 Des 2026 | `90d0a27` | teguh23ti | Kasir: 60/40, pembayaran split baru, pajak, ubah harga & catatan, resep, riwayat bulan ini, hitam putih | - |
| 16 Des 2026 | `8308ab1` | teguhalazizul | Penjual: kolom & filter di Data Transaksi dan Riwayat, riwayat ganti penjual | 20261216000002 (sudah dijalankan) |
| 16 Des 2026 | `846d71c` | teguh23ti | Kasir: pilih penjual dengan PIN, laporan per penjual | 20261216000001 (sudah dijalankan) |
| 15 Des 2026 | `4531931` | teguh23ti | Kasir mulai di tab Semua, ubah harga per barang dihapus, avatar pelanggan berwarna | |
| 15 Des 2026 | `f4be70c` | teguhalazizul | Cabang tersimpan di database, ganti akun & resep di kasir, loading navigasi | 20261215000006 |
| 15 Des 2026 | `f09e749` | teguhalazizul | Login "Ingat saya", role Admin dihapus, peran jadi satu daftar | 20261215000005 |
| 15 Des 2026 | `9454fec` | teguhalazizul | Pengaturan printer per PC untuk struk dan label | |
| 15 Des 2026 | `ff941fb` | teguhalazizul | Ikon tab browser memakai logo toko | |
| 15 Des 2026 | `b0112f3` | teguhalazizul | Pilih peran buatan saat tambah/ubah user | |
| 15 Des 2026 | `745eeac` | teguhalazizul | Kasir lengkap, scan QR, poin pelanggan, peran & hak akses | 20261215000001 s.d. 04 |
| 12 Des 2026 | `7f99858` | teguh23ti | Kasir: pemilihan barang berupa daftar tanpa foto | |
| 12 Des 2026 | `99c673e` | teguh23ti | Menu Transaksi dihapus; Pembelian dan Keuangan pindah ke Database | |
| 11 Des 2026 | `11c2072` | teguh23ti | Laba Kotor dan Laba Rugi digabung | |
| 11 Des 2026 | `bfa0b03` | teguh23ti | Menu User masuk Pengaturan; Pengaturan dipecah per submenu | |
| 11 Des 2026 | `314bbe7` | teguh23ti | Penggabungan cabang desain dengan menu Pembelian dkk. | |
| 11 Des 2026 | `fc6a31b` | teguh23ti | Submenu Laporan, Poin, dan menu Cabang (pratinjau) | |
| 10 Des 2026 | `7b67053` | teguhalazizul | Pelunasan dan DP dihapus: transaksi kasir wajib lunas | 20261210000005 |
| 10 Des 2026 | `2748472` | teguhalazizul | Supplier, Pembelian, Keuangan, Stok Opname, Laba Rugi & Hutang | 20261210000001 s.d. 04 |
| 10 Des 2026 | `c744ef9` | teguh23ti | Manajemen Stok, Log Barang, Kategori bergaya Kasir Pintar | |
| 10 Des 2026 | `953bf84` | teguh23ti | Perbaikan bentuk toggle | |
| 10 Des 2026 | `8313276` | teguh23ti | Tabel Barang atau Jasa bergaya Kasir Pintar | |
| 10 Des 2026 | `5af7611` | teguh23ti | Design system Stitch di semua menu dashboard | |
| 10 Des 2026 | `080972b` | teguh23ti | Beranda dashboard bergaya Stitch | |
| 10 Des 2026 | `ce61a52` | teguh23ti | Halaman login bergaya Stitch | |
| 6 Des 2026 | `4a3238b` | teguhalazizul | Rilis awal Sweet Stockroom POS & Inventory | 20261206000001 s.d. 09 |

---

## 26 Desember 2026

### `6fff3a3` Cetak request dan Penjualan Staff
*teguh23ti* · Tanpa migrasi
- Pembelian > Request Pembelian: cetak semua request yang menunggu barang, atau satu request lewat ikon printer dan Detail. Lembar A4 berisi kode, barang, jumlah, kotak centang, dan tanda tangan, tanpa harga beli.
- Tombol dan pencarian dirapikan menjadi dua baris; "Buat Request" menjadi "Request", "Terima Barang" di tabel menjadi "Terima".
- Laporan Penjualan: "Penjualan Penjual" menjadi "Penjualan Staff", termasuk di sidebar.

### `0779ff9` Hapus resep dan pengingat poin
*teguh23ti* · Tanpa migrasi
- Detail pelanggan di Dashboard: resep bisa dihapus (Owner/Admin) setelah konfirmasi. Resep yang dihapus juga hilang dari invoice lama.
- Pesan WhatsApp pengingat poin memakai teks baru: jumlah poin yang hangus, nilainya, dan tahun hangusnya.

### `7da3cc0` Beranda per lokasi
*teguh23ti* · Tanpa migrasi
- Pilihan lokasi di bawah judul Beranda: Semua Lokasi, Toko Utama, dan setiap cabang. Semua panel mengikuti lokasi yang dipilih.
- Angka per lokasi dihitung di `beranda-lokasi.ts` dengan rumus yang sama dengan fungsi `report_*` di database. Bila rumus di database berubah, file itu ikut diubah.

## 23 Desember 2026

### `1cf2036` Nama pelanggan di Riwayat dan Data Transaksi
*teguhalazizul* · Tanpa migrasi
- Pelanggan yang diisi lewat tab Nama Saja tampil dengan namanya, bukan "Umum", di Riwayat Transaksi kasir (termasuk pencarian) dan laporan Data Transaksi.

### `24de025` Template nota, invoice, dan nomor acak
*teguhalazizul* · Migrasi `20261223000001_nota_acak_invoice.sql` (sudah dijalankan)
- No. transaksi: 4 angka terakhir acak, contoh `SS-20261223-6868`, dan tidak berulang dalam setahun. Transaksi lama tidak berubah.
- No. invoice menjadi `INV-2026-6868`. Transaksi lama tetap memakai tanggal lengkap karena nomor urutnya berulang tiap hari.
- Nota mengikuti contoh toko: simbol logo, tanggal/jam/nomor, Diskon(-15%), Total QTY, Bayar(metode), Kembali, Anda Hemat, lalu QR ke invoice.
- Invoice A4 mengikuti contoh toko: kontak, Tagihan Untuk, tabel produk, resep R/OD dan L/OS, Info Pembayaran, QR, dan tanda tangan. Muat di layar HP.
- Pengaturan > Struk: isian Bank, No. Rekening, dan Nama Akun untuk invoice.

### `3e0f276` Logo, warna, dan tombol Keluar
*teguh23ti* · Tanpa migrasi
- Logo baru (`public/logo.png`) di halaman login, sidebar Dashboard, header kasir, dan pembuatan akun Owner. Di tablet, header kasir hanya menampilkan simbolnya.
- Halaman login: judul menjadi "Login"; alamat dan tulisan "Optik & Eyewear · Malang" dihapus.
- Tombol utama, tab aktif, dan kotak Total di Pembayaran `#96B5C7`. Semua hover `#987D66`; baris tabel memakai versi mudanya.
- Kasir: "Lepas" di samping pelanggan menjadi "Batal".
- Tombol Keluar hanya mengeluarkan perangkat yang dipakai. Sebelumnya akun yang sama ikut keluar di semua perangkat.

### `7b6fe8a` Ganti email Owner
*teguh23ti* · Tanpa migrasi
- Pengecekan kata sandi saat Owner mengganti email sendiri tidak lagi mengakhiri sesi di semua perangkat.

## 22 Desember 2026

### `a6414b6` Halaman di Riwayat Transaksi
*teguh23ti* · Tanpa migrasi
- Riwayat Transaksi kasir tampil 10 baris per halaman (bisa 25, 50, 100). Pencarian, filter, dan kotak ringkasan tetap menghitung semua transaksi di periode itu.
- Data diambil bertahap per 1.000 baris, jadi periode dengan lebih dari 1.000 transaksi tidak terpotong.
- Nomor nota tidak lagi patah menjadi beberapa baris di HP.

### `66df902` Tombol detail transaksi
*teguh23ti* · Tanpa migrasi, hanya tampilan
- Tombol di detail transaksi (Riwayat dan Dashboard) sama lebar dan sejajar dua kolom, di desktop maupun HP.
- Aksi struk (Cetak Ulang, Salin Link, WhatsApp, Invoice) dipisah garis dari Retur dan Batalkan Transaksi.

### `84840d4` Istilah retur
*teguh23ti* · Tanpa migrasi, hanya tampilan
- Popup Retur (kasir dan Dashboard): "Barang Retur", "Kondisi Baik" / "Kondisi Rusak", "Pengembalian Uang Melalui", "Tunai".
- Laporan Retur (filter, tabel, ringkasan, Excel) memakai istilah yang sama. Kondisi Baik tetap menambah stok, Kondisi Rusak tidak.

### `7eb22c4` QR di detail transaksi
*teguh23ti* · Tanpa migrasi, hanya tampilan
- QR code di detail transaksi (Riwayat dan Dashboard) tepat di tengah; kalimat "Pindai untuk membuka invoice" dihapus. Struk dan invoice tidak berubah.

### `e2a4c6d` Palet warna baru
*teguh23ti* · Tanpa migrasi, hanya tampilan
- Font `#212121`, accent `#96B5C7` (grafik, garis loading, avatar), accent container `#D9E8ED` (menu sidebar aktif, baris terpilih), warning `#403023` / `#D8CEC5`, info `#FDEFB8` / `#FFF7E0`. Berlaku di Dashboard dan kasir; warna pink dihapus.
- Tombol utama dan tab aktif abu `#E4E4E4`, saat disorot `#D6D6D6`.
- Semua badge satu warna abu `#E4E4E4`; status dibaca dari tulisannya.
- Link memakai warna font dan bergaris bawah. Merah untuk galat, batal, dan hapus serta hijau untuk untung dan stok masuk dipertahankan.
- Semua warna diatur lewat token di `app/globals.css`.

### `4f050ae` Laporan Retur, Import Stok, alamat pelanggan
*teguh23ti* · Tanpa migrasi
- Menu baru Laporan > Penjualan > Retur: semua retur menurut tanggal retur, dengan nota asal, barang dan kondisinya, alasan, lokasi, pemroses, dan uang kembali. Ada filter Lokasi dan Kondisi Barang, pencarian, serta Download Laporan (Excel, satu baris per barang).
- Manajemen Stok: tombol Import Stok. Template Excel berisi daftar barang dengan petunjuk dan warna; Stok Tambahan diisi 5 untuk menambah atau -5 untuk mengurangi, Harga Beli opsional. Ada pratinjau sebelum disimpan dan Download Baris Gagal. Memakai RPC `stock_in` dan `adjust_stock` yang sudah ada.
- Pelanggan: kolom Alamat dan pencarian berdasarkan alamat. Alamat juga tampil di detail pelanggan pada layar kasir.
- Menu Penjualan: Data Transaksi dan Retur dipindah ke urutan teratas, di sidebar dan pilihan laporan.
- Kasir: tombol Pakai di popup Pajak dan Tukar Poin menjadi Terapkan.
- Label Retur di Log Barang (sebelumnya kosong) dan di Beranda.

## 21 Desember 2026

### `d7176bf` Request Pembelian
*teguhalazizul* · Migrasi `20261221000003_request_pembelian.sql` (sudah dijalankan)
- Menu Pembelian sekarang berisi Daftar Pembelian dan Request Pembelian.
- Buat Request: pilih barang, qty, dan perkiraan harga beli; supplier boleh menyusul. Stok belum berubah. Request yang masih menunggu barang bisa diubah atau dibatalkan (dengan alasan). Nomor `RQ-YYMMDD-NNN`.
- Terima Barang: saat barang datang, cek per barang. Qty diterima dan harga beli bisa diubah bila tidak cocok dengan request (qty 0 = tidak datang), barang tambahan yang ikut datang bisa ditambah. Disimpan sebagai Pembelian biasa (stok, harga beli, hutang supplier ikut tercatat).
- Riwayat request menampilkan perbandingan request dan yang diterima: Sesuai, Kurang N, Lebih N, Tidak Datang, Tambahan.
- Peran yang sudah boleh membuka Pembelian otomatis boleh membuka Request Pembelian.

### `d7176bf` Retur, alamat pelanggan, QR struk, persen diskon
*teguhalazizul* · Migrasi `20261221000002_retur_alamat.sql` (sudah dijalankan)
- Retur sekarang tersimpan (RPC `create_return`): retur sebagian per barang, barang baik kembali ke stok (toko utama atau cabang asal), barang rusak tidak masuk stok. Uang kembali tercatat sebagai pembayaran Retur (minus) sehingga kas shift dan laporan metode pembayaran ikut berkurang. Poin dari transaksi ditarik sebanding. Kasir tanpa izin batal wajib PIN Owner/Admin. Nomor retur `RT-YYYYMMDD-NNNN-n`.
- Detail transaksi menampilkan riwayat retur dan jumlah unit yang sudah diretur; tombol Retur hanya untuk sisa barang. Transaksi yang sudah punya retur tidak bisa dibatalkan.
- Laporan ringkasan, harian, dan per barang dikurangi nilai retur (HPP barang rusak tetap dihitung sebagai kerugian).
- Pelanggan punya kolom Alamat (form tambah di kasir & dashboard, ubah data, export Excel); alamat tampil di invoice.
- Struk, invoice, dan detail transaksi: barcode diganti QR code yang membuka invoice. Catatan barang dipindah ke sebelah nama barang. Persentase diskon tampil per barang dan di total diskon. Retur tampil di struk dan invoice.
- Data Transaksi: filter dan kolom Lokasi (Toko Utama atau cabang/bazar tempat transaksi terjadi), ikut di export Excel.
- Pengaturan Pembulatan: pilihan Terdekat diberi keterangan (Rp21.520 jadi Rp21.500, Rp21.490 jadi Rp21.500 dengan kelipatan Rp100).

### `d7176bf` Revisi owner Dashboard: Beranda, Pelanggan, Laporan, poin kedaluwarsa
*teguhalazizul* · Migrasi `20261221000001_poin_kedaluwarsa.sql` (sudah dijalankan)
- Beranda: Transaksi Terbaru menjadi Daftar Transaksi (tanggal sampai detik, no. transaksi, pelanggan, staff, status, total) mengikuti periode. Urutan: ringkasan, Daftar Transaksi, Laporan Penjualan Staff, produk terlaris & stok menipis, laporan barang & stok, Penjualan Harian 7 Hari paling bawah.
- Laporan Penjualan Staff di Beranda dihitung dari staff yang dipilih sebagai penjual di kasir.
- Pelanggan: filter periode (Semua Waktu, Bulan Ini, 6 Bulan, Tahun Ini, Pilih Tanggal) dan tombol Export Excel.
- Laporan Barang, Kategori, Kasir, Penjual, Metode Pembayaran: kolom bisa diurutkan. Kata "Per" dihapus dari menu dan judul.
- Poin kedaluwarsa: Pengaturan › Poin Pelanggan › Masa Berlaku Poin (bawaan Tidak Hangus). Poin hangus bila tidak ada poin baru selama N bulan, dicek harian lewat keepalive. Menu baru Laporan › Poin › Poin Kedaluwarsa dengan tombol Kirim Pengingat WhatsApp; tombol yang sama di Detail pelanggan kasir.
- Peran: "Kasir Saja" menjadi "Kasir". Data Staff: "Akun Aktif (Bisa Login)" menjadi "Akun Aktif".

---

## 19 Desember 2026

### `c81c11f` Label huruf besar, popup batal, pilihan retur
*teguh23ti* · Tanpa migrasi
- Label tombol, judul, menu, tab, kolom tabel, dan label isian memakai huruf besar di awal setiap kata, di kasir dan Dashboard.
- Pembayaran: Total tagihan menjadi Total, Bagi ke metode lain (split) menjadi Pembayaran Split. Keranjang: Pakai voucher menjadi Voucher. Popup pajak: Kembali ke bawaan menjadi Reset.
- Popup Batalkan transaksi di detail nota kini langsung muncul.
- Tombol Retur dan jendela pilihan retur di detail nota. Belum bisa menyimpan sampai migrasi retur (fungsi `create_return`) dibuat.

---

## 18 Desember 2026

### `c0f940c` Hapus Ganti akun, Pilih Pelanggan lebih ringkas
*teguh23ti* · Tanpa migrasi
- Tombol Ganti akun di layar kasir dihapus: satu akun kasir dipakai bersama, penjual dipilih lewat Penjual.
- Pilih Pelanggan: pilihan Cari, Pelanggan baru, Nama saja; tombol Tambah di samping kolom cari; daftar pendek dengan scroll di dalamnya.

### `54235b1` Revisi owner: pembulatan, struk & invoice, detail member, input stok
*teguhalazizul* · Migrasi `20261218000001_pembulatan.sql` (sudah dijalankan)
- Pembulatan total: menu Pengaturan › Pembayaran › Pembulatan (kelipatan Rp100/500/1.000, ke bawah/terdekat/ke atas). Kasir bisa mematikannya per transaksi lewat centang Pembulatan di keranjang. Selisihnya tercatat di transaksi, struk, invoice, dan detail nota.
- Struk: label No. Transaksi, tanggal sampai detik, nama barang dan varian dipisah strip, TOTAL seukuran baris lain, poin didapat dan total poin pelanggan, barcode nomor transaksi.
- Invoice A4 otomatis untuk setiap transaksi (tombol Lihat invoice di struk dan tombol Invoice di detail nota).
- Detail nota: barcode, tanggal sampai detik, resep pelanggan saat transaksi.
- Kasir: tombol Detail pelanggan berisi total poin, jumlah transaksi, total belanja, riwayat transaksi (klik untuk detail nota dan resep), dan resep.
- Beranda: Item Terjual menjadi "unit dari N jenis produk".
- Form barang: "Stok awal" menjadi "Stok", "Poin per unit" menjadi "Point Yang Didapatkan".
- Nama file unduhan Barang atau Jasa, Stok, Supplier, dan Pembelian memakai jam, menit, detik.
- Manajemen Stok: isian harga dasar dihapus dari Ubah Stok; pilihan baru Input stok untuk mengisi stok sebenarnya.

### `90d0a27` Revisi layar kasir
*teguh23ti* · Tanpa migrasi baru
- Tata letak kasir 60/40 (produk/keranjang) dan warna kasir hitam putih; Dashboard tetap pink.
- Keranjang: tombol "Harga & catatan" per barang, Diskon transaksi di samping Transaksi tambahan dan Pakai voucher, Penjual di bawah dekat total, Potensi untung dihapus, Kosongkan menjadi Batalkan.
- Pembayaran dirombak: setiap metode punya baris nominal sendiri, sehingga split payment tidak lagi tertimpa saat ganti metode.
- Pajak: menu Pengaturan › Pembayaran › Pajak, pilihan pajak di kasir, pajak tercetak di struk.
- Resep pelanggan bisa ditambah dan diubah langsung dari kasir (tombol Resep).
- Riwayat kasir: kolom Tanggal, No. Transaksi, Staff, Metode Pembayaran; periode dibatasi bulan berjalan.

---

## 16 Desember 2026

### `8308ab1` Penjual di Data Transaksi dan Riwayat, riwayat ganti penjual
*teguhalazizul* · Migrasi `20261216000002_penjual_log.sql` (sudah dijalankan)
- Kolom dan filter Penjual di Data Transaksi (ikut Excel) dan Riwayat kasir.
- Laporan Per Penjual menampilkan riwayat ganti penjual.



### `846d71c` Kasir: pilih penjual per transaksi dengan PIN, laporan per penjual
*teguh23ti* · Migrasi `20261216000001_penjual.sql` (sudah dijalankan)
- Satu akun kasir dipakai bersama; setiap transaksi dicatat atas nama karyawan yang melayani.
- Baris Penjual di atas keranjang: ketuk nama, masukkan PIN penjual 4 angka. Bayar meminta penjual dulu bila belum dipilih.
- Owner mengatur PIN penjual di Data Staff.
- Struk dan detail nota menampilkan "Dilayani oleh"; menu baru Laporan › Penjualan › Per Penjual.
- Sebelum migrasi dijalankan, fitur ini tersembunyi dan halaman lain tetap berjalan.

---

## 15 Desember 2026

### `4531931` Kasir mulai di tab Semua, ubah harga per barang dihapus, avatar pelanggan berwarna
*teguh23ti*
- Kasir selalu dibuka di tab Semua, bukan Favorit.
- Keranjang: tombol "Ubah harga / diskon" dan klik nama barang dihapus, termasuk harga sementara, diskon, dan catatan per barang. Diskon transaksi tetap ada.
- Daftar pelanggan: avatar inisial berwarna per nama, tanggal daftar, label "Belum belanja".
- Teks "Kasir Pintar" dihapus dari halaman Voucher, pencarian kasir, dan pesan error import.

### `f4be70c` Cabang ke Supabase, ganti akun & resep di kasir, loading navigasi
*teguhalazizul* · Migrasi `20261215000006_cabang.sql` (sudah dijalankan)
- Cabang dan transfer barang tersimpan di database, menggantikan mode pratinjau di browser.
- Stok per cabang dan transfer bernomor. Stok total tetap di data barang; stok Toko Utama = stok total dikurangi stok yang ada di cabang.
- Penjualan dan batal transaksi di cabang mengubah stok cabang; transaksi ditandai lokasinya.
- Ringkasan Cabang menampilkan penjualan 30 hari per lokasi.
- Kasir: pilih lokasi jualan, dan stok di daftar barang mengikuti lokasi itu.
- Kasir: ganti akun dari nama user (pilih akun lalu kata sandi; Owner tidak tampil).
- Kasir: tombol Detail pelanggan untuk melihat resep mata.
- Indikator loading saat pindah menu dan menyimpan form.

### `f09e749` Login "Ingat saya", hapus role Admin, peran satu daftar
*teguhalazizul* · Migrasi `20261215000005_peran_satu_daftar.sql` (sudah dijalankan)
- Login: "Lupa kata sandi" dihapus, ditambah "Ingat saya". Tanpa centang, sesi berakhir saat browser ditutup.
- Role Admin dihapus. Tipe akun tinggal Owner atau staf dengan peran. Data Staff, Peran, dan PIN persetujuan khusus Owner.
- Peran jadi satu daftar yang bisa diubah, disalin, dan dihapus. Jenis akses: Dashboard + kasir, Kasir saja, atau Custom.
- Peran Kasir bawaan tanpa izin ubah harga dan diskon, dicek juga di database.

### `9454fec` Pengaturan printer per PC untuk struk dan label
*teguhalazizul*
- Menu Pengaturan > Toko > Printer dan tombol printer di layar kasir. Daftar printer disimpan per PC.
- Preset Eppos EP5858L (58 mm), IWARE IW-8220 (80 mm), Xprinter XP-420B (100 mm, struk dan label).
- Atur lebar kertas, huruf, dan jumlah salinan; tombol Tes cetak.
- Cetak Label: 1 stiker per lembar, 100 x 50 mm.
- Dialog bertumpuk: Escape hanya menutup dialog paling atas.

### `ff941fb` Ikon tab browser pakai logo toko
*teguhalazizul*
- Ikon tab dan ikon layar utama HP memakai monogram "ss" dari logo toko.

### `b0112f3` Pilih peran buatan saat tambah/ubah user
*teguhalazizul*
- Form user memakai satu pilihan peran, termasuk peran buatan sendiri (mis. Leader).
- Halaman Peran & Hak Akses menampilkan peran bawaan beserta jumlah user, dan tombol Salin.

### `745eeac` Kasir lengkap, scan QR, poin pelanggan, peran & hak akses
*teguhalazizul* · Migrasi `20261215000001` s.d. `04` (sudah dijalankan)
- Menu Pesanan Kacamata dan sisa tagihan/piutang dihapus.
- Kasir: transaksi tambahan, harga sementara (PIN bila harga turun), keypad bayar, shortcut keyboard (F2, F5, F7, F12, Ctrl+D/K/P), nama pelanggan cepat, potensi untung.
- Scan label QR di kasir dan halaman Cetak Label barang.
- Poin pelanggan: pengaturan, poin per barang, tukar poin di kasir, laporan dan koreksi poin.
- Peran & Hak Akses: menu dan aksi per peran, dicek juga di database.
- Sidebar dirapikan: menu Tipe Pelanggan, Pajak, Biaya, Absensi dihapus.

---

## 12 Desember 2026

### `7f99858` Kasir: pemilihan barang berupa daftar tanpa foto
*teguh23ti*
- Grid kartu berfoto diganti daftar ringkas supaya layar kasir lebih ringan.
- Tiap baris: nama, kategori dan varian, harga, label stok. Barang habis tetap pudar dan tidak bisa dipilih.

### `99c673e` Hapus menu Transaksi
*teguh23ti*
- Grup Transaksi dihapus dari sidebar. Pembelian dan Keuangan pindah ke Database.
- Daftar nota penjualan digantikan Laporan > Penjualan > Data Transaksi; alamat lama dialihkan.

---

## 11 Desember 2026

### `11c2072` Gabungkan Laba Kotor dan Laba Rugi
*teguh23ti*
- Satu menu Laporan > Laba Rugi dengan kotak utama Laba Bersih.
- Pemasukan Lain dan Pengeluaran Lain diambil dari menu Keuangan, lengkap dengan rincian per kategori.
- Alamat lama (Laba Kotor dan tab Laba Rugi) dialihkan.

### `bfa0b03` Menu User masuk Pengaturan
*teguh23ti*
- Pengaturan bersubmenu: Profil, Toko, Pembayaran, Manajemen Staff.
- Halaman Profil baru: ubah nama, ganti password, PIN persetujuan.
- Halaman User pindah ke Pengaturan > Manajemen Staff > Data Staff.

### `314bbe7` Penggabungan dengan menu Pembelian, Supplier, Keuangan, Stok Opname
*teguh23ti*
- Menu dari kedua pihak digabung di sidebar.
- Laporan Pembelian membaca data pembelian ke supplier.

### `fc6a31b` Submenu Laporan, Poin, dan menu Cabang (pratinjau)
*teguh23ti*
- Laporan bersubmenu: Penjualan (Harian, Data Transaksi, per Barang/Kategori/Kasir/Metode), Pembelian, Poin, Hutang & Piutang, Shift Kasir.
- Laporan Data Transaksi dengan filter, atur kolom, dan export.
- Menu Cabang mode pratinjau (data hanya di browser).

---

## 10 Desember 2026

### `7b67053` Hapus Pelunasan dan DP
*teguhalazizul* · Migrasi `20261210000005`
- Setiap transaksi kasir wajib lunas; menu dan tombol pelunasan dihapus.

### `2748472` Supplier, Pembelian, Keuangan, Stok Opname, Laba Rugi & Hutang
*teguhalazizul* · Migrasi `20261210000001` s.d. `04`
- Supplier: daftar, tambah/ubah/hapus, export.
- Pembelian ke supplier: stok masuk otomatis, harga beli diperbarui, bayar hutang, batal.
- Keuangan: catat pemasukan dan pengeluaran di luar penjualan.
- Stok Opname: hitung fisik dan sesuaikan stok.

### `c744ef9` Manajemen Stok, Log Barang, dan Kategori
*teguh23ti*
- Manajemen Stok dengan aksi Ubah, Log, Detail, export, dan paginasi.
- Halaman Log Barang dengan filter tanggal dan unduh Excel.
- Kategori: tabel dengan toggle aktif, aksi massal, pilihan Kategori/Brand.

### `953bf84` Perbaikan bentuk toggle
*teguh23ti*
- Knob toggle tidak lagi keluar dari track saat aktif; area sentuh 44 px.

### `8313276` Tabel Barang atau Jasa
*teguh23ti*
- Kolom lengkap yang bisa diurutkan, paginasi, aksi massal, dan Export Data.

### `5af7611`, `080972b`, `ce61a52` Design system Stitch
*teguh23ti*
- Halaman login, beranda, dan semua menu dashboard memakai tampilan Stitch.
- Sidebar mengikuti susunan menu Kasir Pintar.
- Tampilan responsif di HP dengan target sentuh minimal 44 px.

---

## 6 Desember 2026

### `4a3238b` Rilis awal Sweet Stockroom POS & Inventory
*teguhalazizul* · Migrasi `20261206000001` s.d. `09`
- Next.js 16 + Supabase: layar kasir, dashboard (produk, stok, pelanggan, pesanan, transaksi, laporan, user, pengaturan), struk digital, import data barang, dan keepalive Supabase.
