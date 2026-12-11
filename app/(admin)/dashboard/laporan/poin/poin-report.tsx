"use client";

import { useEffect, useState } from "react";
import { Download, Info, Search } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { cx } from "@/components/ui";
import { PageHead, PeriodFilter, Shell, usePeriod } from "@/components/dash/page-head";
import { StPagination, StSelect, stBtnPrimary, stDataTh, stField } from "@/components/dash/st";

type Jenis = "pelanggan" | "penukaran" | "penjualan";

const CONFIG: Record<Jenis, { title: string; stats: { label: string; value: string; tone?: "bad" }[]; cols: { label: string; right?: boolean; total?: string }[]; noun: string }> = {
  pelanggan: {
    title: "Poin per Pelanggan",
    stats: [
      { label: "Total Poin Ditukar", value: "0" },
      { label: "Total Poin Didapat", value: "0" },
      { label: "Total Transaksi", value: "0" },
    ],
    cols: [{ label: "Nama" }, { label: "WhatsApp" }, { label: "Poin Ditukar", right: true, total: "0" }, { label: "Poin Didapat", right: true, total: "0" }, { label: "Transaksi", right: true, total: "0" }, { label: "Aksi", right: true }],
    noun: "pelanggan",
  },
  penukaran: {
    title: "Penukaran Barang Berpoin",
    stats: [
      { label: "Total Poin Ditukar", value: "0" },
      { label: "Total Transaksi / Qty", value: "0 / 0" },
      { label: "Total Keuntungan", value: "Rp0", tone: "bad" },
    ],
    cols: [{ label: "Nama Barang" }, { label: "Kode" }, { label: "Poin", right: true, total: "0" }, { label: "Transaksi", right: true, total: "0" }, { label: "Qty", right: true, total: "0" }, { label: "Keuntungan (Rp)", right: true, total: "Rp0" }, { label: "Aksi", right: true }],
    noun: "barang",
  },
  penjualan: {
    title: "Penjualan Barang Berpoin",
    stats: [
      { label: "Total Poin Didapat", value: "0" },
      { label: "Total Transaksi / Qty", value: "0 / 0" },
      { label: "Total Keuntungan", value: "Rp0" },
    ],
    cols: [{ label: "Nama Barang" }, { label: "Kode" }, { label: "Poin", right: true, total: "0" }, { label: "Transaksi", right: true, total: "0" }, { label: "Qty", right: true, total: "0" }, { label: "Keuntungan (Rp)", right: true, total: "Rp0" }, { label: "Aksi", right: true }],
    noun: "barang",
  },
};

/**
 * Laporan > Poin. Tampilan sudah siap, tetapi sistem belum punya program poin
 * (belum ada tabel poin di database), jadi semua angka memang 0 dan tabel kosong.
 * Saat backend poin dibuat, isi `rows` dari query poin dan hitung ringkasannya di sini.
 */
export function PoinReport({ jenis }: { jenis: Jenis }) {
  const c = CONFIG[jenis];
  const p = usePeriod("hari_ini");
  const [pelanggan, setPelanggan] = useState("");
  const [daftar, setDaftar] = useState<{ id: string; nama: string }[]>([]);
  const [q, setQ] = useState("");
  const [size, setSize] = useState(10);

  useEffect(() => {
    void supabaseBrowser()
      .from("customers")
      .select("id,nama")
      .order("nama")
      .then(({ data }) => setDaftar((data ?? []) as { id: string; nama: string }[]));
  }, []);

  return (
    <Shell>
      <PageHead title={c.title} crumbs={["Laporan", "Poin"]}>
        <PeriodFilter p={p} />
      </PageHead>

      <div role="note" className="mb-4 flex items-start gap-3 rounded-[var(--radius-st-md)] border border-[#f5d9a8] bg-[#fff8eb] px-4 py-3 text-sm text-[#653e00]">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <p>
          <strong className="font-semibold">Program poin belum aktif.</strong> Pelanggan belum bisa mengumpulkan atau menukar poin, jadi laporan ini masih kosong. Datanya
          akan muncul setelah fitur poin tersedia di sistem.
        </p>
      </div>

      <section aria-label="Ringkasan poin" className="mb-4 rounded-[var(--radius-st-md)] border border-line bg-panel p-4">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
          {c.stats.map((s) => (
            <div key={s.label} className="min-w-0">
              <dt className="text-xs text-muted">{s.label}</dt>
              <dd className={cx("num mt-0.5 text-lg font-bold", s.tone === "bad" ? "text-[#b3261e]" : "text-heading")}>{s.value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-4 flex justify-end border-t border-line pt-4">
          <button type="button" disabled className={stBtnPrimary} title="Belum ada data poin untuk diunduh">
            <Download className="size-4" aria-hidden="true" />
            Download Laporan
          </button>
        </div>
      </section>

      <section aria-label={c.title} className="min-w-0 rounded-[var(--radius-st-md)] border border-line bg-panel">
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <StSelect label="Pelanggan" value={pelanggan} onChange={setPelanggan} className="sm:w-72" disabled>
            <option value="">Semua Pelanggan</option>
            {daftar.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nama}
              </option>
            ))}
          </StSelect>
          <label className="relative block w-full sm:w-80">
            <span className="sr-only">Cari laporan</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari Laporan" disabled className={cx(stField, "pl-9 pr-3 placeholder:text-muted disabled:cursor-not-allowed disabled:bg-cream")} />
          </label>
        </div>
        <div className="min-w-0 overflow-x-auto border-t border-line">
          <table className="w-full min-w-[720px] border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                {c.cols.map((col, i) => (
                  <th key={col.label} className={cx(stDataTh, col.right && "text-right", i === 0 && "pl-4", i === c.cols.length - 1 && "pr-4")}>
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={c.cols.length} className="border-b border-line px-4 py-10 text-center text-sm text-muted">
                  Belum ada data poin untuk periode yang dipilih.
                </td>
              </tr>
            </tbody>
            <tfoot>
              <tr className="font-semibold text-heading">
                {c.cols.map((col, i) => (
                  <td key={col.label} className={cx("num bg-[#f9fafb] px-2.5 py-3", col.right && "text-right", i === 0 && "pl-4", i === c.cols.length - 1 && "pr-4")}>
                    {i === 0 ? "Total" : (col.total ?? null)}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
        <StPagination page={1} pages={1} total={0} size={size} noun={c.noun} onPage={() => {}} onSize={setSize} />
      </section>
    </Shell>
  );
}
