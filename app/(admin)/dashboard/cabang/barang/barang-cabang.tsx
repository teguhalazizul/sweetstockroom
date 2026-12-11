"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeftRight, Search } from "lucide-react";
import { DataState, cx } from "@/components/ui";
import { PageHead, Shell } from "@/components/dash/page-head";
import { StPagination, StSelect, stBtnPrimary, stDataTd, stDataTh, stField } from "@/components/dash/st";
import { hitungStok, useBarang, useCabang } from "@/lib/cabang";
import { PratinjauNote, angka } from "../shared";

/** Stok setiap barang di setiap cabang aktif */
export function BarangCabang({ initialCabang }: { initialCabang: string }) {
  const { cabang, transfer } = useCabang();
  const { barang, loading, error, reload } = useBarang();
  const aktif = cabang.filter((c) => c.aktif);
  const stok = useMemo(() => hitungStok(barang, transfer), [barang, transfer]);
  const [filter, setFilter] = useState(initialCabang);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);

  const fil = aktif.some((c) => c.id === filter) ? filter : "";
  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    return barang.filter((b) => (!fil || stok(fil, b.id) > 0) && (!n || `${b.kode} ${b.nama} ${b.varian} ${b.kategori}`.toLowerCase().includes(n)));
  }, [barang, q, fil, stok]);
  useEffect(() => setPage(1), [q, fil, size]);
  const pages = Math.max(1, Math.ceil(list.length / size));
  const current = Math.min(page, pages);
  const shown = list.slice((current - 1) * size, current * size);

  return (
    <Shell>
      <PageHead title="Barang per Cabang" crumbs={["Cabang"]}>
        <Link href="/dashboard/cabang/transfer" className={stBtnPrimary}>
          <ArrowLeftRight className="size-4" aria-hidden="true" />
          Transfer Barang
        </Link>
      </PageHead>
      <PratinjauNote />

      <section aria-label="Stok per cabang" className="min-w-0 rounded-[var(--radius-st-md)] border border-line bg-panel">
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <StSelect label="Tampilkan cabang" value={fil} onChange={setFilter} className="sm:w-72">
            <option value="">Semua barang</option>
            {aktif.map((c) => (
              <option key={c.id} value={c.id}>
                Ada stok di {c.nama}
              </option>
            ))}
          </StSelect>
          <label className="relative block w-full sm:w-80">
            <span className="sr-only">Cari barang</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari kode atau nama barang" className={cx(stField, "pl-9 pr-3 placeholder:text-muted")} />
          </label>
        </div>
        <DataState
          loading={loading}
          error={error}
          empty={!list.length}
          onRetry={reload}
          emptyTitle={barang.length ? "Tidak ada barang yang cocok" : "Belum ada barang yang stoknya dilacak"}
          emptyText={barang.length ? "Ubah pencarian atau pilihan cabang." : undefined}
        >
          <div className="min-w-0 overflow-x-auto border-t border-line">
            <table className="w-full border-separate border-spacing-0 text-sm" style={{ minWidth: 420 + aktif.length * 130 }}>
              <thead>
                <tr>
                  <th className={cx(stDataTh, "sticky left-0 z-10 pl-4")}>Barang</th>
                  {aktif.map((c) => (
                    <th key={c.id} className={cx(stDataTh, "text-right", c.id === fil && "text-heading")}>
                      {c.nama}
                    </th>
                  ))}
                  <th className={cx(stDataTh, "pr-4 text-right")}>Total</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((b) => {
                  const total = aktif.reduce((s, c) => s + stok(c.id, b.id), 0);
                  return (
                    <tr key={b.id}>
                      <td className={cx(stDataTd, "sticky left-0 z-10 min-w-[200px] bg-panel pl-4")}>
                        <span className="num block text-xs text-muted">{b.kode}</span>
                        <span className="font-medium text-heading">{b.nama}</span>
                        {b.varian ? <span className="block text-xs text-muted">{b.varian}</span> : null}
                      </td>
                      {aktif.map((c) => {
                        const n = stok(c.id, b.id);
                        return (
                          <td key={c.id} className={cx(stDataTd, "num text-right", n > 0 ? "font-medium text-heading" : "text-muted", c.id === fil && "bg-[#fafafa]")}>
                            {angka(n)}
                          </td>
                        );
                      })}
                      <td className={cx(stDataTd, "num pr-4 text-right font-semibold text-heading")}>{angka(total)}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="font-semibold text-heading">
                  <td className="sticky left-0 z-10 border-t border-line bg-[#f9fafb] py-3 pl-4">Total {angka(list.length)} barang</td>
                  {aktif.map((c) => (
                    <td key={c.id} className="num border-t border-line bg-[#f9fafb] px-2.5 py-3 text-right">
                      {angka(list.reduce((s, b) => s + stok(c.id, b.id), 0))}
                    </td>
                  ))}
                  <td className="num border-t border-line bg-[#f9fafb] px-2.5 py-3 pr-4 text-right">{angka(list.reduce((s, b) => s + aktif.reduce((x, c) => x + stok(c.id, b.id), 0), 0))}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <StPagination page={current} pages={pages} total={list.length} size={size} noun="barang" onPage={setPage} onSize={setSize} />
        </DataState>
      </section>
    </Shell>
  );
}
