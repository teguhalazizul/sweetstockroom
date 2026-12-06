# Prompt Google Stitch – Sweet Stockroom POS

Dasar: PRD v2.0 (6 Des 2026).

## Cara pakai

1. Buat **satu project** di Stitch supaya gaya antar-layar konsisten.
2. Mulai dengan **Prompt 0 (Design System)**. Prompt ini ikut ditempel di awal setiap prompt layar, atau cukup tulis "Use the same design system as the previous screens".
3. Generate **satu layar per prompt**. Stitch lebih rapi kalau satu prompt = satu layar.
4. Pilih mode **Web** untuk layar desktop/tablet dan **Mobile** untuk layar HP.
5. Prompt ditulis dalam bahasa Inggris (Stitch lebih akurat), tetapi **semua label UI diminta dalam Bahasa Indonesia**.
6. Warna di bawah hanya **placeholder** karena logo & palet klien belum ada. Nanti cukup ganti HEX di Prompt 0, lalu minta Stitch "update the color palette".
7. Kalau hasilnya kurang pas, perbaiki dengan prompt pendek, misalnya: "Make the cart panel wider", "Increase button size to 48px", "Use Rupiah format Rp1.250.000".

---

## Prompt 0 – Design System (tempel di awal)

```
Design system for "Sweet Stockroom POS", a point-of-sale and inventory web app for an eyewear store (optical frames, sunglasses, prescription lenses, accessories) in Malang, Indonesia.

Style: clean, modern, minimal, friendly retail. Light theme. Lots of white space, soft rounded corners (10–12px radius), subtle borders (#E5E7EB), very light shadows. Built with Tailwind CSS + shadcn/ui look.

Font: Poppins everywhere (weights 400, 500, 600, 700). Base size 14px on dashboard, 16px on cashier screen.

Colors (placeholder brand):
- Primary: #1F2937 (charcoal) for main buttons and headers
- Accent: #E11D74 (sweet pink) for highlights, active tabs, prices on sale
- Background: #F8F9FB, surfaces white #FFFFFF
- Success green #16A34A, error/out-of-stock red #DC2626, low-stock warning yellow #F59E0B, info blue #2563EB
- Text: #111827 primary, #6B7280 secondary

Rules:
- All UI labels in Bahasa Indonesia.
- Money in Indonesian Rupiah format: Rp1.250.000 (dot as thousand separator, no decimals), right-aligned in tables.
- Touch targets minimum 44×44px (used on tablets and phones).
- Status badges as small rounded pills: Lunas (green), Belum Lunas (yellow), Batal (red), Tersimpan (gray).
- Icons: simple outline icons (Lucide style).
- Visible keyboard focus rings, good contrast.
```

---

## A. Login

### Prompt 1 – Halaman Login (Web + Mobile)

```
Login page for Sweet Stockroom POS. Centered card on a soft light background with a subtle eyewear-themed illustration or pattern on the left half (desktop only).
Card content: store logo placeholder, title "Masuk ke Sweet Stockroom", fields "Email" and "Kata sandi" (with show/hide eye icon), checkbox "Ingat saya", full-width primary button "Masuk", small error message area in red ("Email atau kata sandi salah").
Footer text: "Jl. Soekarno Hatta No. 59A, Malang".
Responsive: on mobile, only the card, full width with padding.
```

---

## B. Layar Kasir (`/kasir`)

### Prompt 2 – Kasir utama, desktop (Web, 1440px)

