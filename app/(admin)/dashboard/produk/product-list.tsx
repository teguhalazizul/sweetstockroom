"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, Plus, Search, Star, Upload } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { rp, variantLabel } from "@/lib/format";
import type { Brand, Category, Product } from "@/lib/types";
import { DataState, cx, toast } from "@/components/ui";
import { PageHead, Shell } from "@/components/dash/page-head";
import { StPill } from "@/components/dash/st";

const SELECT =
  "id,nama,category_id,brand_id,foto_url,tipe,lacak_stok,favorit,diskon_tipe,diskon_nilai,aktif,lensa_indeks,lensa_jenis,categories(nama),brands(nama),product_variants(id,product_id,warna,ukuran,sku,barcode,kode_lama,sph,cyl,is_rx,harga_jual,stok,stok_min,aktif,variant_costs(harga_beli))";

type Variant = NonNullable<Product["product_variants"]>[number];

/* Kelas bersama, mengikuti layar Stitch "16. Dashboard — Produk" */
const field =
  "min-h-11 w-full rounded-[var(--radius-st)] border border-line-strong bg-panel text-sm text-heading focus:border-ink focus:outline-none focus:ring-2 focus:ring-accent/25";
const headBtn =
  "inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-st)] px-4 text-sm font-medium transition-colors duration-[120ms] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose focus-visible:ring-offset-2 lg:min-h-10";
const th = "whitespace-nowrap bg-[#f3f4f6] px-4 py-3 text-left text-xs font-medium text-[#4b5563]";
const thR = cx(th, "text-right");
const subTh = "whitespace-nowrap px-3 py-2 text-left text-[11px] font-medium text-[#4b5563]";
const subThR = cx(subTh, "text-right");

