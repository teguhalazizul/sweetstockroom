/**
 * Pengurai file export Kasir Pintar (DATA_BARANG*.xls/.xlsx/.csv).
 * Berjalan di browser; library xlsx dimuat saat dipakai saja.
 */

export type ImportVariant = {
  sku: string;
  kode_lama: string;
  warna: string | null;
  ukuran: string | null;
  sph: number | null;
  cyl: number | null;
  is_rx: boolean;
  harga_jual: number;
  harga_beli: number;
  stok: number;
  stok_min: number;
  barcode: string | null;
  /** nomor baris di file, untuk pesan */
  baris: number;
  nama_asli: string;
};

export type ImportProduct = {
  key: string;
  nama: string;
  kategori: string;
  brand: string;
  tipe: "barang" | "jasa";
  lacak_stok: boolean;
  favorit: boolean;
  aktif: boolean;
  diskon_tipe: "persen" | "rupiah" | null;
  diskon_nilai: number;
  letak_rak: string;
  keterangan: string;
  lensa_indeks: string | null;
  lensa_jenis: string | null;
  variants: ImportVariant[];
  /** catatan untuk layar review */
  catatan: string[];
};

export type ParseResult = {
  products: ImportProduct[];
  kupon: { kode: string; nama: string; baris: number }[];
  gagal: { baris: number; alasan: string }[];
  jumlahBaris: number;
};

const norm = (s: unknown) =>
  String(s ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "_");

/** Angka dari sel: angka asli, "249.900", "249,900", "Rp 249.900" */
export function cellNumber(v: unknown): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  const s = String(v ?? "").trim();
  if (!s) return 0;
  const neg = s.startsWith("-");
  const digits = s.replace(/[^\d,]/g, "").replace(/,\d{1,2}$/, "").replace(/,/g, "");
  const n = Number(digits || 0);
  return neg ? -n : n;
}

/**
 * Normalisasi power lensa ke dioptri desimal.
 * "-800" -> -8, "+400" -> 4, "-10.00" -> -10, "-6" -> -6, "C-2" -> -2, "PLANO"/"NORMAL" -> 0
 */
export function normalizePower(raw: string | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim().toUpperCase().replace(/^C(YL)?/, "").replace(",", ".");
  if (!s) return null;
  if (/^(PLANO|PL|NORMAL|N)$/.test(s)) return 0;
  if (!/^[+-]?\d+(\.\d+)?$/.test(s)) return null;
  let n = Number(s);
  // tanpa titik desimal dan >= 25 berarti ditulis dalam "ratusan" (800 = 8.00)
  if (!s.includes(".") && Math.abs(n) >= 25) n = n / 100;
  if (Math.abs(n) > 30) return null;
  return Math.round(n * 4) / 4 === n ? n : Math.round(n * 100) / 100;
}

const LENS_RE =
  /^(\(RX\)\s*)?(1\.?[5-7]\d)\s*([A-Z][A-Z0-9 .&/-]*?)\s+([+-]?\d+(?:[.,]\d+)?|PLANO|NORMAL)(?:\s*(?:CYL|C)\s*([+-]?\d+(?:[.,]\d+)?))?\s*$/i;

export type LensParts = { rx: boolean; indeks: string; jenis: string; sph: number | null; cyl: number | null };

/** "(RX) 167 BLUERAY SD -10.00 CYL -6" -> { rx, indeks "1.67", jenis "BLUERAY SD", sph -10, cyl -6 } */
export function parseLensName(nama: string): LensParts | null {
  const m = nama.trim().replace(/\s+/g, " ").match(LENS_RE);
  if (!m) return null;
  const idx = m[2].replace(".", "");
  const sph = normalizePower(m[4]);
  const cyl = m[5] ? normalizePower(m[5]) : null;
  if (sph === null) return null;
  return {
    rx: !!m[1],
    indeks: `${idx[0]}.${idx.slice(1)}`,
    jenis: m[3].trim().replace(/\s*-$/, "").toUpperCase(),
    sph,
    cyl: cyl === 0 ? null : cyl,
  };
}

/** "BRIEL - Hitam Clear" / "COREN / Hitam Gradasi" -> ["BRIEL", "Hitam Clear"] */
export function splitModelColor(nama: string): [string, string | null] {
  const m = nama.match(/^(.+?)\s+[-/]\s+(.+)$/);
  if (!m) return [nama.trim(), null];
  return [m[1].trim(), m[2].trim()];
}

