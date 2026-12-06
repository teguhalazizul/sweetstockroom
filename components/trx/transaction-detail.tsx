"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Printer, Link2, MessageCircle } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { rp, fmtDateTime, fmtDate, waDisplay } from "@/lib/format";
import { printReceipt, receiptUrl, waShareUrl } from "@/lib/print";
import { ORDER_STATUS } from "@/lib/types";
import { Button, Dialog, Field, Textarea, DataState, PayStatusTag, Tag, toast } from "@/components/ui";

type Detail = {
  id: string;
  no_nota: string;
  created_at: string;
  subtotal: number;
  diskon_item: number;
  diskon_transaksi: number;
  diskon_voucher: number;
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
  kasir: { nama: string } | null;
  pembatal: { nama: string } | null;
  transaction_items: { id: string; nama_produk: string; label_varian: string | null; sku: string | null; qty: number; harga_jual: number; diskon_item: number; diskon_alokasi: number; total: number; catatan: string | null }[];
  payments: { id: string; metode: string; jumlah: number; diterima: number | null; kembalian: number; referensi: string | null; jenis: string; created_at: string }[];
  orders: { id: string; status: string; estimasi_ambil: string | null } | null;
};

const SELECT =
  "id,no_nota,created_at,subtotal,diskon_item,diskon_transaksi,diskon_voucher,total,dibayar,sisa,status,status_bayar,catatan,alasan_batal,dibatalkan_at,struk_token,customers(id,nama,whatsapp),kasir:profiles!transactions_kasir_id_fkey(nama),pembatal:profiles!transactions_dibatalkan_oleh_fkey(nama),transaction_items(id,nama_produk,label_varian,sku,qty,harga_jual,diskon_item,diskon_alokasi,total,catatan),payments(id,metode,jumlah,diterima,kembalian,referensi,jenis,created_at),orders(id,status,estimasi_ambil)";

export function TransactionDetail({
  id,
  onClose,
  canCancel,
  pelunasanHref,
  onChanged,
}: {
  id: string | null;
  onClose: () => void;
  canCancel: boolean;
  pelunasanHref?: string;
  onChanged?: () => void;
}) {
  const [d, setD] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [alasan, setAlasan] = useState("");
  const [busy, setBusy] = useState(false);
  const [cancelErr, setCancelErr] = useState<string | null>(null);

  async function load() {
    if (!id) return;
    setLoading(true);
    setError(null);
    const { data, error } = await supabaseBrowser().from("transactions").select(SELECT).eq("id", id).single();
    setLoading(false);
    if (error) return setError(errMsg(error));
    setD(data as unknown as Detail);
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
  return (
    <>
      <Dialog open={!cancelOpen} onClose={onClose} title={d ? d.no_nota : "Detail transaksi"} side>
        <DataState loading={loading} error={error} empty={!d && !loading} onRetry={load} emptyTitle="Transaksi tidak ditemukan">
          {d ? (
            <div className="flex flex-col gap-4 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <PayStatusTag status={d.status_bayar} trxStatus={d.status} />
                {d.orders ? <Tag>Pesanan: {ORDER_STATUS[d.orders.status]}</Tag> : null}
              </div>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                <dt className="text-muted">Tanggal</dt>
                <dd>{fmtDateTime(d.created_at)}</dd>
                <dt className="text-muted">Kasir</dt>
                <dd>{d.kasir?.nama ?? "-"}</dd>
                <dt className="text-muted">Pelanggan</dt>
                <dd>{d.customers ? `${d.customers.nama} (${waDisplay(d.customers.whatsapp)})` : "Umum"}</dd>
                {d.orders?.estimasi_ambil ? (
                  <>
                    <dt className="text-muted">Estimasi ambil</dt>
                    <dd>{fmtDate(d.orders.estimasi_ambil)}</dd>
                  </>
                ) : null}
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
                        {Number(i.diskon_item) ? <p className="text-xs text-accent">Diskon item {rp(i.diskon_item)}</p> : null}
                        {i.catatan ? <p className="text-xs italic text-muted">{i.catatan}</p> : null}
                      </div>
                      <p className="num shrink-0">{rp(Number(i.total) + Number(i.diskon_alokasi))}</p>
                    </li>
                  ))}
                </ul>
              </div>

              <dl className="grid grid-cols-[1fr_auto] gap-y-1">
                <dt className="text-muted">Subtotal</dt>
                <dd className="num text-right">{rp(Number(d.subtotal) + Number(d.diskon_item))}</dd>
                <dt className="text-muted">Diskon item</dt>
                <dd className="num text-right">-{rp(d.diskon_item)}</dd>
                <dt className="text-muted">Diskon transaksi</dt>
                <dd className="num text-right">-{rp(d.diskon_transaksi)}</dd>
                {Number(d.diskon_voucher) ? (
                  <>
                    <dt className="text-muted">Voucher</dt>
                    <dd className="num text-right">-{rp(d.diskon_voucher)}</dd>
                  </>
                ) : null}
                <dt className="font-semibold">Total</dt>
                <dd className="num text-right font-semibold">{rp(d.total)}</dd>
                <dt className="text-muted">Dibayar</dt>
                <dd className="num text-right">{rp(d.dibayar)}</dd>
                <dt className="text-muted">Sisa</dt>
                <dd className={`num text-right ${Number(d.sisa) > 0 ? "font-semibold text-warn" : ""}`}>{rp(d.sisa)}</dd>
              </dl>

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
                            {p.metode} {p.jenis === "pelunasan" ? <Tag>Pelunasan</Tag> : null}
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

              <div className="flex flex-wrap gap-2 border-t border-line pt-4">
                <Button onClick={() => printReceipt(d.struk_token)}>
                  <Printer className="size-4" aria-hidden="true" />
                  Cetak ulang struk
                </Button>
                <Button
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
                  Salin link struk
                </Button>
                <a
                  href={waShareUrl(d.struk_token, d.no_nota, d.customers?.whatsapp)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-ui)] border border-line-strong bg-panel px-4 text-sm font-medium hover:bg-cream"
                >
                  <MessageCircle className="size-4" aria-hidden="true" />
                  Kirim WhatsApp
                </a>
                {pelunasanHref && d.status === "selesai" && Number(d.sisa) > 0 ? (
                  <Link
                    href={`${pelunasanHref}?nota=${encodeURIComponent(d.no_nota)}`}
                    className="inline-flex min-h-11 items-center rounded-[var(--radius-ui)] bg-ink px-4 text-sm font-medium text-white hover:bg-ink-soft"
                  >
                    Terima pelunasan
                  </Link>
                ) : null}
                {canCancel && d.status === "selesai" ? (
                  <Button variant="danger" onClick={() => setCancelOpen(true)} className="sm:ml-auto">
                    Batalkan transaksi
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
              Batalkan transaksi
            </Button>
          </>
        }
      >
        <p className="mb-3 rounded-[var(--radius-ui)] bg-warn-bg px-3 py-2 text-sm text-warn">
          Stok dikembalikan dan transaksi tidak dihitung di laporan. Pembatalan tercatat atas nama Anda dan tidak bisa diurungkan.
        </p>
        <Field label="Alasan pembatalan" htmlFor="cancel-reason" error={cancelErr}>
          <Textarea id="cancel-reason" value={alasan} onChange={(e) => setAlasan(e.target.value)} placeholder="Contoh: salah input varian" autoFocus />
        </Field>
      </Dialog>
    </>
  );
}
