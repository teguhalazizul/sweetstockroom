"use client";

import { forwardRef, useMemo } from "react";
import { Search, ScanBarcode, Star } from "lucide-react";
import { cx, EmptyState, Tag, Button } from "@/components/ui";
import { rp, power } from "@/lib/format";
import { hasPower, searchCatalog, type CatalogProduct, type CatalogVariant } from "@/lib/search";
import { unitDiscount } from "@/lib/pos-store";

export function isTracked(p: CatalogProduct, v?: CatalogVariant) {
  return p.tipe === "barang" && p.lacak_stok && !(v?.is_rx ?? false);
}

export function StockTag({ product, variant }: { product: CatalogProduct; variant?: CatalogVariant }) {
  if (variant) {
    if (!isTracked(product, variant)) return <Tag>{variant.is_rx ? "Pesan lab" : "Tanpa stok"}</Tag>;
    if (variant.stok <= 0) return <Tag tone="bad">Habis</Tag>;
    if (variant.stok <= variant.stok_min) return <Tag tone="warn">Sisa {variant.stok}</Tag>;
    return <Tag>Stok {variant.stok}</Tag>;
  }
  if (!isTracked(product)) return <Tag>{product.tipe === "jasa" ? "Jasa" : "Tanpa stok"}</Tag>;
  const tracked = product.variants.filter((v) => !v.is_rx);
  const total = tracked.reduce((s, v) => s + v.stok, 0);
  if (tracked.length && total <= 0 && tracked.length === product.variants.length) return <Tag tone="bad">Habis</Tag>;
  if (tracked.some((v) => v.stok > 0 && v.stok <= v.stok_min)) return <Tag tone="warn">Sisa {total}</Tag>;
  return <Tag>Stok {total}</Tag>;
}

export function PriceView({ product, harga, size = "md" }: { product: CatalogProduct; harga: number; size?: "md" | "lg" }) {
  const disc = unitDiscount(harga, product.diskon_tipe, product.diskon_nilai);
  if (!disc) return <span className={cx("num font-semibold", size === "lg" && "text-lg")}>{rp(harga)}</span>;
  return (
    <span className="flex flex-wrap items-baseline gap-x-2">
      <span className={cx("num font-semibold text-accent", size === "lg" && "text-lg")}>{rp(harga - disc)}</span>
      <s className="num text-xs text-muted">{rp(harga)}</s>
      <Tag tone="accent">
        -{product.diskon_tipe === "persen" ? `${product.diskon_nilai}%` : rp(product.diskon_nilai)}
      </Tag>
    </span>
  );
}

function priceRange(p: CatalogProduct) {
  const prices = p.variants.map((v) => v.harga_jual);
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  return { min, max };
}

export const SearchBar = forwardRef<
  HTMLInputElement,
  { value: string; onChange: (v: string) => void; onEnter: () => void }
>(function SearchBar({ value, onChange, onEnter }, ref) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-muted" aria-hidden="true" />
      <label htmlFor="pos-search" className="sr-only">
        Cari produk atau scan barcode
      </label>
      <input
        id="pos-search"
        ref={ref}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            onEnter();
          }
          if (e.key === "Escape") onChange("");
        }}
        autoComplete="off"
        spellCheck={false}
        placeholder="Cari nama, brand, warna, SKU, power lensa, atau scan barcode"
        className="min-h-12 w-full rounded-[var(--radius-ui)] border border-line-strong bg-panel pl-10 pr-11 text-base placeholder:text-muted/80"
      />
      <ScanBarcode className="pointer-events-none absolute right-3 top-1/2 size-5 -translate-y-1/2 text-muted" aria-hidden="true" />
    </div>
  );
});

export function CategoryTabs({
  value,
  onChange,
  categories,
  hasFavorites,
}: {
  value: string;
  onChange: (v: string) => void;
  categories: { id: string; nama: string }[];
  hasFavorites: boolean;
}) {
  const tabs = [
    ...(hasFavorites ? [{ id: "fav", nama: "Favorit" }] : []),
    { id: "all", nama: "Semua" },
    ...categories,
  ];
  return (
    <div role="tablist" aria-label="Kategori produk" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          role="tab"
          aria-selected={value === t.id}
          onClick={() => onChange(t.id)}
          className={cx(
            "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-[var(--radius-ui)] border px-4 text-sm",
            value === t.id ? "border-ink bg-ink text-white" : "border-line-strong bg-panel text-ink hover:bg-cream",
          )}
        >
          {t.id === "fav" ? <Star className="size-4" aria-hidden="true" /> : null}
          {t.nama}
        </button>
      ))}
    </div>
  );
}