```
Full-screen cashier (POS) screen, desktop 1440px wide, NO sidebar, NO charts. Font size 16px.

Top header bar (slim): store name "Sweet Stockroom", cashier name "Kasir: Rina", shift status pill "Shift aktif · 08:00", buttons "Pelunasan", "Riwayat", "Pesanan", and "Keluar" (logout icon).

Left area (about 65% width):
- Large search bar with barcode icon, placeholder "Cari nama, brand, warna, SKU, atau scan barcode…". Small hint chip "Scanner siap".
- Category tabs as pills: "Favorit" (star icon, active), "Semua", "Frame Optik", "Sunglasses", "Lensa", "Aksesoris", "Jasa".
- Product grid, 4 columns of cards. Each card: product photo (eyeglasses), name, variant info, price, stock badge. Sample cards:
  "BRIEL" – 4 warna – Rp249.900 crossed out, Rp212.415 in pink with badge "-15%" – "Stok 3"
  "BRIEL SUN" – 2 warna – Rp299.900 – "Stok 5"
  "COREN" – Hitam Gradasi – Rp279.900 – yellow badge "Sisa 1"
  "DANTE" – Rp259.900 – red badge "Habis" (card dimmed)
  "1.56 Bluechromic SD" – lensa – Rp350.000 – "Tidak lacak stok"
  "Leather Case" – Rp35.000 – "Stok 24"
  "Lens Cleaner Spray" – Rp25.000 – "Stok 40"
  "Jasa Pasang Lensa" – Rp50.000 – label "Jasa"

Right area (about 35%, always visible) = cart panel:
- Customer row: "Pelanggan: Umum" with button "+ Pilih / Tambah pelanggan".
- Cart items list, each row: name + variant, unit price, qty stepper (- 1 +), line total, small links "Diskon" and "Catatan", trash icon. Sample items: "BRIEL – Hitam Clear" Rp212.415 (normal price Rp249.900 shown small crossed out), "1.56 Bluechromic SD – SPH -8.00" Rp350.000, "Leather Case" Rp35.000.
- Row "Voucher / Kupon" with button "Pakai voucher".
- Summary: Subtotal, Diskon item, Diskon transaksi (link "Tambah diskon"), Total (large, bold).
- Buttons: secondary "Simpan (Hold)" with badge "2 tersimpan", secondary "Kosongkan", big primary full-width "Bayar Rp597.415".
```

### Prompt 3 – Pilih varian (modal)

```
Modal dialog on the cashier screen for choosing a product variant before adding to cart.
Title "BRIEL – Pilih Warna". Product photo on top, brand and category "Frame Optik".
Grid of variant chips/cards, each with color swatch, color name, SKU, stock:
"Hitam Clear – BRIEL04 – Stok 3", "Abu Transparan – BRIEL01 – Stok 2", "Tortoise – BRIEL02 – Sisa 1" (yellow), "Gold – BRIEL05 – Habis" (disabled, red).
Price info: "Rp249.900" crossed out → "Rp212.415" with pill "Diskon 15%".
Qty stepper and primary button "Tambah ke keranjang". Close X.
```

### Prompt 4 – Pencarian lensa berdasarkan power

```
Cashier screen state where the cashier typed "-800" in the search bar while the "Lensa" tab is active.
Show helper text under search: "Menampilkan lensa SPH -8.00".
Results as a compact table/list instead of photo cards, columns: Lensa (index + type, e.g. "1.56 Bluechromic SD"), SPH, CYL, Jenis (pill "Stok" or "Pesan Lab (RX)"), Harga, Stok, button "Tambah".
Rows:
"1.56 Bluechromic SD | -8.00 | 0.00 | Stok | Rp350.000 | Tidak lacak stok"
"1.56 Bluechromic SD | -8.00 | -2.00 | Stok | Rp375.000 | Tidak lacak stok"
"1.56 Blueray Normal | -8.00 | 0.00 | Stok | Rp300.000 | Tidak lacak stok"
"1.67 Blueray SD | -8.00 | -6.00 | Pesan Lab (RX) | Rp750.000 | —"
Small quick filter chips above: "Indeks: 1.56 / 1.67", "Jenis: Blueray / Bluechromic / Night Drive", "Hanya stok / Termasuk RX".
Cart panel on the right stays visible as in the main cashier screen.
```

### Prompt 5 – Pilih / tambah pelanggan (modal)

```
Modal "Pilih Pelanggan" on cashier screen. Search field "Cari nama atau nomor WhatsApp".
List of customers with name, WhatsApp number, and small info "Sisa tagihan Rp350.000" in yellow if they have debt. Example: "Budi Santoso – 0812-3456-7890", "Siti Aminah – 0857-1111-2222 – Sisa tagihan Rp350.000".
Bottom section "Tambah pelanggan cepat": fields "Nama" and "Nomor WhatsApp", button "Simpan & pilih".
```

### Prompt 6 – Diskon & PIN Admin (modal)

```
Two small modals side by side on the cashier screen:
1) "Diskon Transaksi": toggle "Persen (%) / Rupiah (Rp)", numeric input, quick buttons 5%, 10%, 15%, 20%, info text "Batas diskon kasir: 10%", preview "Total setelah diskon Rp537.674", button "Terapkan".
2) "Perlu Persetujuan Admin": warning icon, text "Diskon 20% melebihi batas kasir (10%). Masukkan PIN Admin.", 6-digit PIN input boxes with large numeric keypad for touch, buttons "Batal" and "Setujui".
```

