import type { Metadata } from "next";
import { OpnameForm } from "../opname-form";

export const metadata: Metadata = { title: "Tambah Stok Opname" };

export default function TambahStokOpnamePage() {
  return <OpnameForm />;
}
