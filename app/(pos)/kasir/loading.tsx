import { Spinner } from "@/components/ui";

/** Tampil seketika saat pindah antara Kasir dan Riwayat */
export default function KasirLoading() {
  return (
    <div className="flex flex-1 flex-col gap-3 p-3 sm:p-4" aria-busy="true">
      <p role="status" className="flex items-center gap-2 text-sm text-muted">
        <Spinner className="text-rose" />
        Memuat halaman...
      </p>
      <div className="grid flex-1 gap-3 lg:grid-cols-[1fr_380px]">
        <div className="grid content-start gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-[var(--radius-ui)] bg-line/50" />
          ))}
        </div>
        <div className="hidden h-80 animate-pulse rounded-[var(--radius-ui)] bg-line/50 lg:block" />
      </div>
    </div>
  );
}
