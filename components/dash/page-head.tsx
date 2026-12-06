"use client";

import { useState } from "react";
import { PERIOD_LABEL, periodDates, wibRange, todayWIB, type PeriodKey } from "@/lib/format";
import { Input, Segmented } from "@/components/ui";

export function PageHead({ title, children, desc }: { title: string; children?: React.ReactNode; desc?: string }) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-xl font-semibold">{title}</h1>
        {desc ? <p className="mt-0.5 text-sm text-muted">{desc}</p> : null}
      </div>
      {children ? <div className="flex flex-wrap gap-2">{children}</div> : null}
    </div>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto w-full max-w-7xl px-3 py-5 sm:px-6">{children}</main>;
}

/** Filter periode DSB-02 */
export function usePeriod(initial: PeriodKey = "hari_ini") {
  const [key, setKey] = useState<PeriodKey>(initial);
  const [custom, setCustom] = useState({ from: todayWIB(), to: todayWIB() });
  const dates = periodDates(key, custom);
  return { key, setKey, custom, setCustom, dates, range: wibRange(dates.from, dates.to) };
}

export function PeriodFilter({ p }: { p: ReturnType<typeof usePeriod> }) {
  return (
    <div className="flex flex-col gap-2">
      <Segmented
        label="Periode"
        value={p.key}
        onChange={p.setKey}
        options={(Object.keys(PERIOD_LABEL) as PeriodKey[]).map((k) => ({ value: k, label: PERIOD_LABEL[k] }))}
      />
      {p.key === "custom" ? (
        <div className="flex items-center gap-2">
          <Input type="date" aria-label="Dari tanggal" value={p.custom.from} max={p.custom.to} onChange={(e) => p.setCustom({ ...p.custom, from: e.target.value })} className="w-auto" />
          <span className="text-sm text-muted">s.d.</span>
          <Input type="date" aria-label="Sampai tanggal" value={p.custom.to} min={p.custom.from} onChange={(e) => p.setCustom({ ...p.custom, to: e.target.value })} className="w-auto" />
        </div>
      ) : null}
    </div>
  );
}
