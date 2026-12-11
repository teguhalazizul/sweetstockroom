import type { Metadata } from "next";
import { PurchaseList } from "./purchase-list";

export const metadata: Metadata = { title: "Pembelian" };

export default async function PembelianPage({ searchParams }: { searchParams: Promise<{ filter?: string; baru?: string }> }) {
  const sp = await searchParams;
  return <PurchaseList initialFilter={sp.filter ?? ""} openId={sp.baru ?? null} />;
}
