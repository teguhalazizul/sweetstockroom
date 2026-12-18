"use client";

import { usePos, computeTotals, pickTaxes } from "./pos-store";
import { usePosData } from "./pos-data";

/** Total keranjang termasuk pajak yang dipilih; dipakai keranjang, bar HP, dan jendela bayar */
export function useCartTotals() {
  const { lines, trxDiscount, voucher, poin, pajakIds, bulatkan } = usePos();
  const taxes = usePosData((s) => s.taxes);
  const settings = usePosData((s) => s.settings);
  const chosen = pickTaxes(taxes, pajakIds);
  // Pembulatan dari Pengaturan; kasir bisa mematikannya per transaksi
  const step = Number(settings?.pembulatan ?? 0);
  const rounding = step > 0 ? { step, mode: settings?.pembulatan_mode ?? "bawah" } : null;
  return { totals: computeTotals(lines, trxDiscount, voucher, poin, chosen, bulatkan ? rounding : null), taxes, chosen, rounding };
}
