import type { Metadata } from "next";
import { RequestList } from "./request-list";

export const metadata: Metadata = { title: "Request Pembelian" };

export default async function RequestPembelianPage({ searchParams }: { searchParams: Promise<{ buka?: string }> }) {
  const sp = await searchParams;
  return <RequestList openId={sp.buka ?? null} />;
}
