import type { Metadata } from "next";
import { ProductForm } from "../product-form";

export const metadata: Metadata = { title: "Tambah Produk" };

export default function BaruPage() {
  return <ProductForm id={null} />;
}
