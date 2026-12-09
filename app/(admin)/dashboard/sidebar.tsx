"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  LayoutGrid,
  Package,
  Boxes,
  Users,
  Glasses,
  ReceiptText,
  BarChart3,
  UserCog,
  Settings,
  Monitor,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { cx } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Role } from "@/lib/types";

const MENU = [
  { href: "/dashboard", label: "Beranda", icon: LayoutGrid },
  { href: "/dashboard/produk", label: "Produk", icon: Package },
  { href: "/dashboard/stok", label: "Stok", icon: Boxes },
  { href: "/dashboard/pelanggan", label: "Pelanggan", icon: Users },
  { href: "/dashboard/pesanan", label: "Pesanan Kacamata", icon: Glasses },
  { href: "/dashboard/transaksi", label: "Transaksi", icon: ReceiptText },
  { href: "/dashboard/laporan", label: "Laporan", icon: BarChart3 },
  { href: "/dashboard/user", label: "User", icon: UserCog },
  { href: "/dashboard/pengaturan", label: "Pengaturan", icon: Settings },
];

const ROLE_LABEL: Record<Role, string> = { owner: "Owner", admin: "Admin", kasir: "Kasir" };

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

export function Sidebar({ nama, role }: { nama: string; role: Role }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function logout() {
    await supabaseBrowser().auth.signOut();
    window.location.assign("/login");
  }

  const nav = (
    <nav aria-label="Menu dashboard" className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 py-2">
      {MENU.map((m) => {
        const active = m.href === "/dashboard" ? path === m.href : path.startsWith(m.href);
        return (
          <Link
            key={m.href}
            href={m.href}
            aria-current={active ? "page" : undefined}
            className={cx(
              "flex min-h-11 items-center gap-3 rounded-[var(--radius-st)] px-3 text-sm transition-colors duration-[120ms] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose",
              active ? "bg-[#ffecef] font-medium text-[#8f0045]" : "text-heading hover:bg-canvas",
            )}
          >
            <m.icon className="size-4 shrink-0" aria-hidden="true" />
            {m.label}
          </Link>
        );
      })}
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
        <div className="min-w-0">
          <p className="truncate text-xs font-medium leading-4 text-heading">
            {ROLE_LABEL[role]} · {nama}
          </p>
        </div>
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
      <aside className="no-print sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-hairline bg-white lg:flex">
        <div className="flex h-[72px] items-center px-5">
          <Brand />
        </div>
        {nav}
        {footer}
      </aside>

      {/* Tablet & HP */}
      <div className="no-print sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-hairline bg-white/95 px-2 backdrop-blur-sm lg:hidden">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Buka menu"
          aria-expanded={open}
          className="inline-flex size-11 items-center justify-center rounded-[var(--radius-st)] text-heading hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose"
        >
          <Menu className="size-5" aria-hidden="true" />
        </button>
        <Brand />
      </div>
      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu dashboard">
          <button type="button" aria-label="Tutup menu" className="absolute inset-0 bg-brand/45" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-white shadow-[8px_0_32px_rgb(0_0_0/0.2)]">
            <div className="flex h-16 items-center justify-between pl-5 pr-2">
              <Brand />
              <button
                type="button"
                onClick={() => setOpen(false)}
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
