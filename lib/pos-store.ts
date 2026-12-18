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
  /** harga jual asli dari database; beda dengan harga = harga sementara */
  hargaAsli?: number;
  /** transaksi tambahan: barang/jasa manual di luar database */
  manual?: boolean;
  /** harga dasar barang manual (untuk laba) */
  hargaBeli?: number;
  /** diskon bawaan produk per unit (KSR-23), tidak berlaku bila harga diubah */
  unitDisc: number;
  /** diskon manual kasir untuk seluruh baris (rupiah) */
  manualDisc: number;
  qty: number;
  catatan: string;
  tracked: boolean;
  stok: number;
};

export type CartCustomer = { id: string; nama: string; whatsapp: string | null; poin?: number };
/** Poin pelanggan yang ditukar jadi potongan; nilai = rupiah per poin saat ditukar */
export type CartPoin = { jumlah: number; nilai: number };
export type CartVoucher = { id: string; kode: string; nama: string; tipe: "persen" | "rupiah"; nilai: number };
export type CartOrder = {
  prescription_id: string | null;
  estimasi_ambil: string;
  catatan_lab: string;
  ringkasan: string;
};
export type TrxDiscount = { mode: "persen" | "rupiah"; value: number };
/** Pajak aktif dari Pengaturan › Pajak */
export type Tax = { id: string; nama: string; persen: number; otomatis: boolean };

export type ManualItem = { nama: string; sku: string; harga: number; hargaBeli: number; qty: number };

type PosState = {
  lines: CartLine[];
  customer: CartCustomer | null;
  /** nama pelanggan tanpa disimpan ke database */
  customerName: string;
  trxDiscount: TrxDiscount;
  voucher: CartVoucher | null;
  poin: CartPoin | null;
  order: CartOrder | null;
  catatan: string;
  /** Pajak yang dipilih untuk transaksi ini; null = pajak otomatis dari pengaturan */
  pajakIds: string[] | null;
  /** Pembulatan total aktif untuk transaksi ini (hanya berlaku bila diatur di Pengaturan) */
  bulatkan: boolean;
  /** UUID transaksi dari client: sama untuk setiap kirim ulang agar tidak dobel (AC-06) */
  pendingId: string | null;
  add: (line: Omit<CartLine, "key" | "qty" | "manualDisc" | "catatan">, qty?: number) => void;
  addManual: (item: ManualItem) => void;
  setQty: (key: string, qty: number) => void;
  update: (key: string, patch: Partial<CartLine>) => void;
  remove: (key: string) => void;
  setCustomer: (c: CartCustomer | null) => void;
  setCustomerName: (nama: string) => void;
  setTrxDiscount: (d: TrxDiscount) => void;
  setVoucher: (v: CartVoucher | null) => void;
  setPoin: (p: CartPoin | null) => void;
  setOrder: (o: CartOrder | null) => void;
  setCatatan: (s: string) => void;
  setPajakIds: (ids: string[] | null) => void;
  setBulatkan: (on: boolean) => void;
  ensurePendingId: () => string;
  clear: () => void;
  load: (s: Partial<Pick<PosState, "lines" | "customer" | "customerName" | "trxDiscount" | "voucher" | "poin" | "order" | "catatan">>) => void;
};

const empty = {
  lines: [] as CartLine[],
  customer: null,
  customerName: "",
  trxDiscount: { mode: "rupiah" as const, value: 0 },
  voucher: null,
  poin: null,
  order: null,
  catatan: "",
  pajakIds: null as string[] | null,
  bulatkan: true,
  pendingId: null,
};

