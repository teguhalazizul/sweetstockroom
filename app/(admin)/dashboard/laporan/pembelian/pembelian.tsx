"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Download, Search } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { variantLabel } from "@/lib/format";
import { DataState, cx, toast } from "@/components/ui";
import { PageHead, PeriodFilter, Shell, usePeriod } from "@/components/dash/page-head";
import { StPagination, StPill, StSortTh, stBtnPrimary, stDataTd, stField, type SortState } from "@/components/dash/st";

type Move = {
  id: string;
  tipe: "in" | "import";
  qty: number;
  harga_beli: number | null;
  alasan: string | null;
  created_at: string;
  variant_id: string;
  profiles: { nama: string; email: string | null } | null;
  product_variants: ({ sku: string; products: { nama: string } | null } & Parameters<typeof variantLabel>[0]) | null;
};

/** Satu kali stok masuk (Data Pembelian) */
type Entry = { id: string; waktu: string; variantId: string; kode: string; nama: string; varian: string; qty: number; harga: number | null; total: number | null; ket: string; staf: string };

const angka = (n: number) => new Intl.NumberFormat("id-ID").format(Math.round(n));
const SUMBER: Record<Move["tipe"], string> = { in: "Tambah Stok", import: "Import" };

/** Waktu WIB: 2026-12-02 10:13:49 */
function waktu(iso: string) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })
      .formatToParts(new Date(iso))
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
}

/**
 * Laporan > Pembelian. Sumbernya stok masuk (Tambah Stok di Manajemen Stok dan Import),
 * karena aplikasi belum punya modul pembelian ke supplier. Satu baris = satu kali stok masuk.
 */
