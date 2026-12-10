"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Search } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { rp, variantLabel } from "@/lib/format";
import { cx } from "@/components/ui";
import { stField } from "./st";

export type PickVariant = {
  id: string;
  sku: string;
  warna: string | null;
  ukuran: string | null;
  sph: number | null;
  cyl: number | null;
  stok: number;
  harga_jual: number;
  variant_costs: { harga_beli: number } | null;
  products: { nama: string; categories: { nama: string } | null };
};

export const pickLabel = (v: PickVariant) => variantLabel(v);
export const pickCost = (v: PickVariant) => Number(v.variant_costs?.harga_beli ?? 0);

/** Semua varian barang aktif yang stoknya dilacak (dipakai Pembelian & Stok Opname) */
export function useStockVariants() {
  const [rows, setRows] = useState<PickVariant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    const sb = supabaseBrowser();
    const all: PickVariant[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb
        .from("product_variants")
        .select("id,sku,warna,ukuran,sph,cyl,stok,harga_jual,variant_costs(harga_beli),products!inner(nama,tipe,lacak_stok,aktif,categories(nama))")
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
      all.push(...((data ?? []) as unknown as PickVariant[]));
      if (!data || data.length < 1000) break;
    }
    setRows(all);
    setLoading(false);
  }
  useEffect(() => {
    void load();
  }, []);
  return { rows, loading, error, reload: load };
}

/** Kolom cari barang dengan daftar hasil; Enter memilih hasil pertama */
export function VariantPicker({
  rows,
  onPick,
  exclude,
  placeholder = "Cari nama barang, kode/SKU, warna",
  disabled,
}: {
  rows: PickVariant[];
  onPick: (v: PickVariant) => void;
  exclude?: Set<string>;
  placeholder?: string;
  disabled?: boolean;
}) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const hits = useMemo(() => {
    const n = q.trim().toLowerCase();
    if (!n) return [];
    return rows
      .filter((v) => !exclude?.has(v.id))
      .filter((v) => [v.products.nama, pickLabel(v), v.sku, v.products.categories?.nama].filter(Boolean).join(" ").toLowerCase().includes(n))
      .slice(0, 20);
  }, [q, rows, exclude]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  }, []);

  function pick(v: PickVariant) {
    onPick(v);
    setQ("");
    setOpen(false);
  }

  return (
    <div ref={box} className="relative">
      <label className="relative block">
        <span className="sr-only">Cari barang</span>
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
        <input
          type="search"
          value={q}
          disabled={disabled}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (hits[0]) pick(hits[0]);
            } else if (e.key === "Escape") setOpen(false);
          }}
          placeholder={placeholder}
          aria-expanded={open && hits.length > 0}
          aria-controls="variant-picker-list"
          className={cx(stField, "pl-9 pr-3 placeholder:text-muted")}
        />
      </label>
      {open && q.trim() ? (
        <ul
          id="variant-picker-list"
          role="listbox"
          className="absolute inset-x-0 top-full z-30 mt-1 max-h-80 overflow-y-auto rounded-[var(--radius-st)] border border-line bg-panel py-1 shadow-[0_12px_32px_rgb(0_0_0/0.12)]"
        >
          {hits.length ? (
            hits.map((v) => (
              <li key={v.id} role="option" aria-selected="false">
                <button
                  type="button"
                  onClick={() => pick(v)}
                  className="flex min-h-11 w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-cream focus-visible:bg-cream focus-visible:outline-none"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-heading">{v.products.nama}</span>
                    <span className="block text-xs text-muted">
                      {[v.sku, pickLabel(v)].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  <span className="shrink-0 text-right text-xs text-muted">
                    <span className="num block">Stok {v.stok}</span>
                    <span className="num block">Beli {rp(pickCost(v))}</span>
                  </span>
                </button>
              </li>
            ))
          ) : (
            <li className="px-3 py-3 text-sm text-muted">Barang tidak ditemukan.</li>
          )}
        </ul>
      ) : null}
    </div>
  );
}