function guessCategory(model: string, isJasa: boolean, hasColor: boolean, kategoriFile: string) {
  if (kategoriFile) return kategoriFile;
  if (isJasa) return "Jasa";
  if (/\bSUN\b/i.test(model)) return "Sunglasses";
  if (hasColor) return "Frame Optik";
  return "Aksesoris";
}

/** "BLUECHROMIC SD" -> "Bluechromic SD" (singkatan pendek tetap huruf besar) */
const titleCase = (s: string) =>
  s
    .split(" ")
    .map((w) => (w.length <= 2 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1).toLowerCase()))
    .join(" ");

/** Ubah baris mentah (array of array) menjadi produk yang dikelompokkan. */
export function parseRows(rows: unknown[][]): ParseResult {
  const headerIdx = rows.findIndex((r) => {
    const cells = r.map(norm);
    return cells.includes("kode_barang") && cells.includes("nama_barang");
  });
  if (headerIdx < 0) {
    throw new Error("Kolom kode_barang dan nama_barang tidak ditemukan. Pastikan file adalah export DATA_BARANG dari Kasir Pintar atau memakai template.");
  }
  const header = rows[headerIdx].map(norm);
  const col = (name: string) => header.indexOf(name);
  const get = (r: unknown[], name: string) => {
    const i = col(name);
    return i < 0 ? "" : r[i];
  };

  const groups = new Map<string, ImportProduct>();
  const kupon: ParseResult["kupon"] = [];
  const gagal: ParseResult["gagal"] = [];
  const seenSku = new Set<string>();
  const seenBarcode = new Set<string>();
  let jumlahBaris = 0;

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i] ?? [];
    const baris = i + 1;
    const kode = String(get(r, "kode_barang") ?? "").trim();
    const nama = String(get(r, "nama_barang") ?? "").trim().replace(/\s+/g, " ");
    if (!kode && !nama) continue;
    jumlahBaris++;
    if (!kode || !nama) {
      gagal.push({ baris, alasan: !kode ? "kode_barang kosong" : "nama_barang kosong" });
      continue;
    }
    // baris petunjuk di template biasanya berisi kalimat panjang
    if (/\s/.test(kode) && kode.length > 25) {
      jumlahBaris--;
      continue;
    }
    if (/^coupon/i.test(kode) || /^coupon/i.test(nama)) {
      kupon.push({ kode, nama, baris });
      continue;
    }
    const sku = kode.toUpperCase();
    if (seenSku.has(sku)) {
      gagal.push({ baris, alasan: `kode_barang ${kode} muncul lebih dari sekali` });
      continue;
    }
    seenSku.add(sku);

    const isJasa = String(get(r, "barang_jasa")).trim() === "1";
    const show = String(get(r, "show_toko")).trim();
    const tipeDiskon = String(get(r, "tipe_diskon")).trim();
    const diskon = cellNumber(get(r, "diskon"));
    const kategoriFile = String(get(r, "kategori") ?? "").trim();
    const stokFile = Math.max(0, Math.floor(cellNumber(get(r, "stok"))));
    const stokMin = Math.max(0, Math.floor(cellNumber(get(r, "minimum_stok"))));
    const hargaJual = Math.max(0, Math.round(cellNumber(get(r, "harga_jual"))));
    const hargaBeli = Math.max(0, Math.round(cellNumber(get(r, "harga_beli"))));
    let barcode: string | null = String(get(r, "barcode") ?? "").trim() || null;
    if (barcode && seenBarcode.has(barcode)) barcode = null;
    if (barcode) seenBarcode.add(barcode);

    const lens = parseLensName(nama);
    let key: string;
    let base: Omit<ImportProduct, "variants" | "catatan" | "key">;
    const variant: ImportVariant = {
      sku,
      kode_lama: kode,
      warna: null,
      ukuran: null,
      sph: null,
      cyl: null,
      is_rx: false,
      harga_jual: hargaJual,
      harga_beli: hargaBeli,
      stok: isJasa ? 0 : stokFile,
      stok_min: stokMin,
      barcode,
      baris,
      nama_asli: nama,
    };
    const common = {
      tipe: (isJasa ? "jasa" : "barang") as "barang" | "jasa",
      lacak_stok: !isJasa,
      favorit: show === "2",
      aktif: show !== "1",
      diskon_tipe: diskon > 0 ? (tipeDiskon === "1" ? "rupiah" : "persen") as "persen" | "rupiah" : null,
      diskon_nilai: diskon > 0 ? diskon : 0,
      letak_rak: String(get(r, "letak_rak") ?? "").trim(),
      keterangan: String(get(r, "keterangan") ?? "").trim(),
      brand: String(get(r, "merk") ?? get(r, "brand") ?? "").trim(),
    };

    if (lens && !isJasa) {
      const jenis = titleCase(lens.jenis);
      key = `lensa|${lens.indeks}|${jenis.toLowerCase()}`;
      base = {
        ...common,
        nama: `Lensa ${lens.indeks} ${jenis}`,
        kategori: kategoriFile || "Lensa",
        lensa_indeks: lens.indeks,
        lensa_jenis: jenis,
      };
      variant.sph = lens.sph;
      variant.cyl = lens.cyl;
      variant.is_rx = lens.rx;
      if (lens.rx) variant.stok = 0;
    } else {
      const [model, warna] = isJasa ? [nama, null] : splitModelColor(nama);
      const kategori = guessCategory(model, isJasa, !!warna, kategoriFile);
      key = `${kategori.toLowerCase()}|${model.toLowerCase()}`;
      base = { ...common, nama: model, kategori, lensa_indeks: null, lensa_jenis: null };
      variant.warna = warna;
    }

    let g = groups.get(key);
    if (!g) {
      g = { ...base, key, variants: [], catatan: [] };
      groups.set(key, g);
    } else {
      // gabungan: favorit/aktif bila salah satu varian begitu, diskon ambil yang pertama
      g.favorit = g.favorit || base.favorit;
      g.aktif = g.aktif || base.aktif;
    }
    g.variants.push(variant);
  }

  for (const g of groups.values()) {
    const lensa = g.lensa_indeks !== null;
    // stok lensa >= 900 adalah angka palsu agar tidak habis: jadikan "tidak lacak stok"
    if (lensa && g.variants.some((v) => v.stok >= 900)) {
      g.lacak_stok = false;
      g.variants.forEach((v) => (v.stok = 0));
      g.catatan.push("Stok >= 900 dianggap tidak dilacak");
    }
    if (g.tipe === "barang" && g.variants.some((v) => v.harga_beli <= 1)) g.catatan.push("Harga beli belum diisi");
    if (g.variants.some((v) => v.is_rx)) g.catatan.push("Ada varian RX (pesan lab)");
    if (!lensa && g.tipe === "barang" && g.variants.length === 1 && !g.variants[0].warna && g.kategori !== "Aksesoris") {
      g.catatan.push("Nama tidak dipecah, cek manual");
    }
    g.variants.sort((a, b) => (a.sph ?? 0) - (b.sph ?? 0) || Math.abs(a.cyl ?? 0) - Math.abs(b.cyl ?? 0) || a.sku.localeCompare(b.sku));
  }

  return {
    products: [...groups.values()].sort((a, b) => a.kategori.localeCompare(b.kategori) || a.nama.localeCompare(b.nama)),
    kupon,
    gagal,
    jumlahBaris,
  };
}

