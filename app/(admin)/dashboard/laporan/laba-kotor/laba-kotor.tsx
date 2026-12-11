"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown, Download, Info } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { fmtDate, rp } from "@/lib/format";
import { DataState, cx, toast } from "@/components/ui";
import { PageHead, PeriodFilter, Shell, usePeriod } from "@/components/dash/page-head";
import { StInfoTip, StPagination, StSortTh, stBtnOutline, stBtnPrimary, stDataTd, type SortState } from "@/components/dash/st";
import { TransactionDetail } from "@/components/trx/transaction-detail";

type Items = { qty: number; total: number; transaction_item_costs: { harga_beli: number } | null }[];
type Trx = { id: string; no_nota: string; created_at: string; total: number; sisa: number; status: string; transaction_items: Items };
type Pay = { id: string; jenis: "bayar" | "pelunasan" | "refund"; jumlah: number; created_at: string; transactions: Trx };

type Kategori = "Penjualan" | "Pelunasan Piutang" | "Refund";
type Row = { id: string; trxId: string; waktu: string; kategori: Kategori; nominal: number; hpp: number; nota: string; belumLunas: boolean };
type SortKey = "waktu" | "kategori" | "nominal" | "hpp" | "nota";

const KATEGORI: Kategori[] = ["Penjualan", "Pelunasan Piutang", "Refund"];
const hppOf = (items: Items) => items.reduce((s, i) => s + Number(i.transaction_item_costs?.harga_beli ?? 0) * i.qty, 0);
const angka = (n: number) => new Intl.NumberFormat("id-ID").format(Math.round(n));

/**
 * Laporan Laba Kotor.
 * Bawaan (basis kas): pemasukan dihitung saat uang diterima. Pembayaran sebagian dan pelunasan piutang
 * masuk di tanggal pembayarannya, dengan HPP sebanding porsi yang dibayar.
 * "Tampilkan pemasukan sebelum piutang dibayar": seluruh nilai transaksi masuk di tanggal transaksi.
 */
