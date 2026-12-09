import type { Metadata } from "next";
import { ProductList } from "./product-list";

export const metadata: Metadata = { title: "Barang atau Jasa" };

export default async function ProdukPage({ searchParams }: { searchParams: Promise<{ filter?: string }> }) {
  const sp = await searchParams;
  return <ProductList initialFilter={sp.filter ?? ""} />;
}
