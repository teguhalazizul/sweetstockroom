import { Fragment } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { rp, fmtDateTime, fmtDate, waDisplay } from "@/lib/format";
import { PrintSheet, ReceiptActions } from "./receipt-client";

export const metadata: Metadata = { title: "Struk", robots: { index: false } };

type Receipt = {
  transaksi: {
    no_nota: string;
    created_at: string;
    subtotal: number;
    diskon_item: number;
    diskon_transaksi: number;
    diskon_voucher: number;
    total: number;
    dibayar: number;
    sisa: number;
    status_bayar: string;
    status: string;
    catatan: string | null;
  };
  kasir: string | null;
  /** null bila migrasi penjual belum dijalankan */
  penjual?: string | null;
  pelanggan: { nama: string; whatsapp: string | null } | null;
  voucher: string | null;
  /** pajak, biaya, ongkir per jenis */
  charges?: { jenis: string; nama: string; persen: number | null; nominal: number }[];
  items: { nama: string; label: string | null; qty: number; harga: number; diskon: number; total: number; catatan: string | null }[];
  payments: { metode: string; jumlah: number; diterima: number | null; kembalian: number; jenis: string; referensi: string | null; created_at: string }[];
  toko: { nama: string; alamat: string | null; whatsapp: string | null; instagram: string | null; logo_url: string | null; footer: string | null; ukuran_kertas: "58" | "80" };
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function StrukPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ print?: string }>;
}) {
  const { token } = await params;
  const sp = await searchParams;
  if (!UUID.test(token)) notFound();

  // Struk publik dibaca lewat RPC get_receipt (token acak, tanpa login)
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false },
  });
  const { data, error } = await sb.rpc("get_receipt", { p_token: token });
  if (error) throw new Error("Struk tidak bisa dimuat. Coba muat ulang halaman.");
  if (!data) notFound();
  const r = data as Receipt;
  const t = r.transaksi;
  const lebar = r.toko.ukuran_kertas === "58" ? 58 : 80;
  const printing = sp.print === "1";
  const pelunasan = r.payments.filter((p) => p.jenis === "pelunasan");
  const diskonTotal = Number(t.diskon_item) + Number(t.diskon_transaksi) + Number(t.diskon_voucher);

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
          <dt>No</dt>
          <dd className="text-right font-semibold">{t.no_nota}</dd>
          <dt>Tanggal</dt>
          <dd className="text-right">{fmtDateTime(t.created_at)}</dd>
          <dt>Kasir</dt>
          <dd className="text-right">{r.kasir ?? "-"}</dd>
          {r.penjual && r.penjual !== r.kasir ? (
            <>
              <dt>Dilayani oleh</dt>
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
                {i.nama}
                {i.label ? ` (${i.label})` : ""}
              </p>
              <p className="flex justify-between">
                <span className="num">
                  {i.qty} x {rp(i.harga)}
                </span>
                <span className="num">{rp(i.harga * i.qty)}</span>
              </p>
              {Number(i.diskon) ? (
                <p className="flex justify-between">
                  <span>Diskon</span>
                  <span className="num">-{rp(i.diskon)}</span>
                </p>
              ) : null}
              {i.catatan ? <p className="italic">{i.catatan}</p> : null}
            </li>
          ))}
        </ul>
        <hr className="my-2 border-dashed border-black" />
        <dl className="grid grid-cols-[1fr_auto] gap-x-2">
          <dt>Subtotal</dt>
          <dd className="num text-right">{rp(Number(t.subtotal) + Number(t.diskon_item))}</dd>
          {diskonTotal ? (
            <>
              <dt>Total diskon{r.voucher ? ` (voucher ${r.voucher})` : ""}</dt>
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
          <dt className="text-[14px] font-bold">TOTAL</dt>
          <dd className="num text-right text-[14px] font-bold">{rp(t.total)}</dd>
          {r.payments
            .filter((p) => p.jenis === "bayar")
            .map((p, i) => (
              <PaymentRow key={i} p={p} />
            ))}
          {pelunasan.length ? <dt className="col-span-2 mt-1 font-semibold">Pelunasan</dt> : null}
          {pelunasan.map((p, i) => (
            <PaymentRow key={`l${i}`} p={p} withDate />
          ))}

        </dl>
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
      <ReceiptActions storeWa={r.toko.whatsapp} noNota={t.no_nota} />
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
