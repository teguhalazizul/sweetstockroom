import type { Metadata } from "next";
import { OpnameList } from "./opname-list";

export const metadata: Metadata = { title: "Stok Opname" };

export default async function StokOpnamePage({ searchParams }: { searchParams: Promise<{ baru?: string }> }) {
  const sp = await searchParams;
  return <OpnameList openId={sp.baru ?? null} />;
}