export function Pembelian() {
  const p = usePeriod("bulan_ini");
  const { from, to } = p.range;
  const [entries, setEntries] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<SortState<string>>({ key: "waktu", dir: -1 });
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);

  async function load() {
    setLoading(true);
    setError(null);
    const sb = supabaseBrowser();
    const all: Entry[] = [];
    for (let off = 0; ; off += 1000) {
      const { data, error } = await sb
        .from("stock_movements")
        .select("id,tipe,qty,harga_beli,alasan,created_at,variant_id,profiles(nama,email),product_variants(sku,warna,ukuran,sph,cyl,products(nama))")
        .in("tipe", ["in", "import"])
        .gte("created_at", from)
        .lt("created_at", to)
        .order("created_at", { ascending: false })
        .range(off, off + 999);
      if (error) {
        setLoading(false);
        return setError(errMsg(error));
      }
      for (const m of (data ?? []) as unknown as Move[]) {
        const v = m.product_variants;
        const harga = m.harga_beli === null ? null : Number(m.harga_beli);
        all.push({
          id: m.id,
          waktu: m.created_at,
          variantId: m.variant_id,
          kode: v?.sku ?? "-",
          nama: v?.products?.nama ?? "Barang terhapus",
          varian: v ? variantLabel(v) : "",
          qty: m.qty,
          harga,
          total: harga === null ? null : harga * m.qty,
          ket: [SUMBER[m.tipe], m.alasan].filter(Boolean).join(": "),
          staf: m.profiles?.email ?? m.profiles?.nama ?? "Sistem",
        });
      }
      if (!data || data.length < 1000) break;
    }
    setEntries(all);
    setLoading(false);
  }
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to]);

  const barang = useMemo(() => new Set(entries.map((e) => e.variantId)).size, [entries]);

  const list = useMemo(() => {
    const n = q.trim().toLowerCase();
    const hit = entries.filter((r) => !n || [r.kode, r.nama, r.varian, r.ket, r.staf].join(" ").toLowerCase().includes(n));
    const val = (r: Entry): string | number => {
      const v = (r as Record<string, unknown>)[sort.key];
      return typeof v === "number" ? v : v === null || v === undefined ? -1 : String(v).toLowerCase();
    };
    return [...hit].sort((a, b) => {
      const x = val(a);
      const y = val(b);
      return (x < y ? -1 : x > y ? 1 : 0) * sort.dir;
    });
  }, [entries, q, sort]);

  useEffect(() => setPage(1), [q, size, from, to]);
  const pages = Math.max(1, Math.ceil(list.length / size));
  const current = Math.min(page, pages);
  const shown = list.slice((current - 1) * size, current * size);

  const totQty = entries.reduce((s, e) => s + e.qty, 0);
  const totNilai = entries.reduce((s, e) => s + (e.total ?? 0), 0);
  const tanpaHarga = entries.filter((e) => e.harga === null).length;
  const title = "Data Pembelian";

  async function download() {
    try {
      const XLSX = await import("xlsx");
      const aoa = [
        ["Tanggal", "Kode", "Nama", "Varian", "Qty", "Harga Dasar", "Total", "Keterangan", "Staf"],
        ...list.map((e) => [waktu(e.waktu), e.kode, e.nama, e.varian, e.qty, e.harga ?? "-", e.total ?? "-", e.ket, e.staf]),
      ];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), title.toUpperCase());
      XLSX.writeFile(wb, `data-pembelian-${from.slice(0, 10)}_${to.slice(0, 10)}.xlsx`);
      toast.ok(`${list.length} baris diunduh.`);
    } catch (e) {
      toast.bad(errMsg(e));
    }
  }

  return (
    <Shell>
      <PageHead title={title} crumbs={["Laporan"]}>
        <PeriodFilter p={p} />
      </PageHead>

      <section aria-label="Ringkasan pembelian" className="mb-4 rounded-[var(--radius-st-md)] border border-line bg-panel p-4">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
          <Stat label="Total Pembelian" value={loading ? "–" : `Rp${angka(totNilai)}`} />
          <Stat label="Stok Masuk" value={loading ? "–" : `${angka(entries.length)} kali`} />
          <Stat label="Total Qty" value={loading ? "–" : angka(totQty)} />
          <Stat label="Barang" value={loading ? "–" : angka(barang)} />
        </dl>
        <div className="mt-4 flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs leading-5 text-muted">
            Sumber data: stok masuk dari{" "}
            <Link href="/dashboard/stok" className="font-medium text-rose underline-offset-2 hover:underline">
              Manajemen Stok
            </Link>{" "}
            (Tambah Stok) dan Import.
            {tanpaHarga ? ` ${angka(tanpaHarga)} stok masuk tanpa harga dasar tidak dihitung ke Total Pembelian.` : ""}
          </p>
          <button type="button" onClick={download} disabled={loading || !list.length} className={cx(stBtnPrimary, "shrink-0")}>
            <Download className="size-4" aria-hidden="true" />
            Download Laporan
          </button>
        </div>
      </section>

      <section aria-label={title} className="min-w-0 rounded-[var(--radius-st-md)] border border-line bg-panel">
        <div className="p-4">
          <label className="relative block w-full sm:w-80">
            <span className="sr-only">Cari laporan</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari Laporan" className={cx(stField, "pl-9 pr-3 placeholder:text-muted")} />
          </label>
        </div>
        <DataState
          loading={loading}
          error={error}
          empty={!list.length}
          onRetry={load}
          emptyTitle={entries.length ? "Tidak ada data yang cocok" : "Belum ada stok masuk di periode ini"}
          emptyText={entries.length ? "Ubah kata kunci pencarian." : "Coba pilih periode lain."}
        >
          <div className="min-w-0 overflow-x-auto border-t border-line">
            <table className="w-full min-w-[960px] border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <StSortTh k="waktu" label="Tanggal" sort={sort} onSort={setSort} className="pl-4" />
                  <StSortTh k="kode" label="Kode" sort={sort} onSort={setSort} />
                  <StSortTh k="nama" label="Nama Barang" sort={sort} onSort={setSort} />
                  <StSortTh k="qty" label="Qty" sort={sort} onSort={setSort} right />
                  <StSortTh k="harga" label="Harga Dasar (Rp)" sort={sort} onSort={setSort} right />
                  <StSortTh k="total" label="Total (Rp)" sort={sort} onSort={setSort} right />
                  <StSortTh k="ket" label="Keterangan" sort={sort} onSort={setSort} />
                  <StSortTh k="staf" label="Staf" sort={sort} onSort={setSort} className="pr-4" />
                </tr>
              </thead>
              <tbody>
                {shown.map((e) => (
                  <tr key={e.id}>
                    <td className={cx(stDataTd, "num whitespace-nowrap pl-4 text-heading")}>{waktu(e.waktu)}</td>
                    <td className={cx(stDataTd, "num whitespace-nowrap")}>
                      <Link href={`/dashboard/stok/${e.variantId}`} className="font-medium text-rose underline-offset-2 hover:underline">
                        {e.kode}
                      </Link>
                    </td>
                    <td className={cx(stDataTd, "min-w-[160px]")}>
                      <span className="font-medium text-heading">{e.nama}</span>
                      {e.varian ? <span className="block text-xs text-muted">{e.varian}</span> : null}
                    </td>
                    <td className={cx(stDataTd, "num text-right text-heading")}>{angka(e.qty)}</td>
                    <td className={cx(stDataTd, "num whitespace-nowrap text-right")}>{e.harga === null ? <StPill tone="warn">Tanpa harga</StPill> : angka(e.harga)}</td>
                    <td className={cx(stDataTd, "num text-right font-medium text-heading")}>{e.total === null ? <span className="text-muted">-</span> : angka(e.total)}</td>
                    <td className={cx(stDataTd, "min-w-[180px]")}>{e.ket}</td>
                    <td className={cx(stDataTd, "whitespace-nowrap pr-4")}>{e.staf}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-semibold text-heading">
                  <td colSpan={3} className="border-t border-line bg-[#f9fafb] py-3 pl-4">
                    Total {angka(list.length)} stok masuk
                  </td>
                  <td className="num border-t border-line bg-[#f9fafb] px-2.5 py-3 text-right">{angka(list.reduce((s, e) => s + e.qty, 0))}</td>
                  <td className="border-t border-line bg-[#f9fafb]" />
                  <td className="num border-t border-line bg-[#f9fafb] px-2.5 py-3 text-right">Rp{angka(list.reduce((s, e) => s + (e.total ?? 0), 0))}</td>
                  <td colSpan={2} className="border-t border-line bg-[#f9fafb] pr-4" />
                </tr>
              </tfoot>
            </table>
          </div>
          <StPagination page={current} pages={pages} total={list.length} size={size} noun="stok masuk" onPage={setPage} onSize={setSize} />
        </DataState>
      </section>
    </Shell>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="num mt-0.5 text-lg font-bold text-heading [overflow-wrap:anywhere]">{value}</dd>
    </div>
  );
}