### Prompt 7 – Modal pembayaran (tunai, split, DP)

```
Large payment modal on the cashier screen, title "Pembayaran", total at top: "Total Tagihan Rp750.000", customer "Budi Santoso".

Left column: payment method tiles (large, touch-friendly) with icons: "Tunai", "QRIS", "Transfer", "Debit/Kredit (EDC)". Tunai selected.
Middle: amount input "Nominal diterima" with big numbers, quick buttons "Uang Pas", "Rp50.000", "Rp100.000", "Rp200.000", "Rp500.000", and an on-screen numeric keypad. For non-cash methods show optional field "No. referensi".

Right column: "Rincian Pembayaran" list showing split payments already added:
"Tunai – Rp200.000 ×", "QRIS – Rp200.000 · Ref 8812 ×", button "+ Tambah metode lain".
Summary: "Total dibayar Rp400.000", "Sisa tagihan Rp350.000" (yellow), and a notice box: "Pembayaran sebagian (DP). Sisa akan tercatat sebagai piutang – status Belum Lunas." 
For a cash-only full payment variant, show "Kembalian Rp50.000" large in green.

Bottom: secondary "Kembali", primary "Simpan & Cetak Struk" (show also a loading/disabled state).
```

### Prompt 8 – Transaksi berhasil

```
Success screen after payment on the cashier screen. Big green check icon, "Transaksi Berhasil", invoice number "SS-20261215-0007", total "Rp750.000", "Kembalian Rp50.000" (or "Sisa tagihan Rp350.000 – Belum Lunas" in yellow for DP case).
Small thermal receipt preview on the right.
Buttons: "Cetak Ulang Struk", "Kirim via WhatsApp" (green WhatsApp icon), "Salin Link Struk", and primary large "Transaksi Baru".
```

### Prompt 9 – Pelunasan piutang

```
Cashier screen page "Pelunasan" (same header as cashier screen, no sidebar).
Search "Cari nomor nota, nama, atau WhatsApp pelanggan". Table of unpaid transactions: No. Nota, Tanggal, Pelanggan, Total, Sudah Dibayar, Sisa (yellow), Status pill "Belum Lunas", button "Terima Pelunasan".
Example: "SS-20261210-0003 | 10 Des 2026 | Budi Santoso | Rp750.000 | Rp400.000 | Rp350.000".
Right side panel when a row is selected: transaction detail, payment history (DP Rp400.000 – Tunai – 10 Des), form to receive payment (method tiles, amount with "Lunasi semua" button), primary button "Simpan & Cetak Struk Pelunasan".
```

### Prompt 10 – Riwayat transaksi kasir

```
Cashier history page "Riwayat Transaksi Hari Ini" (no sidebar, cashier header with back button "Kembali ke Kasir").
Summary chips: "12 transaksi", "Total Rp8.450.000", "Tunai Rp3.200.000", "Non-tunai Rp5.250.000".
Search "Cari nomor nota". Tabs "Selesai", "Tersimpan (Hold)", "Belum Lunas".
List rows: time, invoice number, customer, items count, payment methods icons, total, status pill, button "Cetak Ulang" / "Lanjutkan" for held transactions.
```

### Prompt 11 – Pesanan kacamata resep

```
Cashier flow modal/page "Pesanan Kacamata Resep". Steps indicator: 1 Pelanggan, 2 Resep, 3 Produk, 4 Pembayaran.
Show step 2 "Resep": customer card "Budi Santoso – 0812-3456-7890" with button "Pakai resep terakhir (12 Nov 2026)".
Prescription grid table with rows "OD (Kanan)" and "OS (Kiri)" and columns SPH, CYL, AXIS, ADD. Example OD: -8.00, -2.00, 180, —. OS: -7.50, -1.50, 170, —.
Fields: PD (mm) "62", Tanggal periksa, Sumber resep (pills: "Periksa di toko", "Resep dokter", "Kacamata lama").
Fields: "Estimasi tanggal ambil" date picker, "Catatan untuk lab".
Buttons "Kembali" and primary "Lanjut pilih frame & lensa".
```

### Prompt 12 – Buka & tutup shift

