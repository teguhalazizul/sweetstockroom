import type { Metadata } from "next";
import { RingkasanCabang } from "./ringkasan";

export const metadata: Metadata = { title: "Ringkasan Cabang" };

export default function CabangPage() {
  return <RingkasanCabang />;
}
