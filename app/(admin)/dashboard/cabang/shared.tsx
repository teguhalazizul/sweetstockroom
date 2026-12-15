"use client";

import { StPill } from "@/components/dash/st";
import { JENIS_LABEL, type Cabang } from "@/lib/cabang";

export function JenisPill({ c }: { c: Pick<Cabang, "jenis" | "aktif"> }) {
  if (!c.aktif) return <StPill>Diarsipkan</StPill>;
  return <StPill tone={c.jenis === "utama" ? "ok" : c.jenis === "bazar" ? "warn" : "neutral"}>{JENIS_LABEL[c.jenis]}</StPill>;
}

export const angka = (n: number) => new Intl.NumberFormat("id-ID").format(Math.round(n));
