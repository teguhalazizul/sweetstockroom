import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Reports } from "./reports";

export const metadata: Metadata = { title: "Laporan" };

export default async function LaporanPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const sp = await searchParams;
  // Laba kotor dan laba rugi digabung di halaman sendiri; tautan lama ?tab=laba / ?tab=labarugi tetap berfungsi
  if (sp.tab === "laba" || sp.tab === "labarugi") redirect("/dashboard/laporan/laba-rugi");
  return <Reports initialTab={sp.tab ?? "penjualan"} />;
}
