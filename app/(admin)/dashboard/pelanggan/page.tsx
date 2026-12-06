import type { Metadata } from "next";
import { CustomerList } from "./customer-list";

export const metadata: Metadata = { title: "Pelanggan" };

export default function PelangganPage() {
  return <CustomerList />;
}
