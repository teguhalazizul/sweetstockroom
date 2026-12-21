"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Download, Plus, Search } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { fileStamp, fmtDate, rp } from "@/lib/format";
import { DataState, cx } from "@/components/ui";
import { PageHead, PeriodFilter, Shell, usePeriod } from "@/components/dash/page-head";
import { StPagination, StPill, StSelect, stBtnOutline, stBtnPrimary, stDataTd, stDataTh, stField, stRowBtn } from "@/components/dash/st";
import { PurchaseDetail } from "./purchase-detail";
import { useCan } from "@/components/access";

export type PurchaseRow = {
  id: string;
  no_pembelian: string;
  tanggal: string;
  no_faktur: string | null;
  total: number;
  dibayar: number;
  sisa: number;
  status_bayar: "lunas" | "belum_lunas";
  status: "selesai" | "batal";
  jatuh_tempo: string | null;
  suppliers: { nama: string } | null;
};

const today = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);

export function PurchaseStatus({ r }: { r: Pick<PurchaseRow, "status" | "status_bayar" | "jatuh_tempo" | "sisa"> }) {
  if (r.status === "batal") return <StPill tone="neutral">Batal</StPill>;
  if (r.status_bayar === "lunas") return <StPill tone="ok">Lunas</StPill>;
  if (r.jatuh_tempo && r.jatuh_tempo < today()) return <StPill tone="bad">Lewat tempo</StPill>;
  return <StPill tone="warn">Hutang</StPill>;
}

