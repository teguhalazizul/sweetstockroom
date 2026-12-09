"use client";

import type { ReactNode } from "react";
import { CalendarDays, ChevronDown } from "lucide-react";
import { PERIOD_LABEL, type PeriodKey } from "@/lib/format";
import { cx } from "@/components/ui";
import type { usePeriod } from "./page-head";

/**
 * Komponen dashboard bertema Stitch (proyek "Sweet Stockroom POS Design System").
 * Token warna ada di app/globals.css (brand, rose, canvas, hairline, subtle).
 */

export function StPanel({
  title,
  aside,
  children,
  className,
  bodyClassName,
}: {
  title?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={cx("min-w-0 rounded-[var(--radius-st-md)] border border-hairline bg-white", className)}>
      {title ? (
        <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-5 pt-5">
          <h2 className="text-base font-semibold leading-6 text-heading">{title}</h2>
          {aside ? <div className="text-xs leading-5 text-subtle">{aside}</div> : null}
        </header>
      ) : null}
      <div className={cx("px-5 pb-5 pt-4", bodyClassName)}>{children}</div>
    </section>
  );
}

type PillTone = "ok" | "warn" | "bad" | "neutral";
const pillTones: Record<PillTone, string> = {
  ok: "bg-[#dcfce7] text-[#005320]",
  warn: "bg-[#fff1d6] text-[#653e00]",
  bad: "bg-[#ffedea] text-[#93000b]",
  neutral: "bg-[#f3f4f6] text-[#374151]",
};

export function StPill({ tone = "neutral", children }: { tone?: PillTone; children: ReactNode }) {
  return (
    <span
      className={cx(
        "inline-flex items-center whitespace-nowrap rounded-[6px] px-2 py-0.5 text-xs font-medium leading-4",
        pillTones[tone],
      )}
    >
      {children}
    </span>
  );
}

export function StPayStatus({ status, trxStatus }: { status: string; trxStatus?: string }) {
  if (trxStatus === "batal") return <StPill tone="bad">Batal</StPill>;
  return status === "lunas" ? <StPill tone="ok">Lunas</StPill> : <StPill tone="warn">Belum Lunas</StPill>;
}

/** Pilihan periode berbentuk chip (Stitch), dengan input tanggal untuk "Pilih tanggal". */
export function StPeriodChips({ p }: { p: ReturnType<typeof usePeriod> }) {
  return (
    <div className="flex flex-col items-stretch gap-2 sm:items-end">
      {/* HP: satu dropdown ringkas (referensi Stitch mobile 375px) */}
      <label className="relative block w-[150px] sm:hidden">
        <span className="sr-only">Periode</span>
        <CalendarDays className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-subtle" aria-hidden="true" />
        <select
          value={p.key}
          onChange={(e) => p.setKey(e.target.value as PeriodKey)}
          className="min-h-11 w-full appearance-none rounded-[var(--radius-st)] border border-hairline bg-white pl-9 pr-9 text-sm font-medium text-heading focus:border-brand focus:outline-none focus:ring-2 focus:ring-rose/30"
        >
          {(Object.keys(PERIOD_LABEL) as PeriodKey[]).map((k) => (
            <option key={k} value={k}>
              {PERIOD_LABEL[k]}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-subtle" aria-hidden="true" />
      </label>
      <div role="radiogroup" aria-label="Periode" className="hidden flex-wrap gap-1.5 sm:flex">
        {(Object.keys(PERIOD_LABEL) as PeriodKey[]).map((k) => {
          const on = p.key === k;
          return (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => p.setKey(k)}
              className={cx(
                "inline-flex min-h-11 items-center rounded-[8px] border px-3 text-xs lg:min-h-9 font-medium transition-colors duration-[120ms] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose",
                on
                  ? "border-brand bg-brand text-white"
                  : "border-hairline bg-white text-heading hover:border-outline hover:bg-canvas",
              )}
            >
              {PERIOD_LABEL[k]}
            </button>
          );
        })}
      </div>
      {p.key === "custom" ? (
        <div className="flex flex-wrap items-center justify-end gap-2">
          <input
            type="date"
            aria-label="Dari tanggal"
            value={p.custom.from}
            max={p.custom.to}
            onChange={(e) => p.setCustom({ ...p.custom, from: e.target.value })}
            className="min-h-11 min-w-0 flex-1 rounded-[8px] border border-hairline bg-white px-2.5 text-xs text-heading focus:border-brand focus:outline-none focus:ring-2 focus:ring-rose/30 sm:flex-none lg:min-h-9"
          />
          <span className="text-xs text-subtle">s.d.</span>
          <input
            type="date"
            aria-label="Sampai tanggal"
            value={p.custom.to}
            min={p.custom.from}
            onChange={(e) => p.setCustom({ ...p.custom, to: e.target.value })}
            className="min-h-11 min-w-0 flex-1 rounded-[8px] border border-hairline bg-white px-2.5 text-xs text-heading focus:border-brand focus:outline-none focus:ring-2 focus:ring-rose/30 sm:flex-none lg:min-h-9"
          />
        </div>
      ) : null}
    </div>
  );
}

/** Tabel bertema Stitch: kepala abu muda, garis tipis, angka rata kanan. */
export const stTh = "whitespace-nowrap bg-[#f3f4f6] px-3 py-2.5 text-left text-xs font-medium text-[#4b5563] first:rounded-l-[8px] last:rounded-r-[8px]";
export const stThR = cx(stTh, "text-right");
export const stTd = "border-b border-hairline px-3 py-3 text-sm text-heading align-top";
export const stTdR = cx(stTd, "num whitespace-nowrap text-right");

export function StEmpty({ children }: { children: ReactNode }) {
  return <p className="py-8 text-center text-sm text-subtle">{children}</p>;
}

export function StSkeleton({ rows = 3, label = "Memuat data" }: { rows?: number; label?: string }) {
  return (
    <div role="status" aria-label={label} className="flex flex-col gap-2">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-10 animate-pulse rounded-[8px] bg-[#f3f4f6]" />
      ))}
      <span className="sr-only">{label}</span>
    </div>
  );
}

export function StError({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-[8px] bg-[#ffedea] px-4 py-6 text-center">
      <p className="text-sm text-[#93000b]">{message}</p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-11 items-center rounded-[var(--radius-st)] border border-hairline bg-white px-4 text-sm font-medium text-heading hover:bg-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose"
        >
          Coba lagi
        </button>
      ) : null}
    </div>
  );
}
