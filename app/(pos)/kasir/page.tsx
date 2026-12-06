import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { PosScreen } from "@/components/pos/pos-screen";

export const metadata: Metadata = { title: "Kasir" };

export default async function KasirPage() {
  const profile = await requireRole(["owner", "admin", "kasir"]);
  return <PosScreen role={profile.role} />;
}
