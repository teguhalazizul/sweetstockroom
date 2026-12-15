"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { variantLabel } from "@/lib/format";

/**
 * Cabang & transfer barang, tersimpan di Supabase (migrasi 20261215000006_cabang).
 * - Stok di product_variants = stok total semua lokasi.
 * - branch_stock = stok yang sedang berada di cabang/bazar.
 * - Toko Utama tidak punya baris di tabel branches; di aplikasi diwakili UTAMA_ID (null di database).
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
/** Stok di cabang: kunci `${branchId}|${variantId}` */
export type StokCabang = Map<string, number>;

export const JENIS_LABEL: Record<JenisCabang, string> = { utama: "Toko Utama", bazar: "Bazar / Event", cabang: "Cabang Tetap" };
export const UTAMA_ID = "utama";
const toDb = (id: string) => (id === UTAMA_ID ? null : id);
const fromDb = (id: string | null) => id ?? UTAMA_ID;

type State = { cabang: Cabang[]; transfer: Transfer[]; stokCabang: StokCabang; alamat: string; loading: boolean; error: string | null; loaded: boolean };
let state: State = { cabang: [], transfer: [], stokCabang: new Map(), alamat: "", loading: false, error: null, loaded: false };
const subs = new Set<() => void>();
const setState = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  subs.forEach((f) => f());
};
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => subs.delete(f);
};
const SERVER: State = state;

type BranchRow = { id: string; nama: string; jenis: "bazar" | "cabang"; alamat: string; mulai: string | null; selesai: string | null; aktif: boolean; created_at: string };
type TransferRow = {
  id: string;
  no: string;
  dari: string | null;
  ke: string | null;
  catatan: string;
  staf: string;
  created_at: string;
  stock_transfer_items: { variant_id: string | null; kode: string; nama: string; varian: string; qty: number }[];
};

async function loadAll() {
  setState({ loading: true, error: null });
  const sb = supabaseBrowser();
  const [b, t, st, toko] = await Promise.all([
    sb.from("branches").select("*").order("created_at"),
    sb.from("stock_transfers").select("id,no,dari,ke,catatan,staf,created_at,stock_transfer_items(variant_id,kode,nama,varian,qty)").order("created_at", { ascending: false }).limit(1000),
    sb.from("branch_stock").select("branch_id,variant_id,qty").gt("qty", 0),
    sb.from("store_settings").select("alamat").eq("id", 1).maybeSingle(),
  ]);
  const err = b.error ?? t.error ?? st.error;
  if (err) return setState({ loading: false, error: errMsg(err) });
  const stokCabang: StokCabang = new Map();
  for (const r of (st.data ?? []) as { branch_id: string; variant_id: string; qty: number }[]) stokCabang.set(`${r.branch_id}|${r.variant_id}`, r.qty);
  setState({
    loading: false,
    loaded: true,
    alamat: (toko.data?.alamat as string | null) ?? "",
    cabang: ((b.data ?? []) as BranchRow[]).map((r) => ({ id: r.id, nama: r.nama, jenis: r.jenis, alamat: r.alamat, mulai: r.mulai, selesai: r.selesai, aktif: r.aktif, dibuat: r.created_at })),
    transfer: ((t.data ?? []) as TransferRow[]).map((r) => ({
      id: r.id,
      no: r.no,
      dari: fromDb(r.dari),
      ke: fromDb(r.ke),
      waktu: r.created_at,
      catatan: r.catatan,
      staf: r.staf,
      items: r.stock_transfer_items.map((i) => ({ variantId: i.variant_id ?? "", kode: i.kode, nama: i.nama, varian: i.varian, qty: i.qty })),
    })),
    stokCabang,
  });
}

