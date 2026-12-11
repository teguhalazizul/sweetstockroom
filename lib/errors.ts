/** Mengubah error Supabase/Postgres menjadi pesan yang bisa dibaca kasir */
export function errMsg(error: unknown): string {
  if (!error) return "Terjadi kesalahan.";
  const e = error as { message?: string; code?: string; details?: string };
  const msg = e.message ?? String(error);
  if (e.code === "23505") {
    if (msg.includes("sku")) return "SKU sudah dipakai varian lain.";
    if (msg.includes("barcode")) return "Barcode sudah dipakai varian lain.";
    if (msg.includes("whatsapp")) return "Nomor WhatsApp sudah terdaftar.";
    if (msg.includes("nama")) return "Nama sudah dipakai.";
    if (msg.includes("kode")) return "Kode sudah dipakai.";
    return "Data yang sama sudah ada.";
  }
  if (e.code === "23514" && msg.includes("stok")) return "Stok tidak cukup.";
  if (e.code === "PGRST205") return "Tabel database untuk menu ini belum dibuat. Jalankan migrasi Supabase terbaru.";
  if (e.code === "23503") return "Data masih dipakai di transaksi, tidak bisa dihapus. Nonaktifkan saja.";
  if (e.code === "42501") return msg.startsWith("new row") ? "Anda tidak punya akses untuk ini." : msg;
  if (msg === "Failed to fetch" || msg.includes("NetworkError")) return "Koneksi terputus. Periksa internet lalu coba lagi.";
  if (msg === "Invalid login credentials") return "Email atau kata sandi salah.";
  // pesan bawaan Supabase Auth
  if (/^Email address .* is invalid$/i.test(msg)) return "Alamat email tidak diterima. Pakai email yang benar-benar aktif.";
  if (/already registered|already been registered/i.test(msg)) return "Email ini sudah terdaftar.";
  if (/Email not confirmed/i.test(msg)) return "Email belum dikonfirmasi. Buka link konfirmasi di kotak masuk email Anda.";
  if (/Password should be at least/i.test(msg)) return "Kata sandi terlalu pendek.";
  if (/rate limit|too many requests/i.test(msg)) return "Terlalu banyak percobaan. Tunggu beberapa menit lalu coba lagi.";
  if (/Signups not allowed/i.test(msg)) return "Pendaftaran akun baru sedang ditutup.";
  return msg;
}
