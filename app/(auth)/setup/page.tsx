import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { supabaseServer } from "@/lib/supabase/server";
import { Logo } from "@/components/logo";
import { SetupForm } from "./setup-form";

export const metadata: Metadata = { title: "Akun Owner pertama" };

export default async function SetupPage() {
  const supabase = await supabaseServer();
  const { data: needSetup } = await supabase.rpc("setup_needed");
  if (!needSetup) redirect("/login");

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Logo height={40} />
        </div>
        <div className="rounded-[var(--radius-ui)] border border-line bg-panel p-6">
          <h1 className="mb-1 text-lg font-semibold">Buat akun Owner pertama</h1>
          <p className="mb-5 text-sm text-muted">
            Halaman ini hanya muncul sekali. Akun pertama otomatis menjadi Owner. Akun staf berikutnya dibuat dari menu User.
          </p>
          <SetupForm />
        </div>
      </div>
    </main>
  );
}
