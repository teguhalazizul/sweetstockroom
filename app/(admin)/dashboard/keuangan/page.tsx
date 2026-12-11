import type { Metadata } from "next";
import { CashList } from "./cash-list";

export const metadata: Metadata = { title: "Keuangan" };

export default function KeuanganPage() {
  return <CashList />;
}
