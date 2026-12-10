# Checklist Menu ala Kasir Pintar (Back Office / Dashboard)

Sumber: help.kasirpintar.co.id (struktur artikel "Kasir Pintar Dashboard" & "Website / Back Office"), dibaca 10 Des 2026.
Status repo: ✅ sudah ada · 🟡 ada sebagian / "segera" · ⬜ belum ada.

Tandai kolom **Pakai?** dengan `ya` / `tidak` / `nanti` (opsional, dikerjakan belakangan). Isi awal di bawah adalah usulan Claude (10 Des 2026); silakan diubah.

## Beranda
| Menu | Status repo | Pakai? |
|---|---|---|
| Ringkasan penjualan & grafik | ✅ `/dashboard` | ya |

## Database
| Menu | Status repo | Pakai? |
|---|---|---|
| Barang atau Jasa (tambah, varian, gambar, import/export Excel, cetak barcode) | ✅ `/dashboard/produk` | ya |
| Tipe harga / multisatuan / barang paket / add-on / IMEI / bahan baku | ⬜ | tidak |
| Manajemen Stok (+ log barang) | ✅ `/dashboard/stok` | ya |
| Stok Opname | ✅ `/dashboard/stok-opname` | ya |
| Kategori | ✅ `/dashboard/produk/kategori` | ya |
| Pelanggan | ✅ `/dashboard/pelanggan` | ya |
| Tipe Pelanggan | 🟡 segera | tidak |
| Supplier | ✅ `/dashboard/supplier` | ya |
| Diskon / Voucher | ✅ (Pengaturan › voucher) | ya |
| Pajak | 🟡 segera | nanti |
| Biaya Tambahan (Modul Biaya) | 🟡 segera | tidak |
| Poin pelanggan (tukar poin jadi diskon) | ⬜ | tidak |
| Komisi Staf | ⬜ | tidak |
| Cash Drawer | ⬜ | nanti |

## Transaksi & Pesanan
| Menu | Status repo | Pakai? |
|---|---|---|
| Kasir (POS) | ✅ `/kasir` | ya |
| Pesanan / pelunasan (DP) | ✅ `/kasir/pesanan`, `/kasir/pelunasan`, `/dashboard/pesanan` | ya |
| Riwayat / daftar transaksi, batal & hapus transaksi | ✅ `/dashboard/transaksi`, `/kasir/riwayat` | ya |
| Retur penjualan | ⬜ | nanti |
| Struk digital (share link) | ✅ `/struk/[token]` | ya |
| Surat jalan | ⬜ | tidak |

## Pembelian (ke Supplier)
| Menu | Status repo | Pakai? |
|---|---|---|
| Catat pembelian barang ke supplier | ✅ `/dashboard/pembelian` | ya |
| Draft pembelian / import Excel | ⬜ | nanti |
| Retur pembelian | ⬜ | nanti |

## Keuangan
| Menu | Status repo | Pakai? |
|---|---|---|
| Pemasukan & pengeluaran lain | ✅ `/dashboard/keuangan` | ya |
| Hutang (ke supplier) | ✅ Pembelian (filter Hutang) + Laporan › Hutang | ya |
| Piutang (pelanggan) + cicilan | ❌ dihapus: transaksi wajib lunas, tanpa DP | tidak |

## Shift
| Menu | Status repo | Pakai? |
|---|---|---|
| Buka/tutup shift, rekap uang kas, cetak rekap | ⬜ | nanti |
| Absensi staf (plugin StaffPlus) | ⬜ | tidak |

