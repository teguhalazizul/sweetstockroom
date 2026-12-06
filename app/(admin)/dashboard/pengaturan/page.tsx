import type { Metadata } from "next";
import { Settings } from "./settings";

export const metadata: Metadata = { title: "Pengaturan" };

export default async function PengaturanPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const sp = await searchParams;
  return <Settings initialTab={sp.tab ?? "toko"} />;
}
