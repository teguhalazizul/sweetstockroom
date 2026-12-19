import type { Metadata } from "next";
import { ImportClient } from "./import-client";

export const metadata: Metadata = { title: "Import Data Barang Atau Jasa" };

export default function ImportPage() {
  return <ImportClient />;
}
