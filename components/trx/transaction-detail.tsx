"use client";

import { useEffect, useState } from "react";
import { CircleX, Printer, Link2, MessageCircle, FileText, Undo2 } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { rp, fmtDate, fmtDateTime, fmtDateTimeSec, waDisplay } from "@/lib/format";
import { QrCode } from "@/components/qr-code";
import { RxTable } from "@/components/rx-table";
import { SUMBER_RESEP, type Prescription } from "@/lib/types";
import { invoiceUrl, printReceipt, receiptUrl, waShareUrl } from "@/lib/print";
import { Button, Dialog, Field, Textarea, DataState, PayStatusTag, Tag, toast } from "@/components/ui";
import { useCan } from "@/components/access";
import { ReturDialog } from "@/components/trx/retur-dialog";

type Detail = {
  id: string;
  no_nota: string;
  created_at: string;
  subtotal: number;
  diskon_item: number;
  diskon_transaksi: number;
  diskon_voucher: number;
  pajak: number;
  total: number;
  dibayar: number;
  sisa: number;
  status: string;
  status_bayar: string;
  catatan: string | null;
  alasan_batal: string | null;
  dibatalkan_at: string | null;
  struk_token: string;
  customers: { id: string; nama: string; whatsapp: string | null } | null;
  nama_pelanggan: string | null;
  kasir: { nama: string } | null;
  penjual: { nama: string } | null;
  /** selisih pembulatan; 0 sebelum migrasi pembulatan */
  pembulatan: number;
  /** retur barang; kosong sebelum migrasi retur */
  returns: Retur[];
  pembatal: { nama: string } | null;
  transaction_items: { id: string; nama_produk: string; label_varian: string | null; sku: string | null; qty: number; harga_jual: number; diskon_item: number; diskon_alokasi: number; total: number; catatan: string | null }[];
  payments: { id: string; metode: string; jumlah: number; diterima: number | null; kembalian: number; referensi: string | null; jenis: string; created_at: string }[];
};

type Retur = {
  id: string;
  no_retur: string;
  created_at: string;
  alasan: string;
  refund: number;
  refund_metode: string;
  pembuat: { nama: string } | null;
  return_items: { transaction_item_id: string; qty: number; kondisi: string }[];
};

const SELECT =
  "id,no_nota,created_at,subtotal,diskon_item,diskon_transaksi,diskon_voucher,pajak,total,dibayar,sisa,status,status_bayar,catatan,alasan_batal,dibatalkan_at,struk_token,nama_pelanggan,customers(id,nama,whatsapp),kasir:profiles!transactions_kasir_id_fkey(nama),pembatal:profiles!transactions_dibatalkan_oleh_fkey(nama),transaction_items(id,nama_produk,label_varian,sku,qty,harga_jual,diskon_item,diskon_alokasi,total,catatan),payments(id,metode,jumlah,diterima,kembalian,referensi,jenis,created_at)";