export function CatalogResults({
  catalog,
  query,
  tab,
  cartQty = {},
  onPick,
  onAddVariant,
}: {
  catalog: CatalogProduct[];
  query: string;
  tab: string;
  /** jumlah per varian yang sudah ada di keranjang */
  cartQty?: Record<string, number>;
  onPick: (p: CatalogProduct, variants: CatalogVariant[]) => void;
  onAddVariant: (p: CatalogProduct, v: CatalogVariant) => void;
}) {
  const { query: parsed, results } = useMemo(() => {
    const scoped = query.trim()
      ? catalog
      : catalog.filter((p) => (tab === "fav" ? p.favorit : tab === "all" ? true : p.category_id === tab));
    return searchCatalog(scoped, query);
  }, [catalog, query, tab]);

  if (!results.length)
    return (
      <EmptyState title={query ? "Produk tidak ditemukan" : "Belum ada produk di tab ini"}>
        {query
          ? hasPower(parsed)
            ? `Tidak ada lensa dengan ${parsed.sph !== null ? `SPH ${power(parsed.sph)}` : ""} ${parsed.cyl !== null ? `CYL ${power(parsed.cyl)}` : ""}.`
            : "Periksa ejaan, atau cari dengan SKU / kode lama Kasir Pintar."
          : "Owner bisa menandai produk sebagai favorit atau menambah produk di Dashboard."}
      </EmptyState>
    );

  // KSR-24: pencarian power lensa ditampilkan sebagai tabel ringkas
  if (hasPower(parsed)) {
    const rows = results.flatMap((r) => r.variants.map((v) => ({ p: r.product, v })));
    return (
      <div>
        <p className="mb-2 text-sm text-muted">
          Menampilkan lensa {parsed.sph !== null ? `SPH ${power(parsed.sph)}` : ""} {parsed.cyl !== null ? `CYL ${power(parsed.cyl)}` : ""} ({rows.length} varian)
        </p>
        <div className="overflow-x-auto rounded-[var(--radius-ui)] border border-line bg-panel">
          <table className="w-full min-w-[560px] text-sm">
            <thead>
              <tr className="border-b border-line text-left text-xs text-muted">
                <th className="px-3 py-2 font-semibold">Lensa</th>
                <th className="px-3 py-2 text-right font-semibold">SPH</th>
                <th className="px-3 py-2 text-right font-semibold">CYL</th>
                <th className="px-3 py-2 font-semibold">Jenis</th>
                <th className="px-3 py-2 text-right font-semibold">Harga</th>
                <th className="px-3 py-2 font-semibold">Stok</th>
                <th className="px-3 py-2">
                  <span className="sr-only">Aksi</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ p, v }) => {
                const out = isTracked(p, v) && v.stok <= 0;
                return (
                  <tr key={v.id} className="border-b border-line last:border-0">
                    <td className="px-3 py-2">
                      <div className="font-medium">
                        {p.nama}
                        {cartQty[v.id] ? <InCart qty={cartQty[v.id]} /> : null}
                      </div>
                      <div className="text-xs text-muted">{v.sku}</div>
                    </td>
                    <td className="num px-3 py-2 text-right">{power(v.sph)}</td>
                    <td className="num px-3 py-2 text-right">{v.cyl ? power(v.cyl) : "0.00"}</td>
                    <td className="px-3 py-2">{v.is_rx ? <Tag tone="warn">Pesan lab (RX)</Tag> : <Tag>Stok</Tag>}</td>
                    <td className="px-3 py-2 text-right">
                      <PriceView product={p} harga={v.harga_jual} />
                    </td>
                    <td className="px-3 py-2">
                      <StockTag product={p} variant={v} />
                    </td>
                    <td className="px-3 py-2 text-right">
                      <Button onClick={() => onAddVariant(p, v)} disabled={out} variant="primary" className="min-h-10">
                        Tambah
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  return (
    // Daftar tanpa foto supaya layar kasir ringan
    <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-ui)] border border-line bg-panel">
      {results.map(({ product: p, variants }) => {
        const out = isTracked(p) && variants.every((v) => !v.is_rx && v.stok <= 0);
        const { min, max } = priceRange(p);
        const one = variants.length === 1 ? variants[0] : null;
        const inCart = variants.reduce((n, v) => n + (cartQty[v.id] ?? 0), 0);
        const sub = one ? [one.warna, one.ukuran].filter(Boolean).join(" / ") || one.sku : `${variants.length} varian`;
        return (
          <li key={p.id}>
            <button
              type="button"
              disabled={out}
              onClick={() => onPick(p, variants)}
              className={cx(
                "flex min-h-14 w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-cream active:bg-cream focus-visible:relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ink",
                out && "opacity-55",
              )}
            >
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 text-sm font-medium leading-snug">
                  {p.nama}
                  {inCart ? <InCart qty={inCart} /> : null}
                </span>
                <span className="block truncate text-xs text-muted">{[p.kategori, sub].filter(Boolean).join(" · ")}</span>
              </span>
              <span className="flex shrink-0 flex-col items-end gap-1 text-right">
                {min === max ? <PriceView product={p} harga={min} /> : <span className="num text-sm font-semibold">{rp(min)} s.d. {rp(max)}</span>}
                <StockTag product={p} variant={one ?? undefined} />
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function InCart({ qty }: { qty: number }) {
  return (
    <span className="num ml-2 inline-flex min-w-6 items-center justify-center rounded-full bg-accent px-1.5 align-middle text-[11px] font-bold leading-5 text-white" aria-label={`${qty} di keranjang`}>
      {qty}
    </span>
  );
}
