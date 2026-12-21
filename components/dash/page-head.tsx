"use client";

import { useState } from "react";
import { periodDates, wibRange, todayWIB, PERIOD_KEYS, type PeriodKey } from "@/lib/format";
import { StPeriodChips } from "./st";

/**
 * Kepala halaman Stitch: bar putih selebar konten (judul kiri, aksi kanan), garis tipis di bawah.
 * Margin negatif menempelkan bar ke tepi <Shell>, jadi padding keduanya harus sama.
 */
export function PageHead({
  title,
  children,
  desc,
  crumbs,
}: {
  title: string;
  children?: React.ReactNode;
  desc?: string;
  /** Jejak menu di atas judul, mis. ["Database"] untuk submenu */
  crumbs?: string[];
}) {
  return (
    <div className="-mx-3 -mt-5 mb-5 border-b border-line bg-panel px-3 py-4 sm:-mx-6 sm:-mt-6 sm:mb-6 sm:px-6 lg:-mx-8 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="min-w-0">
          {crumbs?.length ? (
            <nav aria-label="Jejak Halaman" className="mb-0.5 text-xs text-muted">
              {[...crumbs, title].map((c, i, all) => (
                <span key={i}>
                  {i ? <span aria-hidden="true" className="mx-1.5">/</span> : null}
                  <span aria-current={i === all.length - 1 ? "page" : undefined} className={i === all.length - 1 ? "font-medium text-heading" : ""}>
                    {c}
                  </span>
                </span>
              ))}
            </nav>
          ) : null}
          <h1 className="text-[22px] font-bold leading-8 tracking-[-0.2px] text-heading">{title}</h1>
          {desc ? <p className="mt-0.5 text-sm text-muted">{desc}</p> : null}
        </div>
        {children ? <div className="flex flex-wrap items-center gap-2">{children}</div> : null}
      </div>
    </div>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  return <main className="w-full min-w-0 px-3 py-5 sm:px-6 sm:py-6 lg:px-8">{children}</main>;
}

/** Filter periode DSB-02 */
export function usePeriod(initial: PeriodKey = "hari_ini") {
  const [key, setKey] = useState<PeriodKey>(initial);
  const [custom, setCustom] = useState({ from: todayWIB(), to: todayWIB() });
  const dates = periodDates(key, custom);
  return { key, setKey, custom, setCustom, dates, range: wibRange(dates.from, dates.to) };
}

/** Filter periode: chip Stitch yang sama dengan Beranda (dropdown di HP) */
export function PeriodFilter({ p, keys = PERIOD_KEYS }: { p: ReturnType<typeof usePeriod>; keys?: PeriodKey[] }) {
  return <StPeriodChips p={p} keys={keys} />;
}
