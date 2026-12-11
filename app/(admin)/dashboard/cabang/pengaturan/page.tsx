import type { Metadata } from "next";
import { PengaturanCabang } from "./pengaturan-cabang";

export const metadata: Metadata = { title: "Pengaturan Cabang" };

export default function PengaturanCabangPage() {
  return <PengaturanCabang />;
}
