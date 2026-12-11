import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Reports } from "./reports";

export const metadata: Metadata = { title: "Laporan" };

export default async function LaporanPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const sp = await searchParams;
  // Laba Kotor sudah dipisah ke halaman sendiri; tautan lama ?tab=laba tetap berfungsi
  if (sp.tab === "laba") redirect("/dashboard/laporan/laba-kotor");
  return <Reports initialTab={sp.tab ?? "penjualan"} />;
}
