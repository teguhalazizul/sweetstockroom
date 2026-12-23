"use client";

import { createContext, useContext } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import { ShieldOff } from "lucide-react";
import type { Access } from "@/lib/types";
import { ALWAYS, MENU, canAksi, canMenu, findActive } from "@/lib/nav";

const ALL: Access = { peran: null, menus: null, aksi: null, kasir: true };
const Ctx = createContext<Access>(ALL);

export function AccessProvider({ value, children }: { value: Access; children: React.ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useAccess = () => useContext(Ctx);

/** true bila peran user boleh melakukan aksi ini */
export function useCan(aksi: string) {
  return canAksi(useContext(Ctx), aksi);
}

/** Halaman dashboard yang menunya tidak dicentang di peran user diganti pesan "tidak punya akses". */
export function MenuGuard({ children }: { children: React.ReactNode }) {
  const a = useContext(Ctx);
  const path = usePathname();
  const query = useSearchParams();
  if (a.menus === null) return <>{children}</>;
  const hit = findActive(MENU, path, new URLSearchParams(query.toString()));
  if (!hit.href || ALWAYS.has(hit.href) || canMenu(a, hit.href)) return <>{children}</>;
  return (
    <main className="mx-auto flex max-w-md flex-col items-center gap-3 px-6 py-24 text-center">
      <ShieldOff className="size-10 text-muted" aria-hidden="true" />
      <h1 className="text-lg font-semibold text-heading">Anda tidak punya akses ke menu ini</h1>
      <p className="text-sm text-muted">Peran {a.peran ? `"${a.peran}"` : "Anda"} tidak mencakup menu ini. Minta Owner menambahkannya di Pengaturan, Peran &amp; Hak Akses.</p>
      <Link href="/dashboard" className="mt-2 text-sm font-medium text-ink underline underline-offset-4 hover:text-hover">
        Kembali Ke Beranda
      </Link>
    </main>
  );
}
