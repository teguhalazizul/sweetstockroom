import { createClient } from "@supabase/supabase-js";
import { rp } from "@/lib/format";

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
  /** resep pelanggan saat transaksi; undefined sebelum migrasi 20261223000001 */
  resep?: Resep | null;
  toko: { nama: string; alamat: string | null; whatsapp: string | null; instagram: string | null; logo_url: string | null; footer: string | null; ukuran_kertas: "58" | "80"; rekening_no?: string | null; rekening_nama?: string | null; rekening_bank?: string | null };
};

export type Resep = {
  od_sph: number | null; od_cyl: number | null; od_axis: number | null; od_add: number | null;
  os_sph: number | null; os_cyl: number | null; os_axis: number | null; os_add: number | null;
  pd: number | null;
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

/** Rupiah gaya nota toko: "Rp 76.415" */
export const rpNota = (n: number | string | null | undefined) => rp(n).replace("Rp", "Rp ");

/**
 * Nomor invoice "INV-2026-6868". 4 angka acak tidak berulang dalam setahun.
 * Nota lama bernomor urut (0001, 0002, ...) berulang tiap hari, jadi tanggalnya tetap ditulis lengkap.
 */
export function nomorInvoice(noNota: string) {
  const [, tgl = "", angka = ""] = noNota.split("-");
  return Number(angka) >= 1000 ? `INV-${tgl.slice(0, 4)}-${angka}` : `INV-${tgl}-${angka}`;
}

export function signedRp(n: number, rp: (v: number) => string) {
  return `${n > 0 ? "+" : "-"}${rp(Math.abs(n))}`;
}
