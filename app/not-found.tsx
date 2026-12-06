import Link from "next/link";
import { GlassesMark } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 px-4 text-center">
      <GlassesMark />
      <h1 className="text-lg font-semibold">Halaman tidak ditemukan</h1>
      <p className="max-w-sm text-sm text-muted">Link struk mungkin salah ketik, atau halaman ini memang tidak ada.</p>
      <Link href="/" className="inline-flex min-h-11 items-center rounded-[var(--radius-ui)] bg-ink px-4 text-sm font-medium text-white hover:bg-ink-soft">
        Ke halaman utama
      </Link>
    </main>
  );
}
