"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Banknote, QrCode, Landmark, CreditCard, X, CheckCircle2, Printer, MessageCircle, Link2 } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { rp } from "@/lib/format";
import { usePos, computeTotals, needsAdminPin } from "@/lib/pos-store";
import { usePosData } from "@/lib/pos-data";
import { printReceipt, receiptUrl, waShareUrl } from "@/lib/print";
import type { PaymentMethod } from "@/lib/types";
import { Button, Dialog, Field, Input, MoneyInput, cx, toast } from "@/components/ui";

export type PayLine = { method_id: string; nama: string; tipe: PaymentMethod["tipe"]; jumlah: number; diterima: number | null; referensi: string };

const ICON = { tunai: Banknote, qris: QrCode, transfer: Landmark, edc: CreditCard } as const;

export function MethodTiles({ methods, value, onChange }: { methods: PaymentMethod[]; value: string; onChange: (id: string) => void }) {
  return (
    <div role="radiogroup" aria-label="Metode pembayaran" className="grid grid-cols-2 gap-2">
      {methods.map((m) => {
        const Icon = ICON[m.tipe];
        return (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={value === m.id}
            onClick={() => onChange(m.id)}
            className={cx(
              "flex min-h-14 items-center gap-2 rounded-[var(--radius-ui)] border px-3 text-left text-sm font-medium",
              value === m.id ? "border-ink bg-ink text-white" : "border-line-strong bg-panel hover:bg-cream",
            )}
          >
            <Icon className="size-5 shrink-0" aria-hidden="true" />
            {m.nama}
          </button>
        );
      })}
    </div>
  );
}

export type Draft = { methodId: string; amount: number; ref: string };

/** Gabungkan nominal yang sedang diketik ke rincian, supaya kasir tidak wajib menekan "Tambah" dulu */
export function mergeDraft(lines: PayLine[], draft: Draft, methods: PaymentMethod[], tagihan: number): PayLine[] {
  const m = methods.find((x) => x.id === draft.methodId);
  const paid = lines.reduce((s, l) => s + l.jumlah, 0);
  const sisa = Math.max(tagihan - paid, 0);
  if (!m || draft.amount <= 0 || sisa <= 0) return lines;
  const jumlah = Math.min(draft.amount, sisa);
  return [...lines, { method_id: m.id, nama: m.nama, tipe: m.tipe, jumlah, diterima: m.tipe === "tunai" ? draft.amount : null, referensi: draft.ref.trim() }];
}

