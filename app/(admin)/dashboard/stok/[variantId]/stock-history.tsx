"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CalendarDays, Download, Search } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { addDays, rp, todayWIB, variantLabel, wibRange } from "@/lib/format";
import { DataState, cx, toast } from "@/components/ui";
import { Shell } from "@/components/dash/page-head";
import { StPagination, StSortTh, stBtnPrimary, stDataTd, stField, type SortState } from "@/components/dash/st";
import { useCan } from "@/components/access";

type Move = {
  id: string;
  tipe: "in" | "sale" | "adjust" | "cancel" | "import" | "retur";
  qty: number;
  stok_sesudah: number;
  harga_beli: number | null;
  alasan: string | null;
  created_at: string;
  profiles: { nama: string; email: string | null } | null;
};

const MODE: Record<Move["tipe"], string> = {
  in: "Stok Masuk",
  sale: "Penjualan",
  adjust: "Penyesuaian",
  cancel: "Batal Transaksi",
  import: "Import",
  retur: "Retur",
};

type SortKey = "tanggal" | "masuk" | "keluar" | "stok" | "dasar" | "email" | "mode" | "ket";

/** Waktu WIB lengkap seperti di log: 2026-12-02 10:13:49 */
function waktu(iso: string) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    })
      .formatToParts(new Date(iso))
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
}

function awalBulan(ymd: string) {
  return `${ymd.slice(0, 7)}-01`;
}
function akhirBulan(ymd: string) {
  const [y, m] = ymd.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
  return addDays(next, -1);
}

