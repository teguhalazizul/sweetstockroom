"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Download, Plus, Search } from "lucide-react";
import { Dialog, cx, toast } from "@/components/ui";
import { errMsg } from "@/lib/errors";
import { fmtDateTime } from "@/lib/format";
import { PageHead, PeriodFilter, Shell, usePeriod } from "@/components/dash/page-head";
import { StPagination, StSelect, stBtnOutline, stBtnPrimary, stDataTd, stDataTh, stField, stRowBtn } from "@/components/dash/st";
import { useCabang, type Transfer } from "@/lib/cabang";
import { PratinjauNote, angka } from "../shared";
import { useCan } from "@/components/access";

export function LaporanTransfer() {
  const { cabang, transfer } = useCabang();
  const p = usePeriod("bulan_ini");
  const { from, to } = p.range;
  const [cab, setCab] = useState("");
  const [q, setQ] = useState("");
  const [detail, setDetail] = useState<Transfer | null>(null);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const nama = (id: string) => cabang.find((c) => c.id === id)?.nama ?? "Cabang terhapus";

  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    return transfer.filter(
      (t) =>
        t.waktu >= from &&
        t.waktu < to &&
        (!cab || t.dari === cab || t.ke === cab) &&
        (!n || [t.no, t.catatan, t.staf, ...t.items.map((i) => `${i.kode} ${i.nama}`)].join(" ").toLowerCase().includes(n)),
    );
  }, [transfer, from, to, cab, q]);
  useEffect(() => setPage(1), [from, to, cab, q, size]);
  const pages = Math.max(1, Math.ceil(list.length / size));
  const current = Math.min(page, pages);
  const shown = list.slice((current - 1) * size, current * size);
  const qtyOf = (t: Transfer) => t.items.reduce((s, i) => s + i.qty, 0);

  const canExport = useCan("data.ekspor");
  async function download() {
    if (!canExport) return;
    try {
      const XLSX = await import("xlsx");
      const aoa = [
        ["No. Transfer", "Waktu", "Dari", "Ke", "Kode", "Nama Barang", "Varian", "Qty", "Catatan", "Staf"],
        ...list.flatMap((t) => t.items.map((i) => [t.no, fmtDateTime(t.waktu), nama(t.dari), nama(t.ke), i.kode, i.nama, i.varian, i.qty, t.catatan, t.staf])),
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), "TRANSFER");
      XLSX.writeFile(wb, `laporan-transfer-${from.slice(0, 10)}_${to.slice(0, 10)}.xlsx`);
      toast.ok(`${list.length} transfer diunduh.`);
    } catch (e) {
      toast.bad(errMsg(e));
    }
  }

  return (
    <Shell>
      <PageHead title="Laporan Transfer" crumbs={["Cabang"]}>
        <PeriodFilter p={p} />
      </PageHead>
      <PratinjauNote />

      <section aria-label="Ringkasan transfer" className="mb-4 rounded-[var(--radius-st-md)] border border-line bg-panel p-4">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
          <div>
            <dt className="text-xs text-muted">Jumlah transfer</dt>
            <dd className="num mt-0.5 text-lg font-bold text-heading">{angka(list.length)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Total qty dipindah</dt>
            <dd className="num mt-0.5 text-lg font-bold text-heading">{angka(list.reduce((s, t) => s + qtyOf(t), 0))}</dd>
          </div>
        </dl>
        <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-line pt-4">
          <button type="button" hidden={!canExport} onClick={download} disabled={!list.length} className={stBtnOutline}>
            <Download className="size-4" aria-hidden="true" />
            Download Laporan
          </button>
          <Link href="/dashboard/cabang/transfer" className={stBtnPrimary}>
            <Plus className="size-4" aria-hidden="true" />
            Transfer Baru
          </Link>
        </div>
      </section>

      <section aria-label="Riwayat transfer" className="min-w-0 rounded-[var(--radius-st-md)] border border-line bg-panel">
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <StSelect label="Cabang" value={cab} onChange={setCab} className="sm:w-72">
            <option value="">Semua cabang</option>
            {cabang.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nama}
              </option>
            ))}
          </StSelect>
          <label className="relative block w-full sm:w-80">
            <span className="sr-only">Cari transfer</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari no. transfer, barang, catatan" className={cx(stField, "pl-9 pr-3 placeholder:text-muted")} />
          </label>
        </div>
        <div className="min-w-0 overflow-x-auto border-t border-line">
          <table className="w-full min-w-[860px] border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <th className={cx(stDataTh, "pl-4")}>No. Transfer</th>
                <th className={stDataTh}>Waktu</th>
                <th className={stDataTh}>Dari → Ke</th>
                <th className={cx(stDataTh, "text-right")}>Jenis</th>
                <th className={cx(stDataTh, "text-right")}>Qty</th>
                <th className={stDataTh}>Catatan</th>
                <th className={stDataTh}>Staf</th>
                <th className={cx(stDataTh, "pr-4 text-right")}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {shown.length ? (
                shown.map((t) => (
                  <tr key={t.id}>
                    <td className={cx(stDataTd, "num whitespace-nowrap pl-4 font-medium text-heading")}>{t.no}</td>
                    <td className={cx(stDataTd, "num whitespace-nowrap")}>{fmtDateTime(t.waktu)}</td>
                    <td className={cx(stDataTd, "min-w-[200px]")}>
                      <span className="inline-flex flex-wrap items-center gap-1.5 text-heading">
                        {nama(t.dari)}
                        <ArrowRight className="size-3.5 text-muted" aria-label="ke" />
                        {nama(t.ke)}
                      </span>
                    </td>
                    <td className={cx(stDataTd, "num text-right")}>{angka(t.items.length)}</td>
                    <td className={cx(stDataTd, "num text-right font-medium text-heading")}>{angka(qtyOf(t))}</td>
                    <td className={cx(stDataTd, "min-w-[160px]")}>{t.catatan || <span className="text-muted">-</span>}</td>
                    <td className={cx(stDataTd, "whitespace-nowrap")}>{t.staf}</td>
                    <td className={cx(stDataTd, "pr-4 text-right")}>
                      <button type="button" onClick={() => setDetail(t)} className={stRowBtn}>
                        Detail
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} className="border-b border-line px-4 py-10 text-center text-sm text-muted">
                    {transfer.length ? "Tidak ada transfer yang cocok dengan filter." : "Belum ada transfer barang."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <StPagination page={current} pages={pages} total={list.length} size={size} noun="transfer" onPage={setPage} onSize={setSize} />
      </section>

      <Dialog open={!!detail} onClose={() => setDetail(null)} title={detail ? `Transfer ${detail.no}` : "Transfer"} side>
        {detail ? (
          <div className="space-y-4 text-sm">
            <dl className="grid grid-cols-2 gap-3">
              <div>
                <dt className="text-xs text-muted">Dari</dt>
                <dd className="font-medium text-heading">{nama(detail.dari)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Ke</dt>
                <dd className="font-medium text-heading">{nama(detail.ke)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Waktu</dt>
                <dd className="num text-heading">{fmtDateTime(detail.waktu)}</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Staf</dt>
                <dd className="text-heading [overflow-wrap:anywhere]">{detail.staf}</dd>
              </div>
              {detail.catatan ? (
                <div className="col-span-2">
                  <dt className="text-xs text-muted">Catatan</dt>
                  <dd className="text-heading">{detail.catatan}</dd>
                </div>
              ) : null}
            </dl>
            <table className="w-full border-separate border-spacing-0">
              <thead>
                <tr>
                  <th className={cx(stDataTh, "pl-3")}>Barang</th>
                  <th className={cx(stDataTh, "pr-3 text-right")}>Qty</th>
                </tr>
              </thead>
              <tbody>
                {detail.items.map((i) => (
                  <tr key={i.variantId}>
                    <td className={cx(stDataTd, "pl-3")}>
                      <span className="num block text-xs text-muted">{i.kode}</span>
                      <span className="font-medium text-heading">{i.nama}</span>
                      {i.varian ? <span className="block text-xs text-muted">{i.varian}</span> : null}
                    </td>
                    <td className={cx(stDataTd, "num pr-3 text-right font-medium text-heading")}>{angka(i.qty)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-semibold text-heading">
                  <td className="bg-[#f9fafb] py-3 pl-3">Total</td>
                  <td className="num bg-[#f9fafb] py-3 pr-3 text-right">{angka(qtyOf(detail))}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : null}
      </Dialog>
    </Shell>
  );
}
