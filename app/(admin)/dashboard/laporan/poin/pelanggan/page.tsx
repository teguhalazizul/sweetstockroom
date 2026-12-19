import type { Metadata } from "next";
import { PoinReport } from "../poin-report";

export const metadata: Metadata = { title: "Poin Per Pelanggan" };

export default function PoinPelangganPage() {
  return <PoinReport jenis="pelanggan" />;
}
