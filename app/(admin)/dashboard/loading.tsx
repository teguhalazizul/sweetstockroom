import { Spinner } from "@/components/ui";

/** Tampil seketika saat pindah menu dashboard, sampai halaman tujuan siap */
export default function DashboardLoading() {
  return (
    <main className="w-full min-w-0 px-3 py-5 sm:px-6 sm:py-6 lg:px-8" aria-busy="true">
      <div className="-mx-3 -mt-5 mb-5 border-b border-line bg-panel px-3 py-4 sm:-mx-6 sm:-mt-6 sm:mb-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="h-3 w-24 animate-pulse rounded bg-[#f3f4f6]" />
        <div className="mt-2 h-6 w-48 animate-pulse rounded bg-[#f3f4f6]" />
      </div>
      <p role="status" className="mb-4 flex items-center gap-2 text-sm text-muted">
        <Spinner className="text-rose" />
        Memuat halaman...
      </p>
      <div className="flex flex-col gap-2">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="h-11 animate-pulse rounded-[8px] bg-[#f3f4f6]" style={{ opacity: 1 - i * 0.12 }} />
        ))}
      </div>
    </main>
  );
}
