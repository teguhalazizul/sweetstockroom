import type { Metadata } from "next";
import { SupplierList } from "./supplier-list";

export const metadata: Metadata = { title: "Supplier" };

export default function SupplierPage() {
  return <SupplierList />;
}