## Laporan
Repo sekarang: `/dashboard/laporan` (penjualan kotor/bersih, laba kotor).
| Laporan | Pakai? |
|---|---|
| Transaksi Penjualan / Data Transaksi | ya |
| Penjualan per Barang | ya |
| Penjualan per Kategori | ya |
| Metode Pembayaran (termasuk QRIS, multi payment) | ya |
| Laba Rugi | ya (✅ Laporan › Laba rugi) |
| Keuangan / Arus Kas | ya |
| Modal | ya |
| Pajak | nanti |
| Biaya Layanan, Pembulatan, Biaya & MDR | tidak |
| Persediaan | ya |
| Arus Stok | ya |
| Umur Stok | nanti |
| Transaksi Pembelian / Data Pembelian | ya (✅ menu Pembelian + Export) |
| Retur Transaksi / Retur Pembelian | nanti |
| Hutang / Cicilan Piutang | ya |
| Shift | nanti |
| Komisi Staf / Absensi Staf | tidak |
| Pelanggan: Tipe Pelanggan, Poin, Pengunjung (jam ramai) | tidak |
| Transaksi Berpromo | tidak |

## User & Pengaturan
| Menu | Status repo | Pakai? |
|---|---|---|
| Akun staf + hak akses per role | ✅ `/dashboard/user` | ya |
| Data toko | ✅ `/dashboard/pengaturan` | ya |
| Printer / template struk / template pesan share struk | 🟡 cek | ya |
| Biaya layanan & pembulatan total | ⬜ | tidak |
| Log Owner / Log Staf (aktivitas) | ⬜ | nanti |
| Reset data | ⬜ | tidak |

## Biasanya tidak relevan untuk toko kacamata
Manajemen cabang, Toko online (Olshopin), PPOB, GrabFood/QR Meja, Food Menu, Bahan Baku, POS Offline, Coin Premium, Referral.

---

# Detail dari akun

Dibaca langsung dari back office Kasir Pintar (Back Office Ver. 0.3.9, 2026-11-12) pada 10 Des 2026, dengan akun gratis (trial plugin sudah habis). Data di akun hampir kosong, jadi yang dicatat adalah struktur halamannya.
🔒 = terkunci: membuka halaman langsung diarahkan ke halaman Plugin (Business Account Rp 55.500/bln, Bahan Baku, Desktop, POS Offline, Food Menu, StaffPlus).
Semua tabel memakai pola DataTables: kolom cari, "Showing x to y of z entries", paging Previous/Next.

## Struktur sidebar (urutan asli)
Misi Hadiah · Pembayaran (billing) · **Dashboard** · **Database** (Barang atau Jasa, Manajemen Stok, Kategori, Pelanggan & Supplier › Pelanggan / Tipe Pelanggan / Supplier, Diskon Pajak & Biaya › Diskon / Pajak / Modul Biaya, Cash Drawer, Marketing › Promosi / Poin / Komisi, Stok Opname) · **Transaksi** (Penjualan, Pembelian, Keuangan) · **Laporan** (lihat di bawah) · **Cabang** · **Pengaturan** · E-Katalog · PPOB · Program Referral · Integrasi · Pinjaman. Menu akun (kanan atas): Profil, Ganti Password, Logout, notifikasi, bahasa EN/ID.

## Dashboard (`/account/monitoring`)
- Tanggal hari ini; toggle "Tampilkan Total Pendapatan Sebelum Piutang Dibayar" dan "Tampilkan Untung Sebelum Piutang Dibayar".
- Kartu: Jumlah Transaksi, Pendapatan, Keuntungan.
- Grafik per jam (00:00–23:00): Transaksi, Pendapatan, Keuntungan.
- Tabel hari ini: Laporan Penjualan Barang (Kode, Nama, Jumlah Barang, Jumlah Transaksi, Keuntungan, Pendapatan); Laporan Penjualan per Staff 🔒 Business (Email, Jumlah Transaksi, Keuntungan, Pendapatan); Laporan Manajemen Stok 🔒 Business (Tanggal, Nama, Masuk, Keluar, Stok, Email, Mode, Keterangan).

