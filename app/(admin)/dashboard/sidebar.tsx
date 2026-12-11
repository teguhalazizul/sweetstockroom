"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useId, useState } from "react";
import {
  LayoutGrid,
  Database,
  Glasses,
  ReceiptText,
  BarChart3,
  Store,
  Settings,
  Monitor,
  LogOut,
  Menu,
  X,
  ChevronDown,
  type LucideIcon,
} from "lucide-react";
import { cx } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Role } from "@/lib/types";

/**
 * Struktur menu mengikuti menu Database di Kasir Pintar.
 * Item `soon` belum punya halaman: tampil dengan label "Segera" dan tidak bisa diklik (bukan link mati).
 */
type Leaf = { label: string; href?: string; icon?: LucideIcon; soon?: boolean };
type Group = { label: string; icon?: LucideIcon; children: Item[] };
type Item = Leaf | Group;

const MENU: Item[] = [
  { label: "Beranda", href: "/dashboard", icon: LayoutGrid },
  {
    label: "Database",
    icon: Database,
    children: [
      { label: "Barang atau Jasa", href: "/dashboard/produk" },
      { label: "Manajemen Stok", href: "/dashboard/stok" },
      { label: "Kategori", href: "/dashboard/produk/kategori" },
      {
        label: "Pelanggan & Supplier",
        children: [
          { label: "Pelanggan", href: "/dashboard/pelanggan" },
          { label: "Tipe Pelanggan", soon: true },
          { label: "Supplier", href: "/dashboard/supplier" },
        ],
      },
      {
        label: "Diskon, Pajak, & Biaya",
        children: [
          { label: "Diskon", href: "/dashboard/pengaturan?tab=voucher" },
          { label: "Pajak", soon: true },
          { label: "Modul Biaya", soon: true },
        ],
      },
      { label: "Stok Opname", href: "/dashboard/stok-opname" },
    ],
  },
  { label: "Pesanan Kacamata", href: "/dashboard/pesanan", icon: Glasses },
  {
    label: "Transaksi",
    icon: ReceiptText,
    children: [
      { label: "Penjualan", href: "/dashboard/transaksi" },
      { label: "Pembelian", href: "/dashboard/pembelian" },
      { label: "Keuangan", href: "/dashboard/keuangan" },
    ],
  },
  {
    label: "Laporan",
    icon: BarChart3,
    children: [
      { label: "Laba Kotor", href: "/dashboard/laporan/laba-kotor" },
      { label: "Laba Rugi", href: "/dashboard/laporan?tab=labarugi" },
      {
        label: "Penjualan",
        children: [
          { label: "Harian", href: "/dashboard/laporan?tab=penjualan" },
          { label: "Data Transaksi", href: "/dashboard/laporan?tab=transaksi" },
          { label: "Per Barang", href: "/dashboard/laporan?tab=produk" },
          { label: "Per Kategori", href: "/dashboard/laporan?tab=kategori" },
          { label: "Per Kasir", href: "/dashboard/laporan?tab=kasir" },
          { label: "Per Metode Bayar", href: "/dashboard/laporan?tab=metode" },
        ],
      },
      { label: "Pembelian", href: "/dashboard/laporan/pembelian" },
      {
        label: "Poin",
        children: [
          { label: "Per Pelanggan", href: "/dashboard/laporan/poin/pelanggan" },
          { label: "Penukaran Barang Berpoin", href: "/dashboard/laporan/poin/penukaran" },
          { label: "Penjualan Barang Berpoin", href: "/dashboard/laporan/poin/penjualan" },
        ],
      },
      {
        label: "Hutang & Piutang",
        children: [
          { label: "Piutang Pelanggan", href: "/dashboard/laporan?tab=piutang" },
          { label: "Hutang Supplier", href: "/dashboard/laporan?tab=hutang" },
        ],
      },
      { label: "Shift Kasir", href: "/dashboard/laporan?tab=shift" },
      { label: "Biaya", soon: true },
      { label: "Pajak", soon: true },
    ],
  },
  {
    label: "Cabang",
    icon: Store,
    children: [
      { label: "Ringkasan Cabang", href: "/dashboard/cabang" },
      { label: "Barang per Cabang", href: "/dashboard/cabang/barang" },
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
          { label: "Sistem", href: "/dashboard/pengaturan?tab=sistem" },
        ],
      },
      {
        label: "Pembayaran",
        children: [
          { label: "Metode Pembayaran", href: "/dashboard/pengaturan?tab=metode" },
          { label: "Batas Diskon", href: "/dashboard/pengaturan?tab=diskon" },
        ],
      },
      {
        label: "Manajemen Staff",
        children: [
          { label: "Data Staff", href: "/dashboard/pengaturan/staff" },
          { label: "Shift Kasir", href: "/dashboard/pengaturan?tab=shift" },
          { label: "Absensi Staff", soon: true },
        ],
      },
    ],
  },
];

