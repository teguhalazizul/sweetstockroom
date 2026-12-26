import { supabaseBrowser } from "@/lib/supabase/client";
import { UTAMA_ID } from "@/lib/cabang";

/**
 * Angka Beranda untuk satu lokasi. Fungsi report_* di database menggabung semua lokasi, jadi per lokasi
 * dihitung di sini dengan rumus yang sama (report_summary, report_daily, report_items, low_stock).
 * Bila rumus di database berubah, ubah juga di sini.
 */

const PAGE = 1000;

/** Ambil semua baris (PostgREST membatasi 1000 baris per permintaan). */
export async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const rows: T[] = [];
  for (let start = 0; ; start += PAGE) {
    const { data, error } = await page(start, start + PAGE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}

export type One<T> = T | T[] | null;
export const one = <T,>(v: One<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

export type TrxLokasi = {
  created_at: string;
  total: number;
  pajak: number;
  biaya: number;
  returns: { pajak: number }[];
  transaction_items: {
    variant_id: string | null;
    nama_produk: string;
    label_varian: string | null;
    qty: number;
    total: number;
    transaction_item_costs: One<{ harga_beli: number }>;
    return_items: { qty: number; nilai: number; kondisi: string; harga_beli: number }[];
  }[];
};

export type LowRow = { variant_id: string; nama: string; warna: string | null; ukuran: string | null; sku: string; stok: number; stok_min: number };

/** Transaksi selesai di satu lokasi pada rentang [from, to) */
export function ambilTransaksi(from: string, to: string, lokasi: string) {
  const sb = supabaseBrowser();
  return fetchAll<TrxLokasi>((a, b) => {
    const q = sb
      .from("transactions")
      .select(
        "created_at,total,pajak,biaya,returns(pajak),transaction_items(variant_id,nama_produk,label_varian,qty,total,transaction_item_costs(harga_beli),return_items(qty,nilai,kondisi,harga_beli))",
      )
      .eq("status", "selesai")
      .gte("created_at", from)
      .lt("created_at", to);
    return (lokasi === UTAMA_ID ? q.is("branch_id", null) : q.eq("branch_id", lokasi)).order("id").range(a, b) as unknown as PromiseLike<{
      data: TrxLokasi[] | null;
      error: unknown;
    }>;
  });
}

const sum = <T,>(xs: T[], f: (x: T) => number) => xs.reduce((s, x) => s + f(x), 0);

/** Ringkasan dan daftar barang terjual, sudah dikurangi retur. HPP barang retur yang rusak tetap dihitung. */
export function hitungRingkasan(trx: TrxLokasi[]) {
  let bersih = 0;
  let item = 0;
  let hpp = 0;
  const produk = new Map<string, { nama: string; label: string | null; qty: number; nilai: number }>();
  for (const t of trx) {
    bersih += Number(t.total) - Number(t.pajak) - Number(t.biaya);
    for (const i of t.transaction_items) {
      const rQty = sum(i.return_items, (r) => r.qty);
      const rNilai = sum(i.return_items, (r) => Number(r.nilai));
      const rHpp = sum(i.return_items, (r) => (r.kondisi === "stok" ? Number(r.harga_beli) * r.qty : 0));
      bersih -= rNilai;
      item += i.qty - rQty;
      hpp += Number(one(i.transaction_item_costs)?.harga_beli ?? 0) * i.qty - rHpp;
      const key = i.variant_id ?? `x:${i.nama_produk.toLowerCase()}`;
      const p = produk.get(key) ?? { nama: i.nama_produk, label: i.label_varian, qty: 0, nilai: 0 };
      p.qty += i.qty - rQty;
      p.nilai += Number(i.total) - rNilai;
      produk.set(key, p);
    }
  }
  return {
    transaksi: trx.length,
    penjualan_bersih: bersih,
    item,
    hpp,
    laba_kotor: bersih - hpp,
    produk: [...produk.values()].filter((p) => p.qty > 0 || p.nilai !== 0).sort((a, b) => b.nilai - a.nilai),
  };
}

const tanggalWIB = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" });

/** Penjualan per tanggal WIB (termasuk pajak, sama dengan report_daily) */
export function hitungHarian(trx: TrxLokasi[]) {
  const m = new Map<string, number>();
  for (const t of trx) {
    const d = tanggalWIB.format(new Date(t.created_at));
    const retur = sum(t.transaction_items, (i) => sum(i.return_items, (r) => Number(r.nilai))) + sum(t.returns, (r) => Number(r.pajak));
    m.set(d, (m.get(d) ?? 0) + Number(t.total) - retur);
  }
  return m;
}

/**
 * Stok menipis di satu lokasi. Toko Utama = stok total dikurangi stok di cabang;
 * cabang = barang yang pernah ada di sana, supaya barang yang tidak dijual di cabang itu tidak ikut disebut habis.
 */
export async function ambilStokMenipis(lokasi: string, limit: number): Promise<LowRow[]> {
  const sb = supabaseBrowser();
  type V = { id: string; sku: string; warna: string | null; ukuran: string | null; stok: number; stok_min: number; products: One<{ nama: string }> };
  const [varian, cabang] = await Promise.all([
    fetchAll<V>(
      (a, b) =>
        sb
          .from("product_variants")
          .select("id,sku,warna,ukuran,stok,stok_min,products!inner(nama)")
          .eq("aktif", true)
          .eq("is_rx", false)
          .eq("products.aktif", true)
          .eq("products.tipe", "barang")
          .eq("products.lacak_stok", true)
          .order("id")
          .range(a, b) as unknown as PromiseLike<{ data: V[] | null; error: unknown }>,
    ),
    fetchAll<{ branch_id: string; variant_id: string; qty: number }>((a, b) =>
      sb.from("branch_stock").select("branch_id,variant_id,qty").order("branch_id").order("variant_id").range(a, b),
    ),
  ]);
  const qty = new Map<string, number>();
  for (const r of cabang) if (lokasi === UTAMA_ID || r.branch_id === lokasi) qty.set(r.variant_id, (qty.get(r.variant_id) ?? 0) + r.qty);
  return varian
    .filter((v) => lokasi === UTAMA_ID || qty.has(v.id))
    .map((v) => ({
      variant_id: v.id,
      nama: one(v.products)?.nama ?? "-",
      warna: v.warna,
      ukuran: v.ukuran,
      sku: v.sku,
      stok: lokasi === UTAMA_ID ? Math.max(v.stok - (qty.get(v.id) ?? 0), 0) : (qty.get(v.id) ?? 0),
      stok_min: v.stok_min,
    }))
    .filter((v) => v.stok <= v.stok_min)
    .sort((a, b) => a.stok - b.stok || a.nama.localeCompare(b.nama))
    .slice(0, limit);
}
