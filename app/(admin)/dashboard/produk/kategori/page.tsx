import type { Metadata } from "next";
import { MasterLists } from "./master-lists";

export const metadata: Metadata = { title: "Kategori & brand" };

export default function KategoriPage() {
  return <MasterLists />;
}
