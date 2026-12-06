import { requireRole } from "@/lib/auth";
import { Toaster } from "@/components/ui";
import { KasirHeader } from "./kasir-header";

export default async function KasirLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireRole(["owner", "admin", "kasir"]);
  return (
    <div className="flex min-h-dvh flex-col text-base">
      <KasirHeader nama={profile.nama} role={profile.role} />
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      <Toaster lift />
    </div>
  );
}
