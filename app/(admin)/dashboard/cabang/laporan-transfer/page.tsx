import type { Metadata } from "next";
import { LaporanTransfer } from "./laporan-transfer";

export const metadata: Metadata = { title: "Laporan Transfer" };

export default function LaporanTransferPage() {
  return <LaporanTransfer />;
}