export const usePos = create<PosState>()(
  persist(
    (set, get) => ({
      ...empty,
      add: (line, qty = 1) =>
        set((s) => {
          const existing = s.lines.find((l) => !l.manual && l.variant_id === line.variant_id);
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
      addManual: (item) =>
        set((s) => ({
          lines: [
            ...s.lines,
            {
              key: crypto.randomUUID(),
              variant_id: "",
              product_id: "",
              nama: item.nama,
              label: "Transaksi tambahan",
              sku: item.sku,
              harga: item.harga,
              hargaAsli: item.harga,
              hargaBeli: item.hargaBeli,
              manual: true,
              unitDisc: 0,
              manualDisc: 0,
              qty: item.qty,
              catatan: "",
              tracked: false,
              stok: 0,
            },
          ],
          pendingId: null,
        })),
      setQty: (key, qty) =>
        set((s) => ({
          lines: qty <= 0 ? s.lines.filter((l) => l.key !== key) : s.lines.map((l) => (l.key === key ? { ...l, qty } : l)),
          pendingId: null,
        })),
      update: (key, patch) =>
        set((s) => ({ lines: s.lines.map((l) => (l.key === key ? { ...l, ...patch } : l)), pendingId: null })),
      remove: (key) => set((s) => ({ lines: s.lines.filter((l) => l.key !== key), pendingId: null })),
      setCustomer: (customer) =>
        set({ customer, customerName: customer ? "" : get().customerName, poin: customer?.id === get().customer?.id ? get().poin : null, pendingId: null }),
      setCustomerName: (customerName) => set({ customerName, customer: null, poin: null, pendingId: null }),
      setTrxDiscount: (trxDiscount) => set({ trxDiscount, pendingId: null }),
      setVoucher: (voucher) => set({ voucher, pendingId: null }),
      setPoin: (poin) => set({ poin: poin && poin.jumlah > 0 ? poin : null, pendingId: null }),
      setOrder: (order) => set({ order, pendingId: null }),
      setCatatan: (catatan) => set({ catatan }),
      setPajakIds: (pajakIds) => set({ pajakIds, pendingId: null }),
      setBulatkan: (bulatkan) => set({ bulatkan, pendingId: null }),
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
  /** potongan dari tukar poin */
  poinDisc: number;
  /** pajak per jenis, dihitung dari harga setelah semua potongan */
  pajakRows: { id: string; nama: string; persen: number; nominal: number }[];
  /** Selisih pembulatan (bisa minus), sudah termasuk di total */
  pembulatan: number;
  pajak: number;
  total: number;
  items: number;
  /** ada harga barang yang diturunkan dari harga asli (perlu PIN untuk kasir) */
  priceDown: boolean;
};

/** Diskon bawaan per unit yang berlaku: hilang bila harga diubah (sama dengan create_transaction) */
export function lineUnitDisc(l: CartLine) {
  return isPriceChanged(l) ? 0 : l.unitDisc;
}

export function isPriceChanged(l: CartLine) {
  return !l.manual && l.hargaAsli !== undefined && l.harga !== l.hargaAsli;
}

/** Sama persis dengan perhitungan create_transaction di database */
export function computeTotals(lines: CartLine[], trxDiscount: TrxDiscount, voucher: CartVoucher | null, poin: CartPoin | null = null, taxes: Tax[] = [], rounding: Rounding | null = null): Totals {
  let gross = 0;
  let defaultDisc = 0;
  let manualDisc = 0;
  let items = 0;
  let priceDown = false;
  for (const l of lines) {
    gross += l.harga * l.qty;
    defaultDisc += lineUnitDisc(l) * l.qty;
    if (isPriceChanged(l) && l.harga < (l.hargaAsli ?? l.harga)) priceDown = true;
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
  const afterVoucher = subtotal - trxDisc - voucherDisc;
  // Potongan poin tidak boleh melebihi sisa belanja (database menolak bila lebih)
  const poinDisc = poin ? Math.min(poin.jumlah * poin.nilai, afterVoucher) : 0;
  const base = afterVoucher - poinDisc;
  // Pajak = pembulatan (dasar x persen / 100) per jenis pajak, sama dengan create_transaction
  const pajakRows = taxes.map((x) => ({ id: x.id, nama: x.nama, persen: x.persen, nominal: Math.round((base * x.persen) / 100) }));
  const pajak = pajakRows.reduce((s, x) => s + x.nominal, 0);
  const sebelum = base + pajak;
  const pembulatan = roundingDelta(sebelum, rounding);
  return { gross, defaultDisc, manualDisc, itemDisc, subtotal, trxDisc, voucherDisc, poinDisc, pajakRows, pajak, pembulatan, total: sebelum + pembulatan, items, priceDown };
}

export type Rounding = { step: number; mode: "bawah" | "atas" | "terdekat" };

/** Selisih pembulatan, sama dengan create_transaction: floor/ceil/round ke kelipatan step */
export function roundingDelta(total: number, r: Rounding | null) {
  if (!r || r.step <= 0) return 0;
  const f = r.mode === "atas" ? Math.ceil : r.mode === "terdekat" ? Math.round : Math.floor;
  return f(total / r.step) * r.step - total;
}

/** Pajak yang berlaku: pilihan kasir, atau pajak otomatis bila kasir belum mengubah */
export function pickTaxes(taxes: Tax[], ids: string[] | null) {
  return ids === null ? taxes.filter((t) => t.otomatis) : taxes.filter((t) => ids.includes(t.id));
}

/** Diskon manual kasir dibanding batas (BR-15) */
export function needsAdminPin(t: Totals, batasPersen: number) {
  if (t.priceDown) return true;
  const manual = t.manualDisc + t.trxDisc;
  if (manual <= 0) return false;
  return manual * 100 > batasPersen * Math.max(t.gross - t.defaultDisc, 0);
}

export function unitDiscount(harga: number, tipe: "persen" | "rupiah" | null, nilai: number) {
  if (tipe === "persen") return Math.round((harga * Math.min(nilai, 100)) / 100);
  if (tipe === "rupiah") return Math.min(Math.round(nilai), harga);
  return 0;
}