export function LabaKotor() {
  const p = usePeriod("hari_ini");
  const { from, to } = p.range;
  const [akrual, setAkrual] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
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
          out.push({ id: t.id, trxId: t.id, waktu: t.created_at, kategori: "Penjualan", nominal: Number(t.total), hpp: hppOf(t.transaction_items), nota: t.no_nota, belumLunas: Number(t.sisa) > 0 });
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
            nota: t.no_nota,
            belumLunas: Number(t.sisa) > 0,
          });
        }
      }
      if (data.length < 1000) break;
    }
    setRows(out);
    setLoading(false);
  }
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to, akrual]);

  const penjualan = rows.reduce((s, r) => s + r.nominal, 0);
  const hpp = rows.reduce((s, r) => s + r.hpp, 0);
  const laba = penjualan - hpp;
  const margin = penjualan > 0 ? `${((laba / penjualan) * 100).toFixed(1).replace(".", ",")}%` : "-";
  const adaKategori = KATEGORI.filter((k) => rows.some((r) => r.kategori === k) || k === "Penjualan");

  const filtered = useMemo(() => {
    const list = rows.filter((r) => pilih.has(r.kategori));
    const val = (r: Row): string | number =>
      sort.key === "waktu" ? r.waktu : sort.key === "kategori" ? r.kategori : sort.key === "nominal" ? r.nominal : sort.key === "hpp" ? r.hpp : r.nota;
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
        ["Laporan Laba Kotor", periode],
        ["Basis", akrual ? "Pemasukan dihitung saat transaksi (termasuk piutang)" : "Pemasukan dihitung saat dibayar"],
        [],
        ["Penjualan", Math.round(penjualan)],
        ["Harga Pokok Penjualan", Math.round(hpp)],
        ["Laba Kotor", Math.round(laba)],
        [],
        ["Tanggal", "Kategori", "Nominal", "HPP", "No. Nota"],
        ...filtered.map((r) => [fmtDate(r.waktu), r.kategori, Math.round(r.nominal), Math.round(r.hpp), r.nota]),
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(ringkas), "LABA KOTOR");
      XLSX.writeFile(wb, `laba-kotor-${from.slice(0, 10)}_${to.slice(0, 10)}.xlsx`);
      toast.ok("Laporan laba kotor diunduh.");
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

  return (
    <Shell>
      <PageHead title="Laba Kotor" crumbs={["Laporan"]}>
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

      {/* Ringkasan */}
      <section aria-label="Ringkasan laba kotor" className="mb-4 rounded-[var(--radius-st-md)] border border-line bg-panel p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted">{periode}</p>
          <button type="button" aria-expanded={rincian} onClick={() => setRincian((v) => !v)} className={stBtnOutline}>
            <Info className="size-4" aria-hidden="true" />
            Rincian Perhitungan
            <ChevronDown className={cx("size-4 transition-transform", rincian && "rotate-180")} aria-hidden="true" />
          </button>
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(220px,1fr)_3fr]">
          <div className="rounded-[var(--radius-st-md)] bg-[#f3f4f6] px-4 py-4">
            <p className="text-sm text-[#4b5563]">Laba Kotor</p>
            <p className={cx("num mt-1 text-[clamp(22px,5vw,28px)] font-bold leading-9", laba < 0 ? "text-[#b3261e]" : "text-heading")}>{loading ? "–" : rp(laba)}</p>
            <p className="mt-1 text-xs text-muted">Margin {loading ? "–" : margin}</p>
          </div>
          <dl className="grid grid-flow-col grid-cols-2 grid-rows-3 gap-x-6 gap-y-4 sm:grid-flow-row sm:grid-cols-3 sm:grid-rows-none">
            <Stat label="Total Pemasukan" value={loading ? "–" : rp(penjualan)} />
            <Stat label="Penjualan" value={loading ? "–" : rp(penjualan)} tone="ok" />
            <Stat label="Pemasukan Lain" value="Belum tersedia" muted tip="Belum ada fitur pencatatan pemasukan lain. Penjualan menjadi satu-satunya pemasukan." />
            <Stat label="Total Pengeluaran" value={loading ? "–" : rp(hpp)} />
            <Stat label="Harga Pokok Penjualan" value={loading ? "–" : rp(hpp)} tone="bad" />
            <Stat label="Pengeluaran Lain" value="Belum tersedia" muted tip="Modul Biaya belum tersedia, jadi biaya operasional (sewa, gaji, listrik) belum dikurangkan. Karena itu angka di sini adalah laba kotor, bukan laba bersih." />
          </dl>
        </div>
        {rincian ? (
          <div className="mt-4 rounded-[var(--radius-st)] border border-line bg-cream px-4 py-3 text-sm leading-6 text-heading">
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
            <p className="mt-1 text-muted">
              Harga dasar yang masih kosong membuat laba terlihat lebih besar.{" "}
              <Link href="/dashboard/produk" className="font-medium text-rose underline-offset-2 hover:underline">
                Cek Barang atau Jasa
              </Link>
            </p>
          </div>
        ) : null}
      </section>

      {/* Rincian data */}
      <section aria-label="Data laba kotor" className="min-w-0 rounded-[var(--radius-st-md)] border border-line bg-panel">
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5">
          <div>
            <p className="text-sm font-semibold text-heading">{periode}</p>
            <p className="mt-0.5 text-sm text-muted">Data berasal dari transaksi dan pembayaran di menu Kasir.</p>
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
                  <StSortTh k="nota" label="Catatan" sort={sort} onSort={setSort} className="pr-4 sm:pr-5" />
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id}>
                    <td className={cx(stDataTd, "num whitespace-nowrap pl-4 text-heading sm:pl-5")}>{fmtDate(r.waktu)}</td>
                    <td className={cx(stDataTd, "whitespace-nowrap")}>{r.kategori}</td>
                    <td className={cx(stDataTd, "num text-right font-medium", r.nominal < 0 ? "text-[#b3261e]" : "text-[#005320]")}>{angka(r.nominal)}</td>
                    <td className={cx(stDataTd, "num text-right text-[#b3261e]")}>{angka(r.hpp)}</td>
                    <td className={cx(stDataTd, "pr-4 sm:pr-5")}>
                      <button
                        type="button"
                        onClick={() => setDetail(r.trxId)}
                        className="num min-h-11 whitespace-nowrap font-medium text-rose underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose lg:min-h-0"
                      >
                        {r.nota}
                      </button>
                      {akrual && r.belumLunas ? <span className="ml-2 text-xs text-[#653e00]">belum lunas</span> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-semibold text-heading">
                  <td colSpan={2} className="border-t border-line bg-[#f9fafb] py-3 pl-4 sm:pl-5">
                    Total
                  </td>
                  <td className="num border-t border-line bg-[#f9fafb] px-2.5 py-3 text-right">Rp{angka(filtered.reduce((s, r) => s + r.nominal, 0))}</td>
                  <td className="num border-t border-line bg-[#f9fafb] px-2.5 py-3 text-right">Rp{angka(filtered.reduce((s, r) => s + r.hpp, 0))}</td>
                  <td className="border-t border-line bg-[#f9fafb] py-3 pr-4 sm:pr-5" />
                </tr>
              </tfoot>
            </table>
          </div>
          <StPagination page={current} pages={pages} total={filtered.length} size={size} noun="data" onPage={setPage} onSize={setSize} />
        </DataState>
      </section>

      <TransactionDetail id={detail} onClose={() => setDetail(null)} canCancel pelunasanHref="/kasir/pelunasan" onChanged={load} />
    </Shell>
  );
}

function Stat({ label, value, tone, muted, tip }: { label: string; value: string; tone?: "ok" | "bad"; muted?: boolean; tip?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-[#4b5563]">{label}</dt>
      <dd className={cx("num mt-1 flex items-center gap-0.5 text-base font-semibold [overflow-wrap:anywhere]", muted ? "text-sm font-normal text-muted" : tone === "ok" ? "text-[#005320]" : tone === "bad" ? "text-[#b3261e]" : "text-heading")}>
        {value}
        {tip ? (
          <span className="-my-2 inline-flex">
            <StInfoTip label={`Tentang ${label.toLowerCase()}`} align="end">
              {tip}
            </StInfoTip>
          </span>
        ) : null}
      </dd>
    </div>
  );
}
