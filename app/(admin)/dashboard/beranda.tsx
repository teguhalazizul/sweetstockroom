"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, MapPin } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { UTAMA_ID } from "@/lib/cabang";
import { rp, num, addDays, wibRange, fmtDateTimeSec } from "@/lib/format";
import { cx } from "@/components/ui";
import { usePeriod } from "@/components/dash/page-head";
import { DailyBarChart } from "@/components/dash/bar-chart";
import { StEmpty, StError, StPanel, StPayStatus, StPeriodChips, StPill, StSkeleton, stTd, stTdR, stTh, stThR } from "@/components/dash/st";
import { TransactionDetail } from "@/components/trx/transaction-detail";
import { BarangPanel, StaffPanel, StokPanel, useBerandaReports } from "./beranda-reports";
import { ambilStokMenipis, ambilTransaksi, hitungHarian, hitungRingkasan, type LowRow } from "./beranda-lokasi";

/** Jumlah baris Daftar Transaksi di Beranda */
const RECENT = 10;

type Summary = {
  transaksi: number;
  penjualan_bersih: number;
  item: number;
  hpp: number;
  laba_kotor: number;
  harga_beli_kosong: number;
};

type Recent = {
  id: string;
  no_nota: string;
  created_at: string;
  total: number;
  status: string;
  status_bayar: string;
  nama_pelanggan: string | null;
  customers: { nama: string } | null;
  kasir: { nama: string } | null;
  penjual: { nama: string } | null;
};

