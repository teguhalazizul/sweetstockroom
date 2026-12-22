import { BarChart3, Database, LayoutGrid, Settings, Store, type LucideIcon } from "lucide-react";
import type { Access } from "./types";

/** Struktur menu dashboard mengikuti menu Database di Kasir Pintar. Setiap `href` juga jadi kunci hak akses menu. */
export type NavLeaf = { label: string; href: string; icon?: LucideIcon };
export type NavGroup = { label: string; icon?: LucideIcon; children: NavItem[] };
export type NavItem = NavLeaf | NavGroup;

export const isGroup = (i: NavItem): i is NavGroup => "children" in i;

export const MENU: NavItem[] = [
  { label: "Beranda", href: "/dashboard", icon: LayoutGrid },
  {
    label: "Database",
    icon: Database,
    children: [
      { label: "Barang Atau Jasa", href: "/dashboard/produk" },
      { label: "Manajemen Stok", href: "/dashboard/stok" },
      { label: "Kategori", href: "/dashboard/produk/kategori" },
      {
        label: "Pelanggan & Supplier",
        children: [
          { label: "Pelanggan", href: "/dashboard/pelanggan" },
          { label: "Supplier", href: "/dashboard/supplier" },
        ],
      },
      { label: "Diskon", href: "/dashboard/pengaturan?tab=voucher" },
      { label: "Stok Opname", href: "/dashboard/stok-opname" },
      {
        label: "Pembelian",
        children: [
          { label: "Daftar Pembelian", href: "/dashboard/pembelian" },
          { label: "Request Pembelian", href: "/dashboard/pembelian/request" },
        ],
      },
      { label: "Keuangan", href: "/dashboard/keuangan" },
    ],
  },
  {
    label: "Laporan",
    icon: BarChart3,
    children: [
      { label: "Laba Rugi", href: "/dashboard/laporan/laba-rugi" },
      {
        label: "Penjualan",
        children: [
          { label: "Data Transaksi", href: "/dashboard/laporan?tab=transaksi" },
          { label: "Retur", href: "/dashboard/laporan?tab=retur" },
          { label: "Harian", href: "/dashboard/laporan?tab=penjualan" },
          { label: "Barang", href: "/dashboard/laporan?tab=produk" },
          { label: "Kategori", href: "/dashboard/laporan?tab=kategori" },
          { label: "Kasir", href: "/dashboard/laporan?tab=kasir" },
          { label: "Penjual", href: "/dashboard/laporan?tab=penjual" },
          { label: "Metode Pembayaran", href: "/dashboard/laporan?tab=metode" },
        ],
      },
      { label: "Pembelian", href: "/dashboard/laporan/pembelian" },
      {
        label: "Poin",
        children: [
          { label: "Poin Pelanggan", href: "/dashboard/laporan/poin/pelanggan" },
          { label: "Poin Kedaluwarsa", href: "/dashboard/laporan/poin/kedaluwarsa" },
          { label: "Penukaran Poin", href: "/dashboard/laporan/poin/penukaran" },
          { label: "Penjualan Barang Berpoin", href: "/dashboard/laporan/poin/penjualan" },
        ],
      },
      { label: "Hutang Supplier", href: "/dashboard/laporan?tab=hutang" },
      { label: "Shift Kasir", href: "/dashboard/laporan?tab=shift" },
    ],
  },
  {
    label: "Cabang",
    icon: Store,
    children: [
      { label: "Ringkasan Cabang", href: "/dashboard/cabang" },
      { label: "Barang Per Cabang", href: "/dashboard/cabang/barang" },
      { label: "Transfer Barang", href: "/dashboard/cabang/transfer" },
      { label: "Laporan Transfer", href: "/dashboard/cabang/laporan-transfer" },
      { label: "Pengaturan Cabang", href: "/dashboard/cabang/pengaturan" },
    ],
  },
  {
    label: "Pengaturan",
    icon: Settings,
    children: [
      { label: "Profil", href: "/dashboard/pengaturan?tab=profil" },
      {
        label: "Toko",
        children: [
          { label: "Toko Fisik", href: "/dashboard/pengaturan?tab=toko" },
          { label: "Struk", href: "/dashboard/pengaturan?tab=struk" },
          { label: "Printer", href: "/dashboard/pengaturan?tab=printer" },
          { label: "Sistem", href: "/dashboard/pengaturan?tab=sistem" },
          { label: "Poin Pelanggan", href: "/dashboard/pengaturan?tab=poin" },
        ],
      },
      {
        label: "Pembayaran",
        children: [
          { label: "Metode Pembayaran", href: "/dashboard/pengaturan?tab=metode" },
          { label: "Batas Diskon", href: "/dashboard/pengaturan?tab=diskon" },
          { label: "Pajak", href: "/dashboard/pengaturan?tab=pajak" },
          { label: "Pembulatan", href: "/dashboard/pengaturan?tab=pembulatan" },
        ],
      },
      {
        label: "Manajemen User",
        children: [
          { label: "Data Staff", href: "/dashboard/pengaturan/staff" },
          { label: "Peran & Hak Akses", href: "/dashboard/pengaturan/peran" },
          { label: "Shift Kasir", href: "/dashboard/pengaturan?tab=shift" },
        ],
      },
    ],
  },
];

