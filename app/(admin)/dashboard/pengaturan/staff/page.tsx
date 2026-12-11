import type { Metadata } from "next";
import { requireRole } from "@/lib/auth";
import { UserManager } from "./user-manager";

export const metadata: Metadata = { title: "Data Staff" };

export default async function DataStaffPage() {
  const me = await requireRole(["owner", "admin"]);
  return <UserManager me={{ id: me.id, role: me.role }} hasServiceKey={!!process.env.SUPABASE_SERVICE_ROLE_KEY} />;
}
