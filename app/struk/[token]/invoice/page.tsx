import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { rp, fmtDateTimeSec, waDisplay } from "@/lib/format";
import { diskonPersen, getReceipt, signedRp, siteOrigin, RECEIPT_TOKEN } from "@/lib/receipt";
import { QrCode } from "@/components/qr-code";
import { ReceiptActions } from "../receipt-client";

export const metadata: Metadata = { title: "Invoice", robots: { index: false } };

/** Invoice A4 dari transaksi yang sama dengan struk; dibuka lewat token struk tanpa login */
export default async function InvoicePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!RECEIPT_TOKEN.test(token)) notFound();
  const r = await getReceipt(token);
  if (!r) notFound();
  const t = r.transaksi;
  const noInvoice = `INV-${t.no_nota.replace(/^SS-/, "")}`;
  const kotor = Number(t.subtotal) + Number(t.diskon_item);
  const diskonTrx = Number(t.diskon_transaksi) + Number(t.diskon_voucher) + Number(t.diskon_poin ?? 0);
  const pembulatan = Number(t.pembulatan ?? 0);
  const bayar = r.payments.filter((p) => p.jenis !== "refund");
  const retur = r.payments.filter((p) => p.jenis === "refund");
  const invoiceLink = `${await siteOrigin()}/struk/${token}/invoice`;

  return (
    <main className="min-h-dvh bg-cream px-3 py-6 print:bg-white print:p-0">
      <style>{`@page { size: A4; margin: 14mm; } @media print { .no-print { display: none !important; } }`}</style>
      <article
        aria-label={`Invoice ${noInvoice}`}
        className="mx-auto max-w-[210mm] rounded-[var(--radius-ui)] border border-line bg-white p-8 text-[13px] leading-relaxed text-black print:max-w-none print:rounded-none print:border-0 print:p-0"
      >
        <header className="flex flex-col gap-4 border-b border-black pb-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            {r.toko.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={r.toko.logo_url} alt={r.toko.nama} width={200} height={48} className="mb-2 h-12 w-auto object-contain" />
            ) : (
              <p className="text-lg font-semibold">{r.toko.nama}</p>
            )}
            {r.toko.alamat ? <p>{r.toko.alamat}</p> : null}
            {r.toko.whatsapp ? <p>WA {waDisplay(r.toko.whatsapp)}</p> : null}
            {r.toko.instagram ? <p>IG {r.toko.instagram}</p> : null}
          </div>
          <div className="sm:text-right">
            <h1 className="text-2xl font-bold tracking-wide">INVOICE</h1>
            <dl className="mt-1 grid grid-cols-[auto_auto] justify-start gap-x-3 sm:justify-end">
              <dt className="text-left">No. Invoice</dt>
              <dd className="num font-semibold">{noInvoice}</dd>
              <dt className="text-left">No. Transaksi</dt>
              <dd className="num">{t.no_nota}</dd>
              <dt className="text-left">Tanggal</dt>
              <dd className="num">{fmtDateTimeSec(t.created_at)}</dd>
              <dt className="text-left">Status</dt>
              <dd className="font-semibold">{t.status === "batal" ? "DIBATALKAN" : Number(t.sisa) > 0 ? "BELUM LUNAS" : "LUNAS"}</dd>
            </dl>
          </div>
        </header>

        <section aria-label="Pelanggan Dan Staf" className="grid gap-4 py-4 sm:grid-cols-2">
          <div>
            <h2 className="text-xs font-semibold uppercase tracking-wide">Ditagihkan Kepada</h2>
            <p className="font-medium">{r.pelanggan?.nama ?? "Pelanggan Umum"}</p>
            {r.pelanggan?.whatsapp ? <p>WA {waDisplay(r.pelanggan.whatsapp)}</p> : null}
            {r.pelanggan?.alamat ? <p className="whitespace-pre-line">{r.pelanggan.alamat}</p> : null}
          </div>
          <div className="sm:text-right">
            <h2 className="text-xs font-semibold uppercase tracking-wide">Dilayani Oleh</h2>
            <p>{r.penjual ?? r.kasir ?? "-"}</p>
            {r.penjual && r.kasir && r.penjual !== r.kasir ? <p className="text-xs">Kasir: {r.kasir}</p> : null}
          </div>
        </section>

        <table className="w-full border-collapse">
          <thead>
            <tr className="border-y border-black text-left">
              <th scope="col" className="w-8 py-2 pr-2 font-semibold">No</th>
              <th scope="col" className="py-2 pr-2 font-semibold">Barang / Jasa</th>
              <th scope="col" className="py-2 pr-2 text-right font-semibold">Qty</th>
              <th scope="col" className="py-2 pr-2 text-right font-semibold">Harga</th>
              <th scope="col" className="py-2 pr-2 text-right font-semibold">Diskon</th>
              <th scope="col" className="py-2 text-right font-semibold">Jumlah</th>
            </tr>
          </thead>
          <tbody>
            {r.items.map((i, idx) => (
              <tr key={idx} className="border-b border-black/20 align-top">
                <td className="num py-2 pr-2">{idx + 1}</td>
                <td className="py-2 pr-2">
                  <p>
                    {i.nama}
                    {i.catatan ? <span className="text-xs italic"> ({i.catatan})</span> : null}
                  </p>
                  {i.label ? <p className="text-xs">{i.label}</p> : null}
                </td>
                <td className="num py-2 pr-2 text-right">{i.qty}</td>
                <td className="num py-2 pr-2 text-right">{rp(i.harga)}</td>
                <td className="num py-2 pr-2 text-right">{Number(i.diskon) ? `-${rp(i.diskon)} (${diskonPersen(Number(i.diskon), i.harga * i.qty)})` : "-"}</td>
                <td className="num py-2 text-right">{rp(i.harga * i.qty - Number(i.diskon))}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-4 flex flex-col-reverse gap-6 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex flex-col gap-3">
            <QrCode value={invoiceLink} caption={t.no_nota} className="w-28" />
            {t.catatan ? <p className="max-w-xs text-xs">Catatan: {t.catatan}</p> : null}
          </div>
          <dl className="grid w-full grid-cols-[1fr_auto] gap-x-6 gap-y-1 sm:w-80">
            <dt>Subtotal</dt>
            <dd className="num text-right">{rp(kotor)}</dd>
            {Number(t.diskon_item) ? (
              <>
                <dt>Diskon Barang {diskonPersen(Number(t.diskon_item), kotor)}</dt>
                <dd className="num text-right">-{rp(t.diskon_item)}</dd>
              </>
            ) : null}
            {diskonTrx ? (
              <>
                <dt>
                  Diskon Transaksi {diskonPersen(diskonTrx, kotor - Number(t.diskon_item))}
                  {r.voucher ? ` (voucher ${r.voucher})` : ""}
                </dt>
                <dd className="num text-right">-{rp(diskonTrx)}</dd>
              </>
            ) : null}
            {(r.charges ?? []).map((c, i) => (
              <div key={i} className="contents">
                <dt>
                  {c.nama}
                  {c.persen ? ` ${Number(c.persen)}%` : ""}
                </dt>
                <dd className="num text-right">{rp(c.nominal)}</dd>
              </div>
            ))}
            {pembulatan ? (
              <>
                <dt>Pembulatan</dt>
                <dd className="num text-right">{signedRp(pembulatan, rp)}</dd>
              </>
            ) : null}
            <dt className="border-t border-black pt-1 font-bold">TOTAL</dt>
            <dd className="num border-t border-black pt-1 text-right font-bold">{rp(t.total)}</dd>
            {bayar.map((p, i) => (
              <div key={`p${i}`} className="contents">
                <dt>
                  Dibayar {p.metode}
                  {p.referensi ? ` (${p.referensi})` : ""}
                </dt>
                <dd className="num text-right">{rp(p.jumlah)}</dd>
              </div>
            ))}
            {retur.map((p, i) => (
              <div key={`r${i}`} className="contents">
                <dt>
                  Retur {p.referensi ?? ""} ({p.metode})
                </dt>
                <dd className="num text-right">-{rp(Math.abs(Number(p.jumlah)))}</dd>
              </div>
            ))}
            {Number(t.sisa) > 0 ? (
              <>
                <dt className="font-semibold">Sisa Tagihan</dt>
                <dd className="num text-right font-semibold">{rp(t.sisa)}</dd>
              </>
            ) : null}
          </dl>
        </div>

        {r.toko.footer ? <p className="mt-8 whitespace-pre-line border-t border-black/20 pt-3 text-center text-xs">{r.toko.footer}</p> : null}
      </article>
      <ReceiptActions storeWa={r.toko.whatsapp} noNota={t.no_nota} />
    </main>
  );
}
