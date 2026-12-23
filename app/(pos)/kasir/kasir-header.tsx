"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ShoppingCart, ReceiptText, LayoutDashboard, LogOut, Printer } from "lucide-react";
import { Logo } from "@/components/logo";
import { Dialog, Spinner, cx } from "@/components/ui";
import { PrinterSettings } from "@/components/printer-settings";
import { strukPrinter, usePrinterConfig } from "@/lib/printers";
import { usePosData } from "@/lib/pos-data";
import { supabaseBrowser } from "@/lib/supabase/client";
import { fmtTime } from "@/lib/format";
import { ShiftDialogs } from "@/components/pos/shift-dialogs";
import type { Role } from "@/lib/types";
import { useAccess, useCan } from "@/components/access";
import { PilihLokasi } from "@/components/pos/kasir-akun";

/** Ikon menu berganti putaran selama halaman tujuan dimuat */
function NavIcon({ icon: Icon }: { icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }> }) {
  const { pending } = useLinkStatus();
  return pending ? <Spinner className="size-4" /> : <Icon className="size-4" aria-hidden />;
}

const NAV = [
  { href: "/kasir", label: "Kasir", icon: ShoppingCart },
  { href: "/kasir/riwayat", label: "Riwayat", icon: ReceiptText },
];

export function KasirHeader({ nama, role }: { nama: string; role: Role }) {
  const path = usePathname();
  const canRiwayat = useCan("kasir.riwayat");
  const { peran } = useAccess();
  const { settings, shift, shiftLoaded, loadedAt, load } = usePosData();
  const [shiftOpen, setShiftOpen] = useState<"buka" | "tutup" | null>(null);
  const [printerOpen, setPrinterOpen] = useState(false);
  const printer = strukPrinter(usePrinterConfig());

  useEffect(() => {
    if (!loadedAt) void load();
  }, [loadedAt, load]);

  // Shift wajib dibuka sebelum transaksi bila diaktifkan di pengaturan (KSR-20)
  useEffect(() => {
    if (settings?.shift_aktif && shiftLoaded && !shift) setShiftOpen("buka");
  }, [settings?.shift_aktif, shiftLoaded, shift]);

  async function logout() {
    // Hanya perangkat ini: akun kasir dipakai bersama, bawaan Supabase memutus semua perangkat
    await supabaseBrowser().auth.signOut({ scope: "local" });
    window.location.assign("/login");
  }

  return (
    <header className="no-print sticky top-0 z-30 border-b border-line bg-cream/95 backdrop-blur-sm">
      <div className="flex h-14 items-center gap-2 px-3 sm:px-4">
        <Link href="/kasir" aria-label="Sweet Stockroom, Layar Kasir" className="mr-1 hidden w-[25px] shrink-0 overflow-hidden sm:block lg:w-auto">
          {/* di bawah lg hanya simbolnya yang tampil agar menu tidak terpotong */}
          <Logo height={14} className="max-w-none" />
        </Link>
        <nav aria-label="Menu Kasir" className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
          {NAV.filter((n) => canRiwayat || n.href !== "/kasir/riwayat").map((n) => {
            const active = n.href === "/kasir" ? path === "/kasir" : path.startsWith(n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active ? "page" : undefined}
                aria-label={n.label}
                className={cx(
                  "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-[var(--radius-ui)] px-3 text-sm",
                  active ? "bg-btn text-ink" : "text-ink hv",
                )}
              >
                <NavIcon icon={n.icon} />
                <span className="hidden md:inline">{n.label}</span>
              </Link>
            );
          })}
          {role !== "kasir" ? (
            <Link
              href="/dashboard"
              aria-label="Dashboard"
              className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-[var(--radius-ui)] px-3 text-sm text-ink hv"
            >
              <NavIcon icon={LayoutDashboard} />
              <span className="hidden lg:inline">Dashboard</span>
            </Link>
          ) : null}
        </nav>

        {settings?.shift_aktif ? (
          <button
            type="button"
            onClick={() => setShiftOpen(shift ? "tutup" : "buka")}
            className={cx(
              "inline-flex min-h-11 shrink-0 items-center rounded-[var(--radius-ui)] px-3 text-xs font-medium",
              shift ? "bg-ok-bg text-ok hv" : "bg-warn-bg text-warn hv",
            )}
          >
            {shift ? `Shift ${fmtTime(shift.dibuka)} · Tutup` : "Buka Shift"}
          </button>
        ) : null}

        <button
          type="button"
          onClick={() => setPrinterOpen(true)}
          aria-label={printer ? `Printer struk: ${printer.nama}` : "Atur Printer"}
          title={printer ? `Printer struk: ${printer.nama}` : "Atur Printer"}
          className={cx(
            "inline-flex min-h-11 shrink-0 items-center gap-2 rounded-[var(--radius-ui)] px-3 text-sm hv",
            printer ? "text-ink" : "text-warn",
          )}
        >
          <Printer className="size-4" aria-hidden="true" />
          <span className="hidden max-w-28 truncate xl:inline">{printer ? printer.nama : "Atur Printer"}</span>
        </button>

        <PilihLokasi />
        {/* Satu akun kasir dipakai bersama; siapa yang menjual dipilih lewat Penjual di keranjang */}
        <div className="min-w-0 max-w-40 shrink-0 px-2 text-left" title={nama}>
          <span className="block truncate text-sm font-medium text-ink">{nama}</span>
          <span className="hidden truncate text-xs text-muted sm:block">{role === "owner" ? "Owner" : (peran ?? "Staf")}</span>
        </div>
        <button
          type="button"
          onClick={logout}
          aria-label="Keluar"
          className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-[var(--radius-ui)] px-3 text-sm hv"
        >
          <LogOut className="size-4" aria-hidden="true" />
          <span className="hidden md:inline">Keluar</span>
        </button>
      </div>
      <Dialog open={printerOpen} onClose={() => setPrinterOpen(false)} title="Printer Di PC Ini" size="lg">
        <PrinterSettings compact />
      </Dialog>
      <ShiftDialogs mode={shiftOpen} onClose={() => setShiftOpen(null)} kasirNama={nama} />
    </header>
  );
}
