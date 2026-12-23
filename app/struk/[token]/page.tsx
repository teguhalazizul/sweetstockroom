import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { fmtDate } from "@/lib/format";
import { diskonPersen, getReceipt, rpNota, signedRp, siteOrigin, RECEIPT_TOKEN } from "@/lib/receipt";
import { QrCode } from "@/components/qr-code";
import { montserrat } from "../font";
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
  const bayar = r.payments.filter((p) => p.jenis === "bayar");
  const pelunasan = r.payments.filter((p) => p.jenis === "pelunasan");
  const retur = r.payments.filter((p) => p.jenis === "refund");
  const diskonTrx = Number(t.diskon_transaksi) + Number(t.diskon_voucher) + Number(t.diskon_poin ?? 0);
  const hemat = Number(t.diskon_item) + diskonTrx;
  const pembulatan = Number(t.pembulatan ?? 0);
  const [tanggal, jam] = new Date(t.created_at).toLocaleString("sv-SE", { timeZone: "Asia/Jakarta" }).split(" ");
  // QR di struk membuka invoice transaksi ini
  const invoiceLink = `${await siteOrigin()}/struk/${token}/invoice`;

  const article = (
    <article
      aria-label={`Struk ${t.no_nota}`}
      className={`${montserrat.className} mx-auto bg-white text-[12px] font-medium leading-normal text-black ${printing ? "" : "rounded-[var(--radius-ui)] border border-line p-4 shadow-none sm:max-w-sm"}`}
    >
      <h1 className="sr-only">Struk {t.no_nota}</h1>
      <header className="text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={r.toko.logo_url ?? "/logo-simbol.svg"} alt="" className="mx-auto mb-3 mt-1 h-9 w-auto max-w-full object-contain" />
        {/* Logo unggahan sudah memuat nama toko */}
        {r.toko.logo_url ? null : <p className="text-[1.15em] lowercase">{r.toko.nama}</p>}
        {r.toko.alamat ? <p>{r.toko.alamat}</p> : null}
      </header>
      <Garis />
      <div className="flex justify-between gap-2">
        <div className="num">
          <p>{tanggal}</p>
          <p>{jam}</p>
        </div>
        <div className="text-right">
          <p>Kasir : {r.kasir ?? "-"}</p>
          {r.penjual && r.penjual !== r.kasir ? <p>Penjual : {r.penjual}</p> : null}
        </div>
      </div>
      <p className="num whitespace-nowrap">No. {t.no_nota}</p>
      {r.pelanggan ? <p>Pelanggan : {r.pelanggan.nama}</p> : null}
      {t.status === "batal" ? <p className="my-2 border border-black py-1 text-center font-bold">TRANSAKSI DIBATALKAN</p> : null}
      <Garis />
      <ul className="flex flex-col gap-2">
        {r.items.map((i, idx) => {
          const kotor = i.harga * i.qty;
          const diskon = Number(i.diskon);
          return (
            <li key={idx}>
              <p className="font-semibold">
                {[i.nama, i.label].filter(Boolean).join(" / ")}
                {i.catatan ? <span className="font-medium italic"> ({i.catatan})</span> : null}
              </p>
              <p className="num">
                {i.qty} x {rpNota(i.harga)}
              </p>
              <p className="num text-right">
                {diskon ? `Diskon(-${diskonPersen(diskon, kotor)}) ` : ""}
                {rpNota(kotor - diskon)}
              </p>
            </li>
          );
        })}
      </ul>
      <Garis />
      <p>Total QTY : {r.items.reduce((n, i) => n + i.qty, 0)}</p>
      <dl className="grid grid-cols-[1fr_auto] gap-x-2">
        <Baris label="Sub Total" nilai={rpNota(t.subtotal)} />
        {diskonTrx ? <Baris label={`Diskon(-${diskonPersen(diskonTrx, Number(t.subtotal))})${r.voucher ? ` ${r.voucher}` : ""}`} nilai={`-${rpNota(diskonTrx)}`} /> : null}
        {(r.charges ?? []).map((c, i) => (
          <Baris key={`c${i}`} label={`${c.nama}${c.persen ? ` ${Number(c.persen)}%` : ""}`} nilai={rpNota(c.nominal)} />
        ))}
        {pembulatan ? <Baris label="Pembulatan" nilai={signedRp(pembulatan, rpNota)} /> : null}
        <Baris label="Total" nilai={rpNota(t.total)} tebal />
        {bayar.map((p, i) => (
          <Baris key={`b${i}`} label={`Bayar(${p.metode})${p.referensi ? ` ${p.referensi}` : ""}`} nilai={rpNota(p.diterima ?? p.jumlah)} />
        ))}
        {pelunasan.map((p, i) => (
          <Baris key={`l${i}`} label={`Pelunasan(${p.metode}) ${fmtDate(p.created_at)}`} nilai={rpNota(p.diterima ?? p.jumlah)} />
        ))}
        <Baris label="Kembali" nilai={rpNota([...bayar, ...pelunasan].reduce((n, p) => n + Number(p.kembalian), 0))} />
        {Number(t.sisa) > 0 ? <Baris label="Sisa Tagihan" nilai={rpNota(t.sisa)} tebal /> : null}
        {retur.map((p, i) => (
          <Baris key={`r${i}`} label={`Retur(${p.metode}) ${p.referensi ?? ""}`} nilai={`-${rpNota(Math.abs(Number(p.jumlah)))}`} />
        ))}
        {hemat > 0 ? <Baris label="Anda Hemat" nilai={rpNota(hemat)} /> : null}
        {Number(t.poin_didapat ?? 0) > 0 ? <Baris label="Poin Didapat" nilai={`+${t.poin_didapat}`} /> : null}
        {Number(r.pelanggan?.poin ?? 0) > 0 ? <Baris label="Total Poin" nilai={String(r.pelanggan?.poin)} /> : null}
      </dl>
      {r.toko.footer ? <p className="mt-5 whitespace-pre-line text-center">{r.toko.footer}</p> : null}
      <QrCode value={invoiceLink} className="mx-auto mt-5 w-20" />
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

function Garis() {
  return <hr className="my-3 border-dashed border-black" />;
}

function Baris({ label, nilai, tebal }: { label: string; nilai: string; tebal?: boolean }) {
  return (
    <>
      <dt className={tebal ? "font-bold" : undefined}>{label}</dt>
      <dd className={`num text-right ${tebal ? "font-bold" : ""}`}>{nilai}</dd>
    </>
  );
}
