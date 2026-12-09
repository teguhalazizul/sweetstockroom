import { Suspense } from "react";
import { requireRole } from "@/lib/auth";
import { Toaster } from "@/components/ui";
import { Sidebar } from "./sidebar";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireRole(["owner", "admin"]);
  return (
    <div className="min-h-dvh bg-canvas text-heading lg:flex">
      {/* Sidebar membaca ?tab= untuk menandai submenu aktif (useSearchParams butuh Suspense) */}
      <Suspense fallback={<div className="hidden w-64 shrink-0 border-r border-hairline bg-white lg:block" />}>
        <Sidebar nama={profile.nama} role={profile.role} />
      </Suspense>
      <div className="min-w-0 flex-1">{children}</div>
      <Toaster />
    </div>
  );
}
