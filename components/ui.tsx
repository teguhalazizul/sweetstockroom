"use client";

import { forwardRef, useEffect, useId, useRef, type ReactNode } from "react";
import { create } from "zustand";
import { X, RotateCw } from "lucide-react";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
export { cx };

/* ---------- Button ---------- */
type BtnVariant = "primary" | "accent" | "secondary" | "ghost" | "danger";
const btnBase =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-ui)] px-4 text-sm font-medium transition-colors disabled:opacity-50 select-none";
const btnVariants: Record<BtnVariant, string> = {
  primary: "bg-ink font-semibold text-white hover:bg-ink-soft active:bg-black",
  accent: "bg-accent text-white hover:bg-accent-dark active:bg-accent-dark",
  secondary: "border border-line-strong bg-panel text-ink hover:bg-cream active:bg-line",
  ghost: "text-ink hover:bg-line/60 active:bg-line",
  danger: "border border-bad text-bad bg-panel hover:bg-bad-bg active:bg-bad-bg",
};

export const Button = forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; loading?: boolean }
>(function Button({ variant = "secondary", loading, className, children, disabled, type = "button", ...rest }, ref) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(btnBase, btnVariants[variant], className)}
      {...rest}
    >
      {loading ? <Spinner /> : null}
      {children}
    </button>
  );
});

export function IconButton({
  label,
  children,
  className,
  ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx(
        "inline-flex size-11 items-center justify-center rounded-[var(--radius-ui)] text-ink hover:bg-line/60 active:bg-line disabled:opacity-40",
        className,
      )}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cx("inline-block size-4 animate-spin rounded-full border-2 border-current border-r-transparent", className)}
    />
  );
}

/* ---------- Form ---------- */
const inputCls =
  "min-h-11 w-full rounded-[var(--radius-ui)] border border-line-strong bg-panel px-3 text-sm text-heading placeholder:text-muted focus:border-ink focus:outline-none focus:ring-2 focus:ring-accent/25 disabled:bg-cream aria-[invalid=true]:border-bad";

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...rest },
  ref,
) {
  return <input ref={ref} className={cx(inputCls, className)} {...rest} />;
});

export function Textarea({ className, ...rest }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cx(inputCls, "min-h-20 py-2", className)} {...rest} />;
}

export function Select({ className, children, ...rest }: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cx(inputCls, "select-chevron pr-10", className)} {...rest}>
      {children}
    </select>
  );
}

export function Field({
  label,
  hint,
  error,
  children,
  className,
  htmlFor,
}: {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
  className?: string;
  htmlFor?: string;
}) {
  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-sm font-medium text-ink">
        {label}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-xs text-bad">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

/** Input angka rupiah dengan pemisah ribuan */
export function MoneyInput({
  value,
  onChange,
  id,
  className,
  ...rest
}: { value: number; onChange: (n: number) => void; id?: string; ref?: React.Ref<HTMLInputElement> } & Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange"
>) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted">Rp</span>
      <Input
        id={id}
        inputMode="numeric"
        {...rest}
        className={cx("num pl-9 text-right", className)}
        value={value ? new Intl.NumberFormat("id-ID").format(value) : ""}
        onChange={(e) => onChange(Number(e.target.value.replace(/[^\d]/g, "") || 0))}
      />
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  description,
  id,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: string;
  id?: string;
}) {
  const autoId = useId();
  const fid = id ?? autoId;
  return (
    <div className="flex min-h-11 items-start justify-between gap-4">
      <div>
        <label htmlFor={fid} className="text-sm font-medium">
          {label}
        </label>
        {description ? <p className="text-xs text-muted">{description}</p> : null}
      </div>
      <Switch id={fid} checked={checked} onChange={onChange} className="mt-0.5" />
    </div>
  );
}

/**
 * Saklar gaya Stitch: track 44×24 bulat penuh, knob 20 px dengan jarak 2 px di semua sisi.
 * Knob diposisikan dengan left/top eksplisit supaya tidak bergeser keluar track.
 * Area sentuh 44 px datang dari pseudo-element ::before (track-nya tetap ramping).
 */
