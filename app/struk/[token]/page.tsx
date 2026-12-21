import { Fragment } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { rp, fmtDateTimeSec, fmtDate, waDisplay } from "@/lib/format";
import { diskonPersen, getReceipt, itemName, signedRp, siteOrigin, RECEIPT_TOKEN, type Receipt } from "@/lib/receipt";
import { QrCode } from "@/components/qr-code";
import { PrintSheet, ReceiptActions } from "./receipt-client";

export const metadata: Metadata = { title: "Struk", robots: { index: false } };

export default async function StrukPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ print?: string }>;
}) {
  const { token } = await params;
  const sp = await searchParams;
  if (!RECEIPT_TOKEN.test(token)) notFound();

  // Struk publik dibaca lewat RPC get_receipt (token acak, tanpa login)
  const r = await getReceipt(token);
  if (!r) notFound();
  const t = r.transaksi;
  const lebar = r.toko.ukuran_kertas === "58" ? 58 : 80;
  const printing = sp.print === "1";
  const pelunasan = r.payments.filter((p) => p.jenis === "pelunasan");
  const diskonTotal = Number(t.diskon_item) + Number(t.diskon_transaksi) + Number(t.diskon_voucher) + Number(t.diskon_poin ?? 0);
  const pembulatan = Number(t.pembulatan ?? 0);
  const kotor = Number(t.subtotal) + Number(t.diskon_item);
  const retur = r.payments.filter((p) => p.jenis === "refund");
  // QR di struk membuka invoice transaksi ini
  const invoiceLink = `${await siteOrigin()}/struk/${token}/invoice`;

  const article = (
      <article
        aria-label={`Struk ${t.no_nota}`}
        className={`mx-auto bg-white text-[12px] leading-snug text-black ${printing ? "" : "rounded-[var(--radius-ui)] border border-line p-4 shadow-none sm:max-w-sm"}`}
      >
        <h1 className="sr-only">Struk {t.no_nota}</h1>
        <header className="text-center">
          {r.toko.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={r.toko.logo_url} alt={r.toko.nama} width={160} height={48} className="mx-auto mb-1 h-12 w-auto object-contain" />
          ) : (
            <p className="text-sm font-semibold lowercase tracking-wide">{r.toko.nama}</p>
          )}
          {r.toko.alamat ? <p>{r.toko.alamat}</p> : null}
          {r.toko.whatsapp ? <p>WA {waDisplay(r.toko.whatsapp)}</p> : null}
          {r.toko.instagram ? <p>IG {r.toko.instagram}</p> : null}
        </header>
        <hr className="my-2 border-dashed border-black" />
        <dl className="grid grid-cols-[auto_1fr] gap-x-2">
          <dt>No. Transaksi</dt>
          <dd className="text-right font-semibold">{t.no_nota}</dd>
          <dt>Tanggal</dt>
          <dd className="text-right">{fmtDateTimeSec(t.created_at)}</dd>
          <dt>Kasir</dt>
          <dd className="text-right">{r.kasir ?? "-"}</dd>
          {r.penjual && r.penjual !== r.kasir ? (
            <>
              <dt>Dilayani Oleh</dt>
              <dd className="text-right">{r.penjual}</dd>
            </>
          ) : null}
          {r.pelanggan ? (
            <>
              <dt>Pelanggan</dt>
              <dd className="text-right">{r.pelanggan.nama}</dd>
            </>
          ) : null}
        </dl>
        {t.status === "batal" ? <p className="my-2 border border-black py-1 text-center font-bold">TRANSAKSI DIBATALKAN</p> : null}
        <hr className="my-2 border-dashed border-black" />
        <ul className="flex flex-col gap-1.5">
          {r.items.map((i, idx) => (
            <li key={idx}>
              <p>
                {itemName(i)}
                {i.catatan ? <span className="italic"> ({i.catatan})</span> : null}
              </p>
              <p className="flex justify-between">
                <span className="num">
                  {i.qty} x {rp(i.harga)}
                </span>
                <span className="num">{rp(i.harga * i.qty)}</span>
              </p>
              {Number(i.diskon) ? (
                <p className="flex justify-between">
                  <span>Diskon{diskonPersen(Number(i.diskon), i.harga * i.qty) ? ` ${diskonPersen(Number(i.diskon), i.harga * i.qty)}` : ""}</span>
                  <span className="num">-{rp(i.diskon)}</span>
                </p>
              ) : null}
            </li>
          ))}
        </ul>
        <hr className="my-2 border-dashed border-black" />
        <dl className="grid grid-cols-[1fr_auto] gap-x-2">
          <dt>Subtotal</dt>
          <dd className="num text-right">{rp(kotor)}</dd>
          {diskonTotal ? (
            <>
              <dt>
                Total Diskon {diskonPersen(diskonTotal, kotor)}
                {r.voucher ? ` (voucher ${r.voucher})` : ""}
              </dt>
              <dd className="num text-right">-{rp(diskonTotal)}</dd>
            </>
          ) : null}
          {(r.charges ?? []).map((c, i) => (
            <Fragment key={`c${i}`}>
              <dt>
                {c.nama}
                {c.persen ? ` ${Number(c.persen)}%` : ""}
              </dt>
              <dd className="num text-right">{rp(c.nominal)}</dd>
            </Fragment>
          ))}
          {pembulatan ? (
            <>
              <dt>Pembulatan</dt>
              <dd className="num text-right">{signedRp(pembulatan, rp)}</dd>
            </>
          ) : null}
          <dt className="font-bold">TOTAL</dt>
          <dd className="num text-right font-bold">{rp(t.total)}</dd>
          {r.payments
            .filter((p) => p.jenis === "bayar")
            .map((p, i) => (
              <PaymentRow key={i} p={p} />
            ))}
          {pelunasan.length ? <dt className="col-span-2 mt-1 font-semibold">Pelunasan</dt> : null}
          {pelunasan.map((p, i) => (
            <PaymentRow key={`l${i}`} p={p} withDate />
          ))}
          {retur.length ? <dt className="col-span-2 mt-1 font-semibold">Retur</dt> : null}
          {retur.map((p, i) => (
            <Fragment key={`r${i}`}>
              <dt>
                {p.referensi ?? "Retur"} {fmtDate(p.created_at)} ({p.metode})
              </dt>
              <dd className="num text-right">-{rp(Math.abs(Number(p.jumlah)))}</dd>
            </Fragment>
          ))}

        </dl>
        {Number(t.poin_didapat ?? 0) > 0 || Number(r.pelanggan?.poin ?? 0) > 0 ? (
          <>
            <hr className="my-2 border-dashed border-black" />
            <dl className="grid grid-cols-[1fr_auto] gap-x-2">
              {Number(t.poin_didapat ?? 0) > 0 ? (
                <>
                  <dt>Poin Didapat</dt>
                  <dd className="num text-right">+{t.poin_didapat}</dd>
                </>
              ) : null}
              {Number(r.pelanggan?.poin ?? 0) > 0 ? (
                <>
                  <dt>Total Poin</dt>
                  <dd className="num text-right">{r.pelanggan?.poin}</dd>
                </>
              ) : null}
            </dl>
          </>
        ) : null}
        <hr className="my-2 border-dashed border-black" />
        <QrCode value={invoiceLink} caption={t.no_nota} className="mx-auto w-28" />
        <p className="mt-0.5 text-center text-[10px]">Pindai untuk melihat invoice</p>
        {r.toko.footer ? (
          <>
            <hr className="my-2 border-dashed border-black" />
            <p className="whitespace-pre-line text-center">{r.toko.footer}</p>
          </>
        ) : null}
      </article>
  );

  // Saat dicetak, lebar kertas, huruf, dan salinan mengikuti printer struk yang dipilih di PC ini
  if (printing) {
    return (
      <main className="bg-white">
        <PrintSheet fallbackLebar={lebar}>{article}</PrintSheet>
      </main>
    );
  }
  return (
    <main className="min-h-dvh bg-cream px-3 py-6">
      <style>{`@page { size: ${lebar}mm auto; margin: 0; } @media print { body { background: #fff; } }`}</style>
      {article}
      <ReceiptActions storeWa={r.toko.whatsapp} noNota={t.no_nota} invoiceHref={`/struk/${token}/invoice`} />
    </main>
  );
}

function PaymentRow({ p, withDate }: { p: Receipt["payments"][number]; withDate?: boolean }) {
  return (
    <>
      <dt>
        {p.metode}
        {withDate ? ` ${fmtDate(p.created_at)}` : ""}
        {p.referensi ? ` (${p.referensi})` : ""}
      </dt>
      <dd className="num text-right">{rp(p.diterima ?? p.jumlah)}</dd>
      {Number(p.kembalian) > 0 ? (
        <>
          <dt>Kembalian</dt>
          <dd className="num text-right">{rp(p.kembalian)}</dd>
        </>
      ) : null}
    </>
  );
}