export function PurchaseList({ initialFilter, openId }: { initialFilter: string; openId: string | null }) {
  const p = usePeriod("bulan_ini");
  const [rows, setRows] = useState<PurchaseRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState(initialFilter === "hutang" ? "hutang" : "");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  // Setelah simpan dari form Tambah Pembelian, detailnya langsung dibuka
  const [detail, setDetail] = useState<string | null>(openId);
  const hutangMode = status === "hutang";

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    let query = supabaseBrowser()
      .from("purchases")
      .select("id,no_pembelian,tanggal,no_faktur,total,dibayar,sisa,status_bayar,status,jatuh_tempo,suppliers(nama)")
      .order("tanggal", { ascending: false })
      .order("no_pembelian", { ascending: false });
    // Hutang ditampilkan semua (tanpa batas periode), sama seperti Piutang
    if (hutangMode) query = query.eq("status", "selesai").gt("sisa", 0);
    else query = query.gte("tanggal", p.dates.from).lte("tanggal", p.dates.to);
    const { data, error } = await query.limit(5000);
    setLoading(false);
    if (error) return setError(errMsg(error));
    setRows((data ?? []) as unknown as PurchaseRow[]);
  }, [hutangMode, p.dates.from, p.dates.to]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (status === "lunas" && (r.status !== "selesai" || r.status_bayar !== "lunas")) return false;
      if (status === "batal" && r.status !== "batal") return false;
      if (n && ![r.no_pembelian, r.no_faktur, r.suppliers?.nama].filter(Boolean).join(" ").toLowerCase().includes(n)) return false;
      return true;
    });
  }, [rows, q, status]);

  useEffect(() => setPage(1), [q, status, size, p.dates.from, p.dates.to]);
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const current = Math.min(page, pages);
  const shown = filtered.slice((current - 1) * size, current * size);
  const aktif = filtered.filter((r) => r.status === "selesai");
  const tot = (f: (r: PurchaseRow) => number) => aktif.reduce((s, r) => s + Number(f(r)), 0);

  const canExport = useCan("data.ekspor");
  async function exportData() {
    if (!canExport) return;
    const XLSX = await import("xlsx");
    const head = ["No. Pembelian", "Tanggal", "Supplier", "No. Faktur", "Total", "Dibayar", "Sisa", "Status", "Jatuh Tempo"];
    const body = filtered.map((r) => [
      r.no_pembelian,
      r.tanggal,
      r.suppliers?.nama ?? "",
      r.no_faktur ?? "",
      Number(r.total),
      Number(r.dibayar),
      Number(r.sisa),
      r.status === "batal" ? "Batal" : r.status_bayar === "lunas" ? "Lunas" : "Hutang",
      r.jatuh_tempo ?? "",
    ]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([head, ...body]), "PEMBELIAN");
    XLSX.writeFile(wb, `pembelian-${fileStamp()}.xlsx`);
  }

  return (
    <Shell>
      <PageHead title="Pembelian" crumbs={["Database"]}>
        {hutangMode ? null : <PeriodFilter p={p} />}
      </PageHead>

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {[
          { label: "Total Pembelian", value: tot((r) => r.total) },
          { label: "Sudah Dibayar", value: tot((r) => r.dibayar) },
          { label: "Sisa Hutang", value: tot((r) => r.sisa), warn: true },
        ].map((c) => (
          <div key={c.label} className="rounded-[var(--radius-st-md)] border border-line bg-panel p-4">
            <p className="text-xs font-medium text-muted">{c.label}</p>
            <p className={cx("num mt-1 text-xl font-bold", c.warn && c.value > 0 ? "text-[#b45309]" : "text-heading")}>{rp(c.value)}</p>
          </div>
        ))}
      </div>

      <section aria-label="Aksi" className="mb-4 rounded-[var(--radius-st-md)] border border-line bg-panel p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2">
            <Link href="/dashboard/pembelian/baru" className={stBtnPrimary}>
              <Plus className="size-4" aria-hidden="true" />
              Tambah Pembelian
            </Link>
            <Link href="/dashboard/pembelian/request" className={stBtnOutline}>
              Request Pembelian
            </Link>
            <button type="button" hidden={!canExport} onClick={exportData} disabled={!filtered.length} className={stBtnOutline}>
              <Download className="size-4" aria-hidden="true" />
              Export Excel
            </button>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <StSelect label="Status" value={status} onChange={setStatus} className="sm:w-48">
              <option value="">Semua Status</option>
              <option value="hutang">Hutang (Belum Lunas)</option>
              <option value="lunas">Lunas</option>
              <option value="batal">Batal</option>
            </StSelect>
            <label className="relative block w-full sm:w-72">
              <span className="sr-only">Cari pembelian</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Cari no. pembelian, faktur, supplier"
                className={cx(stField, "pl-9 pr-3 placeholder:text-muted")}
              />
            </label>
          </div>
        </div>
        {hutangMode ? <p className="mt-3 text-sm text-muted">Menampilkan semua pembelian yang belum lunas, tanpa batas periode.</p> : null}
      </section>

      <DataState
        loading={loading}
        error={error}
        empty={!filtered.length}
        onRetry={load}
        emptyTitle={hutangMode ? "Tidak Ada Hutang Ke Supplier" : rows.length ? "Tidak Ada Pembelian Yang Cocok" : "Belum ada pembelian di periode ini"}
        emptyText={rows.length || hutangMode ? undefined : "Catat barang yang dibeli dari supplier lewat Tambah Pembelian. Stok dan harga beli ikut diperbarui."}
      >
        <section aria-label="Daftar Pembelian" className="min-w-0 rounded-[var(--radius-st-md)] border border-line bg-panel">
          <div className="min-w-0 overflow-x-auto">
            <table className="w-full min-w-[960px] border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <th className={cx(stDataTh, "pl-4")}>No. Pembelian</th>
                  <th className={stDataTh}>Tanggal</th>
                  <th className={stDataTh}>Supplier</th>
                  <th className={stDataTh}>No. Faktur</th>
                  <th className={cx(stDataTh, "text-right")}>Total</th>
                  <th className={cx(stDataTh, "text-right")}>Dibayar</th>
                  <th className={cx(stDataTh, "text-right")}>Sisa</th>
                  <th className={stDataTh}>Status</th>
                  <th className={stDataTh}>Jatuh Tempo</th>
                  <th className={cx(stDataTh, "w-px pr-4 text-right")}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id} className={r.status === "batal" ? "text-muted" : undefined}>
                    <td className={cx(stDataTd, "num pl-4 font-medium", r.status === "batal" ? "line-through" : "text-heading")}>{r.no_pembelian}</td>
                    <td className={cx(stDataTd, "whitespace-nowrap")}>{fmtDate(r.tanggal)}</td>
                    <td className={cx(stDataTd, "min-w-[160px]")}>{r.suppliers?.nama ?? "-"}</td>
                    <td className={stDataTd}>{r.no_faktur || "-"}</td>
                    <td className={cx(stDataTd, "num whitespace-nowrap text-right")}>{rp(r.total)}</td>
                    <td className={cx(stDataTd, "num whitespace-nowrap text-right")}>{rp(r.dibayar)}</td>
                    <td className={cx(stDataTd, "num whitespace-nowrap text-right", r.sisa > 0 && r.status === "selesai" && "font-medium text-[#b45309]")}>
                      {r.sisa > 0 ? rp(r.sisa) : "-"}
                    </td>
                    <td className={stDataTd}>
                      <PurchaseStatus r={r} />
                    </td>
                    <td className={cx(stDataTd, "whitespace-nowrap")}>{r.jatuh_tempo && r.status_bayar !== "lunas" ? fmtDate(r.jatuh_tempo) : "-"}</td>
                    <td className={cx(stDataTd, "pr-4 text-right")}>
                      <button type="button" onClick={() => setDetail(r.id)} className={stRowBtn} aria-label={`Detail ${r.no_pembelian}`}>
                        Detail
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <StPagination page={current} pages={pages} total={filtered.length} size={size} noun="pembelian" onPage={setPage} onSize={setSize} />
        </section>
      </DataState>

      <PurchaseDetail id={detail} onClose={() => setDetail(null)} onChanged={load} />
    </Shell>
  );
}