const longDate = new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long", year: "numeric" });
const shortDate = new Intl.DateTimeFormat("id-ID", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
const ymdDate = (ymd: string) => new Date(`${ymd}T00:00:00Z`);

function periodText(from: string, to: string) {
  return from === to ? longDate.format(ymdDate(from)) : `${shortDate.format(ymdDate(from))} s.d. ${shortDate.format(ymdDate(to))}`;
}

function daysBetween(from: string, to: string) {
  return Math.round((ymdDate(to).getTime() - ymdDate(from).getTime()) / 86_400_000) + 1;
}

export function Beranda() {
  const p = usePeriod("hari_ini");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [prevBersih, setPrevBersih] = useState<number | null>(null);
  const [daily, setDaily] = useState<{ tanggal: string; nilai: number }[]>([]);
  const [top, setTop] = useState<{ nama: string; label: string | null; qty: number }[]>([]);
  const [produkTerjual, setProdukTerjual] = useState(0);
  const [low, setLow] = useState<LowRow[]>([]);
  const [recent, setRecent] = useState<Recent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<string | null>(null);

  /** "" = semua lokasi digabung */
  const [lokasi, setLokasi] = useState("");
  const [cabangs, setCabangs] = useState<Lokasi[]>([]);
  const urutan = useRef(0);

  useEffect(() => {
    void supabaseBrowser()
      .from("branches")
      .select("id,nama,aktif")
      .order("created_at")
      .then(({ data }) => setCabangs(data ?? []));
  }, []);

  function gantiLokasi(v: string) {
    if (v === lokasi) return;
    // kosongkan dulu supaya angka lokasi lama tidak tampil di bawah nama lokasi baru
    setSummary(null);
    setLokasi(v);
  }

  const { from, to } = p.range;
  const rep = useBerandaReports(from, to, lokasi);
  const single = p.dates.from === p.dates.to;
  const chartFrom = single ? addDays(p.dates.to, -6) : p.dates.from;
  const len = daysBetween(p.dates.from, p.dates.to);
  const prev = wibRange(addDays(p.dates.from, -len), addDays(p.dates.from, -1));
  const compareLabel = p.key === "hari_ini" ? "vs kemarin" : "vs periode sebelumnya";

  const load = useCallback(async () => {
    const no = ++urutan.current;
    setLoading(true);
    setError(null);
    const sb = supabaseBrowser();
    const recentQuery = sb
      .from("transactions")
      .select(
        "id,no_nota,created_at,total,status,status_bayar,nama_pelanggan,customers(nama),kasir:profiles!transactions_kasir_id_fkey(nama),penjual:profiles!transactions_penjual_id_fkey(nama)",
      )
      .gte("created_at", from)
      .lt("created_at", to);
    const recentLokasi = !lokasi ? recentQuery : lokasi === UTAMA_ID ? recentQuery.is("branch_id", null) : recentQuery.eq("branch_id", lokasi);
    // satu lokasi: transaksi diambil sekali untuk periode ini, periode pembanding, dan grafik
    const chartStart = `${chartFrom}T00:00:00+07:00`;
    const awal = Date.parse(chartStart) < Date.parse(prev.from) ? chartStart : prev.from;
    try {
      const [s, r, gabungan, satu] = await Promise.all([
        sb.rpc("report_summary", { p_from: from, p_to: to }),
        recentLokasi.order("created_at", { ascending: false }).limit(RECENT),
        lokasi
          ? null
          : Promise.all([
              sb.rpc("report_summary", { p_from: prev.from, p_to: prev.to }),
              sb.rpc("report_daily", { p_from: chartStart, p_to: to }),
              sb.rpc("report_items", { p_from: from, p_to: to }),
              sb.rpc("low_stock", { p_limit: 6 }),
            ]),
        lokasi ? Promise.all([ambilTransaksi(awal, to, lokasi), ambilStokMenipis(lokasi, 6)]) : null,
      ]);
      const err = s.error ?? r.error ?? gabungan?.find((x) => x.error)?.error;
      if (err) throw err;
      if (no !== urutan.current) return;

      const semua = s.data as Summary;
      let map: Map<string, number>;
      let items: { nama: string; label: string | null; qty: number }[];
      if (satu) {
        const [trx, menipis] = satu;
        const antara = (a: string, b: string) => trx.filter((t) => Date.parse(t.created_at) >= Date.parse(a) && Date.parse(t.created_at) < Date.parse(b));
        const { produk, ...ini } = hitungRingkasan(antara(from, to));
        // harga beli kosong dihitung per produk, tidak per lokasi
        setSummary({ ...ini, harga_beli_kosong: semua.harga_beli_kosong });
        setPrevBersih(hitungRingkasan(antara(prev.from, prev.to)).penjualan_bersih);
        map = hitungHarian(antara(chartStart, to));
        items = produk;
        setLow(menipis);
      } else {
        const [ps, d, t, l] = gabungan!;
        setSummary(semua);
        setPrevBersih(Number((ps.data as Summary).penjualan_bersih));
        map = new Map(((d.data ?? []) as { tanggal: string; bersih: number }[]).map((x) => [x.tanggal, Number(x.bersih)]));
        items = (t.data ?? []) as typeof items;
        setLow((l.data ?? []) as LowRow[]);
      }
      // isi tanggal tanpa transaksi dengan 0 agar sumbu waktu jujur
      const days: { tanggal: string; nilai: number }[] = [];
      for (let dt = chartFrom; dt <= p.dates.to; dt = addDays(dt, 1)) days.push({ tanggal: dt, nilai: map.get(dt) ?? 0 });
      setDaily(days);
      setProdukTerjual(items.length);
      setTop([...items].sort((a, b) => Number(b.qty) - Number(a.qty)).slice(0, 5));
      setRecent((r.data ?? []) as unknown as Recent[]);
    } catch (e) {
      if (no === urutan.current) setError(errMsg(e));
    } finally {
      if (no === urutan.current) setLoading(false);
    }
  }, [from, to, prev.from, prev.to, chartFrom, p.dates.to, lokasi]);

  useEffect(() => {
    void load();
  }, [load]);

  const bersih = Number(summary?.penjualan_bersih ?? 0);
  const delta = prevBersih && prevBersih > 0 ? ((bersih - prevBersih) / prevBersih) * 100 : null;
  const margin = bersih > 0 ? (Number(summary?.laba_kotor ?? 0) / bersih) * 100 : null;
  const pct = (v: number) => `${v.toFixed(1).replace(".", ",")}%`;

  return (
    <main className="w-full min-w-0 px-3 py-5 sm:px-6 sm:py-6 lg:px-8">
      {/* Bar kepala sama dengan PageHead di menu lain */}
      <div className="-mx-3 -mt-5 mb-5 border-b border-hairline bg-white px-3 py-4 sm:-mx-6 sm:-mt-6 sm:mb-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="flex items-start justify-between gap-3 sm:items-center">
          <div className="min-w-0">
            <h1 className="text-[22px] font-bold leading-8 tracking-[-0.2px] text-heading">Beranda</h1>
            <p className="text-sm text-subtle">{periodText(p.dates.from, p.dates.to)}</p>
          </div>
          <StPeriodChips p={p} />
        </div>
        {cabangs.length ? <LokasiTabs cabangs={cabangs} value={lokasi} onChange={gantiLokasi} /> : null}
      </div>

      {summary && summary.harga_beli_kosong > 0 ? (
        <div
          role="status"
          className="mb-5 flex items-center justify-between gap-3 rounded-[var(--radius-st-md)] border border-warn/20 bg-warn-bg py-1.5 pl-4 pr-1.5 sm:py-3 sm:pr-3"
        >
          <p className="flex min-w-0 items-start gap-2.5 text-sm text-warn">
            <AlertTriangle className="mt-0.5 hidden size-4 shrink-0 sm:block" aria-hidden="true" />
            <span>
              {num(summary.harga_beli_kosong)} varian belum ada harga beli
              <span className="hidden sm:inline">. Laba kotor belum akurat sampai harga beli dilengkapi.</span>
            </span>
          </p>
          <Link
            href="/dashboard/produk?filter=harga_beli"
            className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-[var(--radius-st)] px-3 text-xs font-semibold text-heading underline underline-offset-2 hv focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink sm:border sm:border-hairline sm:bg-white sm:px-4 sm:no-underline"
          >
            Lengkapi<span className="hidden sm:inline">&nbsp;Sekarang</span>
          </Link>
        </div>
      ) : null}

      {error ? (
        <StError message={error} onRetry={load} />
      ) : loading && !summary ? (
        <StSkeleton rows={4} label="Memuat Ringkasan" />
      ) : summary ? (
        <>
          {/* Ringkasan periode: penjualan bersih jadi angka utama */}
          <dl className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
            <Kpi label="Penjualan" value={rp(bersih)}>
              {delta === null ? (
                <span className="text-subtle">Belum ada pembanding</span>
              ) : (
                <span className={delta >= 0 ? "text-ok" : "text-danger"}>
                  {delta >= 0 ? "+" : "−"}
                  {pct(Math.abs(delta))} {compareLabel}
                </span>
              )}
            </Kpi>
            <Kpi label="Transaksi" value={num(summary.transaksi)}>
              {summary.transaksi ? `rata-rata ${rp(Math.round(bersih / Number(summary.transaksi)))}` : "Belum Ada Transaksi"}
            </Kpi>
            <Kpi label="Item Terjual" value={num(summary.item)}>
              unit dari {num(produkTerjual)} jenis produk
            </Kpi>
            <Kpi label="Laba Kotor" value={rp(summary.laba_kotor)} valueClass="text-ok">
              {margin === null ? "Margin -" : `Margin ${pct(margin)}`}
            </Kpi>
          </dl>

          {/* Urutan: ringkasan, daftar transaksi, penjualan staff, produk & stok, laporan, grafik harian paling bawah */}
          <div className="flex flex-col gap-4">
            <StPanel
              title="Daftar Transaksi"
              aside={
                <Link href="/dashboard/laporan?tab=transaksi" className="inline-flex min-h-11 items-center font-medium text-ink underline underline-offset-2 hover:decoration-2 hover:text-hover lg:min-h-0">
                  Semua Transaksi
                </Link>
              }
            >
              <p className="-mt-3 mb-4 text-xs text-subtle">{periodText(p.dates.from, p.dates.to)} · {recent.length >= RECENT ? `${RECENT} transaksi terbaru` : `${recent.length} transaksi`}</p>
              {recent.length === 0 ? (
                <StEmpty>Belum ada transaksi di periode ini.</StEmpty>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] border-separate border-spacing-0 [&_td]:whitespace-nowrap [&_th]:whitespace-nowrap">
                    <thead>
                      <tr>
                        <th scope="col" className={stTh}>Tanggal</th>
                        <th scope="col" className={stTh}>No. Transaksi</th>
                        <th scope="col" className={stTh}>Pelanggan</th>
                        <th scope="col" className={stTh}>Staff</th>
                        <th scope="col" className={stTh}>Status</th>
                        <th scope="col" className={stThR}>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recent.map((r) => (
                        <tr key={r.id}>
                          <td className={`${stTd} num`}>{fmtDateTimeSec(r.created_at)}</td>
                          <td className={stTd}>
                            <button
                              type="button"
                              onClick={() => setDetail(r.id)}
                              className="num rounded-[6px] font-medium text-heading underline decoration-hairline underline-offset-4 hover:text-hover hover:decoration-current focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                            >
                              {r.no_nota}
                            </button>
                          </td>
                          <td className={stTd}>{r.customers?.nama ?? r.nama_pelanggan ?? "Umum"}</td>
                          <td className={stTd}>{r.penjual?.nama ?? r.kasir?.nama ?? "-"}</td>
                          <td className={stTd}>
                            <StPayStatus status={r.status_bayar} trxStatus={r.status} />
                          </td>
                          <td className={`${stTdR} font-semibold`}>{rp(r.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </StPanel>

            <StaffPanel r={rep} periodText={periodText(p.dates.from, p.dates.to)} />

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
            <StPanel title="5 Produk Terlaris" className="lg:col-span-2">
              {top.length === 0 ? (
                <StEmpty>Belum ada produk terjual di periode ini.</StEmpty>
              ) : (
                <ol className="flex flex-col">
                  {top.map((x, i) => (
                    <li key={i} className="flex items-baseline justify-between gap-3 border-b border-hairline py-2.5 text-sm last:border-0">
                      <span className="min-w-0">
                        <span className="num mr-1 text-subtle">{i + 1}.</span>
                        <span className="text-heading">{x.nama}</span>
                        {x.label ? <span className="text-subtle"> · {x.label}</span> : null}
                      </span>
                      <span className="num shrink-0 font-semibold">{num(x.qty)} terjual</span>
                    </li>
                  ))}
                </ol>
              )}
            </StPanel>
            <StPanel
              title="Stok Menipis & Habis"
              aside={
                <Link href={lokasi ? `/dashboard/cabang/barang?cabang=${lokasi}` : "/dashboard/stok?filter=menipis"} className="inline-flex min-h-11 items-center font-medium text-ink underline underline-offset-2 hover:decoration-2 hover:text-hover lg:min-h-0">
                  Lihat Semua
                </Link>
              }
              className="lg:col-span-3"
            >
              {low.length === 0 ? (
                <StEmpty>Semua stok di atas batas minimum.</StEmpty>
              ) : (
                <ul className="flex flex-col">
                  {low.map((v) => (
                    <li key={v.variant_id} className="flex items-center justify-between gap-3 border-b border-hairline py-2.5 last:border-0">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">
                          {v.nama}
                          {v.warna || v.ukuran ? <span className="font-normal"> · {[v.warna, v.ukuran].filter(Boolean).join(" / ")}</span> : null}
                        </span>
                        <span className="num block text-xs text-subtle">SKU: {v.sku}</span>
                      </span>
                      {v.stok <= 0 ? <StPill tone="bad">Habis</StPill> : <StPill tone="warn">Sisa {v.stok}</StPill>}
                    </li>
                  ))}
                </ul>
              )}
            </StPanel>

            </div>

            <BarangPanel r={rep} periodText={periodText(p.dates.from, p.dates.to)} />
            <StokPanel r={rep} lokasi={lokasi} periodText={periodText(p.dates.from, p.dates.to)} />

            <StPanel
              title={single ? "Penjualan Harian (7 Hari Terakhir)" : "Penjualan Harian"}
              aside="Dalam Rupiah"
              
            >
              {daily.every((x) => x.nilai === 0) ? (
                <StEmpty>Belum ada penjualan di rentang ini.</StEmpty>
              ) : (
                <DailyBarChart data={daily} theme="stitch" label="Grafik Penjualan Bersih Per Hari" />
              )}
            </StPanel>

          </div>
        </>
      ) : null}

      <TransactionDetail
        id={detail}
        onClose={() => setDetail(null)}
        canCancel
        onChanged={() => {
          void load();
          void rep.load();
        }}
      />
    </main>
  );
}

type Lokasi = { id: string; nama: string; aktif: boolean };

/** Pilihan lokasi satu klik; bila lokasinya banyak, barisnya digeser ke samping */
function LokasiTabs({ cabangs, value, onChange }: { cabangs: Lokasi[]; value: string; onChange: (v: string) => void }) {
  const opsi = [
    { id: "", nama: "Semua Lokasi" },
    { id: UTAMA_ID, nama: "Toko Utama" },
    ...cabangs.map((c) => ({ id: c.id, nama: c.aktif ? c.nama : `${c.nama} (Arsip)` })),
  ];
  return (
    <div className="mt-4 flex items-center gap-3 border-t border-hairline pt-4">
      <span className="hidden shrink-0 items-center gap-1.5 text-sm font-medium text-heading sm:flex">
        <MapPin className="size-4" aria-hidden="true" />
        Lokasi
      </span>
      <div role="radiogroup" aria-label="Lokasi" className="-m-1 flex min-w-0 gap-1.5 overflow-x-auto p-1 [scrollbar-width:none]">
        {opsi.map((o) => (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={value === o.id}
            onClick={() => onChange(o.id)}
            className={cx(
              "inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-[8px] border px-4 text-sm font-medium transition-colors duration-[120ms] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink lg:min-h-10",
              value === o.id ? "border-btn bg-btn text-ink" : "border-hairline bg-white text-heading hv",
            )}
          >
            {o.nama}
          </button>
        ))}
      </div>
    </div>
  );
}

function Kpi({
  label,
  value,
  children,
  valueClass,
  className,
}: {
  label: string;
  value: string;
  children?: React.ReactNode;
  valueClass?: string;
  className?: string;
}) {
  return (
    <div className={cx("rounded-[var(--radius-st-md)] border border-hairline bg-white px-4 py-3.5", className)}>
      <dt className="text-xs text-subtle">{label}</dt>
      <dd
        className={cx(
          "num mt-1 text-[clamp(16px,4.6vw,22px)] font-bold leading-7 tracking-[-0.2px] [overflow-wrap:anywhere]",
          valueClass,
        )}
      >
        {value}
      </dd>
      {children ? <dd className="mt-1 text-xs text-subtle">{children}</dd> : null}
    </div>
  );
}
