import type { Metadata } from "next";
import { Beranda } from "./beranda";

export const metadata: Metadata = { title: "Beranda" };

export default function DashboardPage() {
  return <Beranda />;
}