/** Form satu pembayaran + daftar split payment. Dipakai di kasir dan pelunasan. */
export function PaymentForm({
  methods,
  tagihan,
  lines,
  setLines,
  draft,
  setDraft,
}: {
  methods: PaymentMethod[];
  tagihan: number;
  lines: PayLine[];
  setLines: (l: PayLine[]) => void;
  draft: Draft;
  setDraft: (d: Draft) => void;
}) {
  const { methodId, amount, ref } = draft;
  const setAmount = (a: number) => setDraft({ ...draft, amount: a });
  const setRef = (r: string) => setDraft({ ...draft, ref: r });
  const setMethodId = (id: string) => setDraft({ ...draft, methodId: id });
  const method = methods.find((m) => m.id === methodId);
  const paid = lines.reduce((s, l) => s + l.jumlah, 0);
  const sisa = Math.max(tagihan - paid, 0);

  function add() {
    const merged = mergeDraft(lines, draft, methods, tagihan);
    if (merged === lines) return;
    setLines(merged);
    setDraft({ ...draft, amount: 0, ref: "" });
  }

  const kembalianPreview = method?.tipe === "tunai" && amount > sisa ? amount - sisa : 0;

  return (
    <div className="grid gap-4 md:grid-cols-[1fr_1fr]">
      <div className="flex flex-col gap-3">
        <MethodTiles methods={methods} value={methodId} onChange={(id) => setMethodId(id)} />
        {method?.info ? <p className="rounded-[var(--radius-ui)] bg-cream px-3 py-2 text-sm">{method.info}</p> : null}
        {method?.gambar_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={method.gambar_url} alt={`Kode ${method.nama} toko`} width={200} height={200} className="mx-auto size-48 rounded-[var(--radius-ui)] border border-line object-contain" />
        ) : null}
      </div>
      <div className="flex flex-col gap-3">
        <Field label={method?.tipe === "tunai" ? "Uang diterima" : "Nominal"} htmlFor="pay-amount">
          <MoneyInput
            id="pay-amount"
            value={amount}
            onChange={setAmount}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                add();
              }
            }}
            className="text-lg"
          />
        </Field>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setAmount(sisa)} disabled={!sisa} className="min-h-10">
            Uang Pas
          </Button>
          {method?.tipe === "tunai"
            ? [50000, 100000, 200000, 500000].map((v) => (
                <Button key={v} onClick={() => setAmount(v)} className="num min-h-10">
                  {v / 1000}rb
                </Button>
              ))
            : null}
        </div>
        {method && method.tipe !== "tunai" ? (
          <Field label="No. referensi (opsional)" htmlFor="pay-ref">
            <Input id="pay-ref" value={ref} onChange={(e) => setRef(e.target.value)} placeholder="4 digit terakhir / ID transaksi" />
          </Field>
        ) : null}
        {kembalianPreview ? <p className="text-sm text-ok">Kembalian {rp(kembalianPreview)}</p> : null}
        <Button onClick={add} disabled={!amount || !sisa}>
          Tambah metode lain (split)
        </Button>
      </div>

      <div className="md:col-span-2">
        <h3 className="mb-2 text-sm font-semibold">Rincian pembayaran</h3>
        {lines.length === 0 ? (
          <p className="text-sm text-muted">
            Nominal yang diketik langsung dipakai saat disimpan. Untuk split payment, tekan &quot;Tambah metode lain&quot; lalu pilih metode berikutnya.
          </p>
        ) : (
          <ul className="divide-y divide-line rounded-[var(--radius-ui)] border border-line">
            {lines.map((l, i) => (
              <li key={i} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                <span>
                  {l.nama}
                  {l.referensi ? <span className="text-muted"> · Ref {l.referensi}</span> : null}
                  {l.diterima && l.diterima > l.jumlah ? <span className="text-muted"> · diterima {rp(l.diterima)}</span> : null}
                </span>
                <span className="flex items-center gap-1">
                  <span className="num font-medium">{rp(l.jumlah)}</span>
                  <button
                    type="button"
                    aria-label={`Hapus pembayaran ${l.nama}`}
                    onClick={() => setLines(lines.filter((_, j) => j !== i))}
                    className="inline-flex size-9 items-center justify-center rounded hover:bg-line/60"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export function payPayload(lines: PayLine[]) {
  return lines.map((l) => ({ method_id: l.method_id, jumlah: l.jumlah, diterima: l.diterima, referensi: l.referensi || null }));
}

type Result = { id: string; no_nota: string; struk_token: string; total: number; dibayar: number; sisa: number; kembalian: number };

export function PaymentDialog({ open, onClose, isKasir }: { open: boolean; onClose: () => void; isKasir: boolean }) {
  const pos = usePos();
  const { methods, settings, refreshCatalog } = usePosData();
  const totals = useMemo(() => computeTotals(pos.lines, pos.trxDiscount, pos.voucher), [pos.lines, pos.trxDiscount, pos.voucher]);
  const [lines, setLines] = useState<PayLine[]>([]);
  const [draft, setDraft] = useState<Draft>({ methodId: "", amount: 0, ref: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pinOpen, setPinOpen] = useState(false);
  const [pin, setPin] = useState("");
  const [result, setResult] = useState<(Result & { wa: string | null }) | null>(null);
  const submitting = useRef(false);

  useEffect(() => {
    if (open) {
      setLines([]);
      setDraft({ methodId: methods[0]?.id ?? "", amount: 0, ref: "" });
      setError(null);
      setPin("");
    }
  }, [open, methods]);

  const allLines = mergeDraft(lines, draft, methods, totals.total);
  const paid = allLines.reduce((s, l) => s + l.jumlah, 0);
  const sisa = totals.total - paid;
  const kembalian = allLines.reduce((s, l) => s + (l.diterima ? l.diterima - l.jumlah : 0), 0);
  const needPin = isKasir && needsAdminPin(totals, settings?.batas_diskon ?? 0);

  async function submit(adminPin?: string) {
    if (submitting.current) return; // cegah klik ganda (AC-06)
    setError(null);
    if (sisa > 0 && !pos.customer) {
      setError("Pembayaran sebagian (DP) wajib memilih pelanggan. Tutup jendela ini lalu pilih pelanggan.");
      return;
    }
    if (paid === 0 && totals.total > 0 && !window.confirm("Belum ada pembayaran. Simpan seluruh tagihan sebagai piutang?")) return;
    if (needPin && !adminPin) {
      setPinOpen(true);
      return;
    }
    submitting.current = true;
    setBusy(true);
    const id = pos.ensurePendingId();
    const { data, error } = await supabaseBrowser().rpc("create_transaction", {
      p: {
        id,
        customer_id: pos.customer?.id ?? null,
        items: pos.lines.map((l) => ({ variant_id: l.variant_id, qty: l.qty, diskon_manual: l.manualDisc, catatan: l.catatan || null })),
        diskon_transaksi: totals.trxDisc,
        voucher_id: pos.voucher?.id ?? null,
        payments: payPayload(allLines),
        admin_pin: adminPin ?? null,
        catatan: pos.catatan || null,
        order: pos.order
          ? { prescription_id: pos.order.prescription_id, estimasi_ambil: pos.order.estimasi_ambil || null, catatan_lab: pos.order.catatan_lab || null }
          : null,
      },
    });
    setBusy(false);
    submitting.current = false;
    if (error) {
      setError(errMsg(error));
      if (error.code === "P0002") void refreshCatalog();
      if (error.code === "P0003") setPin("");
      return;
    }
    const r = data as Result;
    const wa = pos.customer?.whatsapp ?? null;
    setResult({ ...r, kembalian: r.kembalian || kembalian, wa });
    pos.clear();
    void refreshCatalog();
    printReceipt(r.struk_token);
  }

  if (result)
    return (
      <Dialog
        open
        onClose={() => {
          setResult(null);
          onClose();
        }}
        title="Transaksi berhasil"
        size="md"
        footer={
          <Button
            variant="primary"
            className="w-full sm:w-auto"
            autoFocus
            onClick={() => {
              setResult(null);
              onClose();
            }}
          >
            Transaksi baru
          </Button>
        }
      >
        <div className="flex flex-col items-center gap-1 py-2 text-center">
          <CheckCircle2 className="size-10 text-ok" aria-hidden="true" />
          <p className="num text-sm text-muted">{result.no_nota}</p>
          <p className="num text-2xl font-bold">{rp(result.total)}</p>
          {result.sisa > 0 ? (
            <p className="rounded-[var(--radius-ui)] bg-warn-bg px-3 py-1.5 text-sm font-medium text-warn">
              Sisa tagihan {rp(result.sisa)} (Belum Lunas)
            </p>
          ) : result.kembalian > 0 ? (
            <p className="text-lg font-semibold text-ok">Kembalian {rp(result.kembalian)}</p>
          ) : (
            <p className="text-sm text-ok">Lunas</p>
          )}
        </div>
        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          <Button onClick={() => printReceipt(result.struk_token)}>
            <Printer className="size-4" aria-hidden="true" />
            Cetak ulang
          </Button>
          <a
            href={waShareUrl(result.struk_token, result.no_nota, result.wa)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-ui)] border border-line-strong bg-panel px-4 text-sm font-medium hover:bg-cream"
          >
            <MessageCircle className="size-4" aria-hidden="true" />
            Kirim WhatsApp
          </a>
          <Button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(receiptUrl(result.struk_token));
                toast.ok("Link struk disalin");
              } catch {
                toast.bad("Tidak bisa menyalin. Buka struk lalu salin dari alamat browser.");
              }
            }}
          >
            <Link2 className="size-4" aria-hidden="true" />
            Salin link struk
          </Button>
        </div>
      </Dialog>
    );

  return (
    <>
      <Dialog
        open={open && !pinOpen}
        onClose={onClose}
        title="Pembayaran"
        size="lg"
        footer={
          <>
            <Button onClick={onClose}>Kembali</Button>
            <Button variant="accent" onClick={() => submit(pin || undefined)} loading={busy} className="min-w-48">
              {sisa > 0 && paid > 0 ? "Simpan DP & Cetak Struk" : "Simpan & Cetak Struk"}
            </Button>
          </>
        }
      >
        <div className="mb-4 grid grid-cols-3 gap-2 rounded-[var(--radius-ui)] bg-cream p-3 text-center">
          <div>
            <p className="text-xs text-muted">Total tagihan</p>
            <p className="num text-lg font-bold">{rp(totals.total)}</p>
          </div>
          <div>
            <p className="text-xs text-muted">Dibayar</p>
            <p className="num text-lg font-semibold">{rp(paid)}</p>
          </div>
          <div>
            <p className="text-xs text-muted">{kembalian > 0 && sisa <= 0 ? "Kembalian" : "Sisa"}</p>
            <p className={cx("num text-lg font-semibold", sisa > 0 ? "text-warn" : "text-ok")}>{rp(kembalian > 0 && sisa <= 0 ? kembalian : Math.max(sisa, 0))}</p>
          </div>
        </div>
        {pos.customer ? <p className="mb-3 text-sm">Pelanggan: {pos.customer.nama}</p> : null}
        <PaymentForm methods={methods} tagihan={totals.total} lines={lines} setLines={setLines} draft={draft} setDraft={setDraft} />
        {sisa > 0 && paid > 0 ? (
          <p className="mt-3 rounded-[var(--radius-ui)] bg-warn-bg px-3 py-2 text-sm text-warn">
            Pembayaran sebagian (DP). Sisa {rp(sisa)} dicatat sebagai piutang, status Belum Lunas.
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="mt-3 rounded-[var(--radius-ui)] bg-bad-bg px-3 py-2 text-sm text-bad">
            {error}
          </p>
        ) : null}
      </Dialog>
      <PinDialog
        open={pinOpen}
        onClose={() => setPinOpen(false)}
        onApproved={(p) => {
          setPin(p);
          setPinOpen(false);
          void submit(p);
        }}
        batas={settings?.batas_diskon ?? 0}
      />
    </>
  );
}

export function PinDialog({
  open,
  onClose,
  onApproved,
  batas,
}: {
  open: boolean;
  onClose: () => void;
  onApproved: (pin: string) => void;
  batas: number;
}) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setPin("");
      setError(null);
    }
  }, [open]);

  async function verify() {
    setBusy(true);
    setError(null);
    const { data, error } = await supabaseBrowser().rpc("verify_admin_pin", { p_pin: pin });
    setBusy(false);
    if (error) return setError(errMsg(error));
    if (!data) {
      setPin("");
      return setError("PIN salah.");
    }
    onApproved(pin);
  }

  const press = (d: string) => setPin((p) => (p.length < 6 ? p + d : p));

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Perlu persetujuan Admin"
      size="sm"
      footer={
        <Button variant="primary" onClick={verify} loading={busy} disabled={pin.length !== 6}>
          Setujui
        </Button>
      }
    >
      <p className="mb-3 text-sm">Diskon melebihi batas kasir ({batas}%). Minta Owner atau Admin memasukkan PIN.</p>
      <label htmlFor="pin-input" className="sr-only">
        PIN Admin 6 digit
      </label>
      <input
        id="pin-input"
        type="password"
        inputMode="numeric"
        autoComplete="off"
        maxLength={6}
        value={pin}
        onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
        onKeyDown={(e) => {
          if (e.key === "Enter" && pin.length === 6) void verify();
        }}
        className="num mb-3 min-h-12 w-full rounded-[var(--radius-ui)] border border-line-strong text-center text-2xl tracking-[0.5em]"
        autoFocus
      />
      <div className="grid grid-cols-3 gap-2">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <Button key={d} onClick={() => press(d)} className="min-h-12 text-lg">
            {d}
          </Button>
        ))}
        <Button onClick={() => setPin("")} className="min-h-12 text-sm">
          Hapus
        </Button>
        <Button onClick={() => press("0")} className="min-h-12 text-lg">
          0
        </Button>
        <Button onClick={() => setPin((p) => p.slice(0, -1))} className="min-h-12 text-sm" aria-label="Hapus satu digit">
          Mundur
        </Button>
      </div>
      {error ? (
        <p role="alert" className="mt-3 text-sm text-bad">
          {error}
        </p>
      ) : null}
    </Dialog>
  );
}