```
Two cashier modals:
1) "Buka Shift": greeting "Selamat pagi, Rina", field "Kas awal" with Rupiah input and quick buttons Rp100.000 / Rp200.000 / Rp500.000, primary "Buka Shift".
2) "Tutup Shift": recap table per payment method (Tunai, QRIS, Transfer, EDC) with expected amounts, field "Uang fisik di laci", automatic "Selisih" (green if 0, red if minus), notes field, primary "Tutup Shift & Cetak Rekap".
```

### Prompt 13 – Kasir di tablet (Web, 820px)

```
Cashier screen at tablet width (820px). Same header but compact (icons only for Riwayat, Pelunasan, Keluar).
Product grid 3 columns. Cart is a slide-over side panel on the right that can be opened/closed; when closed show a floating cart button with item count badge "3" and total "Rp597.415".
Show the panel open state with overlay.
```

### Prompt 14 – Kasir di HP (Mobile, 375px)

```
Cashier screen on mobile phone (375px). Compact header: store name, menu icon.
Search bar with barcode icon, horizontally scrollable category pills, product grid 2 columns with photo, name, price, stock badge.
Sticky bottom bar: "3 item · Rp597.415" and primary button "Bayar".
Second state: cart as a bottom sheet (drag handle) listing items with qty steppers, customer row, summary, and big "Bayar" button.
No horizontal scroll.
```

---

## C. Dashboard Owner/Admin (`/dashboard`)

### Prompt 15 – Layout & Beranda (Web, 1440px)

```
Admin dashboard home for Sweet Stockroom POS, desktop 1440px. Font size 14px.
Left sidebar (white, fixed): logo, menu with icons: Beranda (active), Produk, Stok, Pelanggan, Pesanan Kacamata, Transaksi, Laporan, User, Pengaturan. Bottom: user card "Owner – Teguh" and "Keluar". A button "Buka Kasir".
Top bar: page title "Beranda", period filter segmented: Hari ini, Kemarin, 7 hari, 30 hari, Bulan ini, Custom (date range).

Content:
- Warning banner (yellow): "12 produk belum memiliki harga beli. Laba kotor bisa tidak akurat." with link "Lengkapi sekarang".
- 5 KPI cards: Penjualan Rp24.750.000 (+12%), Transaksi 48, Item Terjual 73, Laba Kotor Rp11.200.000, Total Piutang Rp2.150.000.
- Line/bar chart "Penjualan Harian" for 30 days.
- Card "5 Produk Terlaris" (ranked list with thumbnail, qty, revenue).
- Card "Stok Menipis & Habis" (variant, stock, minimum, red/yellow pill).
- Table "Transaksi Terbaru" (No. Nota, waktu, kasir, pelanggan, metode, total, status pill).
```

### Prompt 16 – Daftar produk

```
Admin page "Produk" (same sidebar layout).
Header actions: secondary "Import Kasir Pintar", secondary "Import Excel/CSV", primary "+ Tambah Produk". Sub-tab "Kategori & Brand".
Filters: search, Kategori dropdown, Brand dropdown, Status (Aktif/Nonaktif), toggle chips "Favorit", "Harga beli belum diisi" (yellow, count 12), "Stok menipis".
Table with expandable rows: Foto, Nama Produk, Kategori, Brand, Jumlah Varian, Rentang Harga, Total Stok, Diskon bawaan pill (e.g. "15%"), star icon for favorit, Status toggle, actions menu.
Expanded row "BRIEL" shows its variants: Warna, SKU, Kode lama, Harga beli (one shows "Rp1" with yellow warning icon "Belum diisi"), Harga jual, Stok, Stok min.
Include lens product row "1.56 Bluechromic SD" with label "Tidak lacak stok" and "32 varian (SPH/CYL)".
Pagination at bottom.
```

### Prompt 17 – Form tambah/ubah produk + varian

```
Admin page "Tambah Produk", two-column form layout with sticky save bar at the bottom ("Batal", primary "Simpan Produk").

Section "Informasi Produk": Nama produk, Kategori (select: Frame Optik, Sunglasses, Lensa, Aksesoris, Jasa), Brand, Material, Bentuk, photo upload dropzone (note "maks 200 KB, dikompres otomatis"), Letak rak, Keterangan, toggle Aktif, toggle Favorit.
Section "Tipe & Stok": radio "Barang (berstok)" / "Jasa", toggle "Tidak lacak stok" with helper text "Untuk lensa pesan lab atau jasa".
Section "Diskon Bawaan": select Persen/Rupiah, nilai, helper "Otomatis terpasang di kasir".
Section "Varian": editable table with columns Warna, Ukuran, SKU, Barcode, Harga Beli, Harga Jual, Stok Awal, Stok Min, delete icon; button "+ Tambah varian"; bulk fill helper "Isi harga untuk semua varian". Show inline validation error "SKU sudah dipakai" on one row.
For lens category variant columns become: SPH, CYL, RX checkbox, SKU, Harga Beli, Harga Jual.
```

