import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { fmtDate, waDisplay } from "@/lib/format";
import { diskonPersen, getReceipt, nomorInvoice, rpNota, signedRp, siteOrigin, RECEIPT_TOKEN } from "@/lib/receipt";
import { QrCode } from "@/components/qr-code";
import { montserrat } from "../../font";
import { ReceiptActions } from "../receipt-client";

export const metadata: Metadata = { title: "Invoice", robots: { index: false } };

const GARIS = "border-[#96B5C7]";
/** 6282247657515 -> +62 822-4765-7515 */
const waToko = (wa: string) => wa.replace(/^62(\d{3})(\d{4})(\d+)$/, "+62 $1-$2-$3");
/** Ukuran lensa selalu dua angka desimal dan bertanda: -1.50, +0.75 */
const ukuran = (v: number | null) => (v === null ? "" : `${Number(v) > 0 ? "+" : ""}${Number(v).toFixed(2)}`);

/** Invoice A4 dari transaksi yang sama dengan struk; dibuka lewat token struk tanpa login */
export default async function InvoicePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!RECEIPT_TOKEN.test(token)) notFound();
  const r = await getReceipt(token);
  if (!r) notFound();
  const t = r.transaksi;
  const noInvoice = nomorInvoice(t.no_nota);
  const diskonTrx = Number(t.diskon_transaksi) + Number(t.diskon_voucher) + Number(t.diskon_poin ?? 0);
  const pembulatan = Number(t.pembulatan ?? 0);
  const metode = [...new Set(r.payments.filter((p) => p.jenis !== "refund").map((p) => p.metode))];
  const retur = r.payments.filter((p) => p.jenis === "refund");
  const charges = r.charges ?? [];
  const adaRincian = diskonTrx > 0 || charges.length > 0 || pembulatan !== 0;
  const tanggal = new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "2-digit", month: "long", year: "numeric" }).format(new Date(t.created_at));
  const invoiceLink = `${await siteOrigin()}/struk/${token}/invoice`;
  const rx = r.resep;
  const rekening = [
    ["No. Rek", r.toko.rekening_no],
    ["Nama Akun", r.toko.rekening_nama],
    ["Bank", r.toko.rekening_bank],
  ].filter(([, v]) => v);

  return (
    <main className="min-h-dvh bg-cream px-3 py-6 print:min-h-0 print:bg-white print:p-0">
      <style>{`@page { size: A4; margin: 12mm; } @media print { .no-print { display: none !important; } article { print-color-adjust: exact; -webkit-print-color-adjust: exact; } }`}</style>
      <article
        aria-label={`Invoice ${noInvoice}`}
        className={`${montserrat.className} mx-auto flex max-w-[210mm] flex-col rounded-[var(--radius-ui)] border border-line bg-white p-5 text-[13px] font-medium leading-normal text-[#212121] sm:min-h-[285mm] sm:p-10 print:min-h-[270mm] print:max-w-none print:rounded-none print:border-0 print:p-0`}
      >
        <header className="flex items-center justify-between gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={r.toko.logo_url ?? "/logo.svg"} alt={r.toko.nama} className="h-5 w-auto min-w-0 object-contain object-left sm:h-8 print:h-8" />
          <h1 className="text-xl font-bold sm:text-3xl print:text-3xl">INVOICE</h1>
        </header>

        <section aria-label="Toko Dan Invoice" className={`mt-10 grid grid-cols-2 gap-4 border-b pb-4 sm:grid-cols-[1.2fr_1.3fr_1fr_auto] print:grid-cols-[1.2fr_1.3fr_1fr_auto] ${GARIS}`}>
          <Info judul={<span className="lowercase">{r.toko.nama}</span>}>{r.toko.alamat ? <p className="whitespace-pre-line">{r.toko.alamat}</p> : null}</Info>
          {r.toko.instagram || r.toko.whatsapp ? (
            <Info judul="Kontak">
              {r.toko.instagram ? <p>@{r.toko.instagram}</p> : null}
              {r.toko.whatsapp ? <p>{waToko(r.toko.whatsapp)} (WA)</p> : null}
            </Info>
          ) : (
            <div className="hidden sm:block print:block" />
          )}
          <Info judul="Tanggal Invoice">{tanggal}</Info>
          <Info judul="Invoice">
            <p className="num whitespace-nowrap">{noInvoice}</p>
          </Info>
        </section>

        <section aria-label="Pelanggan" className={`grid grid-cols-2 gap-4 border-b py-4 ${GARIS}`}>
          <Info judul="Tagihan Untuk">
            <p>{r.pelanggan?.nama ?? "Pelanggan Umum"}</p>
            {r.pelanggan?.alamat ? <p className="whitespace-pre-line">{r.pelanggan.alamat}</p> : null}
          </Info>
          {r.pelanggan?.whatsapp ? <Info judul="Kontak">{waDisplay(r.pelanggan.whatsapp)}</Info> : null}
        </section>

        {t.status === "batal" ? <p className="mt-4 border border-bad py-1 text-center font-bold text-bad">TRANSAKSI DIBATALKAN</p> : null}

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-[10px] sm:text-[13px] print:text-[13px] [&_td:not(:last-child)]:pr-2 [&_th:not(:last-child)]:pr-2">
            <thead>
              <tr className={`border-b text-left ${GARIS}`}>
                <th scope="col" className="py-2 font-bold">Produk</th>
                <th scope="col" className="py-2 font-bold sm:w-[13%] print:w-[13%]">Jumlah</th>
                <th scope="col" className="py-2 font-bold sm:w-[14%] print:w-[14%]">Harga</th>
                <th scope="col" className="py-2 font-bold sm:w-[13%] print:w-[13%]">Diskon</th>
                <th scope="col" className="py-2 font-bold sm:w-[14%] print:w-[14%]">Subtotal</th>
              </tr>
            </thead>
            <tbody>
              {r.items.map((i, idx) => (
                <tr key={idx} className="align-top [&>td]:pt-4">
                  <td>
                    {[i.nama, i.label].filter(Boolean).join(" - ")}
                    {i.catatan ? <span className="italic"> ({i.catatan})</span> : null}
                  </td>
                  <td className="num">{i.qty}</td>
                  <td className="num whitespace-nowrap">{rpNota(i.harga)}</td>
                  <td className="num">{diskonPersen(Number(i.diskon), i.harga * i.qty)}</td>
                  <td className="num whitespace-nowrap">{rpNota(i.harga * i.qty - Number(i.diskon))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <section aria-label="Pembayaran" className={`mt-16 grid grid-cols-[1fr_1.5fr] gap-4 border-y py-3 ${GARIS}`}>
          <div>
            <p>Metode Bayar</p>
            <p>{metode.join(", ") || "-"}</p>
          </div>
          <dl className="grid grid-cols-[1fr_auto] gap-x-4">
            <dt className="col-span-2">
              QTY <span className="num ml-5">{r.items.reduce((n, i) => n + i.qty, 0)}</span>
            </dt>
            {adaRincian ? <Baris label="Subtotal" nilai={rpNota(t.subtotal)} /> : null}
            {diskonTrx ? <Baris label={`Diskon ${diskonPersen(diskonTrx, Number(t.subtotal))}${r.voucher ? ` (voucher ${r.voucher})` : ""}`} nilai={`-${rpNota(diskonTrx)}`} /> : null}
            {charges.map((c, i) => (
              <Baris key={i} label={`${c.nama}${c.persen ? ` ${Number(c.persen)}%` : ""}`} nilai={rpNota(c.nominal)} />
            ))}
            {pembulatan ? <Baris label="Pembulatan" nilai={signedRp(pembulatan, rpNota)} /> : null}
            <Baris label="TOTAL" nilai={rpNota(t.total)} tebal />
            {Number(t.sisa) > 0 ? <Baris label="Sisa Tagihan" nilai={rpNota(t.sisa)} tebal /> : null}
            {retur.map((p, i) => (
              <Baris key={`r${i}`} label={`Retur ${p.referensi ?? ""} (${fmtDate(p.created_at)})`} nilai={`-${rpNota(Math.abs(Number(p.jumlah)))}`} />
            ))}
          </dl>
        </section>

        {rx ? (
          <table aria-label="Resep" className="mt-3 w-full table-fixed border-collapse text-left">
            <tbody>
              <tr>
                <th scope="row" className="py-2 font-bold">R / OD</th>
                <td className="num">{ukuran(rx.od_sph)}</td>
                <td className="num">{ukuran(rx.od_cyl)}</td>
                <td className="num">{rx.od_axis ?? ""}</td>
                <td className="num">{ukuran(rx.od_add)}</td>
                <td className="num">{rx.pd === null ? "" : Number(rx.pd)}</td>
              </tr>
              <tr>
                <td />
                {["SPH", "CYL", "AXIS", "ADD", "PD"].map((h) => (
                  <th key={h} scope="col" className="py-2 font-bold">{h}</th>
                ))}
              </tr>
              <tr>
                <th scope="row" className="py-2 font-bold">L / OS</th>
                <td className="num">{ukuran(rx.os_sph)}</td>
                <td className="num">{ukuran(rx.os_cyl)}</td>
                <td className="num">{rx.os_axis ?? ""}</td>
                <td className="num">{ukuran(rx.os_add)}</td>
                <td />
              </tr>
            </tbody>
          </table>
        ) : null}
        {t.catatan ? <p className="mt-4">Catatan: {t.catatan}</p> : null}

        <footer className="mt-auto flex items-end justify-between gap-6 pt-12 [break-inside:avoid]">
          <div>
            <p className={`italic ${rekening.length ? "border-b border-black/30 pb-1.5" : ""}`}>
              Invoice ini diterbitkan secara elektronik dan sah tanpa stempel dan tanda tangan basah. Untuk autentikasi invoice, silakan scan QR code yang ada di pojok kanan bawah.
            </p>
            {rekening.length ? (
              <>
                <h2 className="mb-1.5 mt-3 font-bold">Info Pembayaran</h2>
                <dl className="grid grid-cols-[auto_1fr] gap-x-8">
                  {rekening.map(([k, v]) => (
                    <div key={k} className="contents">
                      <dt className="font-bold">{k}</dt>
                      <dd className="num">{v}</dd>
                    </div>
                  ))}
                </dl>
              </>
            ) : null}
          </div>
          <div className="shrink-0 text-right">
            <QrCode value={invoiceLink} className="ml-auto w-20" />
            <p className="mt-6 font-bold">Tanda Tangan</p>
            <p className="lowercase">{r.toko.nama}</p>
          </div>
        </footer>
      </article>
      <ReceiptActions storeWa={r.toko.whatsapp} noNota={t.no_nota} />
    </main>
  );
}

function Info({ judul, children }: { judul: ReactNode; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <h2 className="font-bold">{judul}</h2>
      {children}
    </div>
  );
}

function Baris({ label, nilai, tebal }: { label: string; nilai: string; tebal?: boolean }) {
  return (
    <>
      <dt className={tebal ? "font-bold" : undefined}>{label}</dt>
      <dd className={`num text-right ${tebal ? "font-bold" : ""}`}>{nilai}</dd>
    </>
  );
}
