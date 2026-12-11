"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown, Download, Info } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { fmtDate, rp } from "@/lib/format";
import { DataState, cx, toast } from "@/components/ui";
import { PageHead, PeriodFilter, Shell, usePeriod } from "@/components/dash/page-head";
import { StPagination, StSortTh, stBtnOutline, stBtnPrimary, stDataTd, type SortState } from "@/components/dash/st";
import { TransactionDetail } from "@/components/trx/transaction-detail";

type Items = { qty: number; total: number; transaction_item_costs: { harga_beli: number } | null }[];
type Trx = { id: string; no_nota: string; created_at: string; total: number; sisa: number; status: string; transaction_items: Items };
type Pay = { id: string; jenis: "bayar" | "pelunasan" | "refund"; jumlah: number; created_at: string; transactions: Trx };
type Cash = { id: string; tanggal: string; jenis: "masuk" | "keluar"; kategori: string; nominal: number; catatan: string | null };

type Kategori = "Penjualan" | "Pelunasan Piutang" | "Refund" | "Pemasukan Lain" | "Pengeluaran Lain";
/** Satu baris rincian: pembayaran/transaksi kasir, atau catatan Keuangan (trxId null) */
type Row = { id: string; trxId: string | null; waktu: string; kategori: Kategori; nominal: number; hpp: number; catatan: string; belumLunas: boolean };
type SortKey = "waktu" | "kategori" | "nominal" | "hpp" | "catatan";

const KATEGORI: Kategori[] = ["Penjualan", "Pelunasan Piutang", "Refund", "Pemasukan Lain", "Pengeluaran Lain"];
const PENJUALAN = new Set<Kategori>(["Penjualan", "Pelunasan Piutang", "Refund"]);
const hppOf = (items: Items) => items.reduce((s, i) => s + Number(i.transaction_item_costs?.harga_beli ?? 0) * i.qty, 0);
const angka = (n: number) => new Intl.NumberFormat("id-ID").format(Math.round(n));
const neg = (n: number) => (n < 0 ? `-${rp(-n)}` : rp(n));

/**
 * Laporan Laba Rugi.
 * Penjualan & HPP dari kasir. Bawaan (basis kas): pemasukan dihitung saat uang diterima; pembayaran sebagian
 * dan pelunasan piutang masuk di tanggal pembayarannya, dengan HPP sebanding porsi yang dibayar.
 * "Tampilkan pemasukan sebelum piutang dibayar": seluruh nilai transaksi masuk di tanggal transaksi.
 * Pemasukan & pengeluaran lain dari Transaksi > Keuangan (cash_entries).
 */
