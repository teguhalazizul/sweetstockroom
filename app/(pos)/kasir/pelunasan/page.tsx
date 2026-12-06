import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { PelunasanClient } from "@/components/trx/pelunasan";

export const metadata: Metadata = { title: "Pelunasan" };

export default async function PelunasanPage({ searchParams }: { searchParams: Promise<{ nota?: string }> }) {
  await requireRole(["owner", "admin", "kasir"]);
  const sp = await searchParams;
  return <PelunasanClient initialQuery={sp.nota ?? ""} />;
}
