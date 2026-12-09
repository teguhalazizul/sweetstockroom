"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Download,
  Plus,
  Search,
  Star,
  Upload,
  X,
} from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { rp, variantLabel } from "@/lib/format";
import type { Brand, Category, Product } from "@/lib/types";
import { DataState, cx, toast } from "@/components/ui";
import { PageHead, Shell } from "@/components/dash/page-head";
import { StPill } from "@/components/dash/st";

const SELECT =
  "id,nama,category_id,brand_id,foto_url,tipe,lacak_stok,favorit,diskon_tipe,diskon_nilai,aktif,lensa_indeks,lensa_jenis,letak_rak,keterangan,categories(nama),brands(nama),product_variants(id,product_id,warna,ukuran,sku,barcode,kode_lama,sph,cyl,is_rx,harga_jual,stok,stok_min,aktif,variant_costs(harga_beli))";

type Variant = NonNullable<Product["product_variants"]>[number];
type SortKey = "kode" | "nama" | "kategori" | "jual" | "dasar" | "stok" | "diskon" | "tipe" | "skor";

/* Kelas bersama (design system Stitch) */
const field =
  "min-h-11 w-full rounded-[var(--radius-st)] border border-line-strong bg-panel text-sm text-heading focus:border-ink focus:outline-none focus:ring-2 focus:ring-accent/25";
const btn =
  "inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-st)] px-4 text-sm font-medium transition-colors duration-[120ms] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 lg:min-h-10";
const btnPrimary = cx(btn, "bg-ink font-semibold text-white hover:bg-ink-soft");
const btnOutline = cx(btn, "border border-line-strong bg-panel text-heading hover:bg-cream");
const th = "whitespace-nowrap border-b border-line bg-[#f3f4f6] px-2.5 py-3 text-left text-xs font-medium text-[#4b5563]";
const td = "border-b border-line px-2.5 py-3 align-middle";
const subTh = "whitespace-nowrap px-3 py-2 text-left text-[11px] font-medium text-[#4b5563]";

const angka = (n: number) => new Intl.NumberFormat("id-ID").format(Math.round(n));
const PAGE_SIZES = [10, 25, 50, 100];

/** Ringkasan per produk yang dipakai tabel, pengurutan, dan ekspor */
function summarize(p: Product, showInactive: boolean) {
  const vs = (p.product_variants ?? []).filter((v) => showInactive || v.aktif || !p.aktif);
  const cost = (v: Variant) => Number(v.variant_costs?.harga_beli ?? 0);
  const jual = vs.map((v) => Number(v.harga_jual));
  const dasar = vs.map(cost);
  const tracked = p.tipe === "barang" && p.lacak_stok;
  const stockVs = vs.filter((v) => v.aktif && !v.is_rx);
  const stok = stockVs.reduce((s, v) => s + v.stok, 0);
  const lensa = Boolean(p.lensa_jenis) || vs.some((v) => v.sph !== null && v.sph !== undefined);
  const tipe = p.tipe === "jasa" ? "Jasa" : lensa ? "Lensa" : "Barang";
  const missing: string[] = [];
  if (!p.category_id) missing.push("kategori");
  if (!p.foto_url && p.tipe === "barang") missing.push("foto");
  if (p.tipe === "barang" && vs.some((v) => v.aktif && cost(v) <= 1)) missing.push("harga dasar");
  const diskon = p.diskon_tipe && Number(p.diskon_nilai) ? Number(p.diskon_nilai) : 0;
  return {
    vs,
    cost,
    kode: vs[0]?.sku ?? "",
    jualMin: jual.length ? Math.min(...jual) : 0,
    jualMax: jual.length ? Math.max(...jual) : 0,
    dasarMin: dasar.length ? Math.min(...dasar) : 0,
    dasarMax: dasar.length ? Math.max(...dasar) : 0,
    tracked,
    stok,
    low: stockVs.some((v) => v.stok <= v.stok_min),
    tipe,
    missing,
    diskon,
    diskonText: diskon ? (p.diskon_tipe === "persen" ? `${diskon}%` : rp(diskon)) : "0%",
  };
}

