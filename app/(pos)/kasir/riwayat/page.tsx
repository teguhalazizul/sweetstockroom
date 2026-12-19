import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getAccess, requireRole } from "@/lib/auth";
import { canAksi } from "@/lib/nav";
import { RiwayatKasir } from "./riwayat-client";

export const metadata: Metadata = { title: "Riwayat Transaksi" };

export default async function RiwayatPage() {
  const p = await requireRole(["owner", "admin", "kasir"]);
  const a = await getAccess(p);
  if (!canAksi(a, "kasir.riwayat")) redirect("/kasir");
  return <RiwayatKasir canCancel={p.role !== "kasir" && canAksi(a, "transaksi.batal")} />;
}
