"use client";

import { useEffect, useState } from "react";
import { Minus, Plus, Trash2, UserRound, Ticket, PauseCircle, PackagePlus, TrendingUp, Coins } from "lucide-react";
import { Button, cx, Dialog, Field, IconButton, EmptyState, Input, Tag, toast } from "@/components/ui";
import { useCan } from "@/components/access";
import { rp, waDisplay } from "@/lib/format";
import { supabaseBrowser } from "@/lib/supabase/client";
import { ResepDialog } from "./resep-dialog";
import { usePos, computeTotals, needsAdminPin, lineUnitDisc, isPriceChanged, type CartLine } from "@/lib/pos-store";

/** Potensi untung keranjang: hanya Owner dan peran dashboard yang boleh membaca harga beli (variant_costs) */
function useProfit(lines: CartLine[], total: number, enabled: boolean) {
  const [costs, setCosts] = useState<Record<string, number>>({});
  const ids = lines.filter((l) => !l.manual && l.variant_id).map((l) => l.variant_id).sort().join(",");
  useEffect(() => {
    if (!enabled || !ids) return;
    let alive = true;
    void supabaseBrowser()
      .from("variant_costs")
      .select("variant_id,harga_beli")
      .in("variant_id", ids.split(","))
      .then(({ data }) => {
        if (!alive || !data) return;
        setCosts(Object.fromEntries(data.map((c) => [c.variant_id as string, Number(c.harga_beli)])));
      });
    return () => {
      alive = false;
    };
  }, [ids, enabled]);
  if (!enabled || !lines.length) return null;
  const modal = lines.reduce((s, l) => s + (l.manual ? (l.hargaBeli ?? 0) : (costs[l.variant_id] ?? 0)) * l.qty, 0);
  return total - modal;
}

export type CartActions = {
  onCustomer: () => void;
  onEditLine: (key: string) => void;
  onDiscount: () => void;
  onVoucher: () => void;
  onExtra: () => void;
  onHold: () => void;
  onPay: () => void;
};

