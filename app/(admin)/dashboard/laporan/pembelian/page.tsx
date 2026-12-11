import type { Metadata } from "next";
import { Pembelian } from "./pembelian";

export const metadata: Metadata = { title: "Data Pembelian" };

export default function PembelianPage() {
  return <Pembelian />;
}
