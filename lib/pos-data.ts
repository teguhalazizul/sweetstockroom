"use client";

import { create } from "zustand";
import { supabaseBrowser } from "./supabase/client";
import { errMsg } from "./errors";
import type { CatalogProduct } from "./search";
import type { PaymentMethod, StoreSettings } from "./types";
import type { Tax } from "./pos-store";

type Shift = { id: string; kas_awal: number; dibuka: string } | null;
/** Lokasi jualan kasir: Toko Utama (id null) atau cabang/bazar */
export type Lokasi = { id: string | null; nama: string };
/** Staf yang bisa dipilih sebagai penjual di layar kasir */
export type Penjual = { id: string; nama: string; punya_pin: boolean; dipilih: boolean; saya: boolean };

type PosData = {
  catalog: CatalogProduct[];
  categories: { id: string; nama: string }[];
  methods: PaymentMethod[];
  /** Pajak aktif (Pengaturan › Pajak) */
  taxes: Tax[];
  settings: StoreSettings | null;
  shift: Shift;
  shiftLoaded: boolean;
  loading: boolean;
  error: string | null;
  loadedAt: number | null;
  lokasi: Lokasi;
  /** null = fitur penjual belum tersedia di database (migrasi belum dijalankan) */
  penjualList: Penjual[] | null;
  load: () => Promise<void>;
  loadPenjual: () => Promise<void>;
  /** Pilih penjual; PIN wajib kecuali memilih akun sendiri. id null = lepas. */
  setPenjual: (id: string | null, pin?: string) => Promise<void>;
  setLokasi: (id: string | null) => Promise<void>;
  refreshCatalog: () => Promise<void>;
  loadShift: () => Promise<void>;
};

const PRODUCT_SELECT =
  "id,nama,category_id,foto_url,tipe,lacak_stok,favorit,diskon_tipe,diskon_nilai,lensa_indeks,lensa_jenis,categories(nama),brands(nama),product_variants(id,product_id,warna,ukuran,sku,barcode,kode_lama,sph,cyl,is_rx,harga_jual,stok,stok_min,aktif)";

type Row = Omit<CatalogProduct, "kategori" | "brand" | "variants"> & {
  categories: { nama: string } | null;
  brands: { nama: string } | null;
  product_variants: (CatalogProduct["variants"][number] & { aktif: boolean })[];
};

/**
 * Katalog dengan stok sesuai lokasi jualan user. Di cabang, stok = stok di cabang itu;
 * di Toko Utama, stok total dikurangi barang yang sedang berada di cabang.
 */
async function fetchCatalog(): Promise<{ catalog: CatalogProduct[]; lokasi: Lokasi }> {
  const [catalog, loc] = await Promise.all([fetchProducts(), supabaseBrowser().rpc("my_location_stock")]);
  if (loc.error) throw loc.error;
  const l = loc.data as { branch_id: string | null; nama: string; stok: Record<string, number> };
  for (const p of catalog) {
    if (p.tipe !== "barang" || !p.lacak_stok) continue;
    for (const v of p.variants) v.stok = l.branch_id ? (l.stok[v.id] ?? 0) : (l.stok[v.id] ?? v.stok);
  }
  return { catalog, lokasi: { id: l.branch_id, nama: l.nama } };
}

async function fetchProducts(): Promise<CatalogProduct[]> {
  const sb = supabaseBrowser();
  const out: CatalogProduct[] = [];
  const page = 500;
  for (let from = 0; ; from += page) {
    const { data, error } = await sb
      .from("products")
      .select(PRODUCT_SELECT)
      .eq("aktif", true)
      .order("nama")
      .range(from, from + page - 1);
    if (error) throw error;
    for (const r of (data ?? []) as unknown as Row[]) {
      const variants = r.product_variants
        .filter((v) => v.aktif)
        .map((v) => ({ ...v, harga_jual: Number(v.harga_jual), sph: v.sph === null ? null : Number(v.sph), cyl: v.cyl === null ? null : Number(v.cyl) }))
        .sort((a, b) => (a.sph ?? 0) - (b.sph ?? 0) || (a.cyl ?? 0) - (b.cyl ?? 0) || (a.warna ?? "").localeCompare(b.warna ?? ""));
      if (!variants.length) continue;
      out.push({
        id: r.id,
        nama: r.nama,
        category_id: r.category_id,
        kategori: r.categories?.nama ?? "",
        brand: r.brands?.nama ?? "",
        foto_url: r.foto_url,
        tipe: r.tipe,
        lacak_stok: r.lacak_stok,
        favorit: r.favorit,
        diskon_tipe: r.diskon_tipe,
        diskon_nilai: Number(r.diskon_nilai),
        lensa_indeks: r.lensa_indeks,
        lensa_jenis: r.lensa_jenis,
        variants,
      });
    }
    if (!data || data.length < page) break;
  }
  return out;
}

