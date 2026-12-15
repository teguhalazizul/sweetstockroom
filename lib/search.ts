/**
 * Pencarian katalog di kasir (KSR-01, KSR-24).
 * Teks biasa dicocokkan ke nama, brand, warna, SKU, barcode, kode lama.
 * Token power lensa: "-8", "-800", "+4.25", "sph -8", "cyl -2", "c-2".
 */

export type CatalogVariant = {
  id: string;
  product_id: string;
  warna: string | null;
  ukuran: string | null;
  sku: string;
  barcode: string | null;
  kode_lama: string | null;
  sph: number | null;
  cyl: number | null;
  is_rx: boolean;
  harga_jual: number;
  stok: number;
  stok_min: number;
};

export type CatalogProduct = {
  id: string;
  nama: string;
  category_id: string | null;
  kategori: string;
  brand: string;
  foto_url: string | null;
  tipe: "barang" | "jasa";
  lacak_stok: boolean;
  favorit: boolean;
  diskon_tipe: "persen" | "rupiah" | null;
  diskon_nilai: number;
  lensa_indeks: string | null;
  lensa_jenis: string | null;
  variants: CatalogVariant[];
};

export type PowerQuery = { sph: number | null; cyl: number | null; text: string[] };

function toPower(raw: string, hasDecimal: boolean) {
  let n = Number(raw.replace(",", "."));
  if (!Number.isFinite(n)) return null;
  // Format Kasir Pintar: -800 berarti -8.00
  if (!hasDecimal && Math.abs(n) >= 25) n = n / 100;
  return Math.round(n * 100) / 100;
}

export function parseQuery(q: string): PowerQuery {
  let rest = ` ${q.toLowerCase()} `;
  let cyl: number | null = null;
  let sph: number | null = null;

  const cylRe = /\s(?:cyl|c)\s*([+-]?\d+(?:[.,]\d+)?)(?=\s)/;
  const cm = rest.match(cylRe);
  if (cm) {
    cyl = toPower(cm[1], /[.,]/.test(cm[1]));
    rest = rest.replace(cm[0], " ");
  }

  // Hanya angka bertanda (+/-) yang dianggap power; "1.56" tetap teks (indeks lensa)
  const sphRe = /\s(?:sph\s*)?([+-]\d+(?:[.,]\d+)?)(?=\s)/;
  const sm = rest.match(sphRe);
  if (sm) {
    sph = toPower(sm[1], /[.,]/.test(sm[1]));
    rest = rest.replace(sm[0], " ");
  } else {
    const sphWord = rest.match(/\ssph\s*(\d+)(?=\s)/);
    if (sphWord) {
      sph = toPower(sphWord[1], false);
      rest = rest.replace(sphWord[0], " ");
    }
  }

  const text = rest.split(/\s+/).filter(Boolean);
  return { sph, cyl, text };
}

const eq = (a: number | null, b: number) => a !== null && Math.abs(Number(a) - b) < 0.001;

export function hasPower(q: PowerQuery) {
  return q.sph !== null || q.cyl !== null;
}

/** Varian yang cocok, dikelompokkan per produk */
export function searchCatalog(products: CatalogProduct[], query: string) {
  const q = parseQuery(query);
  const out: { product: CatalogProduct; variants: CatalogVariant[] }[] = [];
  for (const p of products) {
    const base = [p.nama, p.brand, p.kategori, p.lensa_jenis ?? "", p.lensa_indeks ?? ""].join(" ").toLowerCase();
    const matched = p.variants.filter((v) => {
      if (q.sph !== null && !eq(v.sph, q.sph)) return false;
      if (q.cyl !== null && !eq(v.cyl ?? 0, q.cyl)) return false;
      if (!q.text.length) return true;
      const hay = `${base} ${v.warna ?? ""} ${v.ukuran ?? ""} ${v.sku} ${v.barcode ?? ""} ${v.kode_lama ?? ""}`.toLowerCase();
      return q.text.every((t) => hay.includes(t));
    });
    if (matched.length) out.push({ product: p, variants: matched });
  }
  return { query: q, results: out };
}

/** Pencocokan persis untuk scanner barcode (Enter) */
/** Pemisah isi label scan: "Nama Produk;KODE" */
export const SCAN_SEP = ";";

/** Isi QR di label barang: nama lalu kode unik (SKU), dipisah ";" */
export function scanPayload(nama: string, sku: string) {
  return `${nama.split(SCAN_SEP).join(" ").trim()}${SCAN_SEP}${sku}`;
}

/**
 * Cari varian dari hasil scan atau ketikan kode.
 * Mendukung kode tunggal (SKU, barcode, kode lama, ID varian) dan format label "Nama;KODE":
 * tiap bagian dicoba dari belakang, karena kode unik ada di akhir.
 */
export function exactMatch(products: CatalogProduct[], code: string) {
  const parts = code
    .split(SCAN_SEP)
    .map((x) => x.trim())
    .filter(Boolean)
    .reverse();
  for (const part of parts) {
    const c = part.toUpperCase();
    const low = part.toLowerCase();
    for (const p of products) {
      for (const v of p.variants) {
        if (v.sku === c || v.id === low || (v.barcode && v.barcode.toUpperCase() === c) || (v.kode_lama && v.kode_lama.toUpperCase() === c)) {
          return { product: p, variant: v };
        }
      }
    }
  }
  return null;
}
