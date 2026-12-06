"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { rp, num, fmtDateTime, addDays } from "@/lib/format";
import { Card, DataState, ErrorState, LoadingRows, PayStatusTag, Tag, Table, td, tdR, th, thR } from "@/components/ui";
import { PageHead, PeriodFilter, Shell, usePeriod } from "@/components/dash/page-head";
import { DailyBarChart } from "@/components/dash/bar-chart";
import { TransactionDetail } from "@/components/trx/transaction-detail";

type Summary = {
  transaksi: number;
  penjualan_kotor: number;
  diskon: number;
  penjualan_bersih: number;
  item: number;
  hpp: number;
  laba_kotor: number;
  piutang: number;
  harga_beli_kosong: number;
};

export function Beranda() {
  const p = usePeriod("hari_ini");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [daily, setDaily] = useState<{ tanggal: string; nilai: number }[]>([]);
  const [top, setTop] = useState<{ nama: string; label: string | null; qty: number; bersih: number }[]>([]);
  const [low, setLow] = useState<{ variant_id: string; nama: string; warna: string | null; ukuran: string | null; sku: string; stok: number; stok_min: number }[]>([]);
  const [recent, setRecent] = useState<
    { id: string; no_nota: string; created_at: string; total: number; status: string; status_bayar: string; customers: { nama: string } | null }[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<string | null>(null);

  const { from, to } = p.range;
  const chartFrom = p.dates.from === p.dates.to ? addDays(p.dates.to, -13) : p.dates.from;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const sb = supabaseBrowser();
    const chartRange = { p_from: `${chartFrom}T00:00:00+07:00`, p_to: to };
    const [s, d, t, l, r] = await Promise.all([
      sb.rpc("report_summary", { p_from: from, p_to: to }),
      sb.rpc("report_daily", chartRange),
      sb.rpc("report_items", { p_from: from, p_to: to }).limit(5),
      sb.rpc("low_stock", { p_limit: 10 }),
      sb
        .from("transactions")
        .select("id,no_nota,created_at,total,status,status_bayar,customers(nama)")
        .order("created_at", { ascending: false })
        .limit(8),
    ]);
    setLoading(false);
    const err = s.error ?? d.error ?? t.error ?? l.error ?? r.error;
    if (err) return setError(errMsg(err));
    setSummary(s.data as Summary);
    // isi tanggal tanpa transaksi dengan 0 agar sumbu waktu jujur
    const map = new Map<string, number>(((d.data ?? []) as { tanggal: string; bersih: number }[]).map((x) => [x.tanggal, Number(x.bersih)]));
    const days: { tanggal: string; nilai: number }[] = [];
    for (let dt = chartFrom; dt <= p.dates.to; dt = addDays(dt, 1)) days.push({ tanggal: dt, nilai: map.get(dt) ?? 0 });
    setDaily(days);
    setTop((t.data ?? []) as typeof top);
    setLow((l.data ?? []) as typeof low);
    setRecent((r.data ?? []) as unknown as typeof recent);
  }, [from, to, chartFrom, p.dates.to]);

  useEffect(() => {
    void load();
  }, [load]);

  const figures: [string, string][] = summary
    ? [
        ["Penjualan bersih", rp(summary.penjualan_bersih)],
        ["Laba kotor", rp(summary.laba_kotor)],
        ["Transaksi", num(summary.transaksi)],
        ["Item terjual", num(summary.item)],
        ["Total piutang", rp(summary.piutang)],
      ]
    : [];

  return (
    <Shell>
      <PageHead title="Beranda">
        <PeriodFilter p={p} />
      </PageHead>

      {summary && summary.harga_beli_kosong > 0 ? (
        <div role="status" className="mb-4 flex flex-col gap-2 rounded-[var(--radius-ui)] bg-warn-bg px-4 py-3 text-sm text-warn sm:flex-row sm:items-center sm:justify-between">
          <span>
            {summary.harga_beli_kosong} varian belum punya harga beli (masih 0 atau 1). Laba kotor belum akurat sampai harga beli dilengkapi.
          </span>
          <Link href="/dashboard/produk?filter=harga_beli" className="font-semibold underline underline-offset-2">
            Lengkapi harga beli
          </Link>
        </div>
      ) : null}

      {error ? (
        <ErrorState message={error} onRetry={load} />
      ) : loading && !summary ? (
        <LoadingRows rows={3} />
      ) : (
        <>
          {/* Fokus layar: penjualan bersih & laba kotor periode ini */}
          <dl className="mb-5 grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-ui)] border border-line bg-line md:grid-cols-5">
            {figures.map(([k, v], i) => (
              <div key={k} className={`bg-panel px-4 py-3 ${i < 2 ? "md:py-4" : ""} ${i === figures.length - 1 ? "col-span-2 md:col-span-1" : ""}`}>
                <dt className="text-xs text-muted">{k}</dt>
                <dd className={`num font-semibold ${i < 2 ? "text-xl md:text-2xl" : "text-lg"}`}>{v}</dd>
              </div>
            ))}
          </dl>

          <div className="grid gap-4 lg:grid-cols-3">
            <Card title={`Penjualan bersih harian`} className="lg:col-span-2">
              {daily.every((d) => d.nilai === 0) ? (
                <p className="py-10 text-center text-sm text-muted">Belum ada penjualan di rentang ini.</p>
              ) : (
                <DailyBarChart data={daily} label="Grafik penjualan bersih per hari" />
              )}
            </Card>
            <Card title="5 produk terlaris">
              {top.length === 0 ? (
                <p className="text-sm text-muted">Belum ada produk terjual di periode ini.</p>
              ) : (
                <ol className="flex flex-col gap-2 text-sm">
                  {top.map((x, i) => (
                    <li key={i} className="flex items-baseline justify-between gap-2">
                      <span className="min-w-0">
                        <span className="num mr-2 text-muted">{i + 1}.</span>
                        <span className="font-medium">{x.nama}</span>
                        {x.label ? <span className="block pl-5 text-xs text-muted">{x.label}</span> : null}
                      </span>
                      <span className="num shrink-0 text-right">
                        {x.qty} pcs
                        <span className="block text-xs text-muted">{rp(x.bersih)}</span>
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            <Card
              title="Stok menipis & habis"
              action={
                <Link href="/dashboard/stok?filter=menipis" className="text-xs underline underline-offset-2">
                  Lihat semua
                </Link>
              }
            >
              {low.length === 0 ? (
                <p className="text-sm text-muted">Semua stok di atas batas minimum.</p>
              ) : (
                <ul className="flex flex-col gap-2 text-sm">
                  {low.map((v) => (
                    <li key={v.variant_id} className="flex items-center justify-between gap-2">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{v.nama}</span>
                        <span className="text-xs text-muted">{[v.warna, v.ukuran].filter(Boolean).join(" / ") || v.sku}</span>
                      </span>
                      {v.stok <= 0 ? <Tag tone="bad">Habis</Tag> : <Tag tone="warn">Sisa {v.stok} (min {v.stok_min})</Tag>}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card
              title="Transaksi terbaru"
              className="lg:col-span-2"
              action={
                <Link href="/dashboard/transaksi" className="text-xs underline underline-offset-2">
                  Semua transaksi
                </Link>
              }
            >
              <DataState loading={false} error={null} empty={!recent.length} emptyTitle="Belum ada transaksi">
                <Table className="border-0">
                  <thead>
                    <tr>
                      <th className={th}>No. Nota</th>
                      <th className={th}>Waktu</th>
                      <th className={th}>Pelanggan</th>
                      <th className={thR}>Total</th>
                      <th className={th}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recent.map((r) => (
                      <tr key={r.id}>
                        <td className={td}>
                          <button type="button" onClick={() => setDetail(r.id)} className="num font-medium underline underline-offset-2">
                            {r.no_nota}
                          </button>
                        </td>
                        <td className={td}>{fmtDateTime(r.created_at)}</td>
                        <td className={td}>{r.customers?.nama ?? "Umum"}</td>
                        <td className={tdR}>{rp(r.total)}</td>
                        <td className={td}>
                          <PayStatusTag status={r.status_bayar} trxStatus={r.status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
              </DataState>
            </Card>
          </div>
        </>
      )}
      <TransactionDetail id={detail} onClose={() => setDetail(null)} canCancel pelunasanHref="/kasir/pelunasan" onChanged={load} />
    </Shell>
  );
}