### Prompt 18 – Import Kasir Pintar (review)

```
Admin page "Import dari Kasir Pintar", wizard with 3 steps: 1 Unggah File, 2 Review, 3 Selesai. Show step 2.
Info card: file "DATA_BARANG_2582091.xls", "128 baris terbaca, 3 baris instruksi dilewati".
Summary chips: "Siap disimpan 110" (green), "Perlu dicek 15" (yellow), "Gagal 3" (red).
Review table grouped by detected parent product, columns: Kode Lama, Nama Asli, → Produk Induk, → Varian (warna or SPH/CYL), Kategori (editable select), Harga Beli (warning if ≤1), Harga Jual, Stok, Catatan parser.
Example rows:
"BRIEL04 | BRIEL - Hitam Clear | BRIEL | Hitam Clear | Frame Optik"
"BRIEL03 | BRIEL SUN - Abu | BRIEL SUN | Abu | Sunglasses"
"COREN02 | COREN / Hitam Gradasi | COREN | Hitam Gradasi | Frame Optik"
"156BCSD-800C-2 | 156BCSD-800C-2 | 1.56 Bluechromic SD | SPH -8.00 CYL -2.00 | Lensa"
"RX167... | (RX) 167 BLUERAY SD -10.00 CYL -6 | 1.67 Blueray SD | SPH -10.00 CYL -6.00 · RX | Lensa"
"COUPON20 | COUPON 20% | — | — | yellow note: Akan dijadikan voucher"
Lens rows with stock 999 show toggle "Tidak lacak stok" pre-enabled with note "Stok 999 terdeteksi".
Bottom bar: "Kembali", primary "Simpan 110 produk".
```

### Prompt 19 – Stok

```
Admin page "Stok". Summary cards: Nilai Persediaan Rp86.400.000, Total Varian 412, Stok Menipis 9 (yellow), Habis 4 (red).
Actions: primary "Stok Masuk", secondary "Penyesuaian Stok".
Table per variant: Produk, Varian, SKU, Stok, Stok Min, Harga Beli, Nilai (stok × harga beli), status pill, link "Riwayat".
Side drawer open: "Stok Masuk" form – select varian (searchable), Qty, Harga beli, Catatan/Supplier, button "Simpan".
Also show a small modal "Penyesuaian Stok": varian, Tambah/Kurang toggle, qty, required "Alasan" select (Rusak, Hilang, Koreksi hitung, Lainnya) + notes.
```

### Prompt 20 – Riwayat pergerakan stok

```
Admin page "Riwayat Stok – BRIEL Hitam Clear (BRIEL04)". Header card with current stock 3, minimum 1.
Timeline/table: Tanggal, Tipe (pills: Masuk green, Penjualan blue, Penyesuaian yellow, Pembatalan gray), Qty (+/-), Stok sebelum → sesudah, Referensi (link to invoice), Alasan, User.
Filter by date range and type.
```

### Prompt 21 – Pelanggan & detail

```
Admin page "Pelanggan": table with Nama, WhatsApp, Jumlah transaksi, Total belanja, Sisa tagihan (yellow if > 0), Transaksi terakhir.
Right detail panel for "Budi Santoso": contact info with WhatsApp button, cards "Total belanja Rp3.450.000" and "Sisa tagihan Rp350.000".
Tabs: "Riwayat Transaksi", "Resep", "Pesanan".
Resep tab shows prescription cards by date, each with a compact OD/OS table (SPH, CYL, AXIS, ADD), PD, sumber; button "+ Tambah resep".
```

### Prompt 22 – Pesanan kacamata

```
Admin page "Pesanan Kacamata" as a kanban board with 4 columns: Diproses, Siap Diambil, Selesai, Batal.
Each card: order number, customer name, frame + lens summary ("BRIEL Hitam Clear + 1.56 Bluechromic SD"), estimasi ambil date, payment pill (Lunas / Belum Lunas – sisa Rp350.000), WhatsApp button "Kabari pelanggan".
Show a card with a lock tooltip: "Tidak bisa Selesai: masih ada sisa tagihan".
Toggle to switch to table view.
```

