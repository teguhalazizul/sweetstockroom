"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { Banknote, QrCode, Landmark, CreditCard, X, CheckCircle2, Printer, MessageCircle, Link2, Delete, Split } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { rp } from "@/lib/format";
import { usePos, needsAdminPin, isPriceChanged } from "@/lib/pos-store";
import { useCartTotals } from "@/lib/pos-totals";
import { usePenjualAktif } from "./penjual";
import { usePosData } from "@/lib/pos-data";
import { printReceipt, receiptUrl, waShareUrl } from "@/lib/print";
import type { PaymentMethod } from "@/lib/types";
import { Button, Dialog, Field, IconButton, Input, MoneyInput, cx, toast } from "@/components/ui";

export type PayLine = { method_id: string; nama: string; tipe: PaymentMethod["tipe"]; jumlah: number; diterima: number | null; referensi: string };
/** Satu baris pembayaran yang sedang diisi kasir. Split payment = lebih dari satu baris. */
type Entry = { key: string; methodId: string; amount: number; ref: string };

const ICON = { tunai: Banknote, qris: QrCode, transfer: Landmark, edc: CreditCard } as const;

function MethodTiles({ methods, value, onChange }: { methods: PaymentMethod[]; value: string; onChange: (id: string) => void }) {
  return (
    <div role="radiogroup" aria-label="Metode pembayaran" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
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
              "flex min-h-14 flex-col items-center justify-center gap-1 rounded-[var(--radius-ui)] border px-2 text-center text-xs font-medium",
              value === m.id ? "border-ink bg-ink text-white" : "border-line-strong bg-panel hover:bg-cream",
            )}
          >
            <Icon className="size-5 shrink-0" aria-hidden="true" />
            <span className="line-clamp-2">{m.nama}</span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * Bagi nominal tiap baris ke tagihan. Non-tunai dihitung pas (tidak boleh lebih dari tagihan),
 * tunai menutup sisanya dan kelebihannya jadi kembalian. Sama dengan aturan create_transaction.
 */
function allocate(entries: Entry[], methods: PaymentMethod[], tagihan: number) {
  const byId = new Map(methods.map((m) => [m.id, m]));
  const used = entries.filter((e) => e.amount > 0 && byId.has(e.methodId));
  const nonTunai = used.filter((e) => byId.get(e.methodId)!.tipe !== "tunai").reduce((s, e) => s + e.amount, 0);
  if (nonTunai > tagihan) return { lines: [] as PayLine[], paid: nonTunai, sisa: 0, kembalian: 0, error: `Pembayaran non-tunai lebih ${rp(nonTunai - tagihan)} dari tagihan. Kurangi nominalnya.` };
  let rest = tagihan - nonTunai;
  let error: string | null = null;
  const lines: PayLine[] = [];
  for (const e of used) {
    const m = byId.get(e.methodId)!;
    if (m.tipe === "tunai") {
      const jumlah = Math.min(e.amount, rest);
      if (jumlah <= 0) {
        error = "Ada pembayaran tunai yang tidak diperlukan karena tagihan sudah tertutup. Hapus baris itu.";
        continue;
      }
      rest -= jumlah;
      lines.push({ method_id: m.id, nama: m.nama, tipe: m.tipe, jumlah, diterima: e.amount, referensi: "" });
    } else lines.push({ method_id: m.id, nama: m.nama, tipe: m.tipe, jumlah: e.amount, diterima: null, referensi: e.ref.trim() });
  }
  const paid = lines.reduce((s, l) => s + l.jumlah, 0);
  const kembalian = lines.reduce((s, l) => s + (l.diterima ? l.diterima - l.jumlah : 0), 0);
  return { lines, paid, sisa: tagihan - paid, kembalian, error };
}

/** Pilihan uang cepat: uang pas lalu pecahan bulat terdekat di atas tagihan */
function quickAmounts(need: number) {
  const out = new Set<number>();
  for (const step of [10_000, 50_000, 100_000]) {
    const v = Math.ceil(need / step) * step;
    if (v > need) out.add(v);
  }
  return [...out].sort((a, b) => a - b).slice(0, 3);
}