/** Pil stok: hijau aman, kuning di bawah/sama dengan stok minimum, merah habis */
function StockPill({ stok, min, prefix = "" }: { stok: number; min: number; prefix?: string }) {
  if (stok <= 0) return <StPill tone="bad">Habis</StPill>;
  return <StPill tone={stok <= min ? "warn" : "ok"}>{`${prefix}${stok}`}</StPill>;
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

  const cost = (v: Variant) => Number(v.variant_costs?.harga_beli ?? 0);
  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((p) => {
      const vs = p.product_variants ?? [];
      if (status !== "semua" && p.aktif !== (status === "aktif")) return false;
      if (cat && p.category_id !== cat) return false;
      if (brand && p.brand_id !== brand) return false;
      if (fav && !p.favorit) return false;
      if (noCost && !(p.tipe === "barang" && vs.some((v) => v.aktif && cost(v) <= 1))) return false;
      if (low && !(p.tipe === "barang" && p.lacak_stok && vs.some((v) => v.aktif && !v.is_rx && v.stok <= v.stok_min))) return false;
      if (needle) {
        const hay = [p.nama, p.brands?.nama, p.categories?.nama, ...vs.flatMap((v) => [v.sku, v.kode_lama, v.barcode, v.warna])]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(needle)) return false;
      }
      return true;
    });
  }, [rows, q, cat, brand, status, fav, noCost, low]);

  const noCostCount = rows.filter((p) => p.aktif && p.tipe === "barang" && (p.product_variants ?? []).some((v) => v.aktif && cost(v) <= 1)).length;

  async function patch(p: Product, fields: Partial<Product>) {
    const { error } = await supabaseBrowser().from("products").update(fields).eq("id", p.id);
    if (error) return toast.bad(errMsg(error));
    setRows((rs) => rs.map((r) => (r.id === p.id ? { ...r, ...fields } : r)));
  }

  const toggleOpen = (id: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const chips = [
    { on: fav, set: setFav, label: "Favorit", tone: "brand" as const },
    { on: noCost, set: setNoCost, label: loading ? "Harga beli belum diisi" : `Harga beli belum diisi (${noCostCount})`, tone: "warn" as const },
    { on: low, set: setLow, label: "Stok menipis", tone: "brand" as const },
  ];

  return (
    <Shell>
      <PageHead title="Produk" desc={loading ? undefined : `${rows.length} produk`}>
        <Link href="/dashboard/produk/import" className={cx(headBtn, "border border-line-strong bg-panel text-heading hover:bg-cream")}>
          <Upload className="size-4" aria-hidden="true" />
          Import Kasir Pintar / Excel
        </Link>
        <Link href="/dashboard/produk/baru" className={cx(headBtn, "bg-ink font-semibold text-white hover:bg-ink-soft")}>
          <Plus className="size-4" aria-hidden="true" />
          Tambah Produk
        </Link>
      </PageHead>

      {/* Filter */}
      <section aria-label="Filter produk" className="mb-4 rounded-[var(--radius-st-md)] border border-line bg-panel p-4">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))]">
          <label className="relative block">
            <span className="sr-only">Cari produk</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari produk, SKU, atau kode lama"
              className={cx(field, "pl-9 pr-3 placeholder:text-muted")}
            />
          </label>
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
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Filter cepat">
          {chips.map((f) => (
            <button
              key={f.label}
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
      </section>

      <DataState
        loading={loading}
        error={error}
        empty={!filtered.length}
        onRetry={load}
        emptyTitle={rows.length ? "Tidak ada produk yang cocok" : "Belum ada produk"}
        emptyText={rows.length ? "Ubah filter atau kata kunci." : "Tambahkan produk satu per satu atau import dari file Kasir Pintar."}
        emptyAction={
          rows.length ? undefined : (
            <Link href="/dashboard/produk/import" className={cx(headBtn, "bg-ink font-semibold text-white hover:bg-ink-soft")}>
              Import dari Kasir Pintar
            </Link>
          )
        }
      >
        <div className="min-w-0 overflow-x-auto rounded-[var(--radius-st-md)] border border-line bg-panel">
          <table className="w-full min-w-[880px] border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <th className={th}>Produk</th>
                <th className={th}>Kategori</th>
                <th className={th}>Varian</th>
                <th className={thR}>Harga Jual</th>
                <th className={th}>Total Stok</th>
                <th className={th}>Status</th>
                <th className={th}>
                  <span className="sr-only">Favorit</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => {
                const vs = (p.product_variants ?? []).filter((v) => status === "semua" || v.aktif || !p.aktif);
                const prices = vs.map((v) => Number(v.harga_jual));
                const isOpen = open.has(p.id);
                const tracked = p.tipe === "barang" && p.lacak_stok;
                const stockVs = vs.filter((v) => v.aktif && !v.is_rx);
                const total = stockVs.reduce((s, v) => s + v.stok, 0);
                const anyLow = stockVs.some((v) => v.stok <= v.stok_min);
                const disc = p.diskon_tipe && Number(p.diskon_nilai) ? (p.diskon_tipe === "persen" ? `-${Number(p.diskon_nilai)}%` : `-${rp(p.diskon_nilai)}`) : null;
                const lensa = vs.some((v) => v.sph !== null && v.sph !== undefined);
                const rowBg = isOpen ? "bg-[#fff5f8]" : "bg-panel";
                const cell = cx("border-b border-line px-4 py-3 align-middle", rowBg);
                return (
                  <Fragment key={p.id}>
                    <tr className={cx(!p.aktif && "text-muted")}>
                      <td className={cx(cell, "pl-2")}>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-expanded={isOpen}
                            aria-label={`${isOpen ? "Tutup" : "Buka"} varian ${p.nama}`}
                            onClick={() => toggleOpen(p.id)}
                            className="inline-flex size-11 shrink-0 items-center justify-center rounded-[8px] hover:bg-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose lg:size-9"
                          >
                            {isOpen ? (
                              <ChevronDown className="size-4 text-rose" aria-hidden="true" />
                            ) : (
                              <ChevronRight className="size-4 text-muted" aria-hidden="true" />
                            )}
                          </button>
                          <div className="min-w-0">
                            <Link href={`/dashboard/produk/${p.id}`} className="font-semibold text-heading underline-offset-2 hover:underline">
                              {p.nama}
                            </Link>
                            {p.brands?.nama || p.tipe === "jasa" || !p.lacak_stok ? (
                              <span className="block text-xs text-muted">
                                {[p.brands?.nama, p.tipe === "jasa" ? "Jasa" : !p.lacak_stok ? "Tidak lacak stok" : null].filter(Boolean).join(" · ")}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </td>
                      <td className={cx(cell, "whitespace-nowrap")}>{p.categories?.nama ?? <span className="text-muted">Tanpa kategori</span>}</td>
                      <td className={cx(cell, "whitespace-nowrap")}>
                        {vs.length} varian{lensa ? <span className="text-muted"> (SPH/CYL)</span> : null}
                      </td>
                      <td className={cx(cell, "num whitespace-nowrap text-right font-semibold text-heading")}>
                        {prices.length
                          ? Math.min(...prices) === Math.max(...prices)
                            ? rp(prices[0])
                            : `${rp(Math.min(...prices))} s.d. ${rp(Math.max(...prices))}`
                          : "-"}
                        {disc ? <span className="ml-1 text-xs font-medium text-[#be185d]">({disc})</span> : null}
                      </td>
                      <td className={cell}>
                        {tracked ? (total <= 0 ? <StPill tone="bad">Habis</StPill> : <StPill tone={anyLow ? "warn" : "ok"}>{`Stok ${total}`}</StPill>) : <span className="text-muted">-</span>}
                      </td>
                      <td className={cell}>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={p.aktif}
                          aria-label={`Status aktif ${p.nama}`}
                          title={p.aktif ? "Klik untuk menonaktifkan" : "Klik untuk mengaktifkan"}
                          onClick={() => patch(p, { aktif: !p.aktif })}
                          className={cx(
                            "inline-flex min-h-11 items-center gap-1.5 rounded-[8px] px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose lg:min-h-8",
                          )}
                        >
                          <span
                            aria-hidden="true"
                            className={cx("relative h-4 w-7 rounded-full transition-colors", p.aktif ? "bg-[#12883e]" : "bg-line-strong")}
                          >
                            <span className={cx("absolute top-0.5 size-3 rounded-full bg-white transition-transform", p.aktif ? "translate-x-3.5" : "translate-x-0.5")} />
                          </span>
                          <StPill tone={p.aktif ? "ok" : "neutral"}>{p.aktif ? "Aktif" : "Nonaktif"}</StPill>
                        </button>
                      </td>
                      <td className={cx(cell, "w-12 px-2")}>
                        <button
                          type="button"
                          aria-pressed={p.favorit}
                          aria-label={`${p.favorit ? "Hapus dari" : "Tandai"} favorit: ${p.nama}`}
                          title={p.favorit ? "Hapus dari favorit" : "Tandai favorit"}
                          onClick={() => patch(p, { favorit: !p.favorit })}
                          className="inline-flex size-11 items-center justify-center rounded-[8px] hover:bg-cream focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose lg:size-9"
                        >
                          <Star className={cx("size-4", p.favorit ? "fill-rose text-rose" : "text-muted")} aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                    {isOpen ? (
                      <tr>
                        <td colSpan={7} className="border-b border-line bg-[#fffafc] px-4 pb-4 pt-1 sm:pl-14">
                          <div className="overflow-hidden rounded-[8px] border border-line bg-panel">
                            <table className="w-full text-xs">
                              <thead className="bg-[#f3f4f6]">
                                <tr>
                                  <th className={subTh}>Varian</th>
                                  <th className={subTh}>SKU</th>
                                  <th className={subTh}>Kode Lama</th>
                                  <th className={subThR}>Harga Beli</th>
                                  <th className={subThR}>Harga Jual</th>
                                  <th className={subTh}>Stok</th>
                                  <th className={subThR}>Stok Min</th>
                                </tr>
                              </thead>
                              <tbody>
                                {vs.map((v) => (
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
                                    <td className="num whitespace-nowrap px-3 py-2 text-right">
                                      {cost(v) <= 1 && p.tipe === "barang" ? <StPill tone="warn">Belum diisi</StPill> : rp(cost(v))}
                                    </td>
                                    <td className="num whitespace-nowrap px-3 py-2 text-right font-semibold text-heading">{rp(v.harga_jual)}</td>
                                    <td className="px-3 py-2">{tracked && !v.is_rx ? <StockPill stok={v.stok} min={v.stok_min} /> : <span className="text-muted">-</span>}</td>
                                    <td className="num px-3 py-2 text-right">{tracked && !v.is_rx ? v.stok_min : "-"}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                          <Link
                            href={`/dashboard/produk/${p.id}`}
                            className="mt-2 inline-flex min-h-11 items-center text-sm font-medium text-rose underline-offset-2 hover:underline lg:min-h-8"
                          >
                            Ubah produk &amp; varian
                          </Link>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </DataState>
    </Shell>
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
