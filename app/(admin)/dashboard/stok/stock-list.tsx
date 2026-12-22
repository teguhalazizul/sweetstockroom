"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Download, Search, Upload } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { fileStamp, fmtDate, num, rp, variantLabel } from "@/lib/format";
import type { Category } from "@/lib/types";
import { Button, DataState, Dialog, LoadingRows, ErrorState, Segmented, cx, toast } from "@/components/ui";
import { PageHead, Shell } from "@/components/dash/page-head";
import {
  StAvatar,
  StInfoTip,
  StPagination,
  StPill,
  StSelect,
  StSortTh,
  stBtnOutline,
  stDataTd,
  stDataTh,
  stField,
  stRowBtn,
  type SortState,
} from "@/components/dash/st";
import { useCan } from "@/components/access";
import { ImportStokDialog } from "./import-stok";

export type StockRow = {
  id: string;
  product_id: string;
  sku: string;
  kode_lama: string | null;
  warna: string | null;
  ukuran: string | null;
  sph: number | null;
  cyl: number | null;
  stok: number;
  stok_min: number;
  harga_jual: number;
  aktif: boolean;
  variant_costs: { harga_beli: number } | null;
  products: {
    id: string;
    nama: string;
    foto_url: string | null;
    category_id: string | null;
    aktif: boolean;
    tipe: string;
    lacak_stok: boolean;
    categories: { nama: string } | null;
  };
};

type SortKey = "kode" | "nama" | "kategori" | "stok" | "jual" | "dasar";

const angka = (n: number) => new Intl.NumberFormat("id-ID").format(Math.round(n));
const dasarOf = (r: StockRow) => Number(r.variant_costs?.harga_beli ?? 0);
const namaOf = (r: StockRow) => r.products.nama;

/** Isi pop note kolom Harga Dasar (dipakai di tabel dan dialog Ubah Stok) */
export function HargaDasarNote() {
  return (
    <>
      <strong className="mb-1 block font-semibold">Tentang harga dasar:</strong>
      <ul className="list-disc space-y-1 pl-4">
        <li>Harga dasar diubah lewat form Barang atau Jasa, otomatis dari Pembelian ke supplier, atau dari kolom Harga Beli di Import Stok. Tombol Ubah tidak mengubahnya.</li>
        <li>Laba di laporan memakai harga dasar yang tercatat saat transaksi terjadi, jadi transaksi lama tidak ikut berubah.</li>
      </ul>
    </>
  );
}