## Database
| Menu | Tombol / filter | Kolom tabel | Catatan |
|---|---|---|---|
| Barang atau Jasa | Tambah Produk, Import Produk Baru, Export/Import Edit Produk, Export/Import Tipe Produk, Export Barcode, Export Label Maker, Manajemen Bulk (hapus terpilih, export), cari semua kolom | ☐, Gambar, Kode, Nama, Kategori, Harga Jual, Harga Dasar, Stok, Diskon, Tipe Barang, Score (kelengkapan data), Aksi: Detail | |
| ↳ Form Tambah Produk | Simpan, Simpan & Tambah Baru, Batal | Tipe Barang (Default, Add On; Multi Satuan/Varian/Paket/Multi IMEI 🔒 Business; Bahan Baku 🔒 plugin), Foto, Auto SKU, Nama*, Kode*, Kategori, Harga Beli*, Harga Jual*, Jenis Stok (Barang/Jasa), Stok*, Minimum Stok, Satuan, Berat (gram), Diskon (% / Rp), Letak Rak, Tampilkan Barang, Tambahkan ke cabang 🔒, Keterangan, Data Toko Online (Olshopin) | |
| Manajemen Stok | Import/Export Stok, cari | Kode, Nama, Kategori, Stok, Harga Jual, Harga Dasar, Aksi: Ubah, Log, Detail | Barang Jasa/Varian/IMEI tidak bisa diatur stoknya di sini |
| Kategori | Tambah Kategori | Kategori, Aksi: Edit, Detail, Hapus, Hapus Beserta Barang | |
| Pelanggan | Tambah Pelanggan, Import Data Pelanggan, Export/Edit Pelanggan, Export QRCode Pelanggan, Atur Kolom | Nama, Email, No HP, Alamat, Tanggal Dibuat, Aksi | |
| Tipe Pelanggan | – | – | 🔒 Business |
| Supplier | Tambah Supplier, Import Data Supplier, Export/Edit Supplier | Nama Lengkap, Alamat, Email, No HP, Aksi | |
| Diskon | Tambah Diskon | Nama Diskon, Jumlah Diskon, Tipe Diskon, Aksi | |
| Pajak | Tambah Pajak, link ke Pajak Default | Nama Pajak, Jumlah Pajak, Aksi | |
| Modul Biaya | Tambah Biaya | Nama Modul, Biaya (Rp), Aksi | |
| Cash Drawer | Tambah Cash Drawer | Nama Cash Drawer, Status, Nominal Akhir (Rp), Aksi | |
| Promosi | – | – | 🔒 Business |
| Poin | – | – | 🔒 Business |
| Komisi | – | – | 🔒 Business |
| Stok Opname | Tambah Stok Opname, filter rentang tanggal | Tanggal, Nama Staff, Sebagai, Keterangan, Tanggal Disesuaikan, Aksi | |

## Transaksi
Ketiga menu di web **hanya berisi info/link unduh aplikasi**. Input transaksi tidak bisa dilakukan di back office web.
- Penjualan: hanya tersedia di Android (Pro/Free), POS iOS 🔒 Business, Desktop 🔒 plugin Desktop, POS Windows/Mac.
- Pembelian: Android Pro, Desktop 🔒, Kasir Pintar POS/Dashboard; "AI Invoicing Pembelian" 🔒 Business (di Backoffice V2).
- Keuangan (pemasukan/pengeluaran lain): sama seperti Penjualan, hanya di aplikasi.

