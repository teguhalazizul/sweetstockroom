import type { Metadata } from "next";
import { PoinReport } from "../poin-report";

export const metadata: Metadata = { title: "Penjualan Barang Berpoin" };

export default function PenjualanPoinPage() {
  return <PoinReport jenis="penjualan" />;
}