/** Kelola user & peran hanya untuk Owner; tidak bisa diberikan lewat peran */
export const FULL_ONLY = new Set(["/dashboard/pengaturan/staff", "/dashboard/pengaturan/peran"]);

/** Halaman yang selalu boleh dibuka siapa pun yang masuk dashboard */
export const ALWAYS = new Set(["/dashboard", "/dashboard/pengaturan?tab=profil"]);

/** Aksi yang bisa diatur per peran. `untuk` = jenis akun yang memakainya. */
export const AKSI: { key: string; label: string; desc: string; untuk: "admin" | "kasir" }[] = [
  { key: "produk.kelola", label: "Kelola Barang", desc: "Tambah, ubah, hapus, import barang dan harga dasar", untuk: "admin" },
  { key: "stok.ubah", label: "Ubah Stok Manual", desc: "Penyesuaian stok di Manajemen Stok", untuk: "admin" },
  { key: "transaksi.batal", label: "Batalkan Transaksi", desc: "Membatalkan transaksi dan mengembalikan stok", untuk: "admin" },
  { key: "data.ekspor", label: "Ekspor Data", desc: "Unduh data ke Excel dari daftar dan laporan", untuk: "admin" },
  { key: "kasir.ubah_harga", label: "Ubah Harga Dan Diskon", desc: "Harga sementara dan diskon di keranjang (tetap butuh PIN Owner bila turun harga)", untuk: "kasir" },
  { key: "kasir.tambahan", label: "Transaksi Tambahan", desc: "Menambah barang atau jasa manual di luar daftar", untuk: "kasir" },
  { key: "kasir.tukar_poin", label: "Tukar Poin Pelanggan", desc: "Memakai poin pelanggan sebagai potongan", untuk: "kasir" },
  { key: "kasir.riwayat", label: "Lihat Riwayat Transaksi", desc: "Membuka halaman Riwayat di kasir", untuk: "kasir" },
];

/** Semua href menu (daun), urut sesuai sidebar */
export function menuLeaves(items: NavItem[] = MENU, trail: string[] = []): (NavLeaf & { trail: string[] })[] {
  return items.flatMap((it) => (isGroup(it) ? menuLeaves(it.children, [...trail, it.label]) : [{ ...it, trail }]));
}

export const canMenu = (a: Access, href: string) => a.menus === null || ALWAYS.has(href) || (!FULL_ONLY.has(href) && a.menus.includes(href));
export const canAksi = (a: Access, key: string) => a.aksi === null || a.aksi.includes(key);

/** Buang menu yang tidak boleh dibuka; grup kosong ikut hilang */
export function filterMenu(items: NavItem[], a: Access): NavItem[] {
  if (a.menus === null) return items;
  return items.flatMap((it): NavItem[] => {
    if (!isGroup(it)) return canMenu(a, it.href) ? [it] : [];
    const children = filterMenu(it.children, a);
    return children.length ? [{ ...it, children }] : [];
  });
}

/** Nilai query bawaan halaman, mis. /dashboard/laporan tanpa ?tab membuka laporan penjualan harian */
const DEFAULT_QUERY: Record<string, Record<string, string>> = {
  "/dashboard/laporan": { tab: "penjualan" },
  "/dashboard/pengaturan": { tab: "toko" },
};

/** Skor kecocokan href dengan URL sekarang; href terpanjang yang cocok jadi menu aktif. */
export function matchScore(href: string, path: string, query: URLSearchParams) {
  const [base, qs] = href.split("?");
  if (qs) {
    const want = new URLSearchParams(qs);
    const fallback = DEFAULT_QUERY[base] ?? {};
    for (const [k, v] of want) if ((query.get(k) ?? fallback[k]) !== v) return 0;
    return path === base ? href.length : 0;
  }
  if (base === "/dashboard") return path === base ? base.length : 0;
  return path === base || path.startsWith(`${base}/`) ? base.length : 0;
}

export function findActive(items: NavItem[], path: string, query: URLSearchParams) {
  let best: { href: string; score: number; trail: string[] } = { href: "", score: 0, trail: [] };
  const walk = (list: NavItem[], trail: string[]) => {
    for (const it of list) {
      if (isGroup(it)) walk(it.children, [...trail, it.label]);
      else {
        const s = matchScore(it.href, path, query);
        if (s > best.score) best = { href: it.href, score: s, trail };
      }
    }
  };
  walk(items, []);
  return best;
}
