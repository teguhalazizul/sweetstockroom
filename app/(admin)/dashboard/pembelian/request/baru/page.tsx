import type { Metadata } from "next";
import { RequestForm } from "../request-form";

export const metadata: Metadata = { title: "Request Pembelian" };

/** Buat request baru, atau ubah request yang masih diajukan lewat ?id= */
export default async function BuatRequestPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const sp = await searchParams;
  return <RequestForm key={sp.id ?? "baru"} editId={sp.id ?? null} />;
}