export function StockList({ initialLow }: { initialLow: boolean }) {
  const [rows, setRows] = useState<StockRow[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [low, setLow] = useState(initialLow);
  const [sort, setSort] = useState<SortState<SortKey>>({ key: "nama", dir: 1 });
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const canStok = useCan("stok.ubah");
  const [ubah, setUbah] = useState<StockRow | null>(null);
  const [detail, setDetail] = useState<StockRow | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    const sb = supabaseBrowser();
    const all: StockRow[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb
        .from("product_variants")
        .select(
          "id,product_id,sku,kode_lama,warna,ukuran,sph,cyl,stok,stok_min,harga_jual,aktif,variant_costs(harga_beli),products!inner(id,nama,foto_url,category_id,aktif,tipe,lacak_stok,categories(nama))",
        )
        .eq("aktif", true)
        .eq("is_rx", false)
        .eq("products.tipe", "barang")
        .eq("products.lacak_stok", true)
        .eq("products.aktif", true)
        .order("sku")
        .range(from, from + 999);
      if (error) {
        setLoading(false);
        return setError(errMsg(error));
      }
      all.push(...((data ?? []) as unknown as StockRow[]));
      if (!data || data.length < 1000) break;
    }
    const c = await sb.from("categories").select("*").order("nama");
    setCats((c.data ?? []) as Category[]);
    setRows(all);
    setLoading(false);
  }
  useEffect(() => {
    void load();
  }, []);

  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase();
    const list = rows.filter((r) => {
      if (low && r.stok > r.stok_min) return false;
      if (cat && r.products.category_id !== cat) return false;
      if (n) {
        const hay = [r.products.nama, variantLabel(r), r.sku, r.kode_lama, r.products.categories?.nama, String(r.stok), String(r.harga_jual), String(dasarOf(r))]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(n)) return false;
      }
      return true;
    });
    const val = (r: StockRow): string | number => {
      switch (sort.key) {
        case "kode": return r.sku.toLowerCase();
        case "nama": return `${namaOf(r)} ${variantLabel(r)}`.toLowerCase();
        case "kategori": return (r.products.categories?.nama ?? "").toLowerCase();
        case "stok": return r.stok;
        case "jual": return Number(r.harga_jual);
        case "dasar": return dasarOf(r);
      }
    };
    return [...list].sort((a, b) => {
      const x = val(a);
      const y = val(b);
      return (x < y ? -1 : x > y ? 1 : 0) * sort.dir;
    });
  }, [rows, q, cat, low, sort]);

  useEffect(() => setPage(1), [q, cat, low, size]);
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const current = Math.min(page, pages);
  const shown = filtered.slice((current - 1) * size, current * size);

  const kpi = {
    nilai: rows.reduce((s, r) => s + r.stok * dasarOf(r), 0),
    varian: rows.length,
    menipis: rows.filter((r) => r.stok > 0 && r.stok <= r.stok_min).length,
    habis: rows.filter((r) => r.stok <= 0).length,
  };

  const canExport = useCan("data.ekspor");
  async function exportStok() {
    if (!canExport) return;
    try {
      const XLSX = await import("xlsx");
      const head = ["Kode", "Nama", "Varian", "Kategori", "Stok", "Stok Min", "Harga Jual", "Harga Dasar", "Nilai Stok"];
      const body = filtered.map((r) => [
        r.sku,
        r.products.nama,
        variantLabel(r),
        r.products.categories?.nama ?? "",
        r.stok,
        r.stok_min,
        Number(r.harga_jual),
        dasarOf(r),
        r.stok * dasarOf(r),
      ]);
      const ws = XLSX.utils.aoa_to_sheet([head, ...body]);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "STOK");
      XLSX.writeFile(wb, `stok-${fileStamp()}.xlsx`);
      toast.ok(`${body.length} baris stok diekspor.`);
    } catch (e) {
      toast.bad(errMsg(e));
    }
  }

  return (
    <Shell>
      <PageHead title="Manajemen Stok" crumbs={["Database"]} />

      {/* Ringkasan (kartu KPI layar Stitch "Manajemen Stok") */}
      <dl className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { k: "Nilai Persediaan", v: rp(kpi.nilai), cls: "text-heading" },
          { k: "Total Varian", v: num(kpi.varian), cls: "text-heading" },
          { k: "Menipis", v: num(kpi.menipis), cls: "text-[#a56a07]" },
          { k: "Habis", v: num(kpi.habis), cls: "text-[#b3261e]" },
        ].map((c) => (
          <div key={c.k} className="min-w-0 rounded-[var(--radius-st-md)] border border-line bg-panel px-4 py-3">
            <dt className="text-xs text-muted">{c.k}</dt>
            <dd className={cx("num mt-1 text-[clamp(16px,4.4vw,20px)] font-bold leading-7 [overflow-wrap:anywhere]", c.cls)}>{loading ? "–" : c.v}</dd>
          </div>
        ))}
      </dl>

      {/* Toolbar */}
      <section aria-label="Aksi Dan Filter" className="mb-4 rounded-[var(--radius-st-md)] border border-line bg-panel p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2">
            <button type="button" hidden={!canStok} onClick={() => setImportOpen(true)} disabled={loading || !rows.length} className={stBtnOutline}>
              <Upload className="size-4" aria-hidden="true" />
              Import Stok
            </button>
            <button type="button" hidden={!canExport} onClick={exportStok} disabled={loading || !filtered.length} className={stBtnOutline}>
              <Download className="size-4" aria-hidden="true" />
              Export Stok
            </button>
          </div>
          <label className="relative block w-full lg:w-80">
            <span className="sr-only">Cari Semua Kolom Barang</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari semua kolom barang"
              className={cx(stField, "pl-9 pr-3 placeholder:text-muted")}
            />
          </label>
        </div>
        <div className="mt-3 flex flex-col gap-3 border-t border-line pt-3 sm:flex-row sm:items-center">
          <StSelect label="Filter Kategori" value={cat} onChange={setCat} className="sm:w-56">
            <option value="">Semua Kategori</option>
            {cats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nama}
              </option>
            ))}
          </StSelect>
          <button
            type="button"
            aria-pressed={low}
            onClick={() => setLow(!low)}
            className={cx(
              "inline-flex min-h-11 items-center self-start rounded-full border px-3.5 text-xs font-medium transition-colors duration-[120ms] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose sm:self-auto lg:min-h-8",
              low ? "border-ink bg-ink text-white" : "border-line bg-panel text-heading hover:border-line-strong hover:bg-cream",
            )}
          >
            Menipis &amp; Habis
          </button>
        </div>
        <p className="mt-3 text-xs leading-5 text-muted">
          *) Barang tipe Jasa, varian RX, dan barang yang tidak dilacak stoknya tidak tampil di sini. Atur di menu{" "}
          <Link href="/dashboard/produk" className="font-medium text-rose underline-offset-2 hover:underline">
            Barang Atau Jasa
          </Link>
          .
        </p>
      </section>

      <DataState
        loading={loading}
        error={error}
        empty={!filtered.length}
        onRetry={load}
        emptyTitle={low ? "Tidak Ada Stok Yang Menipis" : rows.length ? "Tidak Ada Barang Yang Cocok" : "Belum ada barang yang dilacak stoknya"}
        emptyText={low ? "Semua varian masih di atas stok minimum." : rows.length ? "Ubah filter atau kata kunci." : "Tambah produk barang dengan Lacak stok aktif."}
      >
        <section aria-label="Daftar Stok" className="min-w-0 rounded-[var(--radius-st-md)] border border-line bg-panel">
          <div className="min-w-0 overflow-x-auto">
            <table className="w-full min-w-[920px] border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <th className={cx(stDataTh, "w-14 pl-4")}>
                    <span className="sr-only">Foto</span>
                  </th>
                  <StSortTh k="kode" label="Kode" sort={sort} onSort={setSort} />
                  <StSortTh k="nama" label="Nama" sort={sort} onSort={setSort} />
                  <StSortTh k="kategori" label="Kategori" sort={sort} onSort={setSort} />
                  <StSortTh k="stok" label="Stok" sort={sort} onSort={setSort} />
                  <StSortTh k="jual" label="Harga Jual (Rp)" sort={sort} onSort={setSort} right />
                  <StSortTh
                    k="dasar"
                    label="Harga Dasar (Rp)"
                    sort={sort}
                    onSort={setSort}
                    right
                    extra={
                      <StInfoTip label="Catatan Harga Dasar" align="end">
                        <HargaDasarNote />
                      </StInfoTip>
                    }
                  />
                  <th className={cx(stDataTh, "pr-4 text-right lg:sticky lg:right-0 lg:z-[1] lg:shadow-[-1px_0_0_var(--color-line)]")}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => {
                  const dasar = dasarOf(r);
                  return (
                    <tr key={r.id}>
                      <td className={cx(stDataTd, "pl-4")}>
                        <StAvatar nama={r.products.nama} foto={r.products.foto_url} />
                      </td>
                      <td className={cx(stDataTd, "num min-w-[110px] break-all text-heading")}>{r.sku}</td>
                      <td className={cx(stDataTd, "min-w-[180px]")}>
                        <span className="font-medium text-heading">{r.products.nama}</span>
                        {variantLabel(r) ? <span className="block text-xs text-muted">{variantLabel(r)}</span> : null}
                      </td>
                      <td className={cx(stDataTd, "whitespace-nowrap")}>{r.products.categories?.nama ?? <span className="text-muted">-</span>}</td>
                      <td className={stDataTd}>
                        {r.stok <= 0 ? <StPill tone="bad">0</StPill> : <StPill tone={r.stok <= r.stok_min ? "warn" : "ok"}>{angka(r.stok)}</StPill>}
                      </td>
                      <td className={cx(stDataTd, "num whitespace-nowrap text-right text-heading")}>{angka(Number(r.harga_jual))}</td>
                      <td className={cx(stDataTd, "num whitespace-nowrap text-right")}>{dasar <= 1 ? <StPill tone="warn">Belum diisi</StPill> : angka(dasar)}</td>
                      <td className={cx(stDataTd, "bg-panel pr-4 lg:sticky lg:right-0 lg:z-[1] lg:shadow-[-1px_0_0_var(--color-line)]")}>
                        <div className="flex justify-end gap-2">
                          <button type="button" hidden={!canStok} onClick={() => setUbah(r)} className={stRowBtn} aria-label={`Ubah Stok ${r.products.nama} ${variantLabel(r)}`}>
                            Ubah
                          </button>
                          <Link href={`/dashboard/stok/${r.id}`} className={stRowBtn} aria-label={`Log ${r.products.nama} ${variantLabel(r)}`}>
                            Log
                          </Link>
                          <button type="button" onClick={() => setDetail(r)} className={stRowBtn} aria-label={`Detail Sisa Stok ${r.products.nama} ${variantLabel(r)}`}>
                            Detail
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <StPagination page={current} pages={pages} total={filtered.length} size={size} noun="barang" onPage={setPage} onSize={setSize} />
        </section>
      </DataState>

      <UbahStokDialog row={ubah} onClose={() => setUbah(null)} onDone={load} />
      <ImportStokDialog open={importOpen} onClose={() => setImportOpen(false)} rows={rows} canTemplate={canExport} onDone={load} />
      <DetailStokDialog row={detail} onClose={() => setDetail(null)} />
    </Shell>
  );
}