## Laporan
| Laporan | Filter / tombol | Isi / kolom |
|---|---|---|
| Laba Rugi | Rentang tanggal, toggle "Pemasukan Sebelum Piutang Dibayar", Export | Ringkasan: Laba Bersih, Total Pemasukan (Penjualan, Pemasukan Lain), Total Pengeluaran (HPP, Pengeluaran Lain). Tab Penjualan/Pengeluaran: Tanggal, Kategori, Nominal, HPP, Catatan |
| Keuangan | Rentang tanggal, Export | Pemasukan Lain, Pengeluaran Lain; tab Pemasukan/Pengeluaran: Tanggal, Kategori, Nominal, Catatan, Lampiran |
| Penjualan › Transaksi | Cari ID struk, ikon refresh | Grafik per tahun (Transaksi, Keuntungan, Pendapatan), tabel: Tanggal, Jumlah Transaksi, Pendapatan, Keuntungan, Aksi (drill-down) |
| Penjualan › Data Transaksi | Tanggal, Metode Pembayaran (Cash, Debit, Transfer, GoPay, OVO, Cashlez, Dana, LinkAja, QRIS, Multipayment), Tipe Transaksi (Tunai/Kredit), Kasir, Cari, Atur Kolom, Download Laporan | ID Struk, Email Staff, Tanggal, Metode Pembayaran, Tipe Pembayaran, Keuntungan, Total Tagihan, Yang Dibayarkan, Label, Tipe Pelanggan (🔒), baris Total |
| Penjualan › Penjualan Barang | Tanggal, Download | Kode, Nama, Jumlah, Total Pendapatan, Keuntungan |
| Penjualan › Penjualan Kategori | Tanggal, Download | Kode, Jumlah Barang, Total Pendapatan, Keuntungan, Aksi |
| Pembelian › Pembelian | – | Tidak tampil (tidak ada data, minta sinkron dari aplikasi) |
| Pembelian › Data Pembelian | Tanggal, Tipe Pembayaran (Tunai/Kredit), Kasir, Cari, Download | ID Struk, Email Staff, Tanggal, Tipe Pembayaran, Diskon, Pajak, Total Tagihan, Yang Dibayarkan, Total |
| Poin › Berdasarkan Pelanggan / Penukaran Barang Berpoin / Penjualan Barang Berpoin | Tanggal, pelanggan, Download | Nama, Email, Poin Ditukar, Poin Didapat, Transaksi, Aksi (fitur Poin sendiri 🔒) |
| Hutang & Piutang › Hutang / Piutang | Tanggal, Export | ID Struk, Nama, Email, Tanggal Transaksi, Total, Bayar, Kurang, Status, Jatuh Tempo, Keterlambatan, Aksi |
| Modal | Export Modal | Total Sisa Modal; Nama, Kode, Kategori, Stok, Sisa Modal, Tipe Barang, Detail |
| Retur › Retur Transaksi | Tanggal, cari ID struk | ID Struk, Tanggal Retur, Total Pembayaran, Status, Aksi |
| Retur › Retur Pembelian | Tanggal, cari ID struk | ID Struk, Tanggal Retur, Total Pembayaran, Uang, Status, Aksi |
| Shift | Tanggal, Cash Drawer, Kasir, Download | Nama Staff, Email Staff, Cashdrawer, Mulai Shift, Shift Selesai, Aksi |
| Biaya › Transaksi Penjualan / Transaksi Pembelian | Tanggal, Kasir, Metode Pembayaran, Cari, Download | ID Struk, Staff, Waktu, Metode Pembayaran, Total |
| Biaya › MDR | sama | ID Struk, Staff, Waktu, Metode Pembayaran, MDR Transfer |
| Pajak | Tanggal, Download | Waktu, Pajak (Rp), Total |
| PPOB | (tidak dibuka, tidak relevan) | |
| Pengunjung | Tanggal, mode Jam/Hari/Tanggal/Bulan, Download | Grafik pengunjung, daftar jam 00:00–23:00 + jumlah, Total |
| Promosi › Transaksi Berpromo / Penjualan Barang | Tanggal, Cari, Download | Nama Promosi, Jumlah Transaksi, Pendapatan, Keuntungan, Aksi |
| Penilaian Toko | Periode, filter bintang 1–5, Download | Ringkasan rating; Tanggal Penilaian, Nama, Ulasan, Nomor Struk, Aksi |

## Cabang
Bulk Pembayaran, Dashboard Cabang (kartu Transaksi/Pendapatan/Keuntungan semua cabang + grafik per cabang; tabel transaksi cabang 🔒 Business), Manajemen Barang (per cabang), Transfer Barang, Laporan Transfer (Tanpa/Dengan Konfirmasi), Pengaturan cabang.

