# Checklist POS Kasir: Kasir Pintar desktop vs Sweet Stockroom

Hasil membaca aplikasi **Kasir Pintar POS** (Windows) pada 15 Des 2026. Hanya dilihat, tidak ada transaksi yang disimpan.

Status POS kita: ✅ sudah ada · 🟡 ada tapi beda/kurang · ⬜ belum ada · ➖ tidak perlu untuk toko optik

## Layar Transaksi

| Fitur di Kasir Pintar | Keterangan | POS kita | Usulan |
|---|---|---|---|
| Cari barang + tombol scan barcode | Kolom "cari disini", ikon barcode | ✅ | – |
| Refresh katalog (F5) | Muat ulang daftar barang | 🟡 otomatis, tanpa tombol | Tambah tombol + shortcut F5 |
| Filter kategori (chip "Semua", dst.) | Di atas daftar barang | ✅ | – |
| Daftar barang list, tampil sisa stok + harga | "Sisa 10 • Rp 6.000" | ✅ (sudah list tanpa foto) | – |
| Badge jumlah di barang yang sudah di keranjang | Angka di kanan baris | ⬜ | Tambah |
| **Transaksi Tambahan (Ctrl+T)** | Barang/jasa manual: nama, kode, harga dasar, harga jual, qty, tanpa harus ada di database | ⬜ | Berguna untuk jasa servis/lain-lain |
| **Diskon transaksi (Ctrl+D)** | Pilih diskon tersimpan atau ketik %/Rp | ✅ diskon transaksi + voucher | Tambah shortcut Ctrl+D |
| **Pajak (Ctrl+J)** | Pajak default toko atau set 0/lainnya | ⬜ | Nanti (pajak "nanti" di checklist menu) |
| PPOB | Pulsa/token listrik | ➖ | – |
| Tukar Poin Jadi Barang | Poin pelanggan | ➖ | – |
| Pesanan tersimpan (tombol oranye + jumlah) | Daftar pesanan: filter Umum/Olshopin, cari nama, jatuh tempo, arsip | ✅ Hold (transaksi tersimpan) | Tampilkan jumlah hold di header |
| Simpan Pesanan (Ctrl+P) | Simpan keranjang untuk dibayar nanti | ✅ Hold | Tambah shortcut Ctrl+P |
| Batalkan | Kosongkan keranjang | ✅ Kosongkan | – |
| + Biaya (Ctrl+B) | Biaya tambahan per transaksi (nama + nominal), tab Ongkir per kota | ⬜ | Opsional (mis. ongkir kirim kacamata) |
| Biaya Layanan (%) | Toggle + persen | ➖ | – |
| Untung (potensi untung) | Laba transaksi berjalan, bisa disembunyikan | ⬜ | Hanya untuk Owner/Admin, jangan untuk Kasir |
| Promosi terbaca | Promo otomatis yang cocok dengan keranjang | ➖ | – |
| Pilih pelanggan / ketik nama tanpa simpan | Input pelanggan cepat | 🟡 harus pilih/buat pelanggan | Tambah "nama saja tanpa disimpan" |

## Edit Item di Keranjang

| Fitur | POS kita | Usulan |
|---|---|---|
| Ubah qty (− / +) | ✅ | – |
| Ubah harga sementara | ⬜ | Tambah, wajib PIN Admin untuk Kasir |
| Diskon per item (% / Rp) | ✅ | – |
| Catatan singkat per item | ✅ | – |
| Addon | ➖ | – |
| Hapus item + konfirmasi | ✅ (tanpa konfirmasi) | – |

## Layar Bayar (F12)

| Fitur | POS kita | Usulan |
|---|---|---|
| Layar penuh dengan keypad angka (7-8-9, 00, 000, C, hapus) | ⬜ (input biasa) | Tambah keypad untuk layar sentuh |
| Uang Pas (F2) | ✅ (tanpa shortcut) | Tambah F2 |
| Tombol nominal cepat 20rb / 50rb / 100rb | ✅ 50rb–500rb | Tambah 20rb |
| Metode lain (non-tunai) | ✅ + split payment | – |
| Selesai (F12) | ✅ "Simpan & Cetak Struk" | Tambah shortcut F12 |

## Menu Samping

| Menu Kasir Pintar | POS kita |
|---|---|
| Manajemen (Barang, Kategori, Pelanggan, Supplier, Tipe Pelanggan, Diskon, Pajak, Biaya, Marketing, Komisi Staff) | Di Dashboard (link Dashboard di header kasir) |
| Transaksi Penjualan | ✅ Kasir |
| Pembelian ke Supplier | Di Dashboard › Database › Pembelian |
| Keuangan | Di Dashboard › Database › Keuangan |
| Laporan (Keuangan, Penjualan, Pembelian, Lebih Lengkap) | Di Dashboard › Laporan |
| Shift (wajib Cash Drawer dulu, riwayat per tanggal) | ✅ buka/tutup shift di kasir |
| Absensi | ➖ |
| PPOB, Toko online, Pusat Bantuan | ➖ |
| Riwayat transaksi | ✅ Riwayat |

## Pengaturan Transaksi

Wajib online · mode scan otomatis · penjualan berdasarkan nominal · nomor meja · tampilan item List/Grid · atribut item (sisa stok, diskon, harga, letak rak) · mode cari barcode (default/IMEI/varian/multisatuan) · dialog tipe harga · tampilkan potensi untung · mode stok tracking (FIFO/LIFO/Average/Default).

Yang relevan untuk toko optik: tampilan List/Grid, atribut item (sisa stok/harga), tampilkan potensi untung. Sisanya ➖.
