# DESIGN.md: Sweet Stockroom POS

Arah desain untuk semua UI aplikasi. Dibaca bersama `.claude/skills/antislop` (filter).

Dial: ENERGY 1 / RHYTHM 2 / MOTION 1

## Design Read

Aplikasi kasir dan back-office untuk staf toko kacamata, dipakai seharian di PC, tablet, dan HP. Gaya tenang dan utilitarian yang meminjam suara logo: wordmark "sweet stockroom" huruf kecil, hitam di atas krem. Kecepatan baca kasir lebih penting dari dekorasi.

## Identitas

- **Sumber:** `logo.jpg` dari klien (wordmark huruf kecil, hitam di atas krem). Logo dipakai apa adanya, tidak digambar ulang.
- **Motif identitas:** gambar garis tipis sepasang kacamata (dua lingkaran + jembatan) di empty state, dan wordmark huruf kecil di header. Alasan: menghubungkan layar kosong ke produk toko, bukan ilustrasi generik.

## Palet (2 warna inti + 1 aksen)

| Peran | Warna | Alasan |
|---|---|---|
| Latar | Krem `#F4F1EA` | Diambil dari latar logo |
| Tinta | `#1B1B1B` | Warna wordmark; teks utama dan tombol utama |
| Aksen | Bata `#A13D24` | Satu-satunya aksen: tombol Bayar dan harga setelah diskon. Hangat, kontras putih 6,3:1 |
| Netral | Putih `#FFFFFF` (panel), garis `#E2DDD2`, teks sekunder `#5B574F` (kontras 6,4:1 di krem) | Panel kerja yang bersih |
| Data grafik | `#b0582c` | Turunan hue bata untuk batang grafik satu seri; lolos validator dataviz (lightness, chroma, kontras) |
| Status | Hijau `#2F6B3A`, merah `#A3261E`, kuning `#7A4F00` di atas `#FBEFD5` | Fungsional saja: lunas, error/habis, stok menipis |

## Tipografi

Poppins 400/500/600/700 (ditetapkan PRD; geometris dan huruf kecilnya selaras dengan wordmark logo). Kasir 16 px, dashboard 14 px. Angka uang memakai `tabular-nums` supaya rata saat berubah.

## Bentuk & ruang

- Radius 8 px untuk panel, input, tombol; 6 px untuk tag status. Tidak ada bentuk pil.
- Batas area memakai garis 1 px dan ruang kosong. Shadow hanya untuk lapisan yang benar-benar di atas: dialog, drawer, bottom sheet.
- Target sentuh minimal 44 px.

## Gerak

Hanya umpan balik hover/tekan dan transisi buka/tutup dialog 150 ms. Dimatikan saat `prefers-reduced-motion`.

## Ikon

Ikon garis (lucide-react) hanya di tempat yang mempercepat pengenalan: cari, scan, keranjang, hapus, cetak, WhatsApp, metode bayar, menu navigasi. Tidak ada ikon dekoratif.
