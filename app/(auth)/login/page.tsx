import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getProfile, homeFor } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";
import { Logo } from "@/components/logo";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Masuk" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ nonaktif?: string }> }) {
  const sp = await searchParams;
  const profile = await getProfile();
  if (profile?.aktif) redirect(homeFor(profile.role));

  const supabase = await supabaseServer();
  const { data: needSetup } = await supabase.rpc("setup_needed");

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex justify-center">
          <Logo height={40} />
        </div>
        <div className="rounded-[var(--radius-ui)] border border-line bg-panel p-6">
          <h1 className="mb-1 text-lg font-semibold">Masuk ke Sweet Stockroom</h1>
          <p className="mb-5 text-sm text-muted">Gunakan akun yang dibuat Owner atau Admin toko.</p>
          {sp.nonaktif || (profile && !profile.aktif) ? (
            <p role="alert" className="mb-4 rounded-[var(--radius-ui)] bg-warn-bg px-3 py-2 text-sm text-warn">
              Akun Anda belum aktif. Minta Owner atau Admin mengaktifkannya di menu User.
            </p>
          ) : null}
          <LoginForm />
          {needSetup ? (
            <p className="mt-5 border-t border-line pt-4 text-sm text-muted">
              Belum ada akun sama sekali.{" "}
              <a href="/setup" className="font-medium text-ink underline underline-offset-2">
                Buat akun Owner pertama
              </a>
            </p>
          ) : null}
        </div>
        <p className="mt-6 text-center text-xs text-muted">Jl. Soekarno Hatta No. 59A, Malang</p>
      </div>
    </main>
  );
}