export function StockHistory({ variantId }: { variantId: string }) {
  const today = todayWIB();
  const [head, setHead] = useState<{ nama: string; label: string; sku: string; stok: number; harga_jual: number } | null>(null);
  const [rows, setRows] = useState<Move[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [from, setFrom] = useState(awalBulan(today));
  const [to, setTo] = useState(akhirBulan(today));
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<SortState<SortKey>>({ key: "tanggal", dir: -1 });
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);

  async function load() {
    setLoading(true);
    setError(null);
    const sb = supabaseBrowser();
    const r = wibRange(from, to);
    const [v, m] = await Promise.all([
      sb.from("product_variants").select("sku,warna,ukuran,sph,cyl,stok,harga_jual,products(nama)").eq("id", variantId).maybeSingle(),
      sb
        .from("stock_movements")
        .select("id,tipe,qty,stok_sesudah,harga_beli,alasan,created_at,profiles(nama,email)")
        .eq("variant_id", variantId)
        .gte("created_at", r.from)
        .lt("created_at", r.to)
        .order("created_at", { ascending: false })
        .limit(5000),
    ]);
    setLoading(false);
    if (v.error || m.error) return setError(errMsg(v.error ?? m.error));
    if (!v.data) return setError("Barang tidak ditemukan.");
    const d = v.data as unknown as { sku: string; stok: number; harga_jual: number; products: { nama: string } } & Parameters<typeof variantLabel>[0];
    setHead({ nama: d.products.nama, label: variantLabel(d), sku: d.sku, stok: d.stok, harga_jual: Number(d.harga_jual) });
    setRows((m.data ?? []) as unknown as Move[]);
  }
  useEffect(() => {
    if (from && to && from <= to) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variantId, from, to]);

  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase();
    const list = rows.filter((r) =>
      !n ? true : [waktu(r.created_at), MODE[r.tipe], r.alasan, r.profiles?.email, r.profiles?.nama, String(r.qty), String(r.stok_sesudah)].filter(Boolean).join(" ").toLowerCase().includes(n),
    );
    const val = (r: Move): string | number => {
      switch (sort.key) {
        case "tanggal": return r.created_at;
        case "masuk": return r.qty > 0 ? r.qty : 0;
        case "keluar": return r.qty < 0 ? -r.qty : 0;
        case "stok": return r.stok_sesudah;
        case "dasar": return r.harga_beli ?? -1;
        case "email": return (r.profiles?.email ?? "").toLowerCase();
        case "mode": return MODE[r.tipe];
        case "ket": return (r.alasan ?? "").toLowerCase();
      }
    };
    return [...list].sort((a, b) => {
      const x = val(a);
      const y = val(b);
      return (x < y ? -1 : x > y ? 1 : 0) * sort.dir;
    });
  }, [rows, q, sort]);

  useEffect(() => setPage(1), [q, from, to, size]);
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const current = Math.min(page, pages);
  const shown = filtered.slice((current - 1) * size, current * size);

  const canExport = useCan("data.ekspor");
  async function downloadExcel() {
    if (!canExport) return;
    if (!head) return;
    try {
      const XLSX = await import("xlsx");
      const body = filtered.map((r) => [
        waktu(r.created_at),
        r.qty > 0 ? r.qty : 0,
        r.qty < 0 ? -r.qty : 0,
        r.stok_sesudah,
        r.harga_beli ?? "-",
        head.harga_jual,
        r.profiles?.email ?? "",
        MODE[r.tipe],
        r.alasan ?? "",
      ]);
      const ws = XLSX.utils.aoa_to_sheet([["Tanggal", "Masuk", "Keluar", "Stok", "Harga Dasar", "Harga Jual", "Email", "Mode", "Keterangan"], ...body]);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "LOG");
      XLSX.writeFile(wb, `log-${head.sku}-${from}_${to}.xlsx`);
      toast.ok(`${body.length} baris log diunduh.`);
    } catch (e) {
      toast.bad(errMsg(e));
    }
  }

  const rangeBad = from > to;

  return (
    <Shell>
      {/* Kepala: jejak Database / Manajemen Stok / Kode */}
      <div className="-mx-3 -mt-5 mb-5 border-b border-line bg-panel px-3 py-4 sm:-mx-6 sm:-mt-6 sm:mb-6 sm:px-6 lg:-mx-8 lg:px-8">
        <nav aria-label="Jejak Halaman" className="mb-0.5 text-xs text-muted">
          <span>Database</span>
          <span aria-hidden="true" className="mx-1.5">/</span>
          <Link href="/dashboard/stok" className="inline-flex min-h-6 items-center font-medium text-ink underline underline-offset-2 hover:decoration-2 hover:text-hover">
            Manajemen Stok
          </Link>
          <span aria-hidden="true" className="mx-1.5">/</span>
          <span aria-current="page" className="font-medium text-heading">
            {head?.sku ?? "…"}
          </span>
        </nav>
        <h1 className="text-[22px] font-bold leading-8 tracking-[-0.2px] text-heading">Log Barang</h1>
        <dl className="mt-3 grid grid-cols-2 gap-x-8 gap-y-2 text-sm sm:flex sm:flex-wrap">
          <div className="min-w-0">
            <dt className="text-xs text-muted">Nama</dt>
            <dd className="font-medium text-heading">
              {head ? head.nama : "…"}
              {head?.label ? <span className="font-normal text-muted"> · {head.label}</span> : null}
            </dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-muted">Kode</dt>
            <dd className="num break-all text-heading">{head?.sku ?? "…"}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs text-muted">Sisa Stok</dt>
            <dd className="num font-semibold text-heading">{head ? head.stok : "…"}</dd>
          </div>
        </dl>
      </div>

      <section aria-label="Filter Log" className="mb-4 rounded-[var(--radius-st-md)] border border-line bg-panel p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <fieldset className="grid min-w-0 grid-cols-2 items-center gap-2 sm:flex">
              <legend className="sr-only">Rentang Tanggal</legend>
              <label className={cx("flex min-h-11 min-w-0 items-center gap-2 rounded-[var(--radius-st)] border bg-panel px-3", rangeBad ? "border-bad" : "border-line-strong")}>
                <CalendarDays className="hidden size-4 shrink-0 text-muted sm:block" aria-hidden="true" />
                <span className="sr-only">Dari tanggal</span>
                <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className="min-h-10 w-full min-w-0 bg-transparent text-sm text-heading focus:outline-none" />
              </label>
              <span className="hidden text-sm text-muted sm:inline">s.d.</span>
              <label className={cx("flex min-h-11 min-w-0 items-center gap-2 rounded-[var(--radius-st)] border bg-panel px-3", rangeBad ? "border-bad" : "border-line-strong")}>
                <span className="sr-only">Sampai tanggal</span>
                <input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className="min-h-10 w-full min-w-0 bg-transparent text-sm text-heading focus:outline-none" />
              </label>
            </fieldset>
            <button type="button" hidden={!canExport} onClick={downloadExcel} disabled={loading || !filtered.length} className={stBtnPrimary}>
              <Download className="size-4" aria-hidden="true" />
              Download Excel
            </button>
          </div>
          <label className="relative block w-full lg:w-72">
            <span className="sr-only">Cari log barang</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari Log Barang"
              className={cx(stField, "pl-9 pr-3 placeholder:text-muted")}
            />
          </label>
        </div>
        {rangeBad ? (
          <p role="alert" className="mt-2 text-xs text-bad">
            Tanggal awal harus sebelum tanggal akhir.
          </p>
        ) : null}
        <p className="mt-3 text-xs leading-5 text-muted">*) Harga dasar hanya tercatat saat stok masuk. Pergerakan lain (penjualan, penyesuaian, batal) tertulis &quot;-&quot;.</p>
      </section>

      <DataState
        loading={loading}
        error={error}
        empty={!filtered.length}
        onRetry={load}
        emptyTitle={rows.length ? "Tidak Ada Log Yang Cocok" : "Belum ada pergerakan stok di rentang ini"}
        emptyText={rows.length ? "Ubah kata kunci pencarian." : "Pilih rentang tanggal lain."}
      >
        <section aria-label="Log Barang" className="min-w-0 rounded-[var(--radius-st-md)] border border-line bg-panel">
          <div className="min-w-0 overflow-x-auto">
            <table className="w-full min-w-[1000px] border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <StSortTh k="tanggal" label="Tanggal" sort={sort} onSort={setSort} className="pl-4" />
                  <StSortTh k="masuk" label="Masuk" sort={sort} onSort={setSort} right />
                  <StSortTh k="keluar" label="Keluar" sort={sort} onSort={setSort} right />
                  <StSortTh k="stok" label="Stok" sort={sort} onSort={setSort} right />
                  <StSortTh k="dasar" label="Harga Dasar*" sort={sort} onSort={setSort} right />
                  <th className="whitespace-nowrap border-b border-line bg-soft px-2.5 py-3 text-right text-xs font-medium text-heading">Harga Jual</th>
                  <StSortTh k="email" label="Email" sort={sort} onSort={setSort} />
                  <StSortTh k="mode" label="Mode" sort={sort} onSort={setSort} />
                  <StSortTh k="ket" label="Keterangan" sort={sort} onSort={setSort} className="pr-4" />
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id}>
                    <td className={cx(stDataTd, "num whitespace-nowrap pl-4 text-heading")}>{waktu(r.created_at)}</td>
                    <td className={cx(stDataTd, "num text-right", r.qty > 0 ? "font-semibold text-ok" : "text-muted")}>{r.qty > 0 ? `+${r.qty}` : 0}</td>
                    <td className={cx(stDataTd, "num text-right", r.qty < 0 ? "font-semibold text-bad" : "text-muted")}>{r.qty < 0 ? `−${-r.qty}` : 0}</td>
                    <td className={cx(stDataTd, "num text-right font-medium text-heading")}>{r.stok_sesudah}</td>
                    <td className={cx(stDataTd, "num whitespace-nowrap text-right")}>{r.harga_beli !== null ? rp(r.harga_beli) : <span className="text-muted">-</span>}</td>
                    <td className={cx(stDataTd, "num whitespace-nowrap text-right")}>{head ? rp(head.harga_jual) : "-"}</td>
                    <td className={cx(stDataTd, "whitespace-nowrap")}>{r.profiles?.email ?? <span className="text-muted">{r.profiles?.nama ?? "Sistem"}</span>}</td>
                    <td className={cx(stDataTd, "whitespace-nowrap")}>{MODE[r.tipe]}</td>
                    <td className={cx(stDataTd, "min-w-[180px] pr-4")}>{r.alasan ?? <span className="text-muted">-</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <StPagination page={current} pages={pages} total={filtered.length} size={size} noun="log" onPage={setPage} onSize={setSize} />
        </section>
      </DataState>
    </Shell>
  );
}