/** Kepala dialog: foto, nama, kategori, sisa stok, kode */
function ItemHead({ r }: { r: StockRow }) {
  return (
    <div className="flex gap-4">
      <StAvatar nama={r.products.nama} foto={r.products.foto_url} size="lg" />
      <dl className="grid min-w-0 flex-1 grid-cols-2 gap-x-4 gap-y-1 text-sm sm:gap-x-6">
        <div className="min-w-0">
          <dt className="text-xs text-muted">Nama</dt>
          <dd className="font-medium text-heading">
            {r.products.nama}
            {variantLabel(r) ? <span className="font-normal text-muted"> · {variantLabel(r)}</span> : null}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-muted">Kode</dt>
          <dd className="num break-all text-heading">{r.sku}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-muted">Kategori</dt>
          <dd className="text-heading">{r.products.categories?.nama ?? "-"}</dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs text-muted">Sisa Stok</dt>
          <dd className="num font-semibold text-heading">{angka(r.stok)}</dd>
        </div>
      </dl>
    </div>
  );
}

function UbahStokDialog({ row, onClose, onDone }: { row: StockRow | null; onClose: () => void; onDone: () => void }) {
  const [mode, setMode] = useState<"tambah" | "kurang" | "input">("tambah");
  const [qty, setQty] = useState(1);
  /** Mode input: stok sebenarnya hasil hitung fisik */
  const [stokBaru, setStokBaru] = useState(0);
  const [ket, setKet] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (row) {
      setMode("tambah");
      setQty(1);
      setStokBaru(row.stok);
      setKet("");
      setErr(null);
    }
  }, [row]);

  if (!row) return <Dialog open={false} onClose={onClose} title="">{null}</Dialog>;
  const r = row;
  const delta = mode === "input" ? stokBaru - r.stok : mode === "tambah" ? qty : -qty;
  const after = r.stok + delta;
  const hariIni = fmtDate(new Date());

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (mode === "input") {
      if (stokBaru < 0) return setErr("Stok tidak boleh minus.");
      if (delta === 0) return setErr(`Stok sudah ${r.stok}, tidak ada yang berubah.`);
    } else if (qty <= 0) return setErr("Isi jumlah lebih dari 0.");
    if (after < 0) return setErr(`Stok tidak boleh minus. Sisa stok sekarang ${r.stok}.`);
    if (mode === "kurang" && !ket.trim()) return setErr("Tulis keterangan pengurangan stok, mis. barang rusak atau selisih opname.");
    setBusy(true);
    const sb = supabaseBrowser();
    // Tambah stok memakai harga dasar yang sudah ada (tidak diubah dari sini) agar Detail sisa stok tetap punya harga
    const dasar = dasarOf(r);
    const { error } =
      mode === "tambah"
        ? await sb.rpc("stock_in", { p_variant: r.id, p_qty: qty, p_harga_beli: dasar > 1 ? dasar : null, p_catatan: ket })
        : await sb.rpc("adjust_stock", {
            p_variant: r.id,
            p_delta: delta,
            p_alasan: ket.trim() || (mode === "input" ? `Input stok: ${r.stok} menjadi ${stokBaru}` : ""),
          });
    setBusy(false);
    if (error) return setErr(errMsg(error));
    toast.ok(`Stok ${r.products.nama} sekarang ${after}.`);
    onClose();
    onDone();
  }

  return (
    <Dialog
      open={!!row}
      onClose={onClose}
      title="Ubah Stok"
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" form="ubah-stok" variant="primary" loading={busy}>
            {mode === "tambah" ? "Tambah Stok" : mode === "kurang" ? "Kurangi Stok" : "Simpan Stok"}
          </Button>
        </>
      }
    >
      <form id="ubah-stok" onSubmit={submit} className="flex flex-col gap-5">
        <ItemHead r={r} />
        <div className="flex justify-center">
          <Segmented
            label="Jenis Perubahan Stok"
            value={mode}
            onChange={(m) => {
              setMode(m);
              setErr(null);
            }}
            options={[
              { value: "tambah", label: "Tambahkan" },
              { value: "kurang", label: "Kurangkan" },
              { value: "input", label: "Input Stok" },
            ]}
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-sm font-medium text-heading">Tanggal</span>
            <p className="flex min-h-11 items-center rounded-[var(--radius-st)] border border-line bg-cream px-3 text-sm text-heading">
              {hariIni}
              <span className="ml-2 text-xs text-muted">dicatat otomatis saat disimpan</span>
            </p>
          </div>
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <label htmlFor="us-qty" className="text-sm font-medium text-heading">
              {mode === "input" ? "Stok Sebenarnya" : "Jumlah"}
            </label>
            {mode === "input" ? (
              <input
                key="input"
                id="us-qty"
                type="number"
                min={0}
                inputMode="numeric"
                autoFocus
                value={Number.isFinite(stokBaru) ? stokBaru : ""}
                onChange={(e) => setStokBaru(Math.max(0, Math.floor(Number(e.target.value))))}
                className={cx(stField, "num px-3")}
              />
            ) : (
              <input
                key="qty"
                id="us-qty"
                type="number"
                min={1}
                inputMode="numeric"
                autoFocus
                value={qty || ""}
                onChange={(e) => setQty(Math.max(0, Math.floor(Number(e.target.value))))}
                className={cx(stField, "num px-3")}
              />
            )}
            {mode === "input" ? <p className="text-xs text-muted">Isi jumlah barang yang benar-benar ada, misalnya hasil hitung di rak. Selisihnya dicatat di Log Barang.</p> : null}
          </div>
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <label htmlFor="us-ket" className="text-sm font-medium text-heading">
              Keterangan{mode === "kurang" ? <span className="font-normal text-muted"> (wajib)</span> : <span className="font-normal text-muted"> (opsional)</span>}
            </label>
            <textarea
              id="us-ket"
              value={ket}
              onChange={(e) => setKet(e.target.value)}
              placeholder={mode === "tambah" ? "Contoh: nama supplier atau no. faktur" : "Contoh: barang rusak, selisih stock opname"}
              className={cx(stField, "min-h-24 px-3 py-2 placeholder:text-muted")}
            />
          </div>
        </div>

        <p className="rounded-[var(--radius-st)] bg-[#f3f4f6] px-3 py-2 text-sm text-heading">
          Stok setelah ini: <strong className={cx("num", after < 0 && "text-bad")}>{angka(after)}</strong>
          <span className="text-muted"> ({delta >= 0 ? "+" : "−"}{angka(Math.abs(delta))} dari {angka(r.stok)})</span>
        </p>
        {err ? (
          <p role="alert" className="text-sm text-bad">
            {err}
          </p>
        ) : null}
      </form>
    </Dialog>
  );
}