export function ProductList({ initialFilter }: { initialFilter: string }) {
  const [rows, setRows] = useState<Product[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [brand, setBrand] = useState("");
  const [status, setStatus] = useState<"aktif" | "nonaktif" | "semua">("aktif");
  const [fav, setFav] = useState(false);
  const [noCost, setNoCost] = useState(initialFilter === "harga_beli");
  const [low, setLow] = useState(initialFilter === "menipis");
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "nama", dir: 1 });
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    const sb = supabaseBrowser();
    const all: Product[] = [];
    for (let from = 0; ; from += 500) {
      const { data, error } = await sb.from("products").select(SELECT).order("nama").range(from, from + 499);
      if (error) {
        setLoading(false);
        return setError(errMsg(error));
      }
      all.push(...((data ?? []) as unknown as Product[]));
      if (!data || data.length < 500) break;
    }
    const [c, b] = await Promise.all([sb.from("categories").select("*").order("nama"), sb.from("brands").select("*").order("nama")]);
    setCats((c.data ?? []) as Category[]);
    setBrands((b.data ?? []) as Brand[]);
    setRows(all);
    setLoading(false);
  }
  useEffect(() => {
    void load();
  }, []);

  const info = useMemo(() => new Map(rows.map((p) => [p.id, summarize(p, status === "semua")])), [rows, status]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = rows.filter((p) => {
      const s = info.get(p.id)!;
      const vs = p.product_variants ?? [];
      if (status !== "semua" && p.aktif !== (status === "aktif")) return false;
      if (cat && p.category_id !== cat) return false;
      if (brand && p.brand_id !== brand) return false;
      if (fav && !p.favorit) return false;
      if (noCost && !s.missing.includes("harga dasar")) return false;
      if (low && !(s.tracked && s.low)) return false;
      if (needle) {
        const hay = [p.nama, p.brands?.nama, p.categories?.nama, s.tipe, ...vs.flatMap((v) => [v.sku, v.kode_lama, v.barcode, v.warna])]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
    const val = (p: Product): string | number => {
      const s = info.get(p.id)!;
      switch (sort.key) {
        case "kode": return s.kode.toLowerCase();
        case "nama": return p.nama.toLowerCase();
        case "kategori": return (p.categories?.nama ?? "").toLowerCase();
        case "jual": return s.jualMin;
        case "dasar": return s.dasarMin;
        case "stok": return s.tracked ? s.stok : -1;
        case "diskon": return s.diskon;
        case "tipe": return s.tipe;
        case "skor": return s.missing.length;
      }
    };
    return [...list].sort((a, b) => {
      const x = val(a);
      const y = val(b);
      return (x < y ? -1 : x > y ? 1 : 0) * sort.dir;
    });
  }, [rows, info, q, cat, brand, status, fav, noCost, low, sort]);

  // filter berubah: kembali ke halaman 1
  useEffect(() => setPage(1), [q, cat, brand, status, fav, noCost, low, size]);

  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const current = Math.min(page, pages);
  const shown = filtered.slice((current - 1) * size, current * size);
  const noCostCount = rows.filter((p) => p.aktif && info.get(p.id)?.missing.includes("harga dasar")).length;

  const allOnPage = shown.length > 0 && shown.every((p) => picked.has(p.id));
  const someOnPage = shown.some((p) => picked.has(p.id));

  function togglePick(id: string) {
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }
  function togglePage() {
    setPicked((s) => {
      const n = new Set(s);
      for (const p of shown) {
        if (allOnPage) n.delete(p.id);
        else n.add(p.id);
      }
      return n;
    });
  }

  async function bulk(fields: Partial<Product>, done: string) {
    const ids = [...picked];
    setBusy(true);
    const { error } = await supabaseBrowser().from("products").update(fields).in("id", ids);
    setBusy(false);
    if (error) return toast.bad(errMsg(error));
    setRows((rs) => rs.map((r) => (picked.has(r.id) ? { ...r, ...fields } : r)));
    setPicked(new Set());
    toast.ok(`${ids.length} produk ${done}.`);
  }

  /** Ekspor data yang sedang tampil (sesuai filter) ke .xlsx dengan kolom template import */
  async function exportData() {
    try {
      const XLSX = await import("xlsx");
      const { TEMPLATE_HEADER } = await import("@/lib/kasirpintar");
      const body = filtered.flatMap((p) => {
        const s = info.get(p.id)!;
        return s.vs.map((v) => {
          const label = variantLabel(v);
          const row: Record<string, string | number> = {
            kode_barang: v.sku,
            nama_barang: label ? `${p.nama} - ${label}` : p.nama,
            kategori: p.categories?.nama ?? "",
            merk: p.brands?.nama ?? "",
            barang_jasa: p.tipe === "jasa" ? 1 : 0,
            show_toko: p.favorit ? 2 : 0,
            harga_jual: Number(v.harga_jual),
            harga_beli: s.cost(v),
            minimum_stok: v.stok_min,
            stok: v.stok,
            tipe_diskon: p.diskon_tipe === "rupiah" ? 1 : 0,
            diskon: s.diskon,
            barcode: v.barcode ?? "",
            letak_rak: p.letak_rak ?? "",
            keterangan: p.keterangan ?? "",
          };
          return TEMPLATE_HEADER.map((h) => row[h] ?? "");
        });
      });
      const ws = XLSX.utils.aoa_to_sheet([[...TEMPLATE_HEADER], ...body]);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "DATA_BARANG");
      XLSX.writeFile(wb, `barang-atau-jasa-${new Date().toISOString().slice(0, 10)}.xlsx`);
      toast.ok(`${body.length} baris diekspor.`);
    } catch (e) {
      toast.bad(errMsg(e));
    }
  }

  const chips = [
    { on: fav, set: setFav, label: "Favorit", tone: "brand" as const },
    { on: noCost, set: setNoCost, label: loading ? "Harga dasar belum diisi" : `Harga dasar belum diisi (${noCostCount})`, tone: "warn" as const },
    { on: low, set: setLow, label: "Stok menipis", tone: "brand" as const },
  ];

  const sortHead = (key: SortKey, label: string, right = false) => {
    const on = sort.key === key;
    const Icon = on ? (sort.dir === 1 ? ArrowUp : ArrowDown) : ChevronsUpDown;
    return (
      <th className={cx(th, right && "text-right")} aria-sort={on ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
        <button
          type="button"
          onClick={() => setSort((s) => ({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : 1 }))}
          className={cx(
            "inline-flex min-h-8 items-center gap-1 rounded-[6px] hover:text-heading focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose",
            right && "flex-row-reverse text-right",
            on && "text-heading",
          )}
        >
          {/* "(Rp)" turun ke baris kedua supaya kolom harga tidak terlalu lebar */}
          {label.endsWith(" (Rp)") ? (
            <span className="leading-4">
              {label.slice(0, -5)}
              <br />
              (Rp)
            </span>
          ) : (
            label
          )}
          <Icon className={cx("size-3.5", on ? "text-rose" : "text-[#9ca3af]")} aria-hidden="true" />
        </button>
      </th>
    );
  };

  // rentang harga boleh turun baris di tanda "–", angkanya tetap utuh
  const range = (min: number, max: number) =>
    min === max ? (
      <span className="whitespace-nowrap">{angka(min)}</span>
    ) : (
      <>
        <span className="whitespace-nowrap">{angka(min)} –</span> <span className="whitespace-nowrap">{angka(max)}</span>
      </>
    );

  return (
    <Shell>
      <PageHead title="Barang atau Jasa" crumbs={["Database"]} desc={loading ? undefined : `${rows.length} produk terdaftar`} />

      {/* Toolbar: aksi di kiri, cari di kanan; filter di baris kedua */}
      <section aria-label="Aksi dan filter" className="mb-4 rounded-[var(--radius-st-md)] border border-line bg-panel p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:flex lg:flex-wrap">
            <Link href="/dashboard/produk/baru" className={cx(btnPrimary, "col-span-2 sm:col-span-1")}>
              <Plus className="size-4" aria-hidden="true" />
              Tambah Produk
            </Link>
            <Link href="/dashboard/produk/import" className={btnOutline}>
              <Upload className="size-4" aria-hidden="true" />
              Import Data
            </Link>
            <button type="button" onClick={exportData} disabled={loading || !filtered.length} className={btnOutline}>
              <Download className="size-4" aria-hidden="true" />
              Export Data
            </button>
          </div>
          <label className="relative block w-full lg:w-80">
            <span className="sr-only">Cari semua kolom barang</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari semua kolom barang"
              className={cx(field, "pl-9 pr-3 placeholder:text-muted")}
            />
          </label>
        </div>

        <div className="mt-3 flex flex-col gap-3 border-t border-line pt-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 xl:w-[560px]">
            <SelectBox label="Filter kategori" value={cat} onChange={setCat}>
              <option value="">Semua Kategori</option>
              {cats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nama}
                </option>
              ))}
            </SelectBox>
            <SelectBox label="Filter brand" value={brand} onChange={setBrand}>
              <option value="">Semua Brand</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.nama}
                </option>
              ))}
            </SelectBox>
            <SelectBox label="Filter status" value={status} onChange={(v) => setStatus(v as typeof status)}>
              <option value="aktif">Status: Aktif</option>
              <option value="nonaktif">Status: Nonaktif</option>
              <option value="semua">Status: Semua</option>
            </SelectBox>
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter cepat">
            {chips.map((f) => (
              <button
                key={f.tone + f.label}
                type="button"
                aria-pressed={f.on}
                onClick={() => f.set(!f.on)}
                className={cx(
                  "inline-flex min-h-11 items-center rounded-full border px-3.5 text-xs font-medium transition-colors duration-[120ms] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose lg:min-h-8",
                  !f.on && "border-line bg-panel text-heading hover:border-line-strong hover:bg-cream",
                  f.on && f.tone === "warn" && "border-[#f5c46b] bg-warn-bg text-warn",
                  f.on && f.tone === "brand" && "border-ink bg-ink text-white",
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <DataState
        loading={loading}
        error={error}
        empty={!filtered.length}
        onRetry={load}
        emptyTitle={rows.length ? "Tidak ada barang yang cocok" : "Belum ada barang atau jasa"}
        emptyText={rows.length ? "Ubah filter atau kata kunci." : "Tambahkan produk satu per satu atau import dari file Excel/CSV."}
        emptyAction={
          rows.length ? undefined : (
            <Link href="/dashboard/produk/import" className={btnPrimary}>
              Import Data
            </Link>
          )
        }
      >
        <section aria-label="Daftar barang atau jasa" className="min-w-0 rounded-[var(--radius-st-md)] border border-line bg-panel">
          {/* Manajemen bulk: muncul setelah memilih baris */}
          {picked.size ? (
            <div role="region" aria-label="Manajemen bulk" className="flex flex-wrap items-center gap-2 border-b border-line bg-[#fff5f8] px-4 py-2.5">
              <p className="mr-auto text-sm font-medium text-heading">
                <span className="num">{picked.size}</span> produk dipilih
              </p>
              <button type="button" disabled={busy} onClick={() => bulk({ aktif: true }, "diaktifkan")} className={btnOutline}>
                Aktifkan
              </button>
              <button type="button" disabled={busy} onClick={() => bulk({ aktif: false }, "dinonaktifkan")} className={btnOutline}>
                Nonaktifkan
              </button>
              <button type="button" disabled={busy} onClick={() => bulk({ favorit: true }, "ditandai favorit")} className={btnOutline}>
                Jadikan Favorit
              </button>
              <button type="button" disabled={busy} onClick={() => bulk({ favorit: false }, "dihapus dari favorit")} className={btnOutline}>
                Hapus Favorit
              </button>
              <button
                type="button"
                onClick={() => setPicked(new Set())}
                className="inline-flex size-11 items-center justify-center rounded-[var(--radius-st)] text-muted hover:bg-panel hover:text-heading focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose lg:size-10"
                aria-label="Batalkan pilihan"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          ) : null}

          <div className="min-w-0 overflow-x-auto">
            <table className="w-full min-w-[1040px] border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <th className={cx(th, "w-12 pl-4")}>
                    <input
                      type="checkbox"
                      checked={allOnPage}
                      ref={(el) => {
                        if (el) el.indeterminate = !allOnPage && someOnPage;
                      }}
                      onChange={togglePage}
                      aria-label="Pilih semua produk di halaman ini"
                      className="size-4 accent-[#e11d74]"
                    />
                  </th>
                  <th className={cx(th, "w-11 pr-0")}>
                    <span className="sr-only">Foto</span>
                  </th>
                  {sortHead("kode", "Kode")}
                  {sortHead("nama", "Nama")}
                  {sortHead("kategori", "Kategori")}
                  {sortHead("jual", "Harga Jual (Rp)", true)}
                  {sortHead("dasar", "Harga Dasar (Rp)", true)}
                  {sortHead("stok", "Stok")}
                  {sortHead("diskon", "Diskon")}
                  {sortHead("tipe", "Tipe Barang")}
                  {sortHead("skor", "Kelengkapan")}
                  <th className={cx(th, "z-[1] pr-4 text-right lg:sticky lg:right-0 lg:shadow-[-1px_0_0_var(--color-line)]")}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((p) => {
                  const s = info.get(p.id)!;
                  const isOpen = open.has(p.id);
                  const isPicked = picked.has(p.id);
                  const bg = isPicked ? "bg-[#fff5f8]" : isOpen ? "bg-[#fffafc]" : "bg-panel";
                  const cell = cx(td, bg);
                  return (
                    <Fragment key={p.id}>
                      <tr className={cx(!p.aktif && "text-muted")}>
                        <td className={cx(cell, "pl-4")}>
                          <input
                            type="checkbox"
                            checked={isPicked}
                            onChange={() => togglePick(p.id)}
                            aria-label={`Pilih ${p.nama}`}
                            className="size-4 accent-[#e11d74]"
                          />
                        </td>
                        <td className={cx(cell, "pr-0")}>
                          <Avatar nama={p.nama} foto={p.foto_url} />
                        </td>
                        <td className={cx(cell, "min-w-[120px] max-w-[140px]")}>
                          <span className="num block break-all text-heading">{s.kode || "-"}</span>
                          {s.vs.length > 1 ? (
                            <button
                              type="button"
                              aria-expanded={isOpen}
                              onClick={() =>
                                setOpen((o) => {
                                  const n = new Set(o);
                                  if (n.has(p.id)) n.delete(p.id);
                                  else n.add(p.id);
                                  return n;
                                })
                              }
                              className="mt-0.5 flex min-h-8 items-center gap-0.5 rounded-[6px] text-xs font-medium text-rose hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose"
                            >
                              {isOpen ? <ChevronDown className="size-3.5" aria-hidden="true" /> : <ChevronRight className="size-3.5" aria-hidden="true" />}
                              {s.vs.length} varian
                            </button>
                          ) : null}
                        </td>
                        <td className={cx(cell, "min-w-[180px]")}>
                          <span className="inline-flex items-center gap-1.5 font-medium text-heading">
                            {p.nama}
                            {p.favorit ? <Star className="size-3.5 shrink-0 fill-rose text-rose" aria-label="Favorit" /> : null}
                          </span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-muted">
                            {p.brands?.nama ? <span>{p.brands.nama}</span> : null}
                            {!p.aktif ? <StPill>Nonaktif</StPill> : null}
                          </span>
                        </td>
                        <td className={cx(cell, "whitespace-nowrap")}>{p.categories?.nama ?? <span className="text-muted">-</span>}</td>
                        <td className={cx(cell, "num text-right text-heading")}>{s.vs.length ? range(s.jualMin, s.jualMax) : "-"}</td>
                        <td className={cx(cell, "num text-right")}>
                          {p.tipe === "barang" && s.missing.includes("harga dasar") ? (
                            <StPill tone="warn">Belum diisi</StPill>
                          ) : s.vs.length ? (
                            range(s.dasarMin, s.dasarMax)
                          ) : (
                            "-"
                          )}
                        </td>
                        <td className={cell}>
                          {s.tracked ? (
                            s.stok <= 0 ? <StPill tone="bad">0</StPill> : <StPill tone={s.low ? "warn" : "ok"}>{angka(s.stok)}</StPill>
                          ) : (
                            <span className="text-muted">-</span>
                          )}
                        </td>
                        <td className={cx(cell, "num whitespace-nowrap", s.diskon ? "font-medium text-[#be185d]" : "")}>{s.diskonText}</td>
                        <td className={cx(cell, "whitespace-nowrap")}>{s.tipe}</td>
                        <td className={cell}>
                          {s.missing.length ? (
                            <>
                              <StPill tone="warn">Yuk lebih dilengkapi</StPill>
                              <span className="mt-1 block text-xs text-muted">Belum ada {s.missing.join(", ")}</span>
                            </>
                          ) : (
                            <StPill tone="ok">Lengkap</StPill>
                          )}
                        </td>
                        <td className={cx(cell, "z-[1] pr-4 text-right lg:sticky lg:right-0 lg:shadow-[-1px_0_0_var(--color-line)]")}>
                          <Link
                            href={`/dashboard/produk/${p.id}`}
                            className="inline-flex min-h-11 items-center rounded-[var(--radius-st)] border border-line-strong bg-panel px-4 text-sm font-medium text-heading hover:bg-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose lg:min-h-9"
                            aria-label={`Detail ${p.nama}`}
                          >
                            Detail
                          </Link>
                        </td>
                      </tr>
                      {isOpen ? (
                        <tr>
                          <td colSpan={12} className="border-b border-line bg-[#fffafc] px-4 pb-4 pt-1 sm:pl-[92px]">
                            <div className="overflow-hidden rounded-[8px] border border-line bg-panel">
                              <table className="w-full text-xs">
                                <thead className="bg-[#f3f4f6]">
                                  <tr>
                                    <th className={subTh}>Varian</th>
                                    <th className={subTh}>Kode</th>
                                    <th className={subTh}>Kode Lama</th>
                                    <th className={cx(subTh, "text-right")}>Harga Jual</th>
                                    <th className={cx(subTh, "text-right")}>Harga Dasar</th>
                                    <th className={subTh}>Stok</th>
                                    <th className={cx(subTh, "text-right")}>Stok Min</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {s.vs.map((v) => (
                                    <tr key={v.id} className={cx("border-t border-line", !v.aktif && "text-muted")}>
                                      <td className="px-3 py-2 text-heading">
                                        <span className="inline-flex flex-wrap items-center gap-1">
                                          {variantLabel(v) || "Standar"}
                                          {v.is_rx ? <StPill tone="warn">RX</StPill> : null}
                                          {!v.aktif ? <StPill>Nonaktif</StPill> : null}
                                        </span>
                                      </td>
                                      <td className="num whitespace-nowrap px-3 py-2">{v.sku}</td>
                                      <td className="num whitespace-nowrap px-3 py-2 text-muted">{v.kode_lama ?? "-"}</td>
                                      <td className="num whitespace-nowrap px-3 py-2 text-right text-heading">{angka(Number(v.harga_jual))}</td>
                                      <td className="num whitespace-nowrap px-3 py-2 text-right">
                                        {s.cost(v) <= 1 && p.tipe === "barang" ? <StPill tone="warn">Belum diisi</StPill> : angka(s.cost(v))}
                                      </td>
                                      <td className="px-3 py-2">
                                        {s.tracked && !v.is_rx ? (
                                          v.stok <= 0 ? <StPill tone="bad">Habis</StPill> : <StPill tone={v.stok <= v.stok_min ? "warn" : "ok"}>{angka(v.stok)}</StPill>
                                        ) : (
                                          <span className="text-muted">-</span>
                                        )}
                                      </td>
                                      <td className="num px-3 py-2 text-right">{s.tracked && !v.is_rx ? v.stok_min : "-"}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>

          <Pagination
            page={current}
            pages={pages}
            total={filtered.length}
            size={size}
            onPage={setPage}
            onSize={setSize}
          />
        </section>
      </DataState>
    </Shell>
  );
}

function Avatar({ nama, foto }: { nama: string; foto: string | null }) {
  if (foto) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={foto} alt="" className="size-9 rounded-full border border-line object-cover" loading="lazy" />;
  }
  const initials = nama
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  return (
    <span aria-hidden="true" className="inline-flex size-9 items-center justify-center rounded-full bg-[#f3f4f6] text-xs font-semibold text-[#4b5563]">
      {initials || "?"}
    </span>
  );
}

function Pagination({
  page,
  pages,
  total,
  size,
  onPage,
  onSize,
}: {
  page: number;
  pages: number;
  total: number;
  size: number;
  onPage: (n: number) => void;
  onSize: (n: number) => void;
}) {
  const from = total ? (page - 1) * size + 1 : 0;
  const to = Math.min(page * size, total);
  // nomor halaman: maksimal 5, berpusat di halaman aktif
  const start = Math.max(1, Math.min(page - 2, pages - 4));
  const nums = Array.from({ length: Math.min(5, pages) }, (_, i) => start + i);
  const pgBtn =
    "inline-flex min-h-11 min-w-11 items-center justify-center rounded-[8px] px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose disabled:cursor-not-allowed disabled:opacity-40 lg:min-h-9 lg:min-w-9";
  return (
    <div className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-wrap items-center gap-3 text-sm text-muted">
        <p aria-live="polite">
          Menampilkan <span className="num font-medium text-heading">{from}</span>–<span className="num font-medium text-heading">{to}</span> dari{" "}
          <span className="num font-medium text-heading">{total}</span> produk
        </p>
        <label className="flex items-center gap-2">
          <span>Baris</span>
          <select
            value={size}
            onChange={(e) => onSize(Number(e.target.value))}
            className="min-h-11 rounded-[8px] border border-line-strong bg-panel px-2 text-sm text-heading focus:border-ink focus:outline-none focus:ring-2 focus:ring-accent/25 lg:min-h-9"
          >
            {PAGE_SIZES.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      </div>
      <nav aria-label="Halaman" className="flex items-center gap-1 self-end sm:self-auto">
        <button type="button" onClick={() => onPage(page - 1)} disabled={page <= 1} className={cx(pgBtn, "gap-1 text-heading hover:bg-cream")}>
          <ChevronLeft className="size-4" aria-hidden="true" />
          <span className="hidden sm:inline">Sebelumnya</span>
          <span className="sr-only sm:hidden">Halaman sebelumnya</span>
        </button>
        {nums.map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onPage(n)}
            aria-current={n === page ? "page" : undefined}
            className={cx(pgBtn, n === page ? "bg-ink font-semibold text-white" : "text-heading hover:bg-cream")}
          >
            {n}
          </button>
        ))}
        <button type="button" onClick={() => onPage(page + 1)} disabled={page >= pages} className={cx(pgBtn, "gap-1 text-heading hover:bg-cream")}>
          <span className="hidden sm:inline">Berikutnya</span>
          <span className="sr-only sm:hidden">Halaman berikutnya</span>
          <ChevronRight className="size-4" aria-hidden="true" />
        </button>
      </nav>
    </div>
  );
}

function SelectBox({
  label,
  value,
  onChange,
  children,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  children: React.ReactNode;
}) {
  return (
    <label className="relative block">
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={cx(field, "appearance-none pl-3 pr-9")}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
    </label>
  );
}
