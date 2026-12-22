"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ShoppingCart, X } from "lucide-react";
import { usePos, unitDiscount } from "@/lib/pos-store";
import { useCartTotals } from "@/lib/pos-totals";
import { useCan } from "@/components/access";
import { usePosData } from "@/lib/pos-data";
import { exactMatch, SCAN_SEP, type CatalogProduct, type CatalogVariant } from "@/lib/search";
import { supabaseBrowser } from "@/lib/supabase/client";
import { rp, variantLabel } from "@/lib/format";
import { Button, ErrorState, LoadingRows, toast, cx } from "@/components/ui";
import type { Role } from "@/lib/types";
import { SearchBar, CategoryTabs, CatalogResults, isTracked } from "./catalog";
import { Cart } from "./cart";
import { VariantDialog, CustomerDialog, DiscountDialog, VoucherDialog, HoldDialog, ExtraItemDialog } from "./pos-dialogs";
import { PaymentDialog } from "./payment-dialog";
import { PenjualDialog, usePenjualAktif } from "./penjual";

type DialogName = "customer" | "discount" | "voucher" | "hold" | "pay" | "extra" | "penjual" | null;

export function PosScreen({ role }: { role: Role }) {
  const { catalog, categories, settings, loading, error, load, refreshCatalog } = usePosData();
  const pos = usePos();
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<string>("");
  const [picker, setPicker] = useState<{ p: CatalogProduct; v: CatalogVariant[] } | null>(null);
  const [dialog, setDialog] = useState<DialogName>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [heldCount, setHeldCount] = useState(0);
  // Setelah memilih penjual dari tombol Bayar, lanjut langsung ke jendela pembayaran
  const [bayarSetelahPenjual, setBayarSetelahPenjual] = useState(false);
  const { tersedia: adaPenjual, penjual } = usePenjualAktif();
  const searchRef = useRef<HTMLInputElement>(null);
  const isKasir = role === "kasir";
  const canTambahan = useCan("kasir.tambahan");
  const canHarga = useCan("kasir.ubah_harga");

  useEffect(() => {
    // Setiap membuka kasir mulai dari tab Semua
    if (!tab && catalog.length) setTab("all");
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
        hargaAsli: v.harga_jual,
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
    } else if (query.includes(SCAN_SEP)) {
      // hasil scan label tapi kodenya tidak ada di katalog
      const kode = query.split(SCAN_SEP).map((x) => x.trim()).filter(Boolean).at(-1) ?? query;
      toast.bad(`Barang dengan kode ${kode} tidak ditemukan`);
      setQuery("");
    }
  }

  const { totals } = useCartTotals();
  const cartQty = useMemo(() => {
    const m: Record<string, number> = {};
    for (const l of pos.lines) if (!l.manual) m[l.variant_id] = (m[l.variant_id] ?? 0) + l.qty;
    return m;
  }, [pos.lines]);

  // Shortcut seperti Kasir Pintar. Ctrl+T dipakai browser untuk tab baru, jadi Transaksi tambahan memakai F7.
  const anyDialog = dialog !== null || picker !== null;
  const hasLines = pos.lines.length > 0;
  /** Bayar wajib ada penjual; bila belum dipilih, minta dulu lalu lanjut ke pembayaran */
  function bukaBayar() {
    if (adaPenjual && !penjual) {
      setBayarSetelahPenjual(true);
      setDialog("penjual");
    } else setDialog("pay");
  }
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (anyDialog) return;
      const k = e.key.toLowerCase();
      if (e.key === "F5" && !e.ctrlKey) {
        e.preventDefault();
        void refreshCatalog().then(() => toast.ok("Daftar barang diperbarui"));
      } else if (e.key === "F12") {
        e.preventDefault();
        if (hasLines) bukaBayar();
      } else if (e.key === "F7") {
        e.preventDefault();
        if (canTambahan) setDialog("extra");
      } else if (e.ctrlKey && !e.shiftKey && !e.altKey && k === "d") {
        e.preventDefault();
        if (hasLines && canHarga) setDialog("discount");
      } else if (e.ctrlKey && !e.shiftKey && !e.altKey && k === "p") {
        e.preventDefault();
        setDialog("hold");
      } else if (e.ctrlKey && !e.shiftKey && !e.altKey && k === "k") {
        e.preventDefault();
        setDialog("customer");
      } else if (e.ctrlKey && !e.shiftKey && !e.altKey && k === "j") {
        e.preventDefault();
        if (adaPenjual) setDialog("penjual");
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [anyDialog, hasLines, refreshCatalog, canTambahan, canHarga, adaPenjual, penjual]);

  const cart = (
    <Cart
      isKasir={isKasir}
      batasDiskon={settings?.batas_diskon ?? 0}
      heldCount={heldCount}
      poinNilai={settings?.poin_aktif ? Number(settings.poin_nilai) : null}
      actions={{
        onCustomer: () => setDialog("customer"),
        onPenjual: () => {
          setCartOpen(false);
          setDialog("penjual");
        },
        onDiscount: () => setDialog("discount"),
        onVoucher: () => setDialog("voucher"),
        onExtra: () => setDialog("extra"),
        onHold: () => setDialog("hold"),
        onPay: () => {
          setCartOpen(false);
          bukaBayar();
        },
      }}
    />
  );

  return (
    <main className="flex min-h-0 flex-1">
      <h1 className="sr-only">Layar Kasir</h1>
      <section aria-label="Produk" className="flex min-w-0 flex-1 flex-col gap-3 p-3 pb-24 sm:p-4 lg:w-3/5 lg:flex-none lg:pb-4">
        <SearchBar ref={searchRef} value={query} onChange={setQuery} onEnter={onEnter} />
        {!query ? <CategoryTabs value={tab} onChange={setTab} categories={categories} hasFavorites={catalog.some((p) => p.favorit)} /> : null}
        <div className="min-h-0 flex-1">
          {loading && !catalog.length ? (
            <LoadingRows rows={6} label="Memuat Produk" />
          ) : error ? (
            <ErrorState message={error} onRetry={load} />
          ) : (
            <CatalogResults catalog={catalog} query={query} tab={tab} cartQty={cartQty} onPick={pick} onAddVariant={(p, v) => addVariant(p, v)} />
          )}
        </div>
      </section>

      {/* Desktop: produk 60%, keranjang 40% dan selalu terlihat */}
      <aside aria-label="Keranjang" className="sticky top-14 hidden h-[calc(100dvh-3.5rem)] w-2/5 shrink-0 border-l border-line bg-panel lg:block">
        {cart}
      </aside>

      {/* Tablet & HP: bar total melayang + panel keranjang */}
      <div className="no-print fixed inset-x-0 bottom-0 z-20 border-t border-line bg-panel p-3 lg:hidden">
        {adaPenjual ? (
          <button
            type="button"
            onClick={() => setDialog("penjual")}
            className="-mt-1 mb-2 flex min-h-11 w-full items-center gap-2 text-left text-sm"
          >
            <span className="text-muted">Penjual:</span>
            <span className={cx("min-w-0 flex-1 truncate font-semibold", penjual ? "text-ink" : "text-warn")}>{penjual?.nama ?? "Belum Dipilih"}</span>
            <span className="shrink-0 text-xs font-medium underline underline-offset-2">{penjual ? "Ganti" : "Pilih"}</span>
          </button>
        ) : null}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="flex min-h-12 flex-1 items-center gap-2 rounded-[var(--radius-ui)] border border-line-strong px-3 text-left"
            aria-label={`Buka Keranjang, ${totals.items} Item, Total ${rp(totals.total)}`}
          >
            <ShoppingCart className="size-5" aria-hidden="true" />
            <span className="text-sm">{totals.items} item</span>
            <span className="num ml-auto font-semibold">{rp(totals.total)}</span>
          </button>
          <Button variant="primary" disabled={!pos.lines.length} onClick={bukaBayar} className="min-h-12 px-6">
            Bayar
          </Button>
        </div>
      </div>
      {cartOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Keranjang">
          <button type="button" aria-label="Tutup Keranjang" className="absolute inset-0 bg-ink/45" onClick={() => setCartOpen(false)} />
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
                aria-label="Tutup Keranjang"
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
      <ExtraItemDialog
        open={dialog === "extra"}
        onClose={() => {
          setDialog(null);
          searchRef.current?.focus();
        }}
      />
      <CustomerDialog open={dialog === "customer"} onClose={() => setDialog(null)} />
      <PenjualDialog
        open={dialog === "penjual"}
        onClose={() => {
          setDialog(null);
          setBayarSetelahPenjual(false);
        }}
        onDone={() => {
          if (bayarSetelahPenjual && pos.lines.length) setDialog("pay");
        }}
      />
      <DiscountDialog open={dialog === "discount"} onClose={() => setDialog(null)} batas={settings?.batas_diskon ?? 0} isKasir={isKasir} />
      <VoucherDialog open={dialog === "voucher"} onClose={() => setDialog(null)} />
      <HoldDialog open={dialog === "hold"} onClose={() => setDialog(null)} onChanged={setHeldCount} />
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