type Lot = { tanggal: string | null; sisa: number; harga: number | null };

/**
 * Sisa stok per tanggal masuk, dihitung dari riwayat pergerakan dengan asumsi
 * barang yang masuk lebih dulu keluar lebih dulu. Selisih dengan stok sekarang
 * (stok lama sebelum ada catatan) ditampilkan sebagai baris tanpa tanggal.
 */
function sisaPerTanggal(moves: { qty: number; harga_beli: number | null; created_at: string }[], stokSekarang: number): Lot[] {
  const lots: Lot[] = [];
  for (const m of moves) {
    if (m.qty > 0) lots.push({ tanggal: m.created_at, sisa: m.qty, harga: m.harga_beli });
    else {
      let keluar = -m.qty;
      for (const l of lots) {
        if (!keluar) break;
        const ambil = Math.min(l.sisa, keluar);
        l.sisa -= ambil;
        keluar -= ambil;
      }
    }
  }
  let aktif = lots.filter((l) => l.sisa > 0);
  const tercatat = aktif.reduce((s, l) => s + l.sisa, 0);
  const selisih = stokSekarang - tercatat;
  if (selisih > 0) aktif = [{ tanggal: null, sisa: selisih, harga: null }, ...aktif];
  else if (selisih < 0) {
    let kurang = -selisih;
    for (const l of aktif) {
      const ambil = Math.min(l.sisa, kurang);
      l.sisa -= ambil;
      kurang -= ambil;
    }
    aktif = aktif.filter((l) => l.sisa > 0);
  }
  return aktif;
}

