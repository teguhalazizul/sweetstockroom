# Prompt Tunggal Google Stitch: Sweet Stockroom POS (versi antislop)

Salin seluruh isi blok di bawah ke Stitch (mode Web).

Catatan antislop:
- Status arah desain: **draft tanpa arahan brand**. Logo dan palet klien belum ada, jadi warna di bawah adalah placeholder. Setelah aset klien datang, ganti bagian COLOR lalu minta Stitch "apply the new palette to all screens".
- Semua aset yang belum dikonfirmasi klien ditulis sebagai placeholder dalam kurung siku, misalnya [LOGO], [FOOTER STRUK], [NO. REKENING].
- Angka di KPI, grafik, dan tabel adalah **data contoh untuk tata letak**, bukan klaim. Nama produk dan harga diambil dari file Kasir Pintar klien.

```
Design a complete, consistent set of screens for "Sweet Stockroom POS", a point-of-sale and inventory web app used all day by the cashier and owner of an eyewear store (optical frames, sunglasses, prescription lenses, accessories) in Malang, Indonesia.

DESIGN READ: an operational POS and back-office tool for store staff, in a calm, utilitarian retail style. ENERGY 1 (calm), RHYTHM 2 (mostly consistent), MOTION 1 (hover and press feedback only, no decorative animation, respect reduced motion). Speed and readability for a cashier matter more than decoration.

=== DESIGN SYSTEM ===
Surfaces: flat white panels on a very light neutral background (#F7F7F5). Separate areas with 1px borders (#E4E4E0) and whitespace, not shadows. Use a shadow only for real elevation: modals, drawers, bottom sheets, dropdowns.
Radius: one consistent value, 8px for cards, inputs, and buttons. Do not make everything pill-shaped; status labels are small 6px-radius tags.
Font: Poppins (400/500/600/700). Dashboard base 14px, cashier screens 16px. Prices and totals use tabular figures. No all-caps tracked labels.
COLOR (placeholder until the client brand arrives, max 2 core colors + 1 accent):
- Core: ink #1C1C1E (text, primary buttons), neutral greys for secondary text (#5F5F66, must pass 4.5:1 on white).
- Accent: one rose tone #C2185B, used ONLY for the main action on each screen (Bayar, Simpan) and for discounted prices. Never as decoration or gradient.
- Status colors (functional only): success #15803D, error / out of stock #B91C1C, low stock #B45309 on #FEF3C7, info #1D4ED8. All text on colored backgrounds must meet WCAG AA contrast.
Identity motif: the store sells eyewear, so product photos carry the identity. Product cards are photo-first with the frame shown on a plain light background. Where a screen is empty, show a simple thin-line drawing of a pair of glasses with a short helpful sentence, not a generic illustration.
Icons: simple line icons only where they speed up recognition (search, barcode, cart, trash, print, WhatsApp, payment methods). No sparkle, star decoration, or arrow-on-every-button. The only star is the functional "Favorit" marker.
Copy: all UI text in Bahasa Indonesia, short and specific (for example "Bayar Rp597.415", "Simpan & Cetak Struk"), never generic ("Mulai", "Pelajari lebih lanjut") and no buzzwords. Money as "Rp1.250.000", right-aligned in tables.
Placeholders: show the logo as a grey box labeled [LOGO]. Store contact, receipt footer, and bank details appear as labeled placeholders: [ALAMAT TOKO], [WHATSAPP], [INSTAGRAM], [FOOTER STRUK], [BANK], [NO. REKENING], [GAMBAR QRIS]. Do not invent people's names: use "Kasir 1", "Admin", "Owner", and "Pelanggan Contoh".
Sample data (from the store's real product list, for layout only): BRIEL optical frame in Hitam Clear, Abu, Tortoise, price Rp249.900 with built-in 15% discount = Rp212.415; BRIEL SUN sunglasses Rp299.900; COREN Hitam Gradasi Rp279.900; DANTE (out of stock); lens "1.56 Bluechromic SD" SPH -8.00 Rp350.000; lens "1.67 Blueray SD" ordered from lab (RX); Leather Case; Lens Cleaner Spray. Invoice number format SS-20261215-0007.

Interaction and states (apply on every screen):
- Every button and link must lead somewhere shown in this design (a screen, modal, drawer, or print). Do not draw controls that do nothing.
- Show distinct hover, pressed, focused (clear 2px focus ring), and disabled states. Disabled controls look disabled and explain why in a short helper text.
- Every list, table, chart, or search result also gets an empty state, a loading state (skeleton rows), and an error state with a retry button.
- Modals and drawers have a visible close button and close with Escape. Everything is usable by keyboard and barcode scanner.
- Touch targets at least 44x44px. No horizontal scrolling on phones (360px and up).

=== A. LOGIN ===
1. Login: a single centered card with [LOGO], heading "Masuk ke Sweet Stockroom", fields Email and Kata sandi (show/hide), "Ingat saya", primary button "Masuk", inline error "Email atau kata sandi salah", and loading state on the button. On desktop the left half shows one large product photo placeholder [FOTO PRODUK TOKO], not an illustration.

=== B. CASHIER AREA (/kasir): full screen, no sidebar, no charts ===
Slim header on all cashier screens: [LOGO] Sweet Stockroom, "Kasir 1", shift status "Shift dibuka 08:00", buttons Pelunasan, Riwayat, Pesanan, Keluar.
2. Cashier main, desktop 1440px. Focal point: the cart total and the Bayar button. Left 65%: large search field "Cari nama, brand, warna, SKU, atau scan barcode", category tabs (Favorit, Semua, Frame Optik, Sunglasses, Lensa, Aksesoris, Jasa), 4-column photo-first product cards (name, variant count, price; discounted items show the normal price struck through and the discounted price in the accent color with a "-15%" tag; stock tag "Stok 3", "Sisa 1", "Habis" with dimmed card, or "Tanpa stok" for services and lab lenses). Right 35%, always visible cart: customer row "Pelanggan: Umum" with "Pilih pelanggan"; item rows with qty stepper, line total, "Diskon" and "Catatan" links, delete icon; "Pakai voucher"; Subtotal, Diskon item, Diskon transaksi, large Total; secondary "Simpan (Hold)" showing the number held, secondary "Kosongkan", large primary "Bayar Rp597.415". Also show the empty cart state ("Keranjang kosong. Scan barcode atau pilih produk.").
3. Variant picker modal: "BRIEL: Pilih Warna", color swatches with SKU and stock, out-of-stock variant disabled with "Habis", discounted price, qty stepper, "Tambah ke keranjang".
4. Lens power search: user typed "-800" in the Lensa tab, helper "Menampilkan lensa SPH -8.00". Compact table: Lensa, SPH, CYL, Jenis ("Stok" or "Pesan Lab (RX)"), Harga, Stok, "Tambah". Filters for index (1.56 / 1.67) and type (Blueray / Bluechromic / Night Drive). Include the no-result state "Tidak ada lensa SPH -8.00 CYL -4.00".
5. Customer modal: search by name or WhatsApp; customers with unpaid balance show "Sisa tagihan Rp350.000"; quick add form (Nama, Nomor WhatsApp, "Simpan & pilih") with validation error for a duplicate number.
6. Discount modal (Persen / Rupiah toggle, quick 5/10/15/20%, note "Batas diskon kasir: 10%") and Admin PIN modal ("Diskon 20% melebihi batas kasir", 6-digit PIN, large numeric keypad, "Setujui", wrong-PIN error).
7. Payment modal. Focal point: amount remaining. "Total Tagihan Rp750.000"; method buttons Tunai, QRIS, Transfer, Debit/Kredit (EDC); amount input with quick buttons Uang Pas, 50rb, 100rb, 200rb, 500rb and a numeric keypad; optional "No. referensi" for non-cash; split payment list (Tunai Rp200.000, QRIS Rp200.000) with "Tambah metode lain"; "Sisa tagihan Rp350.000" with the note "Sisa dicatat sebagai piutang, status Belum Lunas"; for full cash payment show "Kembalian Rp50.000" large in green. Primary "Simpan & Cetak Struk" with a processing state that disables the button to prevent double submit, and an error state "Stok BRIEL Hitam Clear tidak cukup".
8. Success screen: "Transaksi Berhasil", invoice number, total, change or remaining balance, receipt preview, buttons "Cetak Ulang", "Kirim via WhatsApp", "Salin Link Struk", large "Transaksi Baru".
9. Pelunasan: search unpaid transactions; table (No. Nota, Tanggal, Pelanggan, Total, Dibayar, Sisa, "Terima Pelunasan"); side panel with payment history and payment form ("Lunasi semua"), "Simpan & Cetak Struk Pelunasan". Empty state "Tidak ada transaksi belum lunas".
10. Riwayat hari ini: summary (jumlah transaksi, total, tunai, non-tunai), search by invoice, tabs Selesai / Tersimpan (Hold) / Belum Lunas, rows with time, invoice, customer, payment method, total, status tag, "Cetak Ulang" or "Lanjutkan".
11. Prescription eyewear order: steps Pelanggan, Resep, Produk, Pembayaran; show the Resep step: OD (Kanan) and OS (Kiri) grid with SPH, CYL, AXIS, ADD, plus PD, tanggal periksa, sumber resep, "Pakai resep terakhir", estimasi tanggal ambil, catatan untuk lab.
12. Shift: "Buka Shift" with kas awal; "Tutup Shift" with expected totals per payment method, uang fisik di laci, selisih (green when 0, red when short), "Tutup Shift & Cetak Rekap".
13. Cashier on tablet (820px): 3-column grid, cart as a slide-over panel, floating cart button with item count and total.
14. Cashier on phone (375px): 2-column grid, sticky bottom bar "3 item, Rp597.415, Bayar", cart as a bottom sheet.

=== C. OWNER / ADMIN DASHBOARD (/dashboard) ===
Shared layout: fixed white sidebar ([LOGO]; Beranda, Produk, Stok, Pelanggan, Pesanan Kacamata, Transaksi, Laporan, User, Pengaturan; "Buka Kasir"; account "Owner" and Keluar). Top bar with page title and period filter (Hari ini, Kemarin, 7 hari, 30 hari, Bulan ini, Pilih tanggal).
15. Beranda. Focal point: today's sales and gross profit. Warning banner when products have no purchase price ("[n] produk belum punya harga beli, laba kotor belum akurat" with "Lengkapi harga beli"); summary figures Penjualan, Transaksi, Item Terjual, Laba Kotor, Total Piutang laid out as one row of plain numbers, not decorated cards; daily sales chart; "Produk Terlaris" (top 5); "Stok Menipis & Habis"; "Transaksi Terbaru". Show the first-day empty state ("Belum ada transaksi di periode ini").
16. Produk: actions "Import dari Kasir Pintar", "Import Excel/CSV", "Tambah Produk"; filters (kategori, brand, status, Favorit, "Harga beli belum diisi", Stok menipis); expandable rows showing variants (Warna, SKU, Kode lama, Harga beli with warning when empty, Harga jual, Stok, Stok min); lens product row showing "32 varian (SPH/CYL)".
17. Product form: Informasi Produk (nama, kategori, brand, material, bentuk, foto with "maks 200 KB", letak rak, keterangan, Aktif, Favorit), Tipe & Stok (Barang / Jasa, "Tidak lacak stok"), Diskon Bawaan (persen / rupiah), editable variant table (Warna, Ukuran, SKU, Barcode, Harga Beli, Harga Jual, Stok Awal, Stok Min) with inline error "SKU sudah dipakai"; sticky save bar "Batal" / "Simpan Produk".
18. Kasir Pintar import review: steps Unggah File, Review, Selesai; file summary (rows read, instruction rows skipped); counts Siap / Perlu dicek / Gagal; table Kode Lama, Nama Asli, Produk Induk, Varian, Kategori (editable), Harga Beli (warning if 1 or 0), Harga Jual, Stok; examples "BRIEL - Hitam Clear" split into BRIEL + Hitam Clear, "COREN / Hitam Gradasi", "156BCSD-800C-2" parsed into 1.56 Bluechromic SD, SPH -8.00, CYL -2.00, and "COUPON 20%" marked "Akan dijadikan voucher"; primary "Simpan [n] produk".
19. Stok: inventory value, total variants, low stock, out of stock; variant table with value (stok x harga beli); drawer "Stok Masuk" (varian, qty, harga beli, catatan/supplier); modal "Penyesuaian Stok" with required reason.
20. Stock history per variant: rows with type (Masuk, Penjualan, Penyesuaian, Pembatalan), qty +/-, stok sebelum and sesudah, invoice reference, alasan, user.
21. Pelanggan: table (nama, WhatsApp, transaksi, total belanja, sisa tagihan); detail panel with tabs Riwayat Transaksi, Resep, Pesanan.
22. Pesanan Kacamata: board with columns Diproses, Siap Diambil, Selesai, Batal; card shows customer, frame + lens, estimasi ambil, payment status, "Kabari via WhatsApp"; a card that cannot move to Selesai shows "Belum lunas, sisa Rp350.000".
23. Transaksi: filters (tanggal, kasir, metode, status bayar, status); table; detail drawer with items, payments, "Cetak Ulang", "Salin Link Struk", and "Batalkan Transaksi" in error color; cancel modal with required reason and the note "Stok dikembalikan dan transaksi tidak dihitung di laporan"; cancelled transaction shows who cancelled, when, and why.
24. Laporan: tabs Penjualan, Produk, Kategori, Metode Bayar, Kasir, Laba Kotor, Piutang, Rekap Shift; Penjualan tab with summary (Penjualan Kotor, Diskon, Penjualan Bersih, Transaksi, Laba Kotor), chart, and daily table with a totals row. No export buttons in this phase.
25. Pengaturan: tabs Toko ([LOGO] upload, nama, [ALAMAT TOKO], [WHATSAPP], [INSTAGRAM]), Struk (58 / 80 mm, [FOOTER STRUK], live receipt preview), Kasir (batas diskon, PIN Admin, shift on/off), Metode Pembayaran (Tunai, QRIS with [GAMBAR QRIS] upload, Transfer with [BANK] and [NO. REKENING], EDC, each with an on/off switch).
26. User: table with role (Owner, Admin, Kasir), active switch, last login; "Tambah User" modal (nama, email, kata sandi sementara, role, PIN for Admin); Owner row locked for Admin with the note "Hanya Owner yang dapat mengubah akun Owner".
27. Dashboard on phone (375px): menu drawer, summary figures stacked, tables become cards, filters in a bottom sheet.

=== D. RECEIPTS ===
28. Thermal receipt in 80mm and 58mm, black on white: [LOGO], "SWEET STOCKROOM", [ALAMAT TOKO], [WHATSAPP], invoice, cashier, customer, items, discounts, total, payments, "Sisa tagihan: BELUM LUNAS" when partly paid, [FOOTER STRUK], QR code to the digital receipt. Also the digital receipt page on a phone (375px), opened from a WhatsApp link, with payment status and buttons "Simpan sebagai PDF" and "Hubungi Toko via WhatsApp".
```
