import type { Metadata } from "next";
import { StockList } from "./stock-list";

export const metadata: Metadata = { title: "Manajemen Stok" };

export default async function StokPage({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const sp = await searchParams;
  return <StockList initialLow={sp.filter === "menipis"} />;
}
