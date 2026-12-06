import type { Metadata } from "next";
import { ProductForm } from "../product-form";

export const metadata: Metadata = { title: "Ubah produk" };

export default async function UbahProdukPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ProductForm id={id} />;
}
