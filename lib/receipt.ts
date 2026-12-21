import { createClient } from "@supabase/supabase-js";

/** Data struk/invoice dari RPC get_receipt (dibaca dengan token acak, tanpa login) */
export type Receipt = {
  transaksi: {
    no_nota: string;
    created_at: string;
    subtotal: number;
    diskon_item: number;
    diskon_transaksi: number;
    diskon_voucher: number;
    diskon_poin?: number;
    poin_dipakai?: number;
    poin_didapat?: number;
    /** selisih pembulatan; belum ada sebelum migrasi pembulatan */
    pembulatan?: number;
    total: number;
    dibayar: number;
    sisa: number;
    status_bayar: string;
    status: string;
    catatan: string | null;
  };
  kasir: string | null;
  /** null bila migrasi penjual belum dijalankan */
  penjual?: string | null;
  pelanggan: { nama: string; whatsapp: string | null; poin?: number; alamat?: string | null } | null;
  voucher: string | null;
  /** pajak, biaya, ongkir per jenis */
  charges?: { jenis: string; nama: string; persen: number | null; nominal: number }[];
  items: { nama: string; label: string | null; qty: number; harga: number; diskon: number; total: number; catatan: string | null }[];
  payments: { metode: string; jumlah: number; diterima: number | null; kembalian: number; jenis: string; referensi: string | null; created_at: string }[];
  toko: { nama: string; alamat: string | null; whatsapp: string | null; instagram: string | null; logo_url: string | null; footer: string | null; ukuran_kertas: "58" | "80" };
};

export const RECEIPT_TOKEN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** null = token tidak ditemukan */
export async function getReceipt(token: string): Promise<Receipt | null> {
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false },
  });
  const { data, error } = await sb.rpc("get_receipt", { p_token: token });
  if (error) throw new Error("Struk tidak bisa dimuat. Coba muat ulang halaman.");
  return (data as Receipt | null) ?? null;
}

/** Nama barang dan variannya dipisah strip: "DANTE - Hitam / 52" */
export function itemName(i: { nama: string; label: string | null }) {
  return i.label ? `${i.nama} - ${i.label}` : i.nama;
}

/** Persen diskon dari harga sebelum diskon, contoh "10%" atau "12,5%"; kosong bila 0 */
export function diskonPersen(diskon: number, dasar: number) {
  if (!diskon || dasar <= 0) return "";
  const p = Math.round((diskon / dasar) * 1000) / 10;
  return `${p.toLocaleString("id-ID")}%`;
}

/** Asal situs (https://domain) untuk link absolut di halaman server */
export async function siteOrigin() {
  const { headers } = await import("next/headers");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export function signedRp(n: number, rp: (v: number) => string) {
  return `${n > 0 ? "+" : "-"}${rp(Math.abs(n))}`;
}
