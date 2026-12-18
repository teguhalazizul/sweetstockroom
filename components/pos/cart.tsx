"use client";

import { Fragment, useEffect, useState } from "react";
import { Minus, Plus, Trash2, UserRound, Ticket, PauseCircle, PackagePlus, Coins, Pencil, Percent, Receipt, XCircle, Glasses } from "lucide-react";
import { Button, Dialog, Field, IconButton, EmptyState, Input, MoneyInput, Tag, toast } from "@/components/ui";
import { useCan } from "@/components/access";
import { rp, waDisplay } from "@/lib/format";
import { PenjualBar } from "./penjual";
import { ResepDialog } from "./resep-dialog";
import { usePos, needsAdminPin, lineUnitDisc, isPriceChanged, type CartLine, type Tax } from "@/lib/pos-store";
import { useCartTotals } from "@/lib/pos-totals";

export type CartActions = {
  onCustomer: () => void;
  onPenjual: () => void;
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
  const { lines, customer, customerName, voucher, poin, pajakIds, setQty, remove, clear, setCustomer, setCustomerName, setVoucher, setPoin, setPajakIds, bulatkan, setBulatkan } = usePos();
  const { totals: t, taxes, chosen, rounding } = useCartTotals();
  const canTambahan = useCan("kasir.tambahan");
  const canHarga = useCan("kasir.ubah_harga");
  const canTukar = useCan("kasir.tukar_poin");
  const [tukarOpen, setTukarOpen] = useState(false);
  const [pajakOpen, setPajakOpen] = useState(false);
  const [resepOpen, setResepOpen] = useState(false);
  const [lineKey, setLineKey] = useState<string | null>(null);
  const saldoPoin = customer?.poin ?? 0;
  const bisaTukar = poinNilai !== null && canTukar && !!customer && saldoPoin > 0;
  const pin = isKasir && needsAdminPin(t, batasDiskon);
  const editLine = lines.find((l) => l.key === lineKey) ?? null;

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
            <Glasses className="size-4" aria-hidden="true" />
            Detail
          </Button>
        ) : null}
        {customer || customerName ? (
          <Button
            variant="ghost"
            onClick={() => {
              setCustomer(null);
              setCustomerName("");
            }}
            className="min-h-10 px-2 text-xs"
          >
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
                    <div className="min-w-0 flex-1">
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
                    </div>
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
                    <Button variant="ghost" onClick={() => setLineKey(l.key)} className="ml-auto px-2.5 text-xs" aria-label={`Ubah harga atau catatan ${l.nama}`}>
                      <Pencil className="size-4" aria-hidden="true" />
                      {canHarga ? "Harga & catatan" : "Catatan"}
                    </Button>
                    <IconButton label={`Hapus ${l.nama}`} onClick={() => remove(l.key)} className="text-bad">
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
        <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {canTambahan ? (
            <Button onClick={actions.onExtra} className="min-h-10 px-2 text-xs" title="F7">
              <PackagePlus className="size-4 shrink-0" aria-hidden="true" />
              Transaksi tambahan
            </Button>
          ) : null}
          {canHarga ? (
            <Button onClick={actions.onDiscount} className="min-h-10 px-2 text-xs" disabled={!lines.length} title="Ctrl+D">
              <Percent className="size-4 shrink-0" aria-hidden="true" />
              {t.trxDisc ? `Diskon ${rp(t.trxDisc)}` : "Diskon transaksi"}
            </Button>
          ) : null}
          <Button onClick={actions.onVoucher} className="min-h-10 px-2 text-xs" disabled={!lines.length}>
            <Ticket className="size-4 shrink-0" aria-hidden="true" />
            {voucher ? voucher.kode : "Pakai voucher"}
          </Button>
          {bisaTukar ? (
            <Button onClick={() => setTukarOpen(true)} className="min-h-10 px-2 text-xs" disabled={!lines.length}>
              <Coins className="size-4 shrink-0" aria-hidden="true" />
              {poin ? `${poin.jumlah} poin` : "Tukar poin"}
            </Button>
          ) : null}
          {taxes.length ? (
            <Button onClick={() => setPajakOpen(true)} className="min-h-10 px-2 text-xs">
              <Receipt className="size-4 shrink-0" aria-hidden="true" />
              {chosen.length ? `Pajak (${chosen.length})` : "Pajak"}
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
          {t.trxDisc ? (
            <>
              <dt className="text-muted">Diskon transaksi</dt>
              <dd className="num text-right text-accent">-{rp(t.trxDisc)}</dd>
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
          {t.pajakRows.map((x) => (
            <Fragment key={x.id}>
              <dt className="text-muted">
                {x.nama} {x.persen}%
              </dt>
              <dd className="num text-right">{rp(x.nominal)}</dd>
            </Fragment>
          ))}
          {rounding ? (
            <>
              <dt className="text-muted">
                <label className="inline-flex items-center gap-1.5">
                  <input type="checkbox" className="size-4 accent-black" checked={bulatkan} onChange={(e) => setBulatkan(e.target.checked)} />
                  Pembulatan
                </label>
              </dt>
              <dd className="num text-right">{t.pembulatan ? `${t.pembulatan > 0 ? "+" : "-"}${rp(Math.abs(t.pembulatan))}` : "-"}</dd>
            </>
          ) : null}
          <dt className="mt-1 text-base font-semibold">Total</dt>
          <dd className="num mt-1 text-right text-xl font-bold">{rp(t.total)}</dd>
        </dl>
        {pin ? (
          <p className="mt-1">
            <Tag tone="warn">{t.priceDown ? "Ada harga diturunkan" : `Diskon melebihi batas ${batasDiskon}%`}, perlu PIN Owner</Tag>
          </p>
        ) : null}

        <PenjualBar onPilih={actions.onPenjual} />

        <div className="mt-3 flex gap-2">
          <Button onClick={actions.onHold} className="flex-1" aria-label={`Simpan atau buka transaksi tersimpan (${heldCount})`}>
            <PauseCircle className="size-4" aria-hidden="true" />
            Hold{heldCount ? ` (${heldCount})` : ""}
            <kbd className="ml-1 hidden text-[10px] text-muted xl:inline">Ctrl+P</kbd>
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              if (window.confirm("Batalkan transaksi ini? Semua barang di keranjang akan dihapus.")) clear();
            }}
            disabled={!lines.length}
            className="flex-1"
          >
            <XCircle className="size-4" aria-hidden="true" />
            Batalkan
          </Button>
        </div>
        <Button variant="accent" onClick={actions.onPay} disabled={!lines.length} className="mt-2 min-h-13 w-full text-base font-semibold">
          Bayar {rp(t.total)}
          <kbd className="ml-1 hidden text-xs font-normal opacity-75 xl:inline">F12</kbd>
        </Button>
      </div>
      <LineEditDialog line={editLine} canHarga={canHarga} isKasir={isKasir} onClose={() => setLineKey(null)} />
      {taxes.length ? (
        <PajakDialog
          open={pajakOpen}
          onClose={() => setPajakOpen(false)}
          taxes={taxes}
          selected={chosen.map((x) => x.id)}
          isDefault={pajakIds === null}
          onApply={setPajakIds}
        />
      ) : null}
      {bisaTukar && poinNilai !== null ? (
        <TukarPoinDialog
          open={tukarOpen}
          onClose={() => setTukarOpen(false)}
          saldo={saldoPoin}
          nilai={poinNilai}
          sisaBelanja={t.total - t.pajak - t.pembulatan + t.poinDisc}
          current={poin?.jumlah ?? 0}
          onApply={(n) => setPoin(n > 0 ? { jumlah: n, nilai: poinNilai } : null)}
        />
      ) : null}
    </div>
  );
}

/** Ubah harga jual (khusus transaksi ini) dan catatan per barang di keranjang */
function LineEditDialog({ line, canHarga, isKasir, onClose }: { line: CartLine | null; canHarga: boolean; isKasir: boolean; onClose: () => void }) {
  const update = usePos((s) => s.update);
  const [harga, setHarga] = useState(0);
  const [catatan, setCatatan] = useState("");
  useEffect(() => {
    if (!line) return;
    setHarga(line.harga);
    setCatatan(line.catatan);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [line?.key]);
  if (!line) return null;
  const asli = line.manual ? line.harga : (line.hargaAsli ?? line.harga);
  const turun = !line.manual && harga < asli;
  function simpan() {
    if (!line) return;
    const patch: Partial<CartLine> = { catatan: catatan.trim() };
    if (canHarga) patch.harga = harga;
    if (line.manual && canHarga) patch.hargaAsli = harga;
    update(line.key, patch);
    onClose();
  }
  return (
    <Dialog
      open
      onClose={onClose}
      title={line.nama}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button variant="primary" onClick={simpan} disabled={canHarga && harga <= 0}>
            Simpan
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        {line.label ? <p className="-mt-2 text-sm text-muted">{line.label}</p> : null}
        {canHarga ? (
          <Field
            label="Harga jual per unit"
            htmlFor="line-harga"
            hint={line.manual ? undefined : `Harga di database ${rp(asli)}. Perubahan hanya berlaku untuk transaksi ini.`}
          >
            <div className="flex gap-2">
              <div className="flex-1">
                <MoneyInput id="line-harga" value={harga} onChange={setHarga} className="text-lg" autoFocus />
              </div>
              {!line.manual && harga !== asli ? (
                <Button onClick={() => setHarga(asli)} className="shrink-0">
                  Harga asli
                </Button>
              ) : null}
            </div>
          </Field>
        ) : null}
        {turun && isKasir ? <p className="text-sm text-warn">Harga di bawah harga asli perlu PIN Owner saat bayar.</p> : null}
        <Field label="Catatan barang" htmlFor="line-catatan" hint="Tercetak di struk, misalnya ukuran lensa atau permintaan pelanggan.">
          <Input
            id="line-catatan"
            value={catatan}
            onChange={(e) => setCatatan(e.target.value)}
            maxLength={200}
            autoFocus={!canHarga}
            onKeyDown={(e) => {
              if (e.key === "Enter") simpan();
            }}
          />
        </Field>
      </div>
    </Dialog>
  );
}

/** Pilih pajak untuk transaksi ini. Pajak "otomatis" sudah tercentang di awal. */
function PajakDialog({
  open,
  onClose,
  taxes,
  selected,
  isDefault,
  onApply,
}: {
  open: boolean;
  onClose: () => void;
  taxes: Tax[];
  selected: string[];
  isDefault: boolean;
  onApply: (ids: string[] | null) => void;
}) {
  const [ids, setIds] = useState<string[]>(selected);
  useEffect(() => {
    if (open) setIds(selected);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Pajak transaksi"
      size="sm"
      footer={
        <>
          {!isDefault ? (
            <Button
              variant="ghost"
              onClick={() => {
                onApply(null);
                onClose();
              }}
            >
              Kembali ke bawaan
            </Button>
          ) : null}
          <Button
            variant="primary"
            onClick={() => {
              onApply(ids);
              onClose();
            }}
          >
            Pakai
          </Button>
        </>
      }
    >
      <p className="mb-3 text-sm text-muted">Pajak dihitung dari total belanja setelah semua diskon.</p>
      <ul className="flex flex-col gap-2">
        {taxes.map((x) => {
          const on = ids.includes(x.id);
          return (
            <li key={x.id}>
              <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[var(--radius-ui)] border border-line-strong px-3 hover:bg-cream">
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => setIds(on ? ids.filter((i) => i !== x.id) : [...ids, x.id])}
                  className="size-5 accent-[var(--color-ink)]"
                />
                <span className="flex-1 text-sm font-medium">{x.nama}</span>
                <span className="num text-sm">{x.persen}%</span>
              </label>
            </li>
          );
        })}
      </ul>
    </Dialog>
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
