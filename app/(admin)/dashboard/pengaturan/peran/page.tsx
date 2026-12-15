import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { PeranManager } from "./peran-manager";

export const metadata: Metadata = { title: "Peran & Hak Akses" };

export default async function PeranPage() {
  await requireRole(["owner", "admin"]);
  return <PeranManager />;
}
