"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, Columns3, Download, Info, Search } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { DataState, cx, toast } from "@/components/ui";
import { StPagination, StPill, StSelect, StSortTh, stBtnOutline, stBtnPrimary, stDataTd, stField, type SortState } from "@/components/dash/st";

type Raw = {
  id: string;
  no_nota: string;
  created_at: string;
  total: number;
  dibayar: number;
  sisa: number;
  status_bayar: "lunas" | "belum_lunas";
  kasir_id: string;
  customers: { nama: string } | null;
  kasir: { nama: string; email: string | null } | null;
  payments: { metode: string; jenis: string }[];
  transaction_items: { qty: number; total: number; transaction_item_costs: { harga_beli: number } | null }[];
};

type Row = {
  id: string;
  nota: string;
  waktu: string;
  kasirId: string;
  kasir: string;
  email: string;
  pelanggan: string;
  metode: string[];
  untung: number;
  tagihan: number;
  dibayar: number;
  sisa: number;
  lunas: boolean;
  /** Kredit: tidak dibayar penuh saat transaksi (masih ada sisa, atau dilunasi belakangan) */
  kredit: boolean;
};

const COLS = [
  { key: "nota", label: "No. Nota" },
  { key: "kasir", label: "Staf" },
  { key: "waktu", label: "Tanggal" },
  { key: "pelanggan", label: "Pelanggan" },
  { key: "metode", label: "Metode Pembayaran" },
  { key: "untung", label: "Keuntungan (Rp)", right: true },
  { key: "tagihan", label: "Total Tagihan (Rp)", right: true },
  { key: "dibayar", label: "Yang Dibayarkan (Rp)", right: true },
  { key: "sisa", label: "Sisa (Rp)", right: true },
  { key: "status", label: "Status Bayar" },
] as const;
type ColKey = (typeof COLS)[number]["key"];
const COL_STORE = "laporan-data-transaksi-kolom";

const angka = (n: number) => new Intl.NumberFormat("id-ID").format(Math.round(n));

/** Waktu WIB: 2026-12-02 10:13:49 */
function waktu(iso: string) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })
      .formatToParts(new Date(iso))
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
}

function toRow(t: Raw): Row {
  const bayar = t.payments.filter((p) => p.jenis !== "refund");
  const omzet = t.transaction_items.reduce((s, i) => s + Number(i.total), 0);
  const hpp = t.transaction_items.reduce((s, i) => s + Number(i.transaction_item_costs?.harga_beli ?? 0) * i.qty, 0);
  return {
    id: t.id,
    nota: t.no_nota,
    waktu: t.created_at,
    kasirId: t.kasir_id,
    kasir: t.kasir?.nama ?? "-",
    email: t.kasir?.email ?? "",
    pelanggan: t.customers?.nama ?? "Umum",
    metode: [...new Set(bayar.map((p) => p.metode))],
    untung: omzet - hpp,
    tagihan: Number(t.total),
    dibayar: Number(t.dibayar),
    sisa: Number(t.sisa),
    lunas: t.status_bayar === "lunas",
    kredit: Number(t.sisa) > 0 || t.payments.some((p) => p.jenis === "pelunasan"),
  };
}