/** Keypad angka di layar untuk layar sentuh */
function Keypad({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const push = (d: string) => {
    const next = Number(String(value || "") + d);
    if (Number.isFinite(next) && next <= 999_999_999_999) onChange(next);
  };
  const keys = ["7", "8", "9", "4", "5", "6", "1", "2", "3", "0", "00", "000"];
  return (
    <div className="grid grid-cols-4 gap-1.5" aria-label="Keypad nominal">
      <div className="col-span-3 grid grid-cols-3 gap-1.5">
        {keys.map((k) => (
          <Button key={k} onClick={() => push(k)} className="num min-h-11 text-base" aria-label={`Ketik ${k}`}>
            {k}
          </Button>
        ))}
      </div>
      <div className="grid grid-rows-2 gap-1.5">
        <Button onClick={() => onChange(Math.floor(value / 10))} className="h-full" aria-label="Hapus satu digit">
          <Delete className="size-5" aria-hidden="true" />
        </Button>
        <Button onClick={() => onChange(0)} className="h-full text-base font-semibold" aria-label="Kosongkan nominal">
          C
        </Button>
      </div>
    </div>
  );
}

type Result = { id: string; no_nota: string; struk_token: string; total: number; dibayar: number; sisa: number; kembalian: number };

export function PaymentDialog({ open, onClose, isKasir }: { open: boolean; onClose: () => void; isKasir: boolean }) {
  const pos = usePos();
  const { methods, settings, refreshCatalog } = usePosData();
  const { totals, chosen } = useCartTotals();
  const { penjual } = usePenjualAktif();
  const [entries, setEntries] = useState<Entry[]>([]);
  const [active, setActive] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pinOpen, setPinOpen] = useState(false);
  const [pin, setPin] = useState("");
  const [result, setResult] = useState<(Result & { wa: string | null }) | null>(null);
  const submitting = useRef(false);
  const amountRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setEntries([{ key: crypto.randomUUID(), methodId: methods[0]?.id ?? "", amount: 0, ref: "" }]);
      setActive(0);
      setError(null);
      setPin("");
    }
    // Hanya saat jendela dibuka: daftar metode yang dimuat ulang tidak boleh menghapus isian kasir
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const tagihan = totals.total;
  const alloc = allocate(entries, methods, tagihan);
  const { paid, kembalian } = alloc;
  const sisa = Math.max(alloc.sisa, 0);
  const cur = entries[active];
  const curMethod = methods.find((m) => m.id === cur?.methodId);
  /** Nominal yang masih dibutuhkan baris aktif = tagihan dikurangi baris lain */
  const needActive = Math.max(tagihan - entries.reduce((s, e, i) => (i === active ? s : s + e.amount), 0), 0);
  const needPin = isKasir && needsAdminPin(totals, settings?.batas_diskon ?? 0);
  const submitRef = useRef<() => void>(() => {});
  submitRef.current = () => void submit(pin || undefined);

  function patch(i: number, p: Partial<Entry>) {
    setEntries((list) => list.map((e, j) => (j === i ? { ...e, ...p } : e)));
    setError(null);
  }
  function setAmount(n: number) {
    patch(active, { amount: n });
  }
  function split() {
    const usedIds = new Set(entries.map((e) => e.methodId));
    const next = methods.find((m) => !usedIds.has(m.id) && m.tipe !== "tunai") ?? methods.find((m) => !usedIds.has(m.id)) ?? methods[0];
    setEntries((list) => [...list, { key: crypto.randomUUID(), methodId: next?.id ?? "", amount: sisa, ref: "" }]);
    setActive(entries.length);
    setError(null);
    setTimeout(() => amountRef.current?.focus(), 0);
  }
  function removeEntry(i: number) {
    setEntries((list) => list.filter((_, j) => j !== i));
    setActive((a) => (a >= i && a > 0 ? a - 1 : a));
  }

  // F2 uang pas, F12 simpan
  useEffect(() => {
    if (!open || pinOpen || result) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "F2") {
        e.preventDefault();
        setEntries((list) => list.map((x, j) => (j === active ? { ...x, amount: needActive } : x)));
      } else if (e.key === "F12") {
        e.preventDefault();
        submitRef.current();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, pinOpen, result, active, needActive]);

  async function submit(adminPin?: string) {
    if (submitting.current) return; // cegah klik ganda (AC-06)
    setError(null);
    if (alloc.error) return setError(alloc.error);
    if (alloc.sisa > 0) return setError(`Pembayaran belum lunas. Kurang ${rp(alloc.sisa)}.`);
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
        nama_pelanggan: pos.customer ? null : pos.customerName || null,
        items: pos.lines.map((l) =>
          l.manual
            ? { variant_id: null, nama: l.nama, sku: l.sku || null, harga_jual: l.harga, harga_beli: l.hargaBeli ?? 0, qty: l.qty, diskon_manual: l.manualDisc, catatan: l.catatan || null }
            : {
                variant_id: l.variant_id,
                qty: l.qty,
                diskon_manual: l.manualDisc,
                catatan: l.catatan || null,
                ...(isPriceChanged(l) ? { harga_jual: l.harga } : {}),
              },
        ),
        diskon_transaksi: totals.trxDisc,
        voucher_id: pos.voucher?.id ?? null,
        poin_tukar: pos.customer && pos.poin ? pos.poin.jumlah : 0,
        pajak_ids: chosen.map((x) => x.id),
        bulatkan: totals.pembulatan !== 0,
        payments: alloc.lines.map((l) => ({ method_id: l.method_id, jumlah: l.jumlah, diterima: l.diterima, referensi: l.referensi || null })),
        admin_pin: adminPin ?? null,
        catatan: pos.catatan || null,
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
          {result.kembalian > 0 ? (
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

  const lunas = sisa <= 0 && !alloc.error;
  return (
    <>
      <Dialog
        open={open && !pinOpen}
        onClose={onClose}
        title="Pembayaran"
        size="xl"
        footer={
          <>
            <Button onClick={onClose}>Kembali</Button>
            <Button variant="accent" onClick={() => submit(pin || undefined)} loading={busy} disabled={!lunas} className="min-w-52" title="F12">
              {lunas ? "Simpan & Cetak Struk" : alloc.error ? "Periksa pembayaran" : `Kurang ${rp(sisa)}`} <kbd className="text-xs font-normal opacity-75">F12</kbd>
            </Button>
          </>
        }
      >
        <div className="grid gap-5 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          {/* Kiri: ringkasan tagihan dan daftar pembayaran */}
          <div className="flex flex-col gap-3">
            <div className="rounded-[var(--radius-ui)] bg-ink p-4 text-white">
              <p className="text-xs opacity-75">Total tagihan</p>
              <p className="num text-3xl font-bold">{rp(tagihan)}</p>
              <p className="mt-1 text-xs opacity-75">
                {totals.items} item
                {pos.customer || pos.customerName ? ` · ${pos.customer?.nama ?? pos.customerName}` : ""}
                {penjual ? ` · Penjual ${penjual.nama}` : ""}
              </p>
            </div>
            <dl className="grid grid-cols-[1fr_auto] gap-y-0.5 px-1 text-sm">
              <dt className="text-muted">Subtotal</dt>
              <dd className="num text-right">{rp(totals.gross)}</dd>
              {totals.itemDisc + totals.trxDisc + totals.voucherDisc + totals.poinDisc ? (
                <>
                  <dt className="text-muted">Total diskon</dt>
                  <dd className="num text-right text-accent">-{rp(totals.itemDisc + totals.trxDisc + totals.voucherDisc + totals.poinDisc)}</dd>
                </>
              ) : null}
              {totals.pajakRows.map((x) => (
                <Fragment key={x.id}>
                  <dt className="text-muted">
                    {x.nama} {x.persen}%
                  </dt>
                  <dd className="num text-right">{rp(x.nominal)}</dd>
                </Fragment>
              ))}
              {totals.pembulatan ? (
                <>
                  <dt className="text-muted">Pembulatan</dt>
                  <dd className="num text-right">{`${totals.pembulatan > 0 ? "+" : "-"}${rp(Math.abs(totals.pembulatan))}`}</dd>
                </>
              ) : null}
            </dl>

            <div>
              <h3 className="mb-2 text-sm font-semibold">Pembayaran</h3>
              <ul className="flex flex-col gap-1.5">
                {entries.map((e, i) => {
                  const m = methods.find((x) => x.id === e.methodId);
                  const Icon = m ? ICON[m.tipe] : Banknote;
                  return (
                    <li key={e.key} className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setActive(i);
                          amountRef.current?.focus();
                        }}
                        aria-pressed={i === active}
                        className={cx(
                          "flex min-h-12 flex-1 items-center gap-2 rounded-[var(--radius-ui)] border px-3 text-left text-sm",
                          i === active ? "border-ink bg-cream shadow-[inset_0_0_0_1px_var(--color-ink)]" : "border-line-strong hover:bg-cream",
                        )}
                      >
                        <Icon className="size-4 shrink-0" aria-hidden="true" />
                        <span className="min-w-0 flex-1 truncate font-medium">{m?.nama ?? "Pilih metode"}</span>
                        <span className={cx("num font-semibold", !e.amount && "text-muted")}>{rp(e.amount)}</span>
                      </button>
                      {entries.length > 1 ? (
                        <IconButton label={`Hapus pembayaran ${m?.nama ?? ""}`} onClick={() => removeEntry(i)}>
                          <X className="size-4" aria-hidden="true" />
                        </IconButton>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
              <Button onClick={split} disabled={!cur?.amount || sisa <= 0 || entries.length >= 5} className="mt-2 w-full text-sm">
                <Split className="size-4" aria-hidden="true" />
                Bagi ke metode lain (split)
              </Button>
            </div>

            <div className={cx("rounded-[var(--radius-ui)] px-4 py-3", alloc.error || sisa > 0 ? "bg-warn/10" : "bg-ok/10")}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm">{alloc.error ? "Periksa pembayaran" : sisa > 0 ? "Kurang" : kembalian > 0 ? "Kembalian" : "Lunas"}</span>
                <span className={cx("num text-2xl font-bold", sisa > 0 || alloc.error ? "text-warn" : "text-ok")}>{rp(sisa > 0 ? sisa : kembalian)}</span>
              </div>
              <p className="num text-xs text-muted">Dibayar {rp(paid)}</p>
            </div>
          </div>

          {/* Kanan: isi baris pembayaran yang aktif */}
          {cur ? (
            <div className="flex flex-col gap-3">
              <MethodTiles methods={methods} value={cur.methodId} onChange={(id) => patch(active, { methodId: id })} />
              <Field label={curMethod?.tipe === "tunai" ? "Uang diterima" : `Nominal ${curMethod?.nama ?? ""}`} htmlFor="pay-amount">
                <MoneyInput
                  ref={amountRef}
                  id="pay-amount"
                  value={cur.amount}
                  onChange={setAmount}
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      submitRef.current();
                    }
                  }}
                  className="min-h-14 text-2xl font-semibold"
                />
              </Field>
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => setAmount(needActive)} disabled={!needActive} className="min-h-11" title="F2">
                  Uang pas <kbd className="text-[10px] text-muted">F2</kbd>
                </Button>
                {curMethod?.tipe === "tunai"
                  ? quickAmounts(needActive).map((v) => (
                      <Button key={v} onClick={() => setAmount(v)} className="num min-h-11">
                        {rp(v)}
                      </Button>
                    ))
                  : null}
              </div>
              <Keypad value={cur.amount} onChange={setAmount} />
              {curMethod && curMethod.tipe !== "tunai" ? (
                <Field label="No. referensi (opsional)" htmlFor="pay-ref">
                  <Input id="pay-ref" value={cur.ref} onChange={(e) => patch(active, { ref: e.target.value })} placeholder="4 digit terakhir / ID transaksi" />
                </Field>
              ) : null}
              {curMethod?.info ? <p className="rounded-[var(--radius-ui)] bg-cream px-3 py-2 text-sm">{curMethod.info}</p> : null}
              {curMethod?.gambar_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={curMethod.gambar_url} alt={`Kode ${curMethod.nama} toko`} width={200} height={200} className="mx-auto size-48 rounded-[var(--radius-ui)] border border-line object-contain" />
              ) : null}
            </div>
          ) : null}
        </div>
        {error || alloc.error ? (
          <p role="alert" className="mt-3 rounded-[var(--radius-ui)] bg-bad-bg px-3 py-2 text-sm text-bad">
            {error ?? alloc.error}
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
        hargaTurun={totals.priceDown}
      />
    </>
  );
}

export function PinDialog({
  open,
  onClose,
  onApproved,
  batas,
  hargaTurun = false,
}: {
  open: boolean;
  onClose: () => void;
  onApproved: (pin: string) => void;
  batas: number;
  hargaTurun?: boolean;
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
      title="Perlu persetujuan Owner"
      size="sm"
      footer={
        <Button variant="primary" onClick={verify} loading={busy} disabled={pin.length !== 6}>
          Setujui
        </Button>
      }
    >
      <p className="mb-3 text-sm">
        {hargaTurun ? "Ada harga barang yang diturunkan" : `Diskon melebihi batas kasir (${batas}%)`}. Minta Owner memasukkan PIN.
      </p>
      <label htmlFor="pin-input" className="sr-only">
        PIN Owner 6 digit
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
