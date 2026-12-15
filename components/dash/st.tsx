"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, CalendarDays, ChevronDown, ChevronLeft, ChevronRight, ChevronsUpDown, Info } from "lucide-react";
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

/** Status transaksi penjualan: Selesai atau Batal (tidak ada lagi belum lunas). */
export function StPayStatus({ trxStatus }: { status?: string; trxStatus?: string }) {
  return trxStatus === "batal" ? <StPill tone="bad">Batal</StPill> : <StPill tone="ok">Selesai</StPill>;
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

/* ---------- Tombol & tabel data (dipakai Barang atau Jasa, Manajemen Stok, Log Barang) ---------- */
export const stBtn =
  "inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-st)] px-4 text-sm font-medium transition-colors duration-[120ms] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 lg:min-h-10";
export const stBtnPrimary = cx(stBtn, "bg-ink font-semibold text-white hover:bg-ink-soft");
export const stBtnOutline = cx(stBtn, "border border-line-strong bg-panel text-heading hover:bg-cream");
/** Tombol aksi kecil di baris tabel (Detail, Ubah, Log) */
export const stRowBtn =
  "inline-flex min-h-11 items-center justify-center rounded-[var(--radius-st)] border border-line-strong bg-panel px-4 text-sm font-medium text-heading hover:bg-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose lg:min-h-9";
export const stField =
  "min-h-11 w-full rounded-[var(--radius-st)] border border-line-strong bg-panel text-sm text-heading focus:border-ink focus:outline-none focus:ring-2 focus:ring-accent/25";
export const stDataTh = "whitespace-nowrap border-b border-line bg-[#f3f4f6] px-2.5 py-3 text-left text-xs font-medium text-[#4b5563]";
export const stDataTd = "border-b border-line px-2.5 py-3 align-middle";

export type SortState<K extends string> = { key: K; dir: 1 | -1 };

/** Kepala kolom yang bisa diurutkan (klik: naik, klik lagi: turun) */
export function StSortTh<K extends string>({
  k,
  label,
  sort,
  onSort,
  right,
  className,
  extra,
}: {
  k: K;
  label: ReactNode;
  sort: SortState<K>;
  onSort: (s: SortState<K>) => void;
  right?: boolean;
  className?: string;
  /** Isi tambahan setelah tombol urut, mis. ikon info */
  extra?: ReactNode;
}) {
  const on = sort.key === k;
  const Icon = on ? (sort.dir === 1 ? ArrowUp : ArrowDown) : ChevronsUpDown;
  return (
    <th className={cx(stDataTh, right && "text-right", className)} aria-sort={on ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
      <span className={cx("inline-flex items-center gap-1", right && "flex-row-reverse")}>
        <button
          type="button"
          onClick={() => onSort({ key: k, dir: on ? (sort.dir === 1 ? -1 : 1) : 1 })}
          className={cx(
            "inline-flex min-h-8 items-center gap-1 rounded-[6px] hover:text-heading focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose",
            right && "flex-row-reverse text-right",
            on && "text-heading",
          )}
        >
          {label}
          <Icon className={cx("size-3.5 shrink-0", on ? "text-rose" : "text-[#9ca3af]")} aria-hidden="true" />
        </button>
        {extra}
      </span>
    </th>
  );
}

/** Foto bulat 36 px, atau inisial nama bila belum ada foto */
/** Pasangan warna lembut untuk avatar inisial; dipilih tetap dari nama supaya orang yang sama selalu berwarna sama */
const AVATAR_TONES = [
  "bg-[#fde8f0] text-[#a3124f]",
  "bg-[#e6f0ff] text-[#1d4ed8]",
  "bg-[#e7f6ec] text-[#15803d]",
  "bg-[#fff1df] text-[#b45309]",
  "bg-[#efe9ff] text-[#6d28d9]",
  "bg-[#e0f5f5] text-[#0f766e]",
  "bg-[#fbe9e7] text-[#c2410c]",
  "bg-[#eceff3] text-[#374151]",
  "bg-[#e0f2fe] text-[#0369a1]",
  "bg-[#eef6d8] text-[#4d7c0f]",
  "bg-[#fce7f6] text-[#a21caf]",
  "bg-[#e8eaf6] text-[#3730a3]",
];
function avatarTone(nama: string) {
  let h = 2166136261; // FNV-1a: sebaran warna lebih merata untuk nama yang mirip
  for (const ch of nama.trim().toLowerCase()) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return AVATAR_TONES[h % AVATAR_TONES.length];
}

export function StAvatar({ nama, foto, size = "md", warna = false }: { nama: string; foto?: string | null; size?: "md" | "lg"; warna?: boolean }) {
  const dim = size === "lg" ? "size-14 text-base" : "size-9 text-xs";
  if (foto) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={foto} alt="" className={cx(dim, "shrink-0 rounded-full border border-line object-cover")} loading="lazy" />;
  }
  const initials = nama
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  return (
    <span aria-hidden="true" className={cx(dim, "inline-flex shrink-0 items-center justify-center rounded-full font-semibold", warna ? avatarTone(nama) : "bg-[#f3f4f6] text-[#4b5563]")}>
      {initials || "?"}
    </span>
  );
}

/**
 * Pop note: ikon info yang membuka catatan kecil (klik, fokus keyboard, atau arahkan kursor).
 * Escape atau klik di luar menutupnya. Isi catatan juga terbaca pembaca layar lewat aria-describedby.
 */
export function StInfoTip({ label, children, align = "center" }: { label: string; children: ReactNode; align?: "center" | "end" | "start" }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const box = useRef<HTMLSpanElement>(null);
  const tip = useRef<HTMLSpanElement>(null);
  const [shift, setShift] = useState(0);
  // Geser catatan agar tetap di dalam layar (mis. ikon di kolom kiri pada HP)
  useLayoutEffect(() => {
    if (!open || !tip.current) return setShift(0);
    const r = tip.current.getBoundingClientRect();
    const gap = 8;
    setShift(r.left - shift < gap ? gap - (r.left - shift) : r.right - shift > window.innerWidth - gap ? window.innerWidth - gap - (r.right - shift) : 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onDown = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [open]);
  const pos = align === "end" ? "right-0" : align === "start" ? "left-0" : "left-1/2 -translate-x-1/2";
  return (
    <span ref={box} className="relative inline-flex" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onClick={() => setOpen((o) => !o)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        className="relative inline-flex size-8 items-center before:absolute before:-inset-1.5 before:content-[''] lg:before:hidden justify-center rounded-full text-[#4b5563] hover:text-heading focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose"
      >
        <Info className="size-4" aria-hidden="true" />
      </button>
      {open ? (
        <span
          ref={tip}
          id={id}
          role="tooltip"
          style={shift ? { transform: `translateX(${shift}px)` } : undefined}
          className={cx(
            "absolute top-full z-30 mt-1 w-[min(300px,calc(100vw-32px))] whitespace-normal rounded-[var(--radius-st)] bg-brand px-4 py-3 text-left text-xs font-normal leading-5 text-white shadow-[0_12px_32px_rgb(0_0_0/0.2)]",
            pos,
          )}
        >
          {children}
        </span>
      ) : null}
    </span>
  );
}

/** Paginasi: info baris, pilihan jumlah baris, dan nomor halaman (maks. 5) */
export function StPagination({
  page,
  pages,
  total,
  size,
  noun,
  onPage,
  onSize,
  sizes = [10, 25, 50, 100],
}: {
  page: number;
  pages: number;
  total: number;
  size: number;
  noun: string;
  onPage: (n: number) => void;
  onSize: (n: number) => void;
  sizes?: number[];
}) {
  const from = total ? (page - 1) * size + 1 : 0;
  const to = Math.min(page * size, total);
  const start = Math.max(1, Math.min(page - 2, pages - 4));
  const nums = Array.from({ length: Math.min(5, pages) }, (_, i) => start + i);
  const pgBtn =
    "inline-flex min-h-11 min-w-11 items-center justify-center rounded-[8px] px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose disabled:cursor-not-allowed disabled:opacity-40 lg:min-h-9 lg:min-w-9";
  return (
    <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
        <p aria-live="polite">
          Menampilkan <span className="num font-medium text-heading">{from}</span>–<span className="num font-medium text-heading">{to}</span> dari{" "}
          <span className="num font-medium text-heading">{total}</span> {noun}
        </p>
        <label className="flex items-center gap-2">
          <span>Baris</span>
          <select
            value={size}
            onChange={(e) => onSize(Number(e.target.value))}
            className="select-chevron min-h-11 rounded-[8px] border border-line-strong bg-panel pl-3 pr-9 text-sm text-heading focus:border-ink focus:outline-none focus:ring-2 focus:ring-accent/25 lg:min-h-9"
          >
            {sizes.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      <nav aria-label="Halaman" className="flex items-center gap-1 self-end sm:self-auto">
        <button type="button" onClick={() => onPage(page - 1)} disabled={page <= 1} className={cx(pgBtn, "gap-1 text-heading hover:bg-cream")}>
          <ChevronLeft className="size-4" aria-hidden="true" />
          <span className="hidden sm:inline">Sebelumnya</span>
          <span className="sr-only sm:hidden">Halaman sebelumnya</span>
        </button>
        {nums.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onPage(n)}
            aria-current={n === page ? "page" : undefined}
            className={cx(pgBtn, n === page ? "bg-ink font-semibold text-white" : "text-heading hover:bg-cream")}
          >
            {n}
          </button>
        ))}
        <button type="button" onClick={() => onPage(page + 1)} disabled={page >= pages} className={cx(pgBtn, "gap-1 text-heading hover:bg-cream")}>
          <span className="hidden sm:inline">Berikutnya</span>
          <span className="sr-only sm:hidden">Halaman berikutnya</span>
          <ChevronRight className="size-4" aria-hidden="true" />
        </button>
      </nav>
    </div>
  );
}

/** Pilihan (select) bergaya Stitch dengan ikon panah */
export function StSelect({
  label,
  value,
  onChange,
  children,
  className,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  children: ReactNode;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <label className={cx("relative block", className)}>
      <span className="sr-only">{label}</span>
      <select value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} className={cx(stField, "appearance-none pl-3 pr-9 disabled:cursor-not-allowed disabled:bg-cream disabled:text-muted")}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
    </label>
  );
}
