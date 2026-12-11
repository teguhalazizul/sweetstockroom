"use client";

import { FlaskConical } from "lucide-react";
import { StPill } from "@/components/dash/st";
import { JENIS_LABEL, type Cabang } from "@/lib/cabang";

/** Penanda mode pratinjau di setiap halaman Cabang */
export function PratinjauNote() {
  return (
    <div role="note" className="mb-4 flex items-start gap-3 rounded-[var(--radius-st-md)] border border-[#f5d9a8] bg-[#fff8eb] px-4 py-3 text-sm text-[#653e00]">
      <FlaskConical className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <p>
        <strong className="font-semibold">Mode pratinjau.</strong> Cabang dan transfer di sini hanya tersimpan di browser ini dan belum mengubah stok asli, kasir, maupun
        laporan penjualan. Semuanya akan tersambung setelah fitur cabang dibuat di sistem.
      </p>
    </div>
  );
}

export function JenisPill({ c }: { c: Pick<Cabang, "jenis" | "aktif"> }) {
  if (!c.aktif) return <StPill>Diarsipkan</StPill>;
  return <StPill tone={c.jenis === "utama" ? "ok" : c.jenis === "bazar" ? "warn" : "neutral"}>{JENIS_LABEL[c.jenis]}</StPill>;
}

export const angka = (n: number) => new Intl.NumberFormat("id-ID").format(Math.round(n));
