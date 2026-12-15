import type { Metadata } from "next";
import { TestReceipt } from "./test-receipt";

export const metadata: Metadata = { title: "Tes printer", robots: { index: false } };

/** Struk contoh untuk mengecek lebar kertas dan hasil cetak printer (Pengaturan > Printer) */
export default async function TesPrinterPage({ searchParams }: { searchParams: Promise<{ p?: string }> }) {
  const sp = await searchParams;
  return (
    <main className="bg-white">
      <TestReceipt printerId={sp.p ?? null} />
    </main>
  );
}
