"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { variantLabel } from "@/lib/format";

/**
 * Cabang & transfer barang, MODE PRATINJAU (frontend saja).
 * Database belum punya tabel cabang/stok per cabang, jadi daftar cabang dan riwayat transfer
 * disimpan di localStorage browser ini. Stok asli, kasir, dan laporan penjualan tidak berubah.
 * Saat backend cabang dibuat, ganti isi modul ini dengan query Supabase; bentuk datanya sudah disiapkan sama.
 */

export type JenisCabang = "utama" | "bazar" | "cabang";
export type Cabang = {
  id: string;
  nama: string;
  jenis: JenisCabang;
  alamat: string;
  /** Tanggal acara (YYYY-MM-DD), hanya untuk bazar */
  mulai: string | null;
  selesai: string | null;
  aktif: boolean;
  dibuat: string;
};
export type TransferItem = { variantId: string; kode: string; nama: string; varian: string; qty: number };
export type Transfer = { id: string; no: string; dari: string; ke: string; waktu: string; catatan: string; staf: string; items: TransferItem[] };
export type Barang = { id: string; kode: string; nama: string; varian: string; kategori: string; stok: number; hargaJual: number };

export const JENIS_LABEL: Record<JenisCabang, string> = { utama: "Toko Utama", bazar: "Bazar / Event", cabang: "Cabang Tetap" };
export const UTAMA_ID = "utama";

type State = { cabang: Cabang[]; transfer: Transfer[] };
const KEY = "sweet-cabang-pratinjau-v1";
const EMPTY: State = { cabang: [], transfer: [] };

let cache: State = EMPTY;
let raw: string | null = null;
const subs = new Set<() => void>();

function read(): State {
  const r = localStorage.getItem(KEY);
  if (r === raw) return cache;
  raw = r;
  try {
    const s = r ? (JSON.parse(r) as Partial<State>) : EMPTY;
    cache = { cabang: s.cabang ?? [], transfer: s.transfer ?? [] };
  } catch {
    cache = EMPTY;
  }
  return cache;
}
function write(next: State) {
  localStorage.setItem(KEY, JSON.stringify(next));
  subs.forEach((f) => f());
}
function subscribe(f: () => void) {
  subs.add(f);
  const onStorage = (e: StorageEvent) => e.key === KEY && f();
  window.addEventListener("storage", onStorage);
  return () => {
    subs.delete(f);
    window.removeEventListener("storage", onStorage);
  };
}
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

let alamatToko: string | null = null;

/** Daftar cabang (Toko Utama selalu pertama) + riwayat transfer + aksi pratinjau */
export function useCabang() {
  const s = useSyncExternalStore(subscribe, read, () => EMPTY);
  const [alamat, setAlamat] = useState(alamatToko ?? "");
  useEffect(() => {
    if (alamatToko !== null) return;
    void supabaseBrowser()
      .from("store_settings")
      .select("alamat")
      .eq("id", 1)
      .maybeSingle()
      .then(({ data }) => {
        alamatToko = (data?.alamat as string | null) ?? "";
        setAlamat(alamatToko);
      });
  }, []);

  const utama: Cabang = { id: UTAMA_ID, nama: "Toko Utama", jenis: "utama", alamat, mulai: null, selesai: null, aktif: true, dibuat: "" };
  const cabang = [utama, ...s.cabang];

  const simpanCabang = useCallback((c: Omit<Cabang, "id" | "dibuat" | "aktif"> & { id?: string }) => {
    const cur = read();
    if (c.id) write({ ...cur, cabang: cur.cabang.map((x) => (x.id === c.id ? { ...x, ...c, id: x.id } : x)) });
    else write({ ...cur, cabang: [...cur.cabang, { ...c, id: uid(), aktif: true, dibuat: new Date().toISOString() }] });
  }, []);
  const setAktif = useCallback((id: string, aktif: boolean) => {
    const cur = read();
    write({ ...cur, cabang: cur.cabang.map((x) => (x.id === id ? { ...x, aktif } : x)) });
  }, []);
  const hapusCabang = useCallback((id: string) => {
    const cur = read();
    write({ ...cur, cabang: cur.cabang.filter((x) => x.id !== id) });
  }, []);
  const kirimTransfer = useCallback((t: Omit<Transfer, "id" | "no" | "waktu">) => {
    const cur = read();
    const now = new Date();
    const ymd = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(now).replaceAll("-", "");
    const urut = cur.transfer.filter((x) => x.no.startsWith(`TRF-${ymd}`)).length + 1;
    const baru: Transfer = { ...t, id: uid(), no: `TRF-${ymd}-${String(urut).padStart(3, "0")}`, waktu: now.toISOString() };
    write({ ...cur, transfer: [baru, ...cur.transfer] });
    return baru;
  }, []);
  const resetPratinjau = useCallback(() => write(EMPTY), []);

  return { cabang, transfer: s.transfer, simpanCabang, setAktif, hapusCabang, kirimTransfer, resetPratinjau };
}