const ROLE_LABEL: Record<Role, string> = { owner: "Owner", admin: "Admin", kasir: "Kasir" };

const isGroup = (i: Item): i is Group => "children" in i;

/** Nilai query bawaan halaman, mis. /dashboard/laporan tanpa ?tab membuka laporan penjualan harian */
const DEFAULT_QUERY: Record<string, Record<string, string>> = {
  "/dashboard/laporan": { tab: "penjualan" },
  "/dashboard/pengaturan": { tab: "toko" },
};

/** Skor kecocokan href dengan URL sekarang; href terpanjang yang cocok jadi menu aktif. */
function matchScore(href: string, path: string, query: URLSearchParams) {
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

function findActive(items: Item[], path: string, query: URLSearchParams) {
  let best: { href: string; score: number; trail: string[] } = { href: "", score: 0, trail: [] };
  const walk = (list: Item[], trail: string[]) => {
    for (const it of list) {
      if (isGroup(it)) walk(it.children, [...trail, it.label]);
      else if (it.href) {
        const s = matchScore(it.href, path, query);
        if (s > best.score) best = { href: it.href, score: s, trail };
      }
    }
  };
  walk(items, []);
  return best;
}

function Brand() {
  return (
    <Link
      href="/dashboard"
      className="flex items-center gap-3 rounded-[var(--radius-st)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose"
      aria-label="Sweet Stockroom, beranda"
    >
      <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-st)] bg-brand text-white">
        <Glasses className="size-5" aria-hidden="true" />
      </span>
      <span>
        <span className="block text-sm font-semibold leading-5 text-heading">Sweet Stockroom</span>
        <span className="block text-xs leading-4 text-subtle">Optik &amp; Eyewear · Malang</span>
      </span>
    </Link>
  );
}

const rowBase =
  "flex min-h-11 w-full items-center gap-3 rounded-[var(--radius-st)] pr-3 text-left text-sm transition-colors duration-[120ms] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-rose";
const indent = ["pl-3", "pl-10", "pl-14"];

function NavItems({
  items,
  depth,
  activeHref,
  activeTrail,
  open,
  toggle,
  trail,
}: {
  items: Item[];
  depth: number;
  activeHref: string;
  activeTrail: string[];
  open: Record<string, boolean>;
  toggle: (key: string) => void;
  trail: string[];
}) {
  return (
    <>
      {items.map((it) => {
        const key = [...trail, it.label].join(" / ");
        if (isGroup(it)) {
          return (
            <GroupRow
              key={key}
              group={it}
              depth={depth}
              groupKey={key}
              expanded={!!open[key]}
              containsActive={activeTrail.join(" / ").startsWith(key)}
              onToggle={() => toggle(key)}
            >
              <NavItems
                items={it.children}
                depth={depth + 1}
                activeHref={activeHref}
                activeTrail={activeTrail}
                open={open}
                toggle={toggle}
                trail={[...trail, it.label]}
              />
            </GroupRow>
          );
        }
        const Icon = it.icon;
        if (it.soon || !it.href) {
          return (
            <li key={key}>
              <span
                aria-disabled="true"
                className={cx(rowBase, indent[depth], "cursor-not-allowed text-subtle")}
                title="Fitur ini belum tersedia"
              >
                {Icon ? <Icon className="size-4 shrink-0" aria-hidden="true" /> : null}
                <span className="min-w-0 flex-1">{it.label}</span>
                <span className="shrink-0 rounded-[6px] bg-[#f3f4f6] px-1.5 py-0.5 text-[11px] font-medium leading-4 text-[#4b5563]">
                  Segera
                </span>
              </span>
            </li>
          );
        }
        const active = it.href === activeHref;
        return (
          <li key={key}>
            <Link
              href={it.href}
              aria-current={active ? "page" : undefined}
              className={cx(
                rowBase,
                indent[depth],
                active ? "bg-[#ffecef] font-medium text-[#8f0045]" : "text-heading hover:bg-canvas",
              )}
            >
              {Icon ? <Icon className="size-4 shrink-0" aria-hidden="true" /> : null}
              <span className="min-w-0 flex-1">{it.label}</span>
            </Link>
          </li>
        );
      })}
    </>
  );
}

