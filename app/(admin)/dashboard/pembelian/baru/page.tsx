import type { Metadata } from "next";
import { PurchaseForm } from "../purchase-form";

export const metadata: Metadata = { title: "Tambah Pembelian" };

export default function TambahPembelianPage() {
  return <PurchaseForm />;
}
