"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Home,
  Package,
  Boxes,
  Users,
  Glasses,
  ReceiptText,
  BarChart3,
  UserCog,
  Settings,
  ShoppingCart,
  LogOut,
  Menu,
  X,
} from "lucide-react";
import { Logo } from "@/components/logo";
import { cx } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import type { Role } from "@/lib/types";

const MENU = [
  { href: "/dashboard", label: "Beranda", icon: Home },
  { href: "/dashboard/produk", label: "Produk", icon: Package },
  { href: "/dashboard/stok", label: "Stok", icon: Boxes },
  { href: "/dashboard/pelanggan", label: "Pelanggan", icon: Users },
  { href: "/dashboard/pesanan", label: "Pesanan Kacamata", icon: Glasses },
  { href: "/dashboard/transaksi", label: "Transaksi", icon: ReceiptText },
  { href: "/dashboard/laporan", label: "Laporan", icon: BarChart3 },
  { href: "/dashboard/user", label: "User", icon: UserCog },
  { href: "/dashboard/pengaturan", label: "Pengaturan", icon: Settings },
];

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
    <nav aria-label="Menu dashboard" className="flex flex-1 flex-col gap-0.5 overflow-y-auto px-3 py-3">
      {MENU.map((m) => {
        const active = m.href === "/dashboard" ? path === m.href : path.startsWith(m.href);
        return (
          <Link
            key={m.href}
            href={m.href}
            aria-current={active ? "page" : undefined}
            className={cx(
              "flex min-h-11 items-center gap-3 rounded-[var(--radius-ui)] px-3 text-sm",
              active ? "bg-ink font-medium text-white" : "text-ink hover:bg-line/60",
            )}
          >
            <m.icon className="size-4 shrink-0" aria-hidden="true" />
            {m.label}
          </Link>
        );
      })}
      <Link
        href="/kasir"
        className="mt-3 flex min-h-11 items-center gap-3 rounded-[var(--radius-ui)] border border-line-strong px-3 text-sm hover:bg-cream"
      >
        <ShoppingCart className="size-4" aria-hidden="true" />
        Buka layar kasir
      </Link>
    </nav>
  );

  const account = (
    <div className="border-t border-line px-3 py-3">
      <p className="truncate px-3 text-sm font-medium">{nama}</p>
      <p className="px-3 text-xs capitalize text-muted">{role}</p>
      <button type="button" onClick={logout} className="mt-2 flex min-h-11 w-full items-center gap-3 rounded-[var(--radius-ui)] px-3 text-sm hover:bg-line/60">
        <LogOut className="size-4" aria-hidden="true" />
        Keluar
      </button>
    </div>
  );

  return (
    <>
      {/* Desktop */}
      <aside className="no-print sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-panel lg:flex">
        <Link href="/dashboard" className="flex h-16 items-center px-6" aria-label="Sweet Stockroom, beranda">
          <Logo height={26} />
        </Link>
        {nav}
        {account}
      </aside>

      {/* Tablet & HP */}
      <div className="no-print sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-cream/95 px-2 backdrop-blur-sm lg:hidden">
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Buka menu"
          aria-expanded={open}
          className="inline-flex size-11 items-center justify-center rounded-[var(--radius-ui)] hover:bg-line/60"
        >
          <Menu className="size-5" aria-hidden="true" />
        </button>
        <Logo height={24} />
      </div>
      {open ? (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu dashboard">
          <button type="button" aria-label="Tutup menu" className="absolute inset-0 bg-ink/45" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col bg-panel shadow-[8px_0_32px_rgb(0_0_0/0.2)]">
            <div className="flex h-14 items-center justify-between px-4">
              <Logo height={24} />
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Tutup menu"
                autoFocus
                className="inline-flex size-11 items-center justify-center rounded-[var(--radius-ui)] hover:bg-line/60"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>
            {nav}
            {account}
          </div>
        </div>
      ) : null}
    </>
  );
}
