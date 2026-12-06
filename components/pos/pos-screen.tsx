"use client";

import { useEffect, useRef, useState } from "react";
import { ShoppingCart, X } from "lucide-react";
import { usePos, computeTotals, unitDiscount } from "@/lib/pos-store";
import { usePosData } from "@/lib/pos-data";
import { exactMatch, type CatalogProduct, type CatalogVariant } from "@/lib/search";
import { supabaseBrowser } from "@/lib/supabase/client";
import { rp, variantLabel } from "@/lib/format";
import { Button, ErrorState, LoadingRows, toast, cx } from "@/components/ui";
import type { Role } from "@/lib/types";
import { SearchBar, CategoryTabs, CatalogResults, isTracked } from "./catalog";
import { Cart } from "./cart";
import { VariantDialog, LineDialog, CustomerDialog, DiscountDialog, VoucherDialog, HoldDialog, OrderDialog } from "./pos-dialogs";
import { PaymentDialog } from "./payment-dialog";

type DialogName = "customer" | "discount" | "voucher" | "hold" | "order" | "pay" | null;

export function PosScreen({ role }: { role: Role }) {
  const { catalog, categories, settings, loading, error, load } = usePosData();
  const pos = usePos();
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<string>("");
  const [picker, setPicker] = useState<{ p: CatalogProduct; v: CatalogVariant[] } | null>(null);
  const [lineKey, setLineKey] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogName>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [heldCount, setHeldCount] = useState(0);
  const searchRef = useRef<HTMLInputElement>(null);
  const isKasir = role === "kasir";

  useEffect(() => {
    if (!tab && catalog.length) setTab(catalog.some((p) => p.favorit) ? "fav" : "all");
  }, [catalog, tab]);

  useEffect(() => {
    searchRef.current?.focus();
    void (async () => {
      const sb = supabaseBrowser();
      const { data: u } = await sb.auth.getUser();
      const { count } = await sb.from("held_carts").select("id", { count: "exact", head: true }).eq("kasir_id", u.user?.id ?? "");
      setHeldCount(count ?? 0);
    })();
  }, []);

  function addVariant(p: CatalogProduct, v: CatalogVariant, qty = 1) {
    const tracked = isTracked(p, v);
    const inCart = pos.lines.find((l) => l.variant_id === v.id)?.qty ?? 0;
    if (tracked && inCart + qty > v.stok) {
      toast.bad(v.stok <= 0 ? `${p.nama} habis` : `Stok ${p.nama} hanya ${v.stok}`);
      return;
    }
    pos.add(
      {
        variant_id: v.id,
        product_id: p.id,
        nama: p.nama,
        label: variantLabel(v),
        sku: v.sku,
        harga: v.harga_jual,
        unitDisc: unitDiscount(v.harga_jual, p.diskon_tipe, p.diskon_nilai),
        tracked,
        stok: v.stok,
      },
      qty,
    );
    toast.ok(`${p.nama}${v.warna ? ` ${v.warna}` : ""} masuk keranjang`);
    setPicker(null);
    searchRef.current?.focus();
  }

  function pick(p: CatalogProduct, variants: CatalogVariant[]) {
    if (variants.length === 1) addVariant(p, variants[0]);
    else setPicker({ p, v: variants });
  }

  // KSR-02: scanner USB mengetik kode lalu Enter
  function onEnter() {
    const hit = exactMatch(catalog, query);
    if (hit) {
      addVariant(hit.product, hit.variant);
      setQuery("");
    }
  }

  const totals = computeTotals(pos.lines, pos.trxDiscount, pos.voucher);
  const line = pos.lines.find((l) => l.key === lineKey) ?? null;

  const cart = (
    <Cart
      isKasir={isKasir}
      batasDiskon={settings?.batas_diskon ?? 0}
      heldCount={heldCount}
      actions={{
        onCustomer: () => setDialog("customer"),
        onEditLine: setLineKey,
        onDiscount: () => setDialog("discount"),
        onVoucher: () => setDialog("voucher"),
        onOrder: () => setDialog("order"),
        onHold: () => setDialog("hold"),
        onPay: () => {
          setCartOpen(false);
          setDialog("pay");
        },
      }}
    />
  );

  return (
    <main className="flex min-h-0 flex-1">
      <h1 className="sr-only">Layar kasir</h1>
      <section aria-label="Produk" className="flex min-w-0 flex-1 flex-col gap-3 p-3 pb-24 sm:p-4 lg:pb-4">
        <SearchBar ref={searchRef} value={query} onChange={setQuery} onEnter={onEnter} />
        {!query ? <CategoryTabs value={tab} onChange={setTab} categories={categories} hasFavorites={catalog.some((p) => p.favorit)} /> : null}
        <div className="min-h-0 flex-1">
          {loading && !catalog.length ? (
            <LoadingRows rows={6} label="Memuat produk" />
          ) : error ? (
            <ErrorState message={error} onRetry={load} />
          ) : (
            <CatalogResults catalog={catalog} query={query} tab={tab} onPick={pick} onAddVariant={(p, v) => addVariant(p, v)} />
          )}
        </div>
      </section>

      {/* Desktop: keranjang selalu terlihat */}
      <aside aria-label="Keranjang" className="sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-[380px] shrink-0 border-l border-line bg-panel lg:block xl:w-[420px]">
        {cart}
      </aside>

      {/* Tablet & HP: bar total melayang + panel keranjang */}
      <div className="no-print fixed inset-x-0 bottom-0 z-20 border-t border-line bg-panel p-3 lg:hidden">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="flex min-h-12 flex-1 items-center gap-2 rounded-[var(--radius-ui)] border border-line-strong px-3 text-left"
            aria-label={`Buka keranjang, ${totals.items} item, total ${rp(totals.total)}`}
          >
            <ShoppingCart className="size-5" aria-hidden="true" />
            <span className="text-sm">{totals.items} item</span>
            <span className="num ml-auto font-semibold">{rp(totals.total)}</span>
          </button>
          <Button variant="accent" disabled={!pos.lines.length} onClick={() => setDialog("pay")} className="min-h-12 px-6">
            Bayar
          </Button>
        </div>
      </div>
      {cartOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Keranjang">
          <button type="button" aria-label="Tutup keranjang" className="absolute inset-0 bg-ink/45" onClick={() => setCartOpen(false)} />
          <div
            className={cx(
              "absolute flex flex-col bg-panel shadow-[0_-8px_32px_rgb(0_0_0/0.2)]",
              "inset-x-0 bottom-0 max-h-[88dvh] rounded-t-[12px] md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-[400px] md:rounded-none",
            )}
            onKeyDown={(e) => {
              if (e.key === "Escape") setCartOpen(false);
            }}
          >
            <div className="flex items-center justify-between border-b border-line px-4 py-2">
              <span aria-hidden="true" className="mx-auto h-1 w-10 rounded bg-line-strong md:hidden" />
              <button
                type="button"
                autoFocus
                onClick={() => setCartOpen(false)}
                aria-label="Tutup keranjang"
                className="inline-flex size-11 items-center justify-center rounded hover:bg-line/60"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>
            <div className="min-h-0 flex-1">{cart}</div>
          </div>
        </div>
      ) : null}

      <VariantDialog product={picker?.p ?? null} variants={picker?.v ?? []} onClose={() => setPicker(null)} onAdd={addVariant} />
      <LineDialog line={line} onClose={() => setLineKey(null)} />
      <CustomerDialog open={dialog === "customer"} onClose={() => setDialog(null)} />
      <DiscountDialog open={dialog === "discount"} onClose={() => setDialog(null)} batas={settings?.batas_diskon ?? 0} isKasir={isKasir} />
      <VoucherDialog open={dialog === "voucher"} onClose={() => setDialog(null)} />
      <HoldDialog open={dialog === "hold"} onClose={() => setDialog(null)} onChanged={setHeldCount} />
      <OrderDialog open={dialog === "order"} onClose={() => setDialog(null)} onNeedCustomer={() => setDialog("customer")} />
      <PaymentDialog
        open={dialog === "pay"}
        isKasir={isKasir}
        onClose={() => {
          setDialog(null);
          searchRef.current?.focus();
        }}
      />
    </main>
  );
}
