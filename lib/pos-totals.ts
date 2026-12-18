"use client";

import { usePos, computeTotals, pickTaxes } from "./pos-store";
import { usePosData } from "./pos-data";

/** Total keranjang termasuk pajak yang dipilih; dipakai keranjang, bar HP, dan jendela bayar */
export function useCartTotals() {
  const { lines, trxDiscount, voucher, poin, pajakIds } = usePos();
  const taxes = usePosData((s) => s.taxes);
  const chosen = pickTaxes(taxes, pajakIds);
  return { totals: computeTotals(lines, trxDiscount, voucher, poin, chosen), taxes, chosen };
}
