"use client";

import { Minus, Plus, Trash2, UserRound, Ticket, Glasses, PauseCircle } from "lucide-react";
import { Button, cx, IconButton, EmptyState, Tag } from "@/components/ui";
import { rp, fmtDate, waDisplay } from "@/lib/format";
import { usePos, computeTotals, needsAdminPin } from "@/lib/pos-store";

export type CartActions = {
  onCustomer: () => void;
  onEditLine: (key: string) => void;
  onDiscount: () => void;
  onVoucher: () => void;
  onOrder: () => void;
  onHold: () => void;
  onPay: () => void;
};

export function Cart({
  actions,
  batasDiskon,
  isKasir,
  heldCount,
}: {
  actions: CartActions;
  batasDiskon: number;
  isKasir: boolean;
  heldCount: number;
}) {
  const { lines, customer, trxDiscount, voucher, order, setQty, remove, clear, setCustomer, setVoucher, setOrder } = usePos();
  const t = computeTotals(lines, trxDiscount, voucher);
  const pin = isKasir && needsAdminPin(t, batasDiskon);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b border-line px-4 py-2">
        <UserRound className="size-5 shrink-0 text-muted" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{customer ? customer.nama : "Pelanggan: Umum"}</p>
          {customer?.whatsapp ? <p className="text-xs text-muted">{waDisplay(customer.whatsapp)}</p> : null}
        </div>
        {customer ? (
          <Button variant="ghost" onClick={() => setCustomer(null)} className="min-h-10 px-2 text-xs">
            Lepas
          </Button>
        ) : null}
        <Button onClick={actions.onCustomer} className="min-h-10">
          {customer ? "Ganti" : "Pilih pelanggan"}
        </Button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {lines.length === 0 ? (
          <EmptyState title="Keranjang kosong">Scan barcode atau pilih produk di sebelah kiri.</EmptyState>
        ) : (
          <ul className="divide-y divide-line">
            {lines.map((l) => {
              const lineGross = l.harga * l.qty;
              const lineNet = lineGross - l.unitDisc * l.qty - l.manualDisc;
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
                        {rp(l.harga - l.unitDisc)}
                        {l.unitDisc ? <s className="ml-1">{rp(l.harga)}</s> : null}
                      </p>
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
                      Diskon / Catatan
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
          <Button onClick={actions.onVoucher} className="min-h-10 flex-1 text-xs" disabled={!lines.length}>
            <Ticket className="size-4" aria-hidden="true" />
            {voucher ? voucher.kode : "Pakai voucher"}
          </Button>
          <Button onClick={actions.onOrder} className="min-h-10 flex-1 text-xs" disabled={!lines.length}>
            <Glasses className="size-4" aria-hidden="true" />
            {order ? "Ubah pesanan" : "Pesanan resep"}
          </Button>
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
        {order ? (
          <p className="mb-2 flex items-center justify-between gap-2 rounded-[var(--radius-ui)] bg-cream px-2 py-1.5 text-xs">
            <span>
              Pesanan kacamata{order.estimasi_ambil ? `, ambil ${fmtDate(order.estimasi_ambil)}` : ""}. {order.ringkasan}
            </span>
            <button type="button" onClick={() => setOrder(null)} className="shrink-0 underline">
              batal
            </button>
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
          <dt>
            <button type="button" onClick={actions.onDiscount} disabled={!lines.length} className="text-muted underline underline-offset-2 disabled:no-underline">
              Diskon transaksi
            </button>
          </dt>
          <dd className="num text-right text-accent">{t.trxDisc ? `-${rp(t.trxDisc)}` : rp(0)}</dd>
          {t.voucherDisc ? (
            <>
              <dt className="text-muted">Voucher</dt>
              <dd className="num text-right text-accent">-{rp(t.voucherDisc)}</dd>
            </>
          ) : null}
          <dt className="mt-1 text-base font-semibold">Total</dt>
          <dd className="num mt-1 text-right text-xl font-bold">{rp(t.total)}</dd>
        </dl>
        {pin ? (
          <p className="mt-1">
            <Tag tone="warn">Diskon melebihi batas {batasDiskon}%, perlu PIN Admin</Tag>
          </p>
        ) : null}

        <div className="mt-3 flex gap-2">
          <Button onClick={actions.onHold} className="flex-1" aria-label={`Simpan atau buka transaksi tersimpan (${heldCount})`}>
            <PauseCircle className="size-4" aria-hidden="true" />
            Hold{heldCount ? ` (${heldCount})` : ""}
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
        </Button>
      </div>
    </div>
  );
}
