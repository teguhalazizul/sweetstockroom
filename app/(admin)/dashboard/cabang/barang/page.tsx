import type { Metadata } from "next";
import { BarangCabang } from "./barang-cabang";

export const metadata: Metadata = { title: "Barang per Cabang" };

export default async function BarangCabangPage({ searchParams }: { searchParams: Promise<{ cabang?: string }> }) {
  const sp = await searchParams;
  return <BarangCabang initialCabang={sp.cabang ?? ""} />;
}
