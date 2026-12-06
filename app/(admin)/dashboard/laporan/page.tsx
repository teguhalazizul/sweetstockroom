import type { Metadata } from "next";
import { Reports } from "./reports";

export const metadata: Metadata = { title: "Laporan" };

export default async function LaporanPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const sp = await searchParams;
  return <Reports initialTab={sp.tab ?? "penjualan"} />;
}