export function Switch({
  checked,
  onChange,
  id,
  label,
  disabled,
  className,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  id?: string;
  /** Wajib bila tidak ada <label htmlFor> yang menamai saklar */
  label?: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx(
        "relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors duration-150",
        "before:absolute before:inset-x-0 before:-inset-y-2.5 before:content-['']",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose focus-visible:ring-offset-2",
        "disabled:cursor-not-allowed disabled:opacity-50",
        checked ? "bg-rose" : "bg-outline",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cx(
          "pointer-events-none absolute left-0.5 top-0.5 size-5 rounded-full bg-white shadow-[0_1px_2px_rgb(0_0_0/0.25)] transition-transform duration-150",
          checked ? "translate-x-5" : "translate-x-0",
        )}
      />
    </button>
  );
}

/** Pilihan tersegmentasi (tab kecil) */
export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1 rounded-[var(--radius-ui)] bg-[#f3f4f6] p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            "min-h-11 rounded-[8px] px-3 text-sm transition-colors duration-[120ms] lg:min-h-9",
            value === o.value
              ? "bg-panel font-semibold text-heading shadow-[0_1px_2px_rgb(0_0_0/0.08),0_0_0_1px_var(--color-line)]"
              : "text-muted hover:text-heading",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* ---------- Tag ---------- */
type TagTone = "neutral" | "ok" | "bad" | "warn" | "ink" | "accent";
const tagTones: Record<TagTone, string> = {
  neutral: "bg-[#f3f4f6] text-[#374151]",
  ok: "bg-ok-bg text-ok",
  bad: "bg-bad-bg text-bad",
  warn: "bg-warn-bg text-warn",
  ink: "bg-ink text-white",
  accent: "bg-accent text-white",
};
export function Tag({ tone = "neutral", children, className }: { tone?: TagTone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-[var(--radius-tag)] px-2 py-0.5 text-xs font-medium",
        tagTones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Status transaksi penjualan. Semua transaksi wajib lunas, jadi hanya Selesai atau Batal. */
export function PayStatusTag({ trxStatus }: { status?: string; trxStatus?: string }) {
  return trxStatus === "batal" ? <Tag tone="bad">Batal</Tag> : <Tag tone="ok">Selesai</Tag>;
}

/* ---------- Dialog (native, Escape menutup) ---------- */
export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
  size = "md",
  side = false,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
  side?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const width = { sm: "sm:max-w-sm", md: "sm:max-w-lg", lg: "sm:max-w-3xl", xl: "sm:max-w-5xl" }[size];
  return (
    <dialog
      ref={ref}
      // React meneruskan close/cancel dari dialog anak ke induk; hanya tangani milik dialog ini
      onClose={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        onClose();
      }}
      aria-labelledby={titleId}
      className={cx(
        "m-0 max-h-dvh w-full max-w-none bg-panel p-0 text-ink shadow-[0_12px_40px_rgb(0_0_0/0.18)]",
        side
          ? "ml-auto h-dvh sm:max-w-xl"
          : cx("mt-auto rounded-t-[var(--radius-st-lg)] sm:m-auto sm:max-h-[90dvh] sm:rounded-[var(--radius-st-lg)]", width),
      )}
    >
      {open ? (
        <div className={cx("flex flex-col", side ? "h-dvh" : "max-h-[92dvh] sm:max-h-[90dvh]")}>
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
            <h2 id={titleId} className="text-base font-semibold text-heading">
              {title}
            </h2>
            <IconButton label="Tutup" onClick={onClose}>
              <X className="size-5" aria-hidden="true" />
            </IconButton>
          </div>
          <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
          {footer ? <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</div> : null}
        </div>
      ) : null}
    </dialog>
  );
}

/* ---------- States ---------- */
/** Motif identitas: sepasang kacamata garis tipis */
export function GlassesMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 48" fill="none" aria-hidden="true" className={cx("h-10 w-24 text-line-strong", className)}>
      <circle cx="30" cy="26" r="17" stroke="currentColor" strokeWidth="2.5" />
      <circle cx="90" cy="26" r="17" stroke="currentColor" strokeWidth="2.5" />
      <path d="M47 24c4-5 22-5 26 0" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M13 22 4 14M107 22l9-8" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-4 py-10 text-center">
      <GlassesMark />
      <p className="mt-1 font-medium">{title}</p>
      {children ? <div className="max-w-sm text-sm text-muted">{children}</div> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-[var(--radius-ui)] bg-bad-bg px-4 py-6 text-center">
      <p className="text-sm text-bad">{message}</p>
      {onRetry ? (
        <Button onClick={onRetry} variant="secondary">
          <RotateCw className="size-4" aria-hidden="true" />
          Coba Lagi
        </Button>
      ) : null}
    </div>
  );
}