### Prompt 23 – Transaksi + detail + pembatalan

```
Admin page "Transaksi". Filters: date range, Kasir, Metode bayar, Status bayar (Lunas, Belum Lunas), Status (Selesai, Batal).
Table: No. Nota, Tanggal, Kasir, Pelanggan, Item, Metode, Total, Status pills.
Right drawer with transaction detail "SS-20261215-0007": items with price, discount, qty; summary; payments list (method, amount, reference, time, cashier); buttons "Cetak Ulang Struk", "Salin Link Struk", and red outline "Batalkan Transaksi".
Show cancel confirmation modal: warning "Stok akan dikembalikan dan transaksi tidak dihitung di laporan.", required "Alasan pembatalan", red button "Batalkan".
Also show how a cancelled transaction looks: red "Batal" pill with "Dibatalkan oleh Admin Dewi · 15 Des 14:20 · Salah input".
```

### Prompt 24 – Laporan

```
Admin page "Laporan" with tabs: Penjualan, Produk, Kategori, Metode Bayar, Kasir, Laba Kotor, Piutang, Rekap Shift. Period filter on top.
Show "Penjualan" tab: KPI row (Penjualan Kotor, Diskon, Penjualan Bersih, Jumlah Transaksi, Laba Kotor), bar chart per day, and table per day with those columns and totals row.
Show a second state "Laba Kotor" tab: table per product/variant with Qty, Penjualan Bersih, HPP (harga beli snapshot), Laba Kotor, Margin %; note "Dihitung dari harga beli saat transaksi".
Export buttons visible but disabled with tooltip "Tersedia di Fase 2".
```

### Prompt 25 – Pengaturan

```
Admin page "Pengaturan" with vertical tabs: Toko, Struk, Kasir, Metode Pembayaran.
"Toko": logo upload, Nama toko, Alamat, WhatsApp, Instagram.
"Struk": ukuran kertas radio 58 mm / 80 mm, footer struk textarea, live thermal receipt preview on the right.
"Kasir": Batas diskon kasir (%), ubah PIN Admin, toggle "Gunakan shift kasir".
"Metode Pembayaran": list Tunai, QRIS (upload QRIS statis image), Transfer (bank, nomor rekening, atas nama – e.g. BCA 1234567890 a.n. Sweet Stockroom), Debit/Kredit EDC; each with Aktif toggle.
Sticky save button "Simpan Perubahan".
```

### Prompt 26 – Manajemen user

```
Admin page "User". Table: Nama, Email, Role pill (Owner purple, Admin blue, Kasir gray), Status Aktif toggle, Login terakhir, actions.
Modal "Tambah User": Nama, Email, Kata sandi sementara, Role select (Admin, Kasir), PIN (for Admin only), button "Simpan".
Owner row actions disabled for Admin users with tooltip "Hanya Owner yang dapat mengubah akun Owner".
```

### Prompt 27 – Dashboard di HP (Mobile, 375px)

```
Admin dashboard home on mobile (375px). Top bar with hamburger menu, title "Beranda", period dropdown.
KPI cards stacked 2 per row, compact chart, "Stok Menipis" list, and "Transaksi Terbaru" as cards (not table).
Also show the products list on mobile: table rows turned into cards, filter button opening a bottom drawer with filters.
Show the hamburger menu drawer open with all sidebar menu items.
```

---

## D. Struk

### Prompt 28 – Struk thermal & struk digital

```
Two receipt designs side by side:
1) Thermal printer receipt 80mm (and narrower 58mm version), monochrome black on white, monospace-friendly layout but using Poppins: logo, "SWEET STOCKROOM", address "Jl. Soekarno Hatta No. 59A, Malang", WhatsApp & Instagram; invoice "SS-20261215-0007", date, cashier, customer; items with qty × price and discount lines; Subtotal, Diskon, Total; payments (Tunai Rp200.000, QRIS Rp200.000), "Sisa tagihan Rp350.000 – BELUM LUNAS"; footer "Terima kasih! Garansi frame 6 bulan."; QR code linking to digital receipt.
2) Digital receipt web page on mobile (375px) opened from a WhatsApp link: branded header, status pill, same info in a clean card layout, buttons "Simpan sebagai PDF" and "Hubungi via WhatsApp".
```