function GroupRow({
  group,
  depth,
  groupKey,
  expanded,
  containsActive,
  onToggle,
  children,
}: {
  group: Group;
  depth: number;
  groupKey: string;
  expanded: boolean;
  containsActive: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  const id = useId();
  const Icon = group.icon;
  return (
    <li>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        aria-controls={id}
        data-group={groupKey}
        className={cx(
          rowBase,
          indent[depth],
          "hover:bg-canvas",
          containsActive && !expanded ? "font-medium text-[#8f0045]" : "text-heading",
          depth === 0 ? "font-medium" : "",
        )}
      >
        {Icon ? <Icon className="size-4 shrink-0" aria-hidden="true" /> : null}
        <span className="min-w-0 flex-1">{group.label}</span>
        <ChevronDown
          className={cx("size-4 shrink-0 text-subtle transition-transform duration-[120ms]", expanded ? "rotate-180" : "")}
          aria-hidden="true"
        />
      </button>
      <ul id={id} hidden={!expanded} className="mt-1 flex flex-col gap-1">
        {children}
      </ul>
    </li>
  );
}

export function Sidebar({ nama, role }: { nama: string; role: Role }) {
  const path = usePathname();
  const query = useSearchParams();
  const active = findActive(MENU, path, new URLSearchParams(query.toString()));
  const activeTrailKey = active.trail.join(" / ");

  const [drawer, setDrawer] = useState(false);
  // Grup yang memuat halaman aktif terbuka otomatis; sisanya mengikuti klik pengguna
  const [open, setOpen] = useState<Record<string, boolean>>({});
  useEffect(() => {
    if (!activeTrailKey) return;
    setOpen((o) => {
      const next = { ...o };
      const parts = activeTrailKey.split(" / ");
      for (let i = 1; i <= parts.length; i++) next[parts.slice(0, i).join(" / ")] = true;
      return next;
    });
  }, [activeTrailKey]);
  const toggle = (key: string) => setOpen((o) => ({ ...o, [key]: !o[key] }));

  useEffect(() => setDrawer(false), [path, query]);
  // Menu aktif digulir agar terlihat bila daftar menu panjang (mis. submenu Laporan)
  useEffect(() => {
    const id = requestAnimationFrame(() =>
      document.querySelectorAll('nav[aria-label="Menu dashboard"] a[aria-current="page"]').forEach((el) => el.scrollIntoView({ block: "nearest" })),
    );
    return () => cancelAnimationFrame(id);
  }, [active.href, drawer]);
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawer]);

  async function logout() {
    await supabaseBrowser().auth.signOut();
    window.location.assign("/login");
  }

  const nav = (
    <nav aria-label="Menu dashboard" className="flex-1 overflow-y-auto overscroll-contain px-3 py-2">
      <ul className="flex flex-col gap-1">
        <NavItems
          items={MENU}
          depth={0}
          activeHref={active.href}
          activeTrail={active.trail}
          open={open}
          toggle={toggle}
          trail={[]}
        />
      </ul>
    </nav>
  );

  const footer = (
    <div className="flex flex-col gap-3 border-t border-hairline p-3">
      <Link
        href="/kasir"
        className="flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-st)] bg-brand px-3 text-sm font-semibold text-white transition-colors duration-[120ms] hover:bg-brand-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose focus-visible:ring-offset-2"
      >
        <Monitor className="size-4" aria-hidden="true" />
        Buka Kasir
      </Link>
      <div className="flex items-center justify-between gap-2 rounded-[var(--radius-st)] border border-hairline py-1 pl-3 pr-1">
        <p className="min-w-0 truncate text-xs font-medium leading-4 text-heading">
          {ROLE_LABEL[role]} · {nama}
        </p>
        <button
          type="button"
          onClick={logout}
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-[8px] px-2.5 text-xs font-medium text-rose hover:bg-[#ffecef] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose"
        >
          <LogOut className="size-4" aria-hidden="true" />
          Keluar
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop */}
      <aside className="no-print sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-hairline bg-white lg:flex">
        <div className="flex h-[72px] shrink-0 items-center px-5">
          <Brand />
        </div>
        {nav}
        {footer}
      </aside>

      {/* Tablet & HP */}
      <div className="no-print sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-hairline bg-white/95 px-2 backdrop-blur-sm lg:hidden">
        <button
          type="button"
          onClick={() => setDrawer(true)}
          aria-label="Buka menu"
          aria-expanded={drawer}
          className="inline-flex size-11 items-center justify-center rounded-[var(--radius-st)] text-heading hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose"
        >
          <Menu className="size-5" aria-hidden="true" />
        </button>
        <Brand />
      </div>
      {drawer ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu dashboard">
          <button type="button" aria-label="Tutup menu" className="absolute inset-0 bg-brand/45" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 left-0 flex h-dvh w-80 max-w-[88vw] flex-col bg-white shadow-[8px_0_32px_rgb(0_0_0/0.2)]">
            <div className="flex h-16 shrink-0 items-center justify-between pl-5 pr-2">
              <Brand />
              <button
                type="button"
                onClick={() => setDrawer(false)}
                aria-label="Tutup menu"
                autoFocus
                className="inline-flex size-11 items-center justify-center rounded-[var(--radius-st)] text-heading hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>
            {nav}
            {footer}
          </div>
        </div>
      ) : null}
    </>
  );
}
