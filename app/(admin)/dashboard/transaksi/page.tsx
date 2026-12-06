import type { Metadata } from "next";
import { TransactionList } from "./transaction-list";

export const metadata: Metadata = { title: "Transaksi" };

export default function TransaksiPage() {
  return <TransactionList />;
}