export function LabaRugi() {
  const p = usePeriod("hari_ini");
  const { from, to } = p.range;
  const [akrual, setAkrual] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [hargaKosong, setHargaKosong] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pilih, setPilih] = useState<Set<Kategori>>(new Set(KATEGORI));
  const [sort, setSort] = useState<SortState<SortKey>>({ key: "waktu", dir: 1 });
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [rincian, setRincian] = useState(false);
  const [detail, setDetail] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    const sb = supabaseBrowser();
    const trxCols = "id,no_nota,created_at,total,sisa,status,transaction_items(qty,total,transaction_item_costs(harga_beli))";
    const out: Row[] = [];
    for (let off = 0; ; off += 1000) {
      const res = akrual
        ? await sb.from("transactions").select(trxCols).eq("status", "selesai").gte("created_at", from).lt("created_at", to).order("created_at").range(off, off + 999)
        : await sb
            .from("payments")
            .select(`id,jenis,jumlah,created_at,transactions!inner(${trxCols})`)
            .eq("transactions.status", "selesai")
            .gte("created_at", from)
            .lt("created_at", to)
            .order("created_at")
            .range(off, off + 999);
      if (res.error) {
        setLoading(false);
        return setError(errMsg(res.error));
      }
      const data = (res.data ?? []) as unknown[];
      if (akrual) {
        for (const t of data as Trx[]) {
          out.push({ id: t.id, trxId: t.id, waktu: t.created_at, kategori: "Penjualan", nominal: Number(t.total), hpp: hppOf(t.transaction_items), catatan: t.no_nota, belumLunas: Number(t.sisa) > 0 });
        }
      } else {
        for (const pay of data as Pay[]) {
          const t = pay.transactions;
          const total = Number(t.total);
          const nominal = pay.jenis === "refund" ? -Number(pay.jumlah) : Number(pay.jumlah);
          out.push({
            id: pay.id,
            trxId: t.id,
            waktu: pay.created_at,
            kategori: pay.jenis === "pelunasan" ? "Pelunasan Piutang" : pay.jenis === "refund" ? "Refund" : "Penjualan",
            nominal,
            hpp: total > 0 ? (hppOf(t.transaction_items) * nominal) / total : 0,
            catatan: t.no_nota,
            belumLunas: Number(t.sisa) > 0,
          });
        }
      }
      if (data.length < 1000) break;
    }

    const [cash, sum] = await Promise.all([
      sb.from("cash_entries").select("id,tanggal,jenis,kategori,nominal,catatan").gte("tanggal", p.dates.from).lte("tanggal", p.dates.to).order("tanggal").limit(10000),
      sb.rpc("report_summary", { p_from: from, p_to: to }),
    ]);
    if (cash.error) {
      setLoading(false);
      return setError(errMsg(cash.error));
    }
    for (const c of (cash.data ?? []) as Cash[]) {
      const n = Number(c.nominal);
      out.push({
        id: `kas-${c.id}`,
        trxId: null,
        waktu: c.tanggal,
        kategori: c.jenis === "masuk" ? "Pemasukan Lain" : "Pengeluaran Lain",
        nominal: c.jenis === "masuk" ? n : -n,
        hpp: 0,
        catatan: [c.kategori, c.catatan].filter(Boolean).join(": "),
        belumLunas: false,
      });
    }
    setHargaKosong(Number((sum.data as { harga_beli_kosong?: number } | null)?.harga_beli_kosong ?? 0));
    setRows(out);
    setLoading(false);
  }
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to, akrual]);

  const jual = rows.filter((r) => PENJUALAN.has(r.kategori));
  const penjualan = jual.reduce((s, r) => s + r.nominal, 0);
  const hpp = jual.reduce((s, r) => s + r.hpp, 0);
  const labaKotor = penjualan - hpp;
  const pemasukanLain = rows.filter((r) => r.kategori === "Pemasukan Lain").reduce((s, r) => s + r.nominal, 0);
  const pengeluaranLain = -rows.filter((r) => r.kategori === "Pengeluaran Lain").reduce((s, r) => s + r.nominal, 0);
  const totalPemasukan = penjualan + pemasukanLain;
  const totalPengeluaran = hpp + pengeluaranLain;
  const labaBersih = totalPemasukan - totalPengeluaran;
  const margin = penjualan > 0 ? `${((labaKotor / penjualan) * 100).toFixed(1).replace(".", ",")}%` : "-";
  const adaKategori = KATEGORI.filter((k) => rows.some((r) => r.kategori === k) || k === "Penjualan");

  // Rincian pemasukan/pengeluaran lain per kategori Keuangan
  const perKategori = (k: Kategori) => {
    const m = new Map<string, number>();
    for (const r of rows.filter((x) => x.kategori === k)) {
      const nama = r.catatan.split(": ")[0];
      m.set(nama, (m.get(nama) ?? 0) + Math.abs(r.nominal));
    }
    return [...m].sort((a, b) => b[1] - a[1]);
  };

  const filtered = useMemo(() => {
    const list = rows.filter((r) => pilih.has(r.kategori));
    const val = (r: Row): string | number =>
      sort.key === "waktu" ? r.waktu : sort.key === "kategori" ? r.kategori : sort.key === "nominal" ? r.nominal : sort.key === "hpp" ? r.hpp : r.catatan;
    return [...list].sort((a, b) => {
      const x = val(a);
      const y = val(b);
      return (x < y ? -1 : x > y ? 1 : 0) * sort.dir;
    });
  }, [rows, pilih, sort]);

  useEffect(() => setPage(1), [pilih, size, from, to, akrual]);
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const current = Math.min(page, pages);
  const shown = filtered.slice((current - 1) * size, current * size);
  const periode = `${fmtDate(from)} - ${fmtDate(new Date(new Date(to).getTime() - 1))}`;

  async function exportXlsx() {
    try {
      const XLSX = await import("xlsx");
      const ringkas = [
        ["Laporan Laba Rugi", periode],
        ["Basis", akrual ? "Pemasukan dihitung saat transaksi (termasuk piutang)" : "Pemasukan dihitung saat dibayar"],
        [],
        ["Penjualan", Math.round(penjualan)],
        ["Pemasukan Lain", Math.round(pemasukanLain)],
        ["Total Pemasukan", Math.round(totalPemasukan)],
        ["Harga Pokok Penjualan", Math.round(hpp)],
        ["Pengeluaran Lain", Math.round(pengeluaranLain)],
        ["Total Pengeluaran", Math.round(totalPengeluaran)],
        ["Laba Kotor", Math.round(labaKotor)],
        ["Laba Bersih", Math.round(labaBersih)],
        [],
        ["Tanggal", "Kategori", "Nominal", "HPP", "Catatan"],
        ...filtered.map((r) => [fmtDate(r.waktu), r.kategori, Math.round(r.nominal), Math.round(r.hpp), r.catatan]),
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(ringkas), "LABA RUGI");
      XLSX.writeFile(wb, `laba-rugi-${from.slice(0, 10)}_${to.slice(0, 10)}.xlsx`);
      toast.ok("Laporan laba rugi diunduh.");
    } catch (e) {
      toast.bad(errMsg(e));
    }
  }

  function togglePilih(k: Kategori) {
    setPilih((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  }

  const v = (n: number) => (loading ? "–" : rp(n));

  return (
    <Shell>
      <PageHead title="Laba Rugi" crumbs={["Laporan"]}>
        <PeriodFilter p={p} />
      </PageHead>

      <section aria-label="Pengaturan laporan" className="mb-4 rounded-[var(--radius-st-md)] border border-line bg-panel p-4">
        <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm text-heading sm:items-center">
          <input type="checkbox" checked={akrual} onChange={(e) => setAkrual(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-[#e11d74] sm:mt-0" />
          <span>
            <span className="font-medium">Tampilkan pemasukan sebelum piutang dibayar</span>
            <span className="block text-xs text-muted">
              {akrual
                ? "Seluruh nilai transaksi dihitung di tanggal transaksi, walau belum lunas."
                : "Pemasukan dihitung saat uang diterima. Pelunasan piutang masuk di tanggal pelunasannya."}
            </span>
          </span>
        </label>
      </section>

      {!loading && hargaKosong > 0 ? (
        <p role="note" className="mb-4 rounded-[var(--radius-st-md)] border border-[#f5d9a8] bg-[#fff8eb] px-4 py-3 text-sm text-[#653e00]">
          {angka(hargaKosong)} barang belum punya harga dasar, jadi HPP bisa lebih kecil dan laba terlihat lebih besar dari aslinya.{" "}
          <Link href="/dashboard/produk?filter=harga_beli" className="font-semibold underline underline-offset-2">
            Lengkapi harga dasar
          </Link>
        </p>
      ) : null}

      {/* Ringkasan */}
      <section aria-label="Ringkasan laba rugi" className="mb-4 rounded-[var(--radius-st-md)] border border-line bg-panel p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted">{periode}</p>
          <button type="button" aria-expanded={rincian} onClick={() => setRincian((x) => !x)} className={stBtnOutline}>
            <Info className="size-4" aria-hidden="true" />
            Rincian Perhitungan
            <ChevronDown className={cx("size-4 transition-transform", rincian && "rotate-180")} aria-hidden="true" />
          </button>
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(220px,1fr)_3fr]">
          <div className="rounded-[var(--radius-st-md)] bg-[#f3f4f6] px-4 py-4">
            <p className="text-sm text-[#4b5563]">Laba Bersih</p>
            <p className={cx("num mt-1 text-[clamp(22px,5vw,28px)] font-bold leading-9", labaBersih < 0 ? "text-[#b3261e]" : "text-heading")}>{loading ? "–" : neg(labaBersih)}</p>
            <p className="mt-1 text-xs text-muted">
              Laba kotor {loading ? "–" : neg(labaKotor)} · Margin {loading ? "–" : margin}
            </p>
          </div>
          <dl className="grid grid-flow-col grid-cols-2 grid-rows-3 gap-x-6 gap-y-4 sm:grid-flow-row sm:grid-cols-3 sm:grid-rows-none">
            <Stat label="Total Pemasukan" value={v(totalPemasukan)} />
            <Stat label="Penjualan" value={v(penjualan)} tone="ok" />
            <Stat label="Pemasukan Lain" value={v(pemasukanLain)} tone="ok" />
            <Stat label="Total Pengeluaran" value={v(totalPengeluaran)} />
            <Stat label="Harga Pokok Penjualan" value={v(hpp)} tone="bad" />
            <Stat label="Pengeluaran Lain" value={v(pengeluaranLain)} tone="bad" />
          </dl>
        </div>
        {rincian ? (
          <div className="mt-4 rounded-[var(--radius-st)] border border-line bg-cream px-4 py-3 text-sm leading-6 text-heading">
            <p>
              <strong>Laba Bersih</strong> = Total Pemasukan - Total Pengeluaran = Laba Kotor + Pemasukan Lain - Pengeluaran Lain.
            </p>
            <p>
              <strong>Laba Kotor</strong> = Penjualan - Harga Pokok Penjualan (HPP).
            </p>
            <p>
              <strong>Penjualan</strong>{" "}
              {akrual ? "= total transaksi selesai di periode ini, termasuk yang belum lunas." : "= uang yang diterima di periode ini: pembayaran transaksi dan pelunasan piutang, dikurangi refund."}
            </p>
            <p>
              <strong>HPP</strong> = harga dasar barang yang tercatat saat transaksi
              {akrual ? "." : ", sebanding dengan porsi tagihan yang dibayar."} Transaksi yang dibatalkan tidak dihitung.
            </p>
            <p>
              <strong>Pemasukan dan Pengeluaran Lain</strong> diambil dari{" "}
              <Link href="/dashboard/keuangan" className="font-medium text-rose underline-offset-2 hover:underline">
                Transaksi &gt; Keuangan
              </Link>
              . Pembelian barang ke supplier tidak dihitung sebagai pengeluaran di sini; biayanya masuk lewat HPP saat barang terjual.
            </p>
            {(["Pemasukan Lain", "Pengeluaran Lain"] as const).map((k) => {
              const list = perKategori(k);
              return list.length ? (
                <div key={k} className="mt-2">
                  <p className="font-semibold">{k}</p>
                  <ul className="mt-0.5">
                    {list.map(([nama, n]) => (
                      <li key={nama} className="flex justify-between gap-4 pl-3 text-[#4b5563]">
                        <span>{nama}</span>
                        <span className="num">{rp(n)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null;
            })}
          </div>
        ) : null}
      </section>

      {/* Rincian data */}
      <section aria-label="Data laba rugi" className="min-w-0 rounded-[var(--radius-st-md)] border border-line bg-panel">
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5">
          <div>
            <p className="text-sm font-semibold text-heading">{periode}</p>
            <p className="mt-0.5 text-sm text-muted">Data berasal dari transaksi kasir dan menu Keuangan.</p>
            <fieldset className="mt-3 flex flex-wrap gap-x-6 gap-y-1">
              <legend className="sr-only">Tampilkan kategori</legend>
              {adaKategori.map((k) => (
                <label key={k} className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-heading lg:min-h-9">
                  <input type="checkbox" checked={pilih.has(k)} onChange={() => togglePilih(k)} className="size-5 accent-[#e11d74]" />
                  {k}
                </label>
              ))}
            </fieldset>
          </div>
          <button type="button" onClick={exportXlsx} disabled={loading || !rows.length} className={cx(stBtnPrimary, "shrink-0 sm:min-w-36")}>
            <Download className="size-4" aria-hidden="true" />
            Export
          </button>
        </div>
        <DataState
          loading={loading}
          error={error}
          empty={!filtered.length}
          onRetry={load}
          emptyTitle={rows.length ? "Tidak ada data di kategori yang dipilih" : "Belum ada data untuk periode ini"}
          emptyText={rows.length ? "Centang kategori lain." : "Coba pilih periode lain."}
        >
          <div className="min-w-0 overflow-x-auto border-t border-line">
            <table className="w-full min-w-[720px] border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <StSortTh k="waktu" label="Tanggal" sort={sort} onSort={setSort} className="pl-4 sm:pl-5" />
                  <StSortTh k="kategori" label="Kategori" sort={sort} onSort={setSort} />
                  <StSortTh k="nominal" label="Nominal (Rp)" sort={sort} onSort={setSort} right />
                  <StSortTh k="hpp" label="HPP (Rp)" sort={sort} onSort={setSort} right />
                  <StSortTh k="catatan" label="Catatan" sort={sort} onSort={setSort} className="pr-4 sm:pr-5" />
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id}>
                    <td className={cx(stDataTd, "num whitespace-nowrap pl-4 text-heading sm:pl-5")}>{fmtDate(r.waktu)}</td>
                    <td className={cx(stDataTd, "whitespace-nowrap")}>{r.kategori}</td>
                    <td className={cx(stDataTd, "num text-right font-medium", r.nominal < 0 ? "text-[#b3261e]" : "text-[#005320]")}>{angka(r.nominal)}</td>
                    <td className={cx(stDataTd, "num text-right", r.trxId ? "text-[#b3261e]" : "text-muted")}>{r.trxId ? angka(r.hpp) : "-"}</td>
                    <td className={cx(stDataTd, "pr-4 sm:pr-5")}>
                      {r.trxId ? (
                        <>
                          <button
                            type="button"
                            onClick={() => setDetail(r.trxId)}
                            className="num min-h-11 whitespace-nowrap font-medium text-rose underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose lg:min-h-0"
                          >
                            {r.catatan}
                          </button>
                          {akrual && r.belumLunas ? <span className="ml-2 text-xs text-[#653e00]">belum lunas</span> : null}
                        </>
                      ) : (
                        <span className="text-heading">{r.catatan}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-semibold text-heading">
                  <td colSpan={2} className="border-t border-line bg-[#f9fafb] py-3 pl-4 sm:pl-5">
                    Total
                  </td>
                  <td className="num border-t border-line bg-[#f9fafb] px-2.5 py-3 text-right">{neg(filtered.reduce((s, r) => s + r.nominal, 0))}</td>
                  <td className="num border-t border-line bg-[#f9fafb] px-2.5 py-3 text-right">{rp(filtered.reduce((s, r) => s + r.hpp, 0))}</td>
                  <td className="border-t border-line bg-[#f9fafb] py-3 pr-4 sm:pr-5" />
                </tr>
              </tfoot>
            </table>
          </div>
          <StPagination page={current} pages={pages} total={filtered.length} size={size} noun="data" onPage={setPage} onSize={setSize} />
        </DataState>
      </section>

      <TransactionDetail id={detail} onClose={() => setDetail(null)} canCancel onChanged={load} />
    </Shell>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "ok" | "bad" }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-[#4b5563]">{label}</dt>
      <dd className={cx("num mt-1 text-base font-semibold [overflow-wrap:anywhere]", tone === "ok" ? "text-[#005320]" : tone === "bad" ? "text-[#b3261e]" : "text-heading")}>{value}</dd>
    </div>
  );
}
