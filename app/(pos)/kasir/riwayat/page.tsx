import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { RiwayatKasir } from "./riwayat-client";

export const metadata: Metadata = { title: "Riwayat hari ini" };

export default async function RiwayatPage() {
  const p = await requireRole(["owner", "admin", "kasir"]);
  return <RiwayatKasir canCancel={p.role !== "kasir"} />;
}