export async function readWorkbook(file: File): Promise<unknown[][]> {
  const XLSX = await import("xlsx");
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  // pilih sheet yang punya header kode_barang; kalau tidak ada, sheet pertama
  for (const name of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, defval: "", raw: true });
    if (rows.some((r) => r.map(norm).includes("kode_barang"))) return rows;
  }
  return XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "", raw: true });
}

export const TEMPLATE_HEADER = [
  "kode_barang",
  "nama_barang",
  "kategori",
  "merk",
  "barang_jasa",
  "show_toko",
  "harga_jual",
  "harga_beli",
  "minimum_stok",
  "stok",
  "tipe_diskon",
  "diskon",
  "barcode",
  "letak_rak",
  "keterangan",
];

export async function downloadTemplate() {
  const XLSX = await import("xlsx");
  const ws = XLSX.utils.aoa_to_sheet([
    TEMPLATE_HEADER,
    ["BRIEL04", "BRIEL - Hitam Clear", "Frame Optik", "", 0, 0, 249900, 120000, 1, 3, 0, 15, "", "Etalase A1", ""],
    ["156BCSD-800", "156 BLUECHROMIC SD -800", "Lensa", "", 0, 0, 350000, 150000, 0, 0, 0, 0, "", "", ""],
    ["JASAPASANG", "Jasa Pasang Lensa", "Jasa", "", 1, 0, 50000, 0, 0, 0, 0, 0, "", "", ""],
  ]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "DATA_BARANG");
  XLSX.writeFile(wb, "template-import-sweet-stockroom.xlsx");
}