export function Cart({
  actions,
  batasDiskon,
  isKasir,
  heldCount,
  poinNilai,
}: {
  actions: CartActions;
  batasDiskon: number;
  isKasir: boolean;
  heldCount: number;
  /** Rupiah per 1 poin; null bila fitur poin mati */
  poinNilai: number | null;
}) {
  const { lines, customer, customerName, trxDiscount, voucher, poin, setQty, remove, clear, setCustomer, setCustomerName, setVoucher, setPoin } = usePos();
  const t = computeTotals(lines, trxDiscount, voucher, poin);
  const canTambahan = useCan("kasir.tambahan");
  const canHarga = useCan("kasir.ubah_harga");
  const canTukar = useCan("kasir.tukar_poin");
  const [tukarOpen, setTukarOpen] = useState(false);
  const [resepOpen, setResepOpen] = useState(false);
  const saldoPoin = customer?.poin ?? 0;
  const bisaTukar = poinNilai !== null && canTukar && !!customer && saldoPoin > 0;
  const pin = isKasir && needsAdminPin(t, batasDiskon);
  const profit = useProfit(lines, t.total, !isKasir);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b border-line px-4 py-2">
        <UserRound className="size-5 shrink-0 text-muted" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{customer ? customer.nama : customerName ? `${customerName} (tidak disimpan)` : "Pelanggan: Umum"}</p>
          {customer ? (
            <p className="text-xs text-muted">
              {[customer.whatsapp ? waDisplay(customer.whatsapp) : null, poinNilai !== null ? `${saldoPoin} poin` : null].filter(Boolean).join(" · ")}
            </p>
          ) : null}
        </div>
        {customer ? (
          <Button onClick={() => setResepOpen(true)} className="min-h-10 px-3 text-xs">
            Detail
          </Button>
        ) : null}
        {customer || customerName ? (
          <Button
            variant="ghost"
            onClick={() => {
              setCustomer(null);
              setCustomerName("");
            }} className="min-h-10 px-2 text-xs">
            Lepas
          </Button>
        ) : null}
        <Button onClick={actions.onCustomer} className="min-h-10">
          {customer || customerName ? "Ganti" : "Pilih pelanggan"}
        </Button>
      </div>

      <ResepDialog customer={resepOpen ? customer : null} onClose={() => setResepOpen(false)} />

      <div className="min-h-0 flex-1 overflow-y-auto">
        {lines.length === 0 ? (
          <EmptyState title="Keranjang kosong">Scan barcode atau pilih produk di sebelah kiri.</EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {lines.map((l) => {
              const lineGross = l.harga * l.qty;
              const ud = lineUnitDisc(l);
              const lineNet = lineGross - ud * l.qty - l.manualDisc;
              const changed = isPriceChanged(l);
              const over = l.tracked && l.qty > l.stok;
              return (
                <li key={l.key} className="px-4 py-3">
                  <div className="flex items-start gap-2">
                    <button
                      type="button"
                      onClick={() => actions.onEditLine(l.key)}
                      className="min-w-0 flex-1 text-left"
                      aria-label={`Ubah ${l.nama}`}
                    >
                      <p className="text-sm font-medium leading-snug">{l.nama}</p>
                      <p className="text-xs text-muted">{l.label || l.sku}</p>
                      <p className="num mt-0.5 text-xs text-muted">
                        {rp(l.harga - ud)}
                        {ud ? <s className="ml-1">{rp(l.harga)}</s> : null}
                        {changed ? <s className="ml-1">{rp(l.hargaAsli ?? l.harga)}</s> : null}
                      </p>
                      {changed ? <p className="text-xs text-warn">Harga diubah untuk transaksi ini</p> : null}
                      {l.catatan ? <p className="mt-0.5 text-xs italic text-muted">Catatan: {l.catatan}</p> : null}
                      {l.manualDisc ? <p className="text-xs text-accent">Diskon {rp(l.manualDisc)}</p> : null}
                      {over ? <p className="text-xs text-bad">Stok tersisa {l.stok}</p> : null}
                    </button>
                    <p className="num shrink-0 text-sm font-semibold">{rp(lineNet)}</p>
                  </div>
                  <div className="mt-2 flex items-center gap-1">
                    <IconButton label={`Kurangi ${l.nama}`} onClick={() => setQty(l.key, l.qty - 1)} className="border border-line-strong">
                      <Minus className="size-4" aria-hidden="true" />
                    </IconButton>
                    <span className="num w-10 text-center text-base font-medium" aria-label={`Jumlah ${l.qty}`}>
                      {l.qty}
                    </span>
                    <IconButton
                      label={`Tambah ${l.nama}`}
                      onClick={() => setQty(l.key, l.qty + 1)}
                      disabled={l.tracked && l.qty >= l.stok}
                      className="border border-line-strong"
                    >
                      <Plus className="size-4" aria-hidden="true" />
                    </IconButton>
                    <Button variant="ghost" onClick={() => actions.onEditLine(l.key)} className="ml-1 min-h-10 px-2 text-xs">
                      {canHarga ? "Ubah harga / diskon" : "Catatan"}
                    </Button>
                    <IconButton label={`Hapus ${l.nama}`} onClick={() => remove(l.key)} className="ml-auto text-bad">
                      <Trash2 className="size-4" aria-hidden="true" />
                    </IconButton>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="border-t border-line bg-panel px-4 py-3">
        <div className="mb-2 flex flex-wrap gap-2">
          {canTambahan ? (
            <Button onClick={actions.onExtra} className="min-h-10 flex-1 text-xs" title="F7">
              <PackagePlus className="size-4" aria-hidden="true" />
              Transaksi tambahan
            </Button>
          ) : null}
          <Button onClick={actions.onVoucher} className="min-h-10 flex-1 text-xs" disabled={!lines.length}>
            <Ticket className="size-4" aria-hidden="true" />
            {voucher ? voucher.kode : "Pakai voucher"}
          </Button>
          {bisaTukar ? (
            <Button onClick={() => setTukarOpen(true)} className="min-h-10 flex-1 text-xs" disabled={!lines.length}>
              <Coins className="size-4" aria-hidden="true" />
              {poin ? `${poin.jumlah} poin` : "Tukar poin"}
            </Button>
          ) : null}
        </div>
        {voucher ? (
          <p className="mb-1 flex items-center justify-between text-xs">
            <span>
              Voucher {voucher.nama}{" "}
              <button type="button" onClick={() => setVoucher(null)} className="ml-1 underline">
                lepas
              </button>
            </span>
          </p>
        ) : null}

        <dl className="grid grid-cols-[1fr_auto] gap-y-0.5 text-sm">
          <dt className="text-muted">Subtotal ({t.items} item)</dt>
          <dd className="num text-right">{rp(t.gross)}</dd>
          {t.itemDisc ? (
            <>
              <dt className="text-muted">Diskon item</dt>
              <dd className="num text-right text-accent">-{rp(t.itemDisc)}</dd>
            </>
          ) : null}
          {canHarga || t.trxDisc ? (
            <>
              <dt>
                <button type="button" onClick={actions.onDiscount} disabled={!lines.length || !canHarga} title="Ctrl+D" className="text-muted underline underline-offset-2 disabled:no-underline">
                  Diskon transaksi
                </button>
              </dt>
              <dd className="num text-right text-accent">{t.trxDisc ? `-${rp(t.trxDisc)}` : rp(0)}</dd>
            </>
          ) : null}
          {t.voucherDisc ? (
            <>
              <dt className="text-muted">Voucher</dt>
              <dd className="num text-right text-accent">-{rp(t.voucherDisc)}</dd>
            </>
          ) : null}
          {t.poinDisc ? (
            <>
              <dt className="text-muted">
                Tukar {poin?.jumlah} poin{" "}
                <button type="button" onClick={() => setPoin(null)} className="ml-1 text-xs underline">
                  lepas
                </button>
              </dt>
              <dd className="num text-right text-accent">-{rp(t.poinDisc)}</dd>
            </>
          ) : null}
          <dt className="mt-1 text-base font-semibold">Total</dt>
          <dd className="num mt-1 text-right text-xl font-bold">{rp(t.total)}</dd>
          {profit !== null ? (
            <>
              <dt className="flex items-center gap-1 text-xs text-muted">
                <TrendingUp className="size-3.5" aria-hidden="true" />
                Potensi untung
              </dt>
              <dd className={cx("num text-right text-xs font-medium", profit < 0 ? "text-bad" : "text-ok")}>{rp(profit)}</dd>
            </>
          ) : null}
        </dl>
        {pin ? (
          <p className="mt-1">
            <Tag tone="warn">{t.priceDown ? "Ada harga diturunkan" : `Diskon melebihi batas ${batasDiskon}%`}, perlu PIN Owner</Tag>
          </p>
        ) : null}

        <div className="mt-3 flex gap-2">
          <Button onClick={actions.onHold} className="flex-1" aria-label={`Simpan atau buka transaksi tersimpan (${heldCount})`}>
            <PauseCircle className="size-4" aria-hidden="true" />
            Hold{heldCount ? ` (${heldCount})` : ""}
            <kbd className="ml-1 hidden text-[10px] text-muted xl:inline">Ctrl+P</kbd>
          </Button>
          <Button
            onClick={() => {
              if (window.confirm("Kosongkan keranjang?")) clear();
            }}
            disabled={!lines.length}
            className="flex-1"
          >
            Kosongkan
          </Button>
        </div>
        <Button
          variant="accent"
          onClick={actions.onPay}
          disabled={!lines.length}
          className={cx("mt-2 min-h-13 w-full text-base font-semibold")}
        >
          Bayar {rp(t.total)}
          <kbd className="ml-1 hidden text-xs font-normal opacity-75 xl:inline">F12</kbd>
        </Button>
      </div>
      {bisaTukar && poinNilai !== null ? (
        <TukarPoinDialog
          open={tukarOpen}
          onClose={() => setTukarOpen(false)}
          saldo={saldoPoin}
          nilai={poinNilai}
          sisaBelanja={t.total + t.poinDisc}
          current={poin?.jumlah ?? 0}
          onApply={(n) => setPoin(n > 0 ? { jumlah: n, nilai: poinNilai } : null)}
        />
      ) : null}
    </div>
  );
}

function TukarPoinDialog({
  open,
  onClose,
  saldo,
  nilai,
  sisaBelanja,
  current,
  onApply,
}: {
  open: boolean;
  onClose: () => void;
  saldo: number;
  nilai: number;
  sisaBelanja: number;
  current: number;
  onApply: (n: number) => void;
}) {
  const maks = Math.max(0, Math.min(saldo, Math.floor(sisaBelanja / nilai)));
  const [n, setN] = useState(current || maks);
  useEffect(() => {
    if (open) setN(current || maks);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const bad = n < 0 || n > maks;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Tukar poin"
      size="sm"
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button
            variant="primary"
            disabled={bad}
            onClick={() => {
              onApply(n);
              if (n > 0) toast.ok(`${n} poin ditukar jadi potongan ${rp(n * nilai)}`);
              onClose();
            }}
          >
            Pakai
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 text-sm">
        <p>
          Saldo pelanggan <strong className="num">{saldo} poin</strong>. 1 poin = <span className="num">{rp(nilai)}</span>.
        </p>
        <Field label="Jumlah poin ditukar" htmlFor="tukar-poin" hint={`Maksimal ${maks} poin untuk belanja ini.`} error={bad ? `Isi 0 sampai ${maks}.` : undefined}>
          <Input id="tukar-poin" type="number" min={0} max={maks} value={n} onChange={(e) => setN(Math.round(Number(e.target.value) || 0))} className="num w-32" autoFocus />
        </Field>
        <p>
          Potongan: <strong className="num">{rp(Math.max(0, n) * nilai)}</strong>
        </p>
      </div>
    </Dialog>
  );
}
