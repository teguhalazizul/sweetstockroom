import type { Metadata } from "next";
import { TransferForm } from "./transfer-form";

export const metadata: Metadata = { title: "Transfer Barang" };

export default async function TransferPage({ searchParams }: { searchParams: Promise<{ dari?: string; ke?: string; semua?: string }> }) {
  const sp = await searchParams;
  return <TransferForm initial={{ dari: sp.dari, ke: sp.ke, semua: sp.semua === "1" }} />;
}
