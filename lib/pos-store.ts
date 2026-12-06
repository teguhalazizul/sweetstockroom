"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export type CartLine = {
  key: string;
  variant_id: string;
  product_id: string;
  nama: string;
  label: string;
  sku: string;
  harga: number;
  /** diskon bawaan produk per unit (KSR-23) */
  unitDisc: number;
  /** diskon manual kasir untuk seluruh baris (rupiah) */
  manualDisc: number;
  qty: number;
  catatan: string;
  tracked: boolean;
  stok: number;
};

export type CartCustomer = { id: string; nama: string; whatsapp: string | null };
export type CartVoucher = { id: string; kode: string; nama: string; tipe: "persen" | "rupiah"; nilai: number };
export type CartOrder = {
  prescription_id: string | null;
  estimasi_ambil: string;
  catatan_lab: string;
  ringkasan: string;
};
export type TrxDiscount = { mode: "persen" | "rupiah"; value: number };

type PosState = {
  lines: CartLine[];
  customer: CartCustomer | null;
  trxDiscount: TrxDiscount;
  voucher: CartVoucher | null;
  order: CartOrder | null;
  catatan: string;
  /** UUID transaksi dari client: sama untuk setiap kirim ulang agar tidak dobel (AC-06) */
  pendingId: string | null;
  add: (line: Omit<CartLine, "key" | "qty" | "manualDisc" | "catatan">, qty?: number) => void;
  setQty: (key: string, qty: number) => void;
  update: (key: string, patch: Partial<CartLine>) => void;
  remove: (key: string) => void;
  setCustomer: (c: CartCustomer | null) => void;
  setTrxDiscount: (d: TrxDiscount) => void;
  setVoucher: (v: CartVoucher | null) => void;
  setOrder: (o: CartOrder | null) => void;
  setCatatan: (s: string) => void;
  ensurePendingId: () => string;
  clear: () => void;
  load: (s: Partial<Pick<PosState, "lines" | "customer" | "trxDiscount" | "voucher" | "order" | "catatan">>) => void;
};

const empty = {
  lines: [] as CartLine[],
  customer: null,
  trxDiscount: { mode: "rupiah" as const, value: 0 },
  voucher: null,
  order: null,
  catatan: "",
  pendingId: null,
};

export const usePos = create<PosState>()(
  persist(
    (set, get) => ({
      ...empty,
      add: (line, qty = 1) =>
        set((s) => {
          const existing = s.lines.find((l) => l.variant_id === line.variant_id);
          if (existing) {
            return {
              lines: s.lines.map((l) => (l.key === existing.key ? { ...l, qty: l.qty + qty } : l)),
              pendingId: null,
            };
          }
          return {
            lines: [...s.lines, { ...line, key: crypto.randomUUID(), qty, manualDisc: 0, catatan: "" }],
            pendingId: null,
          };
        }),
      setQty: (key, qty) =>
        set((s) => ({
          lines: qty <= 0 ? s.lines.filter((l) => l.key !== key) : s.lines.map((l) => (l.key === key ? { ...l, qty } : l)),
          pendingId: null,
        })),
      update: (key, patch) =>
        set((s) => ({ lines: s.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)), pendingId: null })),
      remove: (key) => set((s) => ({ lines: s.lines.filter((l) => l.key !== key), pendingId: null })),
      setCustomer: (customer) => set({ customer, pendingId: null }),
      setTrxDiscount: (trxDiscount) => set({ trxDiscount, pendingId: null }),
      setVoucher: (voucher) => set({ voucher, pendingId: null }),
      setOrder: (order) => set({ order, pendingId: null }),
      setCatatan: (catatan) => set({ catatan }),
      ensurePendingId: () => {
        const cur = get().pendingId;
        if (cur) return cur;
        const id = crypto.randomUUID();
        set({ pendingId: id });
        return id;
      },
      clear: () => set({ ...empty }),
      load: (s) => set({ ...empty, ...s }),
    }),
    { name: "sweetstockroom-cart" },
  ),
);

export type Totals = {
  gross: number;
  defaultDisc: number;
  manualDisc: number;
  itemDisc: number;
  subtotal: number;
  trxDisc: number;
  voucherDisc: number;
  total: number;
  items: number;
};

/** Sama persis dengan perhitungan create_transaction di database */
export function computeTotals(lines: CartLine[], trxDiscount: TrxDiscount, voucher: CartVoucher | null): Totals {
  let gross = 0;
  let defaultDisc = 0;
  let manualDisc = 0;
  let items = 0;
  for (const l of lines) {
    gross += l.harga * l.qty;
    defaultDisc += l.unitDisc * l.qty;
    manualDisc += l.manualDisc;
    items += l.qty;
  }
  const itemDisc = defaultDisc + manualDisc;
  const subtotal = gross - itemDisc;
  const trxDisc = Math.min(
    subtotal,
    Math.max(0, trxDiscount.mode === "persen" ? Math.round((subtotal * Math.min(trxDiscount.value, 100)) / 100) : Math.round(trxDiscount.value)),
  );
  let voucherDisc = 0;
  if (voucher) {
    const base = subtotal - trxDisc;
    voucherDisc = voucher.tipe === "persen" ? Math.round((base * Math.min(voucher.nilai, 100)) / 100) : Math.min(Math.round(voucher.nilai), base);
  }
  return { gross, defaultDisc, manualDisc, itemDisc, subtotal, trxDisc, voucherDisc, total: subtotal - trxDisc - voucherDisc, items };
}

/** Diskon manual kasir dibanding batas (BR-15) */
export function needsAdminPin(t: Totals, batasPersen: number) {
  const manual = t.manualDisc + t.trxDisc;
  if (manual <= 0) return false;
  return manual * 100 > batasPersen * Math.max(t.gross - t.defaultDisc, 0);
}

export function unitDiscount(harga: number, tipe: "persen" | "rupiah" | null, nilai: number) {
  if (tipe === "persen") return Math.round((harga * Math.min(nilai, 100)) / 100);
  if (tipe === "rupiah") return Math.min(Math.round(nilai), harga);
  return 0;
}
