# Log Aktivitas Perubahan – Sweet Stockroom POS

Catatan setiap perubahan yang masuk ke branch `main`, terbaru di atas. Setiap entri memuat kode commit, pembuat, dan ringkasan perubahannya.
Kolom **Migrasi** menandai perubahan yang butuh file SQL dijalankan di Supabase (SQL Editor) sebelum kodenya dipakai.

| Tanggal | Commit | Pembuat | Ringkasan | Migrasi |
|---|---|---|---|---|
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
