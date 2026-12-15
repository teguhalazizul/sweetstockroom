import type { Metadata } from "next";
import { LabelPrint } from "./label-print";

export const metadata: Metadata = { title: "Cetak Label Barang" };

export default async function LabelPage({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const sp = await searchParams;
  const ids = (sp.p ?? "").split(",").filter(Boolean);
  return <LabelPrint productIds={ids} />;
}
