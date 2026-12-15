import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Glasses } from "lucide-react";
import { getProfile, homeFor } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Masuk" };

const ALAMAT = "Jl. Soekarno Hatta No. 59A, Malang";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ nonaktif?: string }> }) {
  const sp = await searchParams;
  const profile = await getProfile();
  if (profile?.aktif) redirect(homeFor(profile.role));

  const supabase = await supabaseServer();
  const { data: needSetup } = await supabase.rpc("setup_needed");
  const nonaktif = Boolean(sp.nonaktif || (profile && !profile.aktif));

  return (
    <div className="grid min-h-dvh bg-canvas text-heading lg:grid-cols-2">
      {/* Panel identitas toko, hanya di layar lebar */}
      <aside className="hidden flex-col justify-between border-r border-hairline bg-white p-12 lg:flex">
        <div className="flex items-center gap-3">
          <BrandMark className="size-10" />
          <div>
            <span className="block text-base font-semibold leading-6">Sweet Stockroom</span>
            <span className="block text-xs leading-4 text-subtle">Optik &amp; Eyewear · Malang</span>
          </div>
        </div>

        <div className="mx-auto my-auto flex max-w-md flex-col items-center gap-6 py-10 text-center">
          <EyewearArt />
          <div className="space-y-2">
            <h2 className="text-[22px] font-semibold leading-7 tracking-[-0.2px]">Kasir &amp; Stok Optik Terpadu</h2>
            <p className="text-pretty text-sm leading-5 text-subtle">
              Kelola penjualan frame, lensa resep lab, dan pantau stok cabang Malang dalam satu sistem yang rapi.
            </p>
          </div>
        </div>

        <p className="text-xs leading-4 text-subtle">{ALAMAT}</p>
      </aside>

      {/* Kartu login */}
      <main className="flex flex-col items-center justify-center gap-6 p-6 sm:p-10">
        <div className="w-full max-w-md rounded-[var(--radius-st-md)] border border-hairline bg-white p-6 shadow-sm sm:p-8">
          <div className="mb-6 flex items-center gap-3">
            <BrandMark className="size-11 shrink-0" />
            <div>
              <span className="block text-xs font-medium leading-4 tracking-[0.1px] text-rose">Sweet Stockroom POS</span>
              <h1 className="text-[22px] font-semibold leading-7 tracking-[-0.2px]">Masuk ke Sweet Stockroom</h1>
            </div>
          </div>

          {nonaktif ? (
            <p
              role="alert"
              className="mb-5 rounded-[var(--radius-st)] bg-caution-bg px-3.5 py-2.5 text-sm leading-5 text-caution"
            >
              Akun Anda belum aktif. Minta Owner mengaktifkannya di Pengaturan, Data Staff.
            </p>
          ) : null}

          <LoginForm />

          {needSetup ? (
            <p className="mt-6 border-t border-hairline pt-5 text-sm leading-5 text-subtle">
              Belum ada akun sama sekali.{" "}
              <a
                href="/setup"
                className="font-semibold text-heading underline underline-offset-2 hover:text-rose"
              >
                Buat akun Owner pertama
              </a>
            </p>
          ) : null}
        </div>

        <p className="text-xs leading-4 text-subtle lg:hidden">{ALAMAT}</p>
      </main>
    </div>
  );
}

function BrandMark({ className }: { className?: string }) {
  return (
    <span
      className={`inline-flex items-center justify-center rounded-[var(--radius-st)] bg-brand text-white ${className ?? ""}`}
    >
      <Glasses className="size-6" aria-hidden="true" />
    </span>
  );
}

/** Gambar garis sepasang kacamata: motif identitas toko (DESIGN.md), pengganti foto produk. */
function EyewearArt() {
  return (
    <div className="flex aspect-[4/5] w-full max-w-sm items-center justify-center rounded-[var(--radius-st-lg)] border border-hairline bg-canvas">
      <svg viewBox="0 0 240 120" className="w-4/5 text-heading" fill="none" aria-hidden="true">
        <g stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <rect x="22" y="38" width="78" height="56" rx="24" />
          <rect x="140" y="38" width="78" height="56" rx="24" />
          <path d="M100 56c6-8 34-8 40 0" />
          <path d="M22 50 6 30" />
          <path d="M218 50l16-20" />
        </g>
      </svg>
    </div>
  );
}