/** Barang yang stoknya dilacak (stok asli di database = stok seluruh toko) */
export function useBarang() {
  const [barang, setBarang] = useState<Barang[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const sb = supabaseBrowser();
    const all: Barang[] = [];
    for (let off = 0; ; off += 1000) {
      const { data, error } = await sb
        .from("product_variants")
        .select("id,sku,warna,ukuran,sph,cyl,stok,harga_jual,products!inner(nama,tipe,lacak_stok,aktif,categories(nama))")
        .eq("aktif", true)
        .eq("is_rx", false)
        .eq("products.tipe", "barang")
        .eq("products.lacak_stok", true)
        .eq("products.aktif", true)
        .order("sku")
        .range(off, off + 999);
      if (error) {
        setLoading(false);
        return setError(errMsg(error));
      }
      type Row = { id: string; sku: string; stok: number; harga_jual: number; products: { nama: string; categories: { nama: string } | null } } & Parameters<typeof variantLabel>[0];
      for (const v of (data ?? []) as unknown as Row[])
        all.push({ id: v.id, kode: v.sku, nama: v.products.nama, varian: variantLabel(v), kategori: v.products.categories?.nama ?? "", stok: v.stok, hargaJual: Number(v.harga_jual) });
      if (!data || data.length < 1000) break;
    }
    setBarang(all);
    setLoading(false);
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  return { barang, loading, error, reload: load };
}

/**
 * Stok per cabang dalam pratinjau: Toko Utama = stok asli dikurangi yang dikirim keluar
 * ditambah yang kembali; cabang lain = transfer masuk dikurangi transfer keluar.
 */
export function hitungStok(barang: Barang[], transfer: Transfer[]) {
  const delta = new Map<string, number>();
  const add = (c: string, v: string, n: number) => delta.set(`${c}|${v}`, (delta.get(`${c}|${v}`) ?? 0) + n);
  for (const t of transfer)
    for (const it of t.items) {
      add(t.dari, it.variantId, -it.qty);
      add(t.ke, it.variantId, it.qty);
    }
  const asli = new Map(barang.map((b) => [b.id, b.stok]));
  return (cabangId: string, variantId: string) => (cabangId === UTAMA_ID ? (asli.get(variantId) ?? 0) : 0) + (delta.get(`${cabangId}|${variantId}`) ?? 0);
}

/** Tanggal bazar: "12 Des – 14 Des 2026" */
export function rentangAcara(c: Pick<Cabang, "mulai" | "selesai">) {
  if (!c.mulai) return "";
  const f = (d: string, tahun: boolean) =>
    new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", ...(tahun ? { year: "numeric" } : {}), timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));
  return c.selesai && c.selesai !== c.mulai ? `${f(c.mulai, false)} – ${f(c.selesai, true)}` : f(c.mulai, true);
}
