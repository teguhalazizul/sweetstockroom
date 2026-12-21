import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReceiveForm } from "../receive-form";

export const metadata: Metadata = { title: "Terima Barang" };

export default async function TerimaBarangPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const sp = await searchParams;
  if (!sp.id) notFound();
  return <ReceiveForm key={sp.id} id={sp.id} />;
}
