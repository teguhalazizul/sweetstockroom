"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, Star } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { rp, variantLabel } from "@/lib/format";
import type { Brand, Category, Product } from "@/lib/types";
import { DataState, Input, Select, Tag, Toggle, cx, toast, td, tdR, th, thR } from "@/components/ui";
import { PageHead, Shell } from "@/components/dash/page-head";

const SELECT =
  "id,nama,category_id,brand_id,foto_url,tipe,lacak_stok,favorit,diskon_tipe,diskon_nilai,aktif,lensa_indeks,lensa_jenis,categories(nama),brands(nama),product_variants(id,product_id,warna,ukuran,sku,barcode,kode_lama,sph,cyl,is_rx,harga_jual,stok,stok_min,aktif,variant_costs(harga_beli))";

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

  const cost = (v: NonNullable<Product["product_variants"]>[number]) => Number(v.variant_costs?.harga_beli ?? 0);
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

  return (
    <Shell>
      <PageHead title="Produk" desc={`${rows.length} produk`}>
        <Link href="/dashboard/produk/kategori" className="inline-flex min-h-11 items-center rounded-[var(--radius-ui)] border border-line-strong bg-panel px-4 text-sm font-medium hover:bg-cream">
          Kategori & brand
        </Link>
        <Link href="/dashboard/produk/import" className="inline-flex min-h-11 items-center rounded-[var(--radius-ui)] border border-line-strong bg-panel px-4 text-sm font-medium hover:bg-cream">
          Import Kasir Pintar / Excel
        </Link>
        <Link href="/dashboard/produk/baru" className="inline-flex min-h-11 items-center rounded-[var(--radius-ui)] bg-ink px-4 text-sm font-medium text-white hover:bg-ink-soft">
          Tambah produk
        </Link>
      </PageHead>

      <div className="mb-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama, SKU, kode lama, warna" aria-label="Cari produk" />
        <Select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Filter kategori">
          <option value="">Semua kategori</option>
          {cats.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nama}
            </option>
          ))}
        </Select>
        <Select value={brand} onChange={(e) => setBrand(e.target.value)} aria-label="Filter brand">
          <option value="">Semua brand</option>
          {brands.map((b) => (
            <option key={b.id} value={b.id}>
              {b.nama}
            </option>
          ))}
        </Select>
        <Select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="Filter status">
          <option value="aktif">Aktif</option>
          <option value="nonaktif">Nonaktif</option>
          <option value="semua">Semua status</option>
        </Select>
      </div>
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Filter cepat">
        {[
          { on: fav, set: setFav, label: "Favorit" },
          { on: noCost, set: setNoCost, label: `Harga beli belum diisi (${noCostCount})` },
          { on: low, set: setLow, label: "Stok menipis" },
        ].map((f) => (
          <button
            key={f.label}
            type="button"
            aria-pressed={f.on}
            onClick={() => f.set(!f.on)}
            className={cx(
              "min-h-10 rounded-[var(--radius-ui)] border px-3 text-sm",
              f.on ? "border-ink bg-ink text-white" : "border-line-strong bg-panel hover:bg-cream",
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      <DataState
        loading={loading}
        error={error}
        empty={!filtered.length}
        onRetry={load}
        emptyTitle={rows.length ? "Tidak ada produk yang cocok" : "Belum ada produk"}
        emptyText={rows.length ? "Ubah filter atau kata kunci." : "Tambahkan produk satu per satu atau import dari file Kasir Pintar."}
        emptyAction={
          rows.length ? undefined : (
            <Link href="/dashboard/produk/import" className="inline-flex min-h-11 items-center rounded-[var(--radius-ui)] bg-ink px-4 text-sm font-medium text-white">
              Import dari Kasir Pintar
            </Link>
          )
        }
      >
        <div className="overflow-x-auto rounded-[var(--radius-ui)] border border-line bg-panel">
          <table className="w-full min-w-[860px] text-sm">
            <thead>
              <tr>
                <th className={th}>
                  <span className="sr-only">Buka varian</span>
                </th>
                <th className={th}>Produk</th>
                <th className={th}>Kategori</th>
                <th className={thR}>Varian</th>
                <th className={thR}>Harga jual</th>
                <th className={thR}>Total stok</th>
                <th className={th}>Diskon</th>
                <th className={th}>Favorit</th>
                <th className={th}>Aktif</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => {
                const vs = (p.product_variants ?? []).filter((v) => status === "semua" || v.aktif || !p.aktif);
                const prices = vs.map((v) => Number(v.harga_jual));
                const isOpen = open.has(p.id);
                const tracked = p.tipe === "barang" && p.lacak_stok;
                const missing = p.tipe === "barang" && vs.some((v) => v.aktif && cost(v) <= 1);
                return (
                  <Fragment key={p.id}>
                    <tr className={cx(!p.aktif && "text-muted")}>
                      <td className={td}>
                        <button
                          type="button"
                          aria-expanded={isOpen}
                          aria-label={`${isOpen ? "Tutup" : "Buka"} varian ${p.nama}`}
                          onClick={() => setOpen((s) => {
                            const n = new Set(s);
                            if (n.has(p.id)) n.delete(p.id);
                            else n.add(p.id);
                            return n;
                          })}
                          className="inline-flex size-9 items-center justify-center rounded hover:bg-line/60"
                        >
                          {isOpen ? <ChevronDown className="size-4" aria-hidden="true" /> : <ChevronRight className="size-4" aria-hidden="true" />}
                        </button>
                      </td>
                      <td className={td}>
                        <Link href={`/dashboard/produk/${p.id}`} className="font-medium underline-offset-2 hover:underline">
                          {p.nama}
                        </Link>
                        <span className="block text-xs text-muted">
                          {p.brands?.nama ?? ""} {p.tipe === "jasa" ? "· Jasa" : !p.lacak_stok ? "· Tidak lacak stok" : ""}
                        </span>
                        {missing ? <Tag tone="warn" className="mt-1">Harga beli belum diisi</Tag> : null}
                      </td>
                      <td className={td}>{p.categories?.nama ?? <span className="text-muted">Tanpa kategori</span>}</td>
                      <td className={tdR}>{vs.length}</td>
                      <td className={tdR}>
                        {prices.length ? (Math.min(...prices) === Math.max(...prices) ? rp(prices[0]) : `${rp(Math.min(...prices))} s.d. ${rp(Math.max(...prices))}`) : "-"}
                      </td>
                      <td className={tdR}>{tracked ? vs.filter((v) => !v.is_rx).reduce((s, v) => s + v.stok, 0) : "-"}</td>
                      <td className={td}>
                        {p.diskon_tipe && Number(p.diskon_nilai) ? <Tag tone="accent">{p.diskon_tipe === "persen" ? `${Number(p.diskon_nilai)}%` : rp(p.diskon_nilai)}</Tag> : "-"}
                      </td>
                      <td className={td}>
                        <button
                          type="button"
                          aria-pressed={p.favorit}
                          aria-label={`${p.favorit ? "Hapus dari" : "Tandai"} favorit: ${p.nama}`}
                          onClick={() => patch(p, { favorit: !p.favorit })}
                          className="inline-flex size-10 items-center justify-center rounded hover:bg-line/60"
                        >
                          <Star className={cx("size-4", p.favorit ? "fill-ink text-ink" : "text-muted")} aria-hidden="true" />
                        </button>
                      </td>
                      <td className={td}>
                        <Toggle checked={p.aktif} onChange={(v) => patch(p, { aktif: v })} label={`Aktif: ${p.nama}`} />
                      </td>
                    </tr>
                    {isOpen ? (
                      <tr>
                        <td colSpan={9} className="border-b border-line bg-cream/50 px-3 py-2">
                          <table className="w-full text-xs">
                            <thead>
                              <tr className="text-left text-muted">
                                <th className="py-1 font-semibold">Varian</th>
                                <th className="py-1 font-semibold">SKU</th>
                                <th className="py-1 font-semibold">Kode lama</th>
                                <th className="py-1 text-right font-semibold">Harga beli</th>
                                <th className="py-1 text-right font-semibold">Harga jual</th>
                                <th className="py-1 text-right font-semibold">Stok</th>
                                <th className="py-1 text-right font-semibold">Stok min</th>
                              </tr>
                            </thead>
                            <tbody>
                              {vs.map((v) => (
                                <tr key={v.id} className={cx("border-t border-line", !v.aktif && "text-muted")}>
                                  <td className="py-1.5">
                                    {variantLabel(v) || "-"} {v.is_rx ? <Tag tone="warn">RX</Tag> : null} {!v.aktif ? <Tag>Nonaktif</Tag> : null}
                                  </td>
                                  <td className="py-1.5">{v.sku}</td>
                                  <td className="py-1.5">{v.kode_lama ?? "-"}</td>
                                  <td className="num py-1.5 text-right">
                                    {cost(v) <= 1 && p.tipe === "barang" ? <Tag tone="warn">{rp(cost(v))} belum diisi</Tag> : rp(cost(v))}
                                  </td>
                                  <td className="num py-1.5 text-right">{rp(v.harga_jual)}</td>
                                  <td className="num py-1.5 text-right">{tracked && !v.is_rx ? v.stok : "-"}</td>
                                  <td className="num py-1.5 text-right">{tracked && !v.is_rx ? v.stok_min : "-"}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          <Link href={`/dashboard/produk/${p.id}`} className="mt-2 inline-flex min-h-10 items-center text-sm font-medium underline underline-offset-2">
                            Ubah produk & varian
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