## Pengaturan
| Menu | Isi |
|---|---|
| Profil | Ubah Nomor + Verifikasi, Ganti Password, Ganti PIN PPOB, Log Owner, preferensi notifikasi (Aplikasi, Billing, PPOB, Promosi, Newsletter; E-mail/WhatsApp), Verifikasi Dua Langkah, Nonaktifkan Akun |
| Toko › Toko Fisik | Logo (JPG/PNG/WEBP, maks 3 MB), Nama Toko*, Pemilik*, Alamat*, Telepon*, Negara*, Provinsi*, Kota*, Bidang Usaha, Deskripsi, Pengaturan Stok, Kurs Mata Uang, Moto, titik lokasi peta |
| Toko › Toko Online / Linkpintar / QR Order | Fitur toko online & QR order (tidak dibuka, tidak relevan) |
| Pembayaran › Metode Pembayaran | 8 metode bawaan tidak bisa diubah (Cash, Debit, Transfer, GoPay, OVO, Cashlez, Dana, LinkAja) + QRIS, EDC BCA; Tambah Metode Pembayaran (buatan user bisa diedit) |
| Pembayaran › Pajak Default | Satu isian Pajak Default (%) |
| Pembayaran › Biaya Layanan, Pembulatan | 🔒 Business |
| Penyimpanan | Kuota gambar 10 MB gratis, pemakaian, beli paket tambahan |
| Reset Data | OTP email → mode (semua / laporan transaksi tertentu) → pilih data: Gambar, Barang, Kategori, Poin, Modul Biaya, Promosi, Cash Drawer & Shift, Laporan Transaksi, Laporan Pembelian, Pelanggan & Log Poin, Supplier, Diskon, Pajak, Staff & Absensi, Pesanan Transaksi, Pesanan Olshopin |
| Plugin | Daftar plugin berbayar + status trial |
| Struk | Toggle: Logo, Cetak Otomatis, Nomor Struk, Kode Struk, No. Urut, Satuan di sebelah Qty, Alamat Pelanggan, Total Kuantitas, Kolom Tanda Tangan Hutang/Piutang, Tipe Harga, Pisah Biaya Admin, Poin Akhir, Sembunyikan Persentase Pajak, Struk Online & Kritik Saran (mode Link / QR Code), QRIS di struk online piutang; Keterangan Header/Footer; pratinjau struk |
| Manajemen Staff › Data Staff | Gratis 5 staff (lebih: Rp 11.100/staff). Tambah Staff; kolom Nama Lengkap, Email, Nomor HP, Role, Status, Aksi (Hak Akses, Ubah, Log). Role: Administrator, Manajer, Kasir, Otorisator. Matriks default: Transaksi (Owner/Admin/Kasir), Database (semua kecuali Otorisasi), Laporan (Owner/Admin/Manajer), Otorisasi (hanya Otorisator) |
| Manajemen Staff › Absensi Staff | 🔒 plugin StaffPlus |
| Akses Bantuan | Memberi akses sementara ke tim support (Buat Akses Bantuan) |
| Tampilan Backoffice | Warna menu (Emerald / White Ivory / Black Charcoal), gaya breadcrumb |

## Menu lain (tidak relevan untuk toko kacamata, tidak dirinci)
E-Katalog (Daftar Pesanan, Pengiriman & Pembayaran), PPOB (Deposit, Harga Prabayar/Pascabayar), Program Referral, Integrasi, Pinjaman, Misi Hadiah, Pembayaran (billing langganan).

## Ringkasan terkunci di akun gratis
Tipe Pelanggan, Promosi, Poin, Komisi, Biaya Layanan, Pembulatan, Absensi Staff, tipe barang Multi Satuan/Varian/Paket/IMEI/Bahan Baku, laporan per staff & log stok di Dashboard, kolom Tipe Pelanggan di Data Transaksi, tambah barang ke cabang.