function DetailStokDialog({ row, onClose }: { row: StockRow | null; onClose: () => void }) {
  const [lots, setLots] = useState<Lot[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function load(r: StockRow) {
    setLots(null);
    setErr(null);
    const { data, error } = await supabaseBrowser()
      .from("stock_movements")
      .select("qty,harga_beli,created_at")
      .eq("variant_id", r.id)
      .order("created_at", { ascending: true })
      .limit(5000);
    if (error) return setErr(errMsg(error));
    setLots(sisaPerTanggal((data ?? []) as { qty: number; harga_beli: number | null; created_at: string }[], r.stok));
  }
  useEffect(() => {
    if (row) void load(row);
  }, [row]);

  if (!row) return <Dialog open={false} onClose={onClose} title="">{null}</Dialog>;
  const r = row;
  return (
    <Dialog open={!!row} onClose={onClose} title="Detail Sisa Stok" size="lg">
      <div className="flex flex-col gap-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <ItemHead r={r} />
          <Link href={`/dashboard/produk/${r.product_id}`} className={cx(stBtnOutline, "shrink-0 self-start")}>
            Ubah Detail
          </Link>
        </div>
        {err ? (
          <ErrorState message={err} onRetry={() => load(r)} />
        ) : !lots ? (
          <LoadingRows rows={3} label="Memuat Sisa Stok" />
        ) : (
          <div className="min-w-0 overflow-x-auto rounded-[var(--radius-st-md)] border border-line">
            <table className="w-full min-w-[420px] border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <th className={cx(stDataTh, "pl-4")}>Tanggal Masuk</th>
                  <th className={cx(stDataTh, "text-right")}>Stok</th>
                  <th className={cx(stDataTh, "pr-4 text-right")}>Harga Dasar</th>
                </tr>
              </thead>
              <tbody>
                {lots.length ? (
                  lots.map((l, i) => (
                    <tr key={i}>
                      <td className={cx(stDataTd, "pl-4 text-heading")}>{l.tanggal ? fmtDate(l.tanggal) : <span className="text-muted">Sebelum ada catatan</span>}</td>
                      <td className={cx(stDataTd, "num text-right text-heading")}>{angka(l.sisa)}</td>
                      <td className={cx(stDataTd, "num pr-4 text-right")}>{l.harga !== null ? rp(l.harga) : <span className="text-muted">-</span>}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={3} className="px-4 py-6 text-center text-sm text-muted">
                      Stok habis, tidak ada sisa.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
        <p className="text-xs leading-5 text-muted">
          Sisa dihitung dari Log Barang dengan anggapan barang yang masuk lebih dulu keluar lebih dulu. Harga dasar &quot;-&quot; berarti tidak diisi
          saat stok masuk (mis. stok kembali dari transaksi batal).
        </p>
      </div>
    </Dialog>
  );
}
