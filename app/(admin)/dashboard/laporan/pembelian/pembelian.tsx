"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Download, Search } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { fmtDate } from "@/lib/format";
import { DataState, cx, toast } from "@/components/ui";
import { PageHead, PeriodFilter, Shell, usePeriod } from "@/components/dash/page-head";
import { StPagination, StSelect, StSortTh, stBtnPrimary, stDataTd, stField, type SortState } from "@/components/dash/st";
import { useCan } from "@/components/access";

type Row = {
  id: string;
  sku: string | null;
  nama_produk: string;
  label_varian: string | null;
  qty: number;
  harga_beli: number;
  total: number;
  variant_id: string;
  purchases: { id: string; no_pembelian: string; tanggal: string; sisa: number; status: string; suppliers: { nama: string } | null };
};

/** Satu baris = satu barang dalam satu pembelian */
type Entry = { id: string; purchaseId: string; no: string; tanggal: string; supplier: string; variantId: string; kode: string; nama: string; varian: string; qty: number; harga: number; total: number; sisa: number };

const angka = (n: number) => new Intl.NumberFormat("id-ID").format(Math.round(n));

/** Laporan > Pembelian: rincian barang dari pembelian ke supplier (Database > Pembelian) yang tidak dibatalkan */
export function Pembelian() {
  const p = usePeriod("bulan_ini");
  const { from, to } = p.dates;
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [supplier, setSupplier] = useState("");
  const [sort, setSort] = useState<SortState<string>>({ key: "tanggal", dir: -1 });
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);

  async function load() {
    setLoading(true);
    setError(null);
    const sb = supabaseBrowser();
    const all: Entry[] = [];
    for (let off = 0; ; off += 1000) {
      const { data, error } = await sb
        .from("purchase_items")
        .select("id,sku,nama_produk,label_varian,qty,harga_beli,total,variant_id,purchases!inner(id,no_pembelian,tanggal,sisa,status,suppliers(nama))")
        .eq("purchases.status", "selesai")
        .gte("purchases.tanggal", from)
        .lte("purchases.tanggal", to)
        .order("id")
        .range(off, off + 999);
      if (error) {
        setLoading(false);
        return setError(errMsg(error));
      }
      for (const r of (data ?? []) as unknown as Row[])
        all.push({
          id: r.id,
          purchaseId: r.purchases.id,
          no: r.purchases.no_pembelian,
          tanggal: r.purchases.tanggal,
          supplier: r.purchases.suppliers?.nama ?? "-",
          variantId: r.variant_id,
          kode: r.sku ?? "-",
          nama: r.nama_produk,
          varian: r.label_varian ?? "",
          qty: r.qty,
          harga: Number(r.harga_beli),
          total: Number(r.total),
          sisa: Number(r.purchases.sisa),
        });
      if (!data || data.length < 1000) break;
    }
    setEntries(all);
    setLoading(false);
  }
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to]);

  const suppliers = useMemo(() => [...new Set(entries.map((e) => e.supplier))].sort(), [entries]);
  const sup = suppliers.includes(supplier) ? supplier : "";

  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    const hit = entries.filter((e) => (!sup || e.supplier === sup) && (!n || [e.no, e.kode, e.nama, e.varian, e.supplier].join(" ").toLowerCase().includes(n)));
    const val = (e: Entry): string | number => {
      const v = (e as Record<string, unknown>)[sort.key];
      return typeof v === "number" ? v : String(v ?? "").toLowerCase();
    };
    return [...hit].sort((a, b) => {
      const x = val(a);
      const y = val(b);
      return (x < y ? -1 : x > y ? 1 : a.no < b.no ? -1 : a.no > b.no ? 1 : 0) * sort.dir;
    });
  }, [entries, q, sup, sort]);

  useEffect(() => setPage(1), [q, sup, size, from, to]);
  const pages = Math.max(1, Math.ceil(list.length / size));
  const current = Math.min(page, pages);
  const shown = list.slice((current - 1) * size, current * size);

  // Ringkasan mengikuti filter supplier; hutang dihitung sekali per pembelian
  const basis = sup ? entries.filter((e) => e.supplier === sup) : entries;
  const perPembelian = new Map(basis.map((e) => [e.purchaseId, e.sisa]));
  const totNilai = basis.reduce((s, e) => s + e.total, 0);
  const totQty = basis.reduce((s, e) => s + e.qty, 0);
  const totHutang = [...perPembelian.values()].reduce((s, n) => s + n, 0);

  const canExport = useCan("data.ekspor");
  async function download() {
    if (!canExport) return;
    try {
      const XLSX = await import("xlsx");
      const aoa = [
        ["Tanggal", "No. Pembelian", "Supplier", "Kode", "Nama Barang", "Varian", "Qty", "Harga Beli", "Total"],
        ...list.map((e) => [e.tanggal, e.no, e.supplier, e.kode, e.nama, e.varian, e.qty, e.harga, e.total]),
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), "DATA PEMBELIAN");
      XLSX.writeFile(wb, `data-pembelian-${from}_${to}.xlsx`);
      toast.ok(`${list.length} baris diunduh.`);
    } catch (e) {
      toast.bad(errMsg(e));
    }
  }

  return (
    <Shell>
      <PageHead title="Data Pembelian" crumbs={["Laporan"]}>
        <PeriodFilter p={p} />
      </PageHead>

      <section aria-label="Ringkasan Pembelian" className="mb-4 rounded-[var(--radius-st-md)] border border-line bg-panel p-4">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
          <Stat label="Total Pembelian" value={loading ? "–" : `Rp${angka(totNilai)}`} />
          <Stat label="Jumlah Pembelian" value={loading ? "–" : angka(perPembelian.size)} />
          <Stat label="Total Qty" value={loading ? "–" : angka(totQty)} />
          <Stat label="Belum Dibayar" value={loading ? "–" : `Rp${angka(totHutang)}`} tone={totHutang > 0 ? "bad" : undefined} />
        </dl>
        <div className="mt-4 flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs leading-5 text-muted">
            Sumber data:{" "}
            <Link href="/dashboard/pembelian" className="font-medium text-ink underline underline-offset-2 hover:decoration-2 hover:text-hover">
              Database &gt; Pembelian
            </Link>
            . Pembelian yang dibatalkan tidak dihitung.
          </p>
          <button type="button" hidden={!canExport} onClick={download} disabled={loading || !list.length} className={cx(stBtnPrimary, "shrink-0")}>
            <Download className="size-4" aria-hidden="true" />
            Download Laporan
          </button>
        </div>
      </section>

      <section aria-label="Data Pembelian" className="min-w-0 rounded-[var(--radius-st-md)] border border-line bg-panel">
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <StSelect label="Supplier" value={sup} onChange={setSupplier} className="sm:w-72">
            <option value="">Semua Supplier</option>
            {suppliers.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </StSelect>
          <label className="relative block w-full sm:w-80">
            <span className="sr-only">Cari laporan</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari no. pembelian atau barang" className={cx(stField, "pl-9 pr-3 placeholder:text-muted")} />
          </label>
        </div>
        <DataState
          loading={loading}
          error={error}
          empty={!list.length}
          onRetry={load}
          emptyTitle={entries.length ? "Tidak Ada Data Yang Cocok" : "Belum ada pembelian di periode ini"}
          emptyText={entries.length ? "Ubah pencarian atau pilihan supplier." : "Catat pembelian ke supplier lewat Database > Pembelian, atau pilih periode lain."}
        >
          <div className="min-w-0 overflow-x-auto border-t border-line">
            <table className="w-full min-w-[960px] border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <StSortTh k="tanggal" label="Tanggal" sort={sort} onSort={setSort} className="pl-4" />
                  <StSortTh k="no" label="No. Pembelian" sort={sort} onSort={setSort} />
                  <StSortTh k="supplier" label="Supplier" sort={sort} onSort={setSort} />
                  <StSortTh k="nama" label="Nama Barang" sort={sort} onSort={setSort} />
                  <StSortTh k="qty" label="Qty" sort={sort} onSort={setSort} right />
                  <StSortTh k="harga" label="Harga Beli (Rp)" sort={sort} onSort={setSort} right />
                  <StSortTh k="total" label="Total (Rp)" sort={sort} onSort={setSort} right className="pr-4" />
                </tr>
              </thead>
              <tbody>
                {shown.map((e) => (
                  <tr key={e.id}>
                    <td className={cx(stDataTd, "num whitespace-nowrap pl-4 text-heading")}>{fmtDate(e.tanggal)}</td>
                    <td className={cx(stDataTd, "num whitespace-nowrap")}>
                      <Link href={`/dashboard/pembelian?baru=${e.purchaseId}`} className="font-medium text-ink underline underline-offset-2 hover:decoration-2 hover:text-hover">
                        {e.no}
                      </Link>
                    </td>
                    <td className={cx(stDataTd, "min-w-[140px] text-heading")}>{e.supplier}</td>
                    <td className={cx(stDataTd, "min-w-[200px]")}>
                      <span className="num block text-xs text-muted">{e.kode}</span>
                      <span className="font-medium text-heading">{e.nama}</span>
                      {e.varian ? <span className="block text-xs text-muted">{e.varian}</span> : null}
                    </td>
                    <td className={cx(stDataTd, "num text-right text-heading")}>{angka(e.qty)}</td>
                    <td className={cx(stDataTd, "num whitespace-nowrap text-right")}>{angka(e.harga)}</td>
                    <td className={cx(stDataTd, "num pr-4 text-right font-medium text-heading")}>{angka(e.total)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-semibold text-heading">
                  <td colSpan={4} className="border-t border-line bg-canvas py-3 pl-4">
                    Total {angka(list.length)} baris
                  </td>
                  <td className="num border-t border-line bg-canvas px-2.5 py-3 text-right">{angka(list.reduce((s, e) => s + e.qty, 0))}</td>
                  <td className="border-t border-line bg-canvas" />
                  <td className="num border-t border-line bg-canvas px-2.5 py-3 pr-4 text-right">Rp{angka(list.reduce((s, e) => s + e.total, 0))}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <StPagination page={current} pages={pages} total={list.length} size={size} noun="baris" onPage={setPage} onSize={setSize} />
        </DataState>
      </section>
    </Shell>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "bad" }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className={cx("num mt-0.5 text-lg font-bold [overflow-wrap:anywhere]", tone === "bad" ? "text-bad" : "text-heading")}>{value}</dd>
    </div>
  );
}