export const usePosData = create<PosData>((set, get) => ({
  catalog: [],
  categories: [],
  methods: [],
  taxes: [],
  settings: null,
  shift: null,
  shiftLoaded: false,
  loading: false,
  error: null,
  loadedAt: null,
  lokasi: { id: null, nama: "Toko Utama" },
  penjualList: null,
  load: async () => {
    set({ loading: true, error: null });
    try {
      const sb = supabaseBrowser();
      const [{ catalog, lokasi }, cats, methods, settings, taxes] = await Promise.all([
        fetchCatalog(),
        sb.from("categories").select("id,nama").eq("aktif", true).order("nama"),
        sb.from("payment_methods").select("*").eq("aktif", true).order("urutan"),
        sb.from("store_settings").select("*").eq("id", 1).single(),
        sb.from("taxes").select("id,nama,persen,otomatis").eq("aktif", true).order("created_at"),
      ]);
      if (cats.error) throw cats.error;
      if (methods.error) throw methods.error;
      if (settings.error) throw settings.error;
      set({
        catalog,
        lokasi,
        categories: cats.data ?? [],
        methods: (methods.data ?? []) as PaymentMethod[],
        // Pajak gagal dimuat tidak menghentikan kasir; transaksi berjalan tanpa pajak
        taxes: taxes.error ? [] : (taxes.data ?? []).map((x) => ({ ...x, persen: Number(x.persen) }) as Tax),
        settings: { ...(settings.data as StoreSettings), batas_diskon: Number(settings.data.batas_diskon) },
        loading: false,
        loadedAt: Date.now(),
      });
      await Promise.all([get().loadShift(), get().loadPenjual()]);
    } catch (e) {
      set({ loading: false, error: errMsg(e) });
    }
  },
  refreshCatalog: async () => {
    try {
      const { catalog, lokasi } = await fetchCatalog();
      set({ catalog, lokasi, loadedAt: Date.now() });
    } catch {
      // katalog lama tetap dipakai; error koneksi ditampilkan saat aksi berikutnya
    }
  },
  setLokasi: async (id) => {
    const { error } = await supabaseBrowser().rpc("set_my_branch", { p_branch: id });
    if (error) throw new Error(errMsg(error));
    const { catalog, lokasi } = await fetchCatalog();
    set({ catalog, lokasi, loadedAt: Date.now() });
  },
  loadPenjual: async () => {
    const { data, error } = await supabaseBrowser().rpc("list_penjual");
    set({ penjualList: error ? null : ((data ?? []) as Penjual[]) });
  },
  setPenjual: async (id, pin) => {
    const { error } = await supabaseBrowser().rpc("set_penjual", { p_id: id, p_pin: pin ?? null });
    if (error) throw new Error(errMsg(error));
    set({ penjualList: (get().penjualList ?? []).map((p) => ({ ...p, dipilih: p.id === id })) });
  },
  loadShift: async () => {
    const sb = supabaseBrowser();
    const { data: u } = await sb.auth.getUser();
    if (!u.user) return;
    const { data } = await sb
      .from("shifts")
      .select("id,kas_awal,dibuka")
      .eq("kasir_id", u.user.id)
      .is("ditutup", null)
      .maybeSingle();
    set({ shift: data ? { ...data, kas_awal: Number(data.kas_awal) } : null, shiftLoaded: true });
  },
}));
