import type { Metadata } from "next";
import { CustomerDetail } from "./customer-detail";

export const metadata: Metadata = { title: "Detail Pelanggan" };

export default async function PelangganDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CustomerDetail id={id} />;
}