/** Daftar cabang (Toko Utama selalu pertama) + riwayat transfer + stok cabang, dari database */
export function useCabang() {
  const s = useSyncExternalStore(subscribe, () => state, () => SERVER);
  useEffect(() => {
    if (!state.loaded && !state.loading) void loadAll();
  }, []);

  const utama: Cabang = { id: UTAMA_ID, nama: "Toko Utama", jenis: "utama", alamat: s.alamat, mulai: null, selesai: null, aktif: true, dibuat: "" };
  const cabang = [utama, ...s.cabang];

  /** Tambah atau ubah cabang. Melempar error bila gagal (mis. nama sudah dipakai). */
  const simpanCabang = useCallback(async (c: Omit<Cabang, "id" | "dibuat" | "aktif" | "jenis"> & { id?: string; jenis: Exclude<JenisCabang, "utama"> }) => {
    const sb = supabaseBrowser();
    const row = { nama: c.nama, jenis: c.jenis, alamat: c.alamat, mulai: c.mulai, selesai: c.selesai };
    const { error } = c.id ? await sb.from("branches").update(row).eq("id", c.id) : await sb.from("branches").insert(row);
    if (error) throw new Error(/duplicate|unique/i.test(error.message) ? "Nama cabang sudah dipakai." : errMsg(error));
    await loadAll();
  }, []);
  const setAktif = useCallback(async (id: string, aktif: boolean) => {
    const { error } = await supabaseBrowser().from("branches").update({ aktif }).eq("id", id);
    if (error) throw new Error(errMsg(error));
    await loadAll();
  }, []);
  const hapusCabang = useCallback(async (id: string) => {
    const { error } = await supabaseBrowser().from("branches").delete().eq("id", id);
    if (error) throw new Error(error.code === "23503" ? "Cabang ini sudah punya riwayat transfer atau penjualan. Arsipkan saja." : errMsg(error));
    await loadAll();
  }, []);
  /** Catat transfer di database (stok dipindah saat itu juga). Mengembalikan nomor transfer. */
  const kirimTransfer = useCallback(async (t: Omit<Transfer, "id" | "no" | "waktu">) => {
    const { data, error } = await supabaseBrowser().rpc("create_transfer", {
      p: { dari: toDb(t.dari), ke: toDb(t.ke), catatan: t.catatan, staf: t.staf, items: t.items.map((i) => ({ variant_id: i.variantId, qty: i.qty })) },
    });
    if (error) throw new Error(errMsg(error));
    await loadAll();
    return { no: (data as { no: string }).no };
  }, []);

  return { cabang, transfer: s.transfer, stokCabang: s.stokCabang, loading: s.loading && !s.loaded, error: s.error, reload: loadAll, simpanCabang, setAktif, hapusCabang, kirimTransfer };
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
 * Stok per lokasi. Toko Utama = stok total dikurangi semua stok yang ada di cabang;
 * cabang = isi branch_stock.
 */
export function hitungStok(barang: Barang[], stokCabang: StokCabang) {
  const diCabang = new Map<string, number>();
  for (const [k, q] of stokCabang) {
    const v = k.slice(k.indexOf("|") + 1);
    diCabang.set(v, (diCabang.get(v) ?? 0) + q);
  }
  const total = new Map(barang.map((b) => [b.id, b.stok]));
  return (cabangId: string, variantId: string) =>
    cabangId === UTAMA_ID ? Math.max((total.get(variantId) ?? 0) - (diCabang.get(variantId) ?? 0), 0) : (stokCabang.get(`${cabangId}|${variantId}`) ?? 0);
}

/** Tanggal bazar: "12 Des – 14 Des 2026" */
export function rentangAcara(c: Pick<Cabang, "mulai" | "selesai">) {
  if (!c.mulai) return "";
  const f = (d: string, tahun: boolean) =>
    new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", ...(tahun ? { year: "numeric" } : {}), timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));
  return c.selesai && c.selesai !== c.mulai ? `${f(c.mulai, false)} – ${f(c.selesai, true)}` : f(c.mulai, true);
}