export function TransactionDetail({
  id,
  onClose,
  canCancel,
  onChanged,
}: {
  id: string | null;
  onClose: () => void;
  canCancel: boolean;
  onChanged?: () => void;
}) {
  const canBatal = useCan("transaksi.batal");
  canCancel = canCancel && canBatal;
  const [d, setD] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [returOpen, setReturOpen] = useState(false);
  const [alasan, setAlasan] = useState("");
  const [busy, setBusy] = useState(false);
  /** Resep pelanggan saat transaksi: dari pesanan lab, atau resep terakhir sebelum tanggal transaksi */
  const [rx, setRx] = useState<Prescription | null>(null);
  const [cancelErr, setCancelErr] = useState<string | null>(null);

  async function load() {
    if (!id) return;
    setLoading(true);
    setError(null);
    const sb = supabaseBrowser();
    // Penjual dibaca terpisah: kolomnya baru ada setelah migrasi penjual, jadi kegagalannya tidak boleh menggagalkan detail nota
    // Pembulatan juga dibaca terpisah karena kolomnya dari migrasi pembulatan
    // Retur juga terpisah: tabelnya dari migrasi retur
    const [{ data, error }, pj, pb, rt] = await Promise.all([
      sb.from("transactions").select(SELECT).eq("id", id).single(),
      sb.from("transactions").select("penjual:profiles!transactions_penjual_id_fkey(nama)").eq("id", id).maybeSingle(),
      sb.from("transactions").select("pembulatan").eq("id", id).maybeSingle(),
      sb
        .from("returns")
        .select("id,no_retur,created_at,alasan,refund,refund_metode,pembuat:profiles!returns_dibuat_oleh_fkey(nama),return_items(transaction_item_id,qty,kondisi)")
        .eq("transaction_id", id)
        .order("created_at"),
    ]);
    setLoading(false);
    if (error) return setError(errMsg(error));
    const det = data as unknown as Detail;
    setRx(null);
    if (det.customers) {
      const ord = await sb.from("orders").select("prescriptions(*)").eq("transaction_id", det.id).not("prescription_id", "is", null).limit(1).maybeSingle();
      const dariPesanan = (ord.data as { prescriptions: Prescription | null } | null)?.prescriptions ?? null;
      if (dariPesanan) setRx(dariPesanan);
      else {
        const last = await sb
          .from("prescriptions")
          .select("*")
          .eq("customer_id", det.customers.id)
          .lte("tanggal", det.created_at.slice(0, 10))
          .order("tanggal", { ascending: false })
          .limit(1)
          .maybeSingle();
        setRx((last.data as Prescription | null) ?? null);
      }
    }
    setD({
      ...(data as unknown as Detail),
      penjual: pj.error ? null : ((pj.data as { penjual: { nama: string } | null } | null)?.penjual ?? null),
      pembulatan: pb.error ? 0 : Number((pb.data as { pembulatan: number } | null)?.pembulatan ?? 0),
      returns: rt.error ? [] : ((rt.data ?? []) as unknown as Retur[]),
    });
  }
  useEffect(() => {
    setD(null);
    if (id) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function cancel() {
    if (!d) return;
    setCancelErr(null);
    if (!alasan.trim()) return setCancelErr("Alasan pembatalan wajib diisi.");
    setBusy(true);
    const { error } = await supabaseBrowser().rpc("cancel_transaction", { p_id: d.id, p_alasan: alasan.trim() });
    setBusy(false);
    if (error) return setCancelErr(errMsg(error));
    toast.ok(`Transaksi ${d.no_nota} dibatalkan, stok dikembalikan`);
    setCancelOpen(false);
    setAlasan("");
    await load();
    onChanged?.();
  }

  if (!id) return null;
  const items = d?.transaction_items ?? [];
  // Jumlah yang sudah diretur per barang
  const diretur = new Map<string, number>();
  for (const r of d?.returns ?? []) for (const ri of r.return_items) diretur.set(ri.transaction_item_id, (diretur.get(ri.transaction_item_id) ?? 0) + ri.qty);
  const bisaRetur = items
    .map((i) => ({ ...i, sisa: i.qty - (diretur.get(i.id) ?? 0) }))
    .filter((i) => i.sisa > 0)
    .map((i) => ({ id: i.id, nama_produk: i.nama_produk, label_varian: i.label_varian, qty: i.sisa, total: (Number(i.total) * i.sisa) / i.qty }));
  const adaRetur = (d?.returns.length ?? 0) > 0;
  return (
    <>
      {/* Tetap terbuka saat popup batal muncul: menutupnya memicu onClose induk dan ikut melepas popup */}
      <Dialog open onClose={onClose} title={d ? d.no_nota : "Detail Transaksi"} side>
        <DataState loading={loading} error={error} empty={!d && !loading} onRetry={load} emptyTitle="Transaksi Tidak Ditemukan">
          {d ? (
            <div className="flex flex-col gap-4 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <PayStatusTag status={d.status_bayar} trxStatus={d.status} />
              </div>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                <dt className="text-muted">Tanggal</dt>
                <dd>{fmtDateTimeSec(d.created_at)}</dd>
                <dt className="text-muted">Kasir</dt>
                <dd>{d.kasir?.nama ?? "-"}</dd>
                {d.penjual ? (
                  <>
                    <dt className="text-muted">Dilayani Oleh</dt>
                    <dd>{d.penjual.nama}</dd>
                  </>
                ) : null}
                <dt className="text-muted">Pelanggan</dt>
                <dd>{d.customers ? `${d.customers.nama} (${waDisplay(d.customers.whatsapp)})` : d.nama_pelanggan ? `${d.nama_pelanggan} (tidak disimpan)` : "Umum"}</dd>
                {d.catatan ? (
                  <>
                    <dt className="text-muted">Catatan</dt>
                    <dd>{d.catatan}</dd>
                  </>
                ) : null}
              </dl>
              {d.status === "batal" ? (
                <p className="rounded-[var(--radius-ui)] bg-bad-bg px-3 py-2 text-bad">
                  Dibatalkan oleh {d.pembatal?.nama ?? "-"} · {fmtDateTime(d.dibatalkan_at)} · {d.alasan_batal}
                </p>
              ) : null}

              <div>
                <h3 className="mb-1 font-semibold">Item</h3>
                <ul className="divide-y divide-line rounded-[var(--radius-ui)] border border-line">
                  {items.map((i) => (
                    <li key={i.id} className="flex justify-between gap-3 px-3 py-2">
                      <div>
                        <p className="font-medium">{i.nama_produk}</p>
                        <p className="text-xs text-muted">
                          {[i.label_varian, i.sku].filter(Boolean).join(" · ")} · {i.qty} x {rp(i.harga_jual)}
                        </p>
                        {Number(i.diskon_item) ? <p className="text-xs text-ink">Diskon item {rp(i.diskon_item)}</p> : null}
                        {i.catatan ? <p className="text-xs italic text-muted">{i.catatan}</p> : null}
                        {diretur.get(i.id) ? <p className="text-xs text-warn">Diretur {diretur.get(i.id)} unit</p> : null}
                      </div>
                      <p className="num shrink-0">{rp(Number(i.total) + Number(i.diskon_alokasi))}</p>
                    </li>
                  ))}
                </ul>
              </div>

              <dl className="grid grid-cols-[1fr_auto] gap-y-1">
                <dt className="text-muted">Subtotal</dt>
                <dd className="num text-right">{rp(Number(d.subtotal) + Number(d.diskon_item))}</dd>
                <dt className="text-muted">Diskon Item</dt>
                <dd className="num text-right">-{rp(d.diskon_item)}</dd>
                <dt className="text-muted">Diskon Transaksi</dt>
                <dd className="num text-right">-{rp(d.diskon_transaksi)}</dd>
                {Number(d.diskon_voucher) ? (
                  <>
                    <dt className="text-muted">Voucher</dt>
                    <dd className="num text-right">-{rp(d.diskon_voucher)}</dd>
                  </>
                ) : null}
                {Number(d.pajak) ? (
                  <>
                    <dt className="text-muted">Pajak</dt>
                    <dd className="num text-right">{rp(d.pajak)}</dd>
                  </>
                ) : null}
                {d.pembulatan ? (
                  <>
                    <dt className="text-muted">Pembulatan</dt>
                    <dd className="num text-right">{`${d.pembulatan > 0 ? "+" : "-"}${rp(Math.abs(d.pembulatan))}`}</dd>
                  </>
                ) : null}
                <dt className="font-semibold">Total</dt>
                <dd className="num text-right font-semibold">{rp(d.total)}</dd>
                <dt className="text-muted">Dibayar</dt>
                <dd className="num text-right">{rp(d.dibayar)}</dd>
              </dl>

              {d.customers ? (
                <div>
                  <h3 className="mb-1 font-semibold">Resep</h3>
                  {rx ? (
                    <div className="rounded-[var(--radius-ui)] border border-line p-3">
                      <p className="mb-2 text-xs text-muted">
                        {fmtDate(rx.tanggal)} · {SUMBER_RESEP[rx.sumber]}
                      </p>
                      <RxTable r={rx} />
                      {rx.catatan ? <p className="mt-2 text-xs text-muted">{rx.catatan}</p> : null}
                    </div>
                  ) : (
                    <p className="text-muted">Belum ada resep tersimpan sebelum tanggal transaksi ini.</p>
                  )}
                </div>
              ) : null}

              {adaRetur ? (
                <div>
                  <h3 className="mb-1 font-semibold">Retur</h3>
                  <ul className="divide-y divide-line rounded-[var(--radius-ui)] border border-line">
                    {d.returns.map((r) => (
                      <li key={r.id} className="flex justify-between gap-3 px-3 py-2">
                        <div>
                          <p className="font-medium">{r.no_retur}</p>
                          <p className="text-xs text-muted">
                            {fmtDateTime(r.created_at)} · {r.pembuat?.nama ?? "-"} · {r.return_items.reduce((s, x) => s + x.qty, 0)} unit · lewat {r.refund_metode}
                          </p>
                          <p className="text-xs">{r.alasan}</p>
                        </div>
                        <p className="num shrink-0 text-bad">-{rp(r.refund)}</p>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              <div>
                <h3 className="mb-1 font-semibold">Pembayaran</h3>
                {d.payments.length === 0 ? (
                  <p className="text-muted">Belum ada pembayaran.</p>
                ) : (
                  <ul className="divide-y divide-line rounded-[var(--radius-ui)] border border-line">
                    {d.payments.map((p) => (
                      <li key={p.id} className="flex justify-between gap-3 px-3 py-2">
                        <div>
                          <p>
                            {p.metode} {p.jenis === "pelunasan" ? <Tag>Pelunasan</Tag> : p.jenis === "refund" ? <Tag>Retur</Tag> : null}
                          </p>
                          <p className="text-xs text-muted">
                            {fmtDateTime(p.created_at)}
                            {p.referensi ? ` · Ref ${p.referensi}` : ""}
                            {Number(p.kembalian) ? ` · kembalian ${rp(p.kembalian)}` : ""}
                          </p>
                        </div>
                        <p className="num">{rp(p.jumlah)}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <QrCode value={invoiceUrl(d.struk_token)} caption={d.no_nota} className="mx-auto w-32" />

              <div className="grid grid-cols-2 gap-2 border-t border-line pt-4 max-sm:[&>*]:gap-1.5 max-sm:[&>*]:text-[13px]">
                <Button className="max-sm:px-1.5" onClick={() => printReceipt(d.struk_token)}>
                  <Printer className="size-4" aria-hidden="true" />
                  Cetak Ulang Struk
                </Button>
                <Button
                  className="max-sm:px-1.5"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(receiptUrl(d.struk_token));
                      toast.ok("Link struk disalin");
                    } catch {
                      toast.bad("Tidak bisa menyalin link.");
                    }
                  }}
                >
                  <Link2 className="size-4" aria-hidden="true" />
                  Salin Link Struk
                </Button>
                <a
                  href={waShareUrl(d.struk_token, d.no_nota, d.customers?.whatsapp)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-ui)] border border-line-strong bg-panel px-4 text-sm font-medium transition-colors hover:bg-cream active:bg-line max-sm:px-1.5"
                >
                  <MessageCircle className="size-4" aria-hidden="true" />
                  Kirim WhatsApp
                </a>
                <a
                  href={`/struk/${d.struk_token}/invoice`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-[var(--radius-ui)] border border-line-strong bg-panel px-4 text-sm font-medium transition-colors hover:bg-cream active:bg-line max-sm:px-1.5"
                >
                  <FileText className="size-4" aria-hidden="true" />
                  Invoice
                </a>
              </div>

              {/* Aksi yang mengubah transaksi dipisah dari aksi struk; bila hanya satu yang tersedia, lebarnya penuh */}
              <div className="grid grid-cols-2 gap-2 border-t border-line pt-4 max-sm:[&>*]:gap-1.5 max-sm:[&>*]:text-[13px] empty:hidden [&>:only-child]:col-span-2">
                {d.status === "selesai" && d.status_bayar === "lunas" && bisaRetur.length ? (
                  <Button onClick={() => setReturOpen(true)} className="max-sm:px-1.5">
                    <Undo2 className="size-4" aria-hidden="true" />
                    Retur
                  </Button>
                ) : null}
                {canCancel && d.status === "selesai" && !adaRetur ? (
                  <Button variant="danger" className="max-sm:px-1.5" onClick={() => setCancelOpen(true)}>
                    <CircleX className="hidden size-4 sm:block" aria-hidden="true" />
                    Batalkan Transaksi
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}
        </DataState>
      </Dialog>

      <Dialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title={`Batalkan ${d?.no_nota ?? ""}`}
        size="sm"
        footer={
          <>
            <Button onClick={() => setCancelOpen(false)}>Kembali</Button>
            <Button variant="danger" onClick={cancel} loading={busy}>
              Batalkan Transaksi
            </Button>
          </>
        }
      >
        <p className="mb-3 rounded-[var(--radius-ui)] bg-warn-bg px-3 py-2 text-sm text-warn">
          Stok dikembalikan dan transaksi tidak dihitung di laporan. Pembatalan tercatat atas nama Anda dan tidak bisa diurungkan.
        </p>
        <Field label="Alasan Pembatalan" htmlFor="cancel-reason" error={cancelErr}>
          <Textarea id="cancel-reason" value={alasan} onChange={(e) => setAlasan(e.target.value)} placeholder="Contoh: salah input varian" autoFocus />
        </Field>
      </Dialog>
      {d ? (
        <ReturDialog
          open={returOpen}
          onClose={() => setReturOpen(false)}
          onDone={() => {
            setReturOpen(false);
            void load();
            onChanged?.();
          }}
          needPin={!canBatal}
          trx={{
            id: d.id,
            no_nota: d.no_nota,
            pajak: Number(d.pajak),
            items: bisaRetur,
            metodeBayar: d.payments.filter((p) => p.jenis !== "refund").map((p) => p.metode),
          }}
        />
      ) : null}
    </>
  );
}