/** Laporan > Penjualan > Data Transaksi: transaksi selesai per periode dengan keuntungan, total, dan unduhan Excel */
export function DataTransaksi({ from, to, onDetail }: { from: string; to: string; onDetail: (id: string) => void }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [methods, setMethods] = useState<string[]>([]);
  const [kasirs, setKasirs] = useState<{ id: string; nama: string }[]>([]);
  const [metode, setMetode] = useState("");
  const [kasir, setKasir] = useState("");
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<SortState<ColKey>>({ key: "waktu", dir: -1 });
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [hidden, setHidden] = useState<Set<ColKey>>(new Set());

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(COL_STORE) ?? "[]") as ColKey[];
      setHidden(new Set(saved.filter((k) => k !== "nota")));
    } catch {
      /* pilihan kolom lama rusak: pakai bawaan */
    }
    const sb = supabaseBrowser();
    void sb.from("payment_methods").select("nama").order("urutan").then(({ data }) => setMethods((data ?? []).map((m) => m.nama as string)));
    void sb.from("profiles").select("id,nama").order("nama").then(({ data }) => setKasirs((data ?? []) as { id: string; nama: string }[]));
  }, []);

  async function load() {
    setLoading(true);
    setError(null);
    const sb = supabaseBrowser();
    const all: Row[] = [];
    for (let off = 0; ; off += 1000) {
      const { data, error } = await sb
        .from("transactions")
        .select(
          "id,no_nota,created_at,total,dibayar,sisa,status_bayar,kasir_id,customers(nama),kasir:profiles!transactions_kasir_id_fkey(nama,email),payments(metode,jenis),transaction_items(qty,total,transaction_item_costs(harga_beli))",
        )
        .eq("status", "selesai")
        .gte("created_at", from)
        .lt("created_at", to)
        .order("created_at", { ascending: false })
        .range(off, off + 999);
      if (error) {
        setLoading(false);
        return setError(errMsg(error));
      }
      all.push(...((data ?? []) as unknown as Raw[]).map(toRow));
      if (!data || data.length < 1000) break;
    }
    setRows(all);
    setLoading(false);
  }
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, to]);

  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase();
    const list = rows.filter(
      (r) =>
        (!metode || r.metode.includes(metode)) &&
        (!kasir || r.kasirId === kasir) &&
        (!status || (status === "kredit") === r.kredit) &&
        (!n || r.nota.toLowerCase().includes(n)),
    );
    const val = (r: Row): string | number => {
      switch (sort.key) {
        case "nota": return r.nota;
        case "kasir": return (r.email || r.kasir).toLowerCase();
        case "waktu": return r.waktu;
        case "pelanggan": return r.pelanggan.toLowerCase();
        case "metode": return r.metode.join(", ").toLowerCase();
        case "untung": return r.untung;
        case "tagihan": return r.tagihan;
        case "dibayar": return r.dibayar;
        case "sisa": return r.sisa;
        case "status": return r.lunas ? 1 : 0;
      }
    };
    return [...list].sort((a, b) => {
      const x = val(a);
      const y = val(b);
      return (x < y ? -1 : x > y ? 1 : 0) * sort.dir;
    });
  }, [rows, metode, kasir, status, q, sort]);

  useEffect(() => setPage(1), [metode, kasir, status, q, size, from, to]);
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const current = Math.min(page, pages);
  const shown = filtered.slice((current - 1) * size, current * size);
  const sum = (f: (r: Row) => number) => filtered.reduce((s, r) => s + f(r), 0);
  const cols = COLS.filter((c) => !hidden.has(c.key));
  const show = (k: ColKey) => !hidden.has(k);

  function toggleCol(k: ColKey) {
    setHidden((h) => {
      const n = new Set(h);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      localStorage.setItem(COL_STORE, JSON.stringify([...n]));
      return n;
    });
  }

  async function download() {
    try {
      const XLSX = await import("xlsx");
      const cell = (r: Row, k: ColKey): string | number => {
        switch (k) {
          case "nota": return r.nota;
          case "kasir": return r.email || r.kasir;
          case "waktu": return waktu(r.waktu);
          case "pelanggan": return r.pelanggan;
          case "metode": return r.metode.join(", ");
          case "untung": return r.untung;
          case "tagihan": return r.tagihan;
          case "dibayar": return r.dibayar;
          case "sisa": return r.sisa;
          case "status": return r.lunas ? "Lunas" : "Belum Lunas";
        }
      };
      const head = cols.map((c) => c.label.replace(" (Rp)", ""));
      const ws = XLSX.utils.aoa_to_sheet([head, ...filtered.map((r) => cols.map((c) => cell(r, c.key)))]);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "TRANSAKSI");
      XLSX.writeFile(wb, `data-transaksi-${from.slice(0, 10)}_${to.slice(0, 10)}.xlsx`);
      toast.ok(`${filtered.length} transaksi diunduh.`);
    } catch (e) {
      toast.bad(errMsg(e));
    }
  }

  return (
    <>
      <section aria-label="Unduh laporan" className="mb-4 rounded-[var(--radius-st-md)] border border-line bg-panel p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2 text-sm text-heading">
            <Info className="mt-0.5 size-4 shrink-0 text-[#a56a07]" aria-hidden="true" />
            <span>
              File Excel berisi kolom transaksi yang sedang tampil. Rincian barang per transaksi ada di laporan{" "}
              <Link href="/dashboard/laporan?tab=produk" className="font-medium text-rose underline-offset-2 hover:underline">
                Penjualan per Barang
              </Link>
              .
            </span>
          </p>
          <button type="button" onClick={download} disabled={loading || !filtered.length} className={cx(stBtnPrimary, "shrink-0")}>
            <Download className="size-4" aria-hidden="true" />
            Download Laporan
          </button>
        </div>
      </section>

      <section aria-label="Filter transaksi" className="mb-4 rounded-[var(--radius-st-md)] border border-line bg-panel p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <StSelect label="Metode pembayaran" value={metode} onChange={setMetode}>
            <option value="">Semua Metode Pembayaran</option>
            {methods.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </StSelect>
          <StSelect label="Kasir" value={kasir} onChange={setKasir}>
            <option value="">Semua Kasir</option>
            {kasirs.map((k) => (
              <option key={k.id} value={k.id}>
                {k.nama}
              </option>
            ))}
          </StSelect>
          <StSelect label="Tipe transaksi" value={status} onChange={setStatus}>
            <option value="">Semua Tipe Transaksi</option>
            <option value="tunai">Tunai</option>
            <option value="kredit">Kredit</option>
          </StSelect>

        </div>
        <div className="mt-3 flex flex-col gap-3 border-t border-line pt-3 sm:flex-row sm:items-center sm:justify-between">
          <label className="relative block w-full sm:w-80">
            <span className="sr-only">Cari no. nota</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari No. Nota" className={cx(stField, "pl-9 pr-3 placeholder:text-muted")} />
          </label>
          <AturKolom hidden={hidden} onToggle={toggleCol} />
        </div>
      </section>

      <DataState
        loading={loading}
        error={error}
        empty={!filtered.length}
        onRetry={load}
        emptyTitle={rows.length ? "Tidak ada transaksi yang cocok" : "Belum ada transaksi di periode ini"}
        emptyText={rows.length ? "Ubah filter atau kata kunci." : "Pilih periode lain."}
      >
        <section aria-label="Data transaksi" className="min-w-0 rounded-[var(--radius-st-md)] border border-line bg-panel">
          <div className="min-w-0 overflow-x-auto">
            <table className="w-full min-w-[960px] border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  {cols.map((c, i) => (
                    <StSortTh
                      key={c.key}
                      k={c.key}
                      label={c.label}
                      sort={sort}
                      onSort={setSort}
                      right={"right" in c && c.right}
                      className={cx(i === 0 && "pl-4", i === cols.length - 1 && "pr-4")}
                    />
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id}>
                    {show("nota") ? (
                      <td className={cx(stDataTd, "pl-4")}>
                        <button
                          type="button"
                          onClick={() => onDetail(r.id)}
                          className="num min-h-11 whitespace-nowrap text-left font-medium text-rose underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose lg:min-h-0"
                        >
                          {r.nota}
                        </button>
                      </td>
                    ) : null}
                    {show("kasir") ? (
                      <td className={cx(stDataTd, "whitespace-nowrap")}>
                        <span className="text-heading">{r.kasir}</span>
                        {r.email ? <span className="block text-xs text-muted">{r.email}</span> : null}
                      </td>
                    ) : null}
                    {show("waktu") ? <td className={cx(stDataTd, "num whitespace-nowrap text-heading")}>{waktu(r.waktu)}</td> : null}
                    {show("pelanggan") ? <td className={cx(stDataTd, "whitespace-nowrap")}>{r.pelanggan}</td> : null}
                    {show("metode") ? <td className={cx(stDataTd, "whitespace-nowrap")}>{r.metode.join(", ") || <span className="text-muted">-</span>}</td> : null}
                    {show("untung") ? (
                      <td className={cx(stDataTd, "num text-right font-medium", r.untung < 0 ? "text-[#b3261e]" : "text-[#005320]")}>{angka(r.untung)}</td>
                    ) : null}
                    {show("tagihan") ? <td className={cx(stDataTd, "num text-right text-heading")}>{angka(r.tagihan)}</td> : null}
                    {show("dibayar") ? <td className={cx(stDataTd, "num text-right text-heading")}>{angka(r.dibayar)}</td> : null}
                    {show("sisa") ? <td className={cx(stDataTd, "num text-right", r.sisa > 0 ? "text-[#653e00]" : "text-muted")}>{r.sisa > 0 ? angka(r.sisa) : "-"}</td> : null}
                    {show("status") ? (
                      <td className={cx(stDataTd, "pr-4")}>
                        <StPill tone={r.lunas ? "ok" : "warn"}>{r.lunas ? "Lunas" : "Belum Lunas"}</StPill>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-semibold text-heading">
                  {cols.map((c, i) => {
                    const tot: Partial<Record<ColKey, number>> = {
                      untung: sum((r) => r.untung),
                      tagihan: sum((r) => r.tagihan),
                      dibayar: sum((r) => r.dibayar),
                      sisa: sum((r) => r.sisa),
                    };
                    const cls = cx("border-t border-line bg-[#f9fafb] px-2.5 py-3", i === 0 && "pl-4", i === cols.length - 1 && "pr-4");
                    if (i === 0) return <td key={c.key} className={cx(cls, "whitespace-nowrap")}>Total {angka(filtered.length)} transaksi</td>;
                    return (
                      <td key={c.key} className={cx(cls, "num whitespace-nowrap text-right")}>
                        {tot[c.key] !== undefined ? `Rp${angka(tot[c.key]!)}` : null}
                      </td>
                    );
                  })}
                </tr>
              </tfoot>
            </table>
          </div>
          <StPagination page={current} pages={pages} total={filtered.length} size={size} noun="transaksi" onPage={setPage} onSize={setSize} />
        </section>
      </DataState>
      <p className="mt-3 text-xs leading-5 text-muted">
        *) Hanya transaksi berstatus selesai. Tunai: dibayar penuh saat transaksi. Kredit: ada sisa tagihan saat transaksi, termasuk yang sudah dilunasi belakangan. Keuntungan = total penjualan barang dikurangi harga dasar yang tercatat saat transaksi.
      </p>
    </>
  );
}