export function LoadingRows({ rows = 5, label = "Memuat data" }: { rows?: number; label?: string }) {
  return (
    <div role="status" aria-label={label} className="flex flex-col gap-2 py-2">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-11 animate-pulse rounded-[8px] bg-[#f3f4f6]" />
      ))}
      <span className="sr-only">{label}</span>
    </div>
  );
}

/** Pembungkus status data: loading / error / empty / isi */
export function DataState({
  loading,
  error,
  empty,
  onRetry,
  emptyTitle,
  emptyText,
  emptyAction,
  children,
  rows,
}: {
  loading: boolean;
  error: string | null;
  empty: boolean;
  onRetry?: () => void;
  emptyTitle: string;
  emptyText?: ReactNode;
  emptyAction?: ReactNode;
  children: ReactNode;
  rows?: number;
}) {
  if (loading) return <LoadingRows rows={rows} />;
  if (error) return <ErrorState message={error} onRetry={onRetry} />;
  if (empty) return <EmptyState title={emptyTitle} action={emptyAction}>{emptyText}</EmptyState>;
  return <>{children}</>;
}

/* ---------- Toast ---------- */
type ToastItem = { id: number; text: string; tone: "ok" | "bad" };
const useToastStore = create<{ items: ToastItem[]; push: (t: Omit<ToastItem, "id">) => void; drop: (id: number) => void }>(
  (set) => ({
    items: [],
    push: (t) => {
      const id = Date.now() + Math.random();
      set((s) => ({ items: [...s.items, { ...t, id }] }));
      setTimeout(() => set((s) => ({ items: s.items.filter((i) => i.id !== id) })), 4000);
    },
    drop: (id) => set((s) => ({ items: s.items.filter((i) => i.id !== id) })),
  }),
);

export const toast = {
  ok: (text: string) => useToastStore.getState().push({ text, tone: "ok" }),
  bad: (text: string) => useToastStore.getState().push({ text, tone: "bad" }),
};

/** lift: naikkan toast di layar yang punya bar bawah (kasir tablet/HP) */
export function Toaster({ lift = false }: { lift?: boolean }) {
  const { items, drop } = useToastStore();
  return (
    <div aria-live="polite" className={cx("no-print pointer-events-none fixed inset-x-0 z-[60] flex flex-col items-center gap-2 px-4", lift ? "bottom-24 lg:bottom-4" : "bottom-4")}>
      {items.map((t) => (
        <div
          key={t.id}
          className={cx(
            "pointer-events-auto flex max-w-md items-center gap-3 rounded-[var(--radius-ui)] px-4 py-3 text-sm text-white shadow-[0_8px_24px_rgb(0_0_0/0.2)]",
            t.tone === "ok" ? "bg-ink" : "bg-bad",
          )}
        >
          <span>{t.text}</span>
          <button type="button" onClick={() => drop(t.id)} aria-label="Tutup Notifikasi" className="rounded p-1 hover:bg-white/15">
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}

/* ---------- Tabel ---------- */
export function Table({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx("min-w-0 overflow-x-auto rounded-[var(--radius-st-md)] border border-line bg-panel", className)}>
      <table className="w-full min-w-[640px] border-collapse text-sm">{children}</table>
    </div>
  );
}
/* Tabel gaya Stitch: kepala abu muda #f3f4f6, teks kepala #4b5563, garis tipis antarbaris */
export const th = "whitespace-nowrap border-b border-line bg-[#f3f4f6] px-4 py-3 text-left text-xs font-medium text-[#4b5563]";
export const thR = cx(th, "text-right");
export const td = "border-b border-line px-4 py-3 align-middle";
export const tdR = cx(td, "num whitespace-nowrap text-right");

export function Card({ children, className, title, action }: { children: ReactNode; className?: string; title?: string; action?: ReactNode }) {
  return (
    <section className={cx("min-w-0 rounded-[var(--radius-st-md)] border border-line bg-panel", className)}>
      {title ? (
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 pt-5">
          <h2 className="text-base font-semibold text-heading">{title}</h2>
          {action}
        </div>
      ) : null}
      <div className={title ? "px-5 pb-5 pt-4" : "p-5"}>{children}</div>
    </section>
  );
}
