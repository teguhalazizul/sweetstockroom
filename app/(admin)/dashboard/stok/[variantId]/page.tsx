import type { Metadata } from "next";
import { StockHistory } from "./stock-history";

export const metadata: Metadata = { title: "Riwayat stok" };

export default async function RiwayatStokPage({ params }: { params: Promise<{ variantId: string }> }) {
  const { variantId } = await params;
  return <StockHistory variantId={variantId} />;
}