/** Pilihan kolom yang tampil (tersimpan di perangkat ini) */
function AturKolom({ hidden, onToggle }: { hidden: Set<ColKey>; onToggle: (k: ColKey) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onDown = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [open]);
  return (
    <div ref={box} className="relative">
      <button type="button" aria-expanded={open} aria-haspopup="true" onClick={() => setOpen((o) => !o)} className={stBtnOutline}>
        <Columns3 className="size-4" aria-hidden="true" />
        Atur Kolom
        <ChevronDown className={cx("size-4 transition-transform", open && "rotate-180")} aria-hidden="true" />
      </button>
      {open ? (
        <fieldset className="absolute right-0 top-full z-30 mt-1 w-64 rounded-[var(--radius-st-md)] border border-line bg-panel p-2 shadow-[0_12px_32px_rgb(0_0_0/0.14)]">
          <legend className="sr-only">Kolom yang ditampilkan</legend>
          {COLS.map((c) => (
            <label key={c.key} className={cx("flex min-h-11 items-center gap-3 rounded-[8px] px-2 text-sm text-heading lg:min-h-9", c.key === "nota" ? "opacity-60" : "hover:bg-cream")}>
              <input type="checkbox" className="size-4 accent-[#e11d74]" checked={!hidden.has(c.key)} disabled={c.key === "nota"} onChange={() => onToggle(c.key)} />
              {c.label.replace(" (Rp)", "")}
            </label>
          ))}
        </fieldset>
      ) : null}
    </div>
  );
}
