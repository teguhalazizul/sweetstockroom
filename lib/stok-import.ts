/** Baca file impor stok: Stok Tambahan (+/-) dan Harga Beli per Kode Barang. Lihat lib/stok-template.ts. */

export type StokTarget = { id: string; sku: string; kode_lama: string | null; stok: number };
/** harga null = harga beli tidak diubah */
export type StokUbah<T extends StokTarget> = { row: T; delta: number; harga: number | null };
export type StokGagal = { baris: number; kode: string; nama: string; stok: string; tambah: string; harga: string; alasan: string };
export type StokImport<T extends StokTarget> = {
  ubah: StokUbah<T>[];
  kosong: number;
  gagal: StokGagal[];
  /** barang yang stoknya sudah berbeda dari Stok Sekarang di file: ada transaksi, atau file ini pernah diimpor */
  beda: number;
};

const norm = (v: unknown) => String(v ?? "").trim().toLowerCase();
/** "stok_tambahan_update" dan "Stok Tambahan" dianggap sama */
const normHead = (v: unknown) => norm(v).replace(/[_\s]+/g, " ").replace(/ update$/, "");

export function parseStok<T extends StokTarget>(sheet: unknown[][], items: T[]): StokImport<T> {
  let h: string[] = [];
  const head = sheet.findIndex((r) => {
    h = r.map(normHead);
    return h.includes("kode barang") && h.includes("stok tambahan");
  });
  if (head < 0) throw new Error("Kolom Kode Barang dan Stok Tambahan tidak ditemukan. Pakai file dari Download Template.");
  const kol = { nama: h.indexOf("nama barang"), kode: h.indexOf("kode barang"), stok: h.indexOf("stok sekarang"), tambah: h.indexOf("stok tambahan"), harga: h.indexOf("harga beli") };

  const bySku = new Map(items.map((i) => [norm(i.sku), i]));
  // Kode lama bisa dipakai lebih dari satu varian: hanya dipakai bila menunjuk tepat satu barang
  const byLama = new Map<string, T | null>();
  for (const i of items) {
    const k = norm(i.kode_lama);
    if (k) byLama.set(k, byLama.has(k) ? null : i);
  }

  const out: StokImport<T> = { ubah: [], kosong: 0, gagal: [], beda: 0 };
  const terbaca = new Map<string, number>();
  sheet.slice(head + 1).forEach((r, n) => {
    const baris = head + n + 2;
    const isi = (k: number) => (k < 0 ? "" : String(r[k] ?? "").trim());
    const kode = isi(kol.kode);
    const tambah = isi(kol.tambah);
    const harga = isi(kol.harga);
    if (!kode && !tambah) return;
    const row = bySku.get(norm(kode)) ?? byLama.get(norm(kode));
    // Baris petunjuk tepat di bawah judul: kalimat, bukan angka
    if (n === 0 && !row && /[a-z]{3,}\s+[a-z]/i.test(tambah)) return;
    if (!tambah || /^[+-]?0+$/.test(tambah)) {
      out.kosong++;
      return;
    }
    const gagal = (alasan: string) => void out.gagal.push({ baris, kode, nama: isi(kol.nama), stok: isi(kol.stok), tambah, harga, alasan });
    if (!kode) return gagal("Kode Barang kosong");
    if (!row) return gagal("Kode Barang tidak ada di Manajemen Stok");
    // Hanya angka bulat: "1.000" atau "2,5" ditolak daripada salah tafsir
    if (!/^[+-]?\d{1,7}$/.test(tambah)) return gagal(`Stok Tambahan "${tambah}" harus angka bulat tanpa titik atau koma, contoh 5 atau -5`);
    const delta = Number(tambah);
    if (row.stok + delta < 0) return gagal(`Stok tidak cukup dikurangi ${-delta}, sisa sekarang ${row.stok}`);
    let hargaBaru: number | null = null;
    // 0 di file lama berarti harga beli belum diisi, bukan gratis
    if (delta > 0 && harga && !/^0+(\.0+)?$/.test(harga)) {
      if (!/^\d{1,12}(\.\d{1,2})?$/.test(harga)) return gagal(`Harga Beli "${harga}" harus angka lebih dari 0 tanpa titik ribuan, contoh 120000`);
      hargaBaru = Math.round(Number(harga));
    }
    const dulu = terbaca.get(row.id);
    if (dulu) return gagal(`Barang ini sudah ada di baris ${dulu}`);
    terbaca.set(row.id, baris);
    const stokFile = isi(kol.stok);
    if (/^-?\d+$/.test(stokFile) && Number(stokFile) !== row.stok) out.beda++;
    out.ubah.push({ row, delta, harga: hargaBaru });
  });
  return out;
}
