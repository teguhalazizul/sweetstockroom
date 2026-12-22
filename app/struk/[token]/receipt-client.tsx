"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Printer, MessageCircle, FileText } from "lucide-react";
import { areaCetak, fontPx, strukPrinter, usePrinterConfig } from "@/lib/printers";

/**
 * Lembar cetak struk. Lebar kertas, ukuran huruf, dan jumlah salinan mengikuti printer struk
 * yang dipilih di PC ini (Pengaturan > Printer). Tanpa printer, memakai lebar dari Pengaturan Struk.
 */
export function PrintSheet({ fallbackLebar, printerId, children }: { fallbackLebar: number; printerId?: string | null; children: ReactNode }) {
  const cfg = usePrinterConfig();
  const p = strukPrinter(cfg, printerId);
  const lebar = p?.lebar ?? fallbackLebar;
  const area = areaCetak(lebar);
  const salinan = Math.min(Math.max(Math.round(p?.salinan ?? 1), 1), 5);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (!mounted) return;
    // beri waktu logo dimuat sebelum dialog cetak
    const id = setTimeout(() => window.print(), 400);
    return () => clearTimeout(id);
  }, [mounted]);

  return (
    <>
      <style>{`@page { size: ${lebar}mm auto; margin: 0; }
@media print { body { background: #fff; } }
.receipt-copy article { width: 100% !important; font-size: ${fontPx(p?.font ?? "normal")}px !important; }
.receipt-copy + .receipt-copy { break-before: page; }`}</style>
      {Array.from({ length: salinan }, (_, i) => (
        <div key={i} className="receipt-copy mx-auto" style={{ width: `${area}mm`, padding: "3mm 0 6mm" }}>
          {children}
        </div>
      ))}
    </>
  );
}

export function ReceiptActions({ storeWa, noNota, invoiceHref }: { storeWa: string | null; noNota: string; invoiceHref?: string }) {
  return (
    <div className="no-print mx-auto mt-4 flex max-w-sm flex-col gap-2 sm:flex-row">
      <button
        type="button"
        onClick={() => window.print()}
        className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[var(--radius-ui)] bg-btn px-4 text-sm font-semibold text-ink hover:bg-btn-hover"
      >
        <Printer className="size-4" aria-hidden="true" />
        Simpan sebagai PDF / Cetak
      </button>
      {invoiceHref ? (
        <a
          href={invoiceHref}
          className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[var(--radius-ui)] border border-line-strong bg-panel px-4 text-sm font-medium hover:bg-cream"
        >
          <FileText className="size-4" aria-hidden="true" />
          Lihat invoice
        </a>
      ) : null}
      {storeWa ? (
        <a
          href={`https://wa.me/${storeWa}?text=${encodeURIComponent(`Halo Sweet Stockroom, saya ingin bertanya tentang nota ${noNota}.`)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[var(--radius-ui)] border border-line-strong bg-panel px-4 text-sm font-medium hover:bg-cream"
        >
          <MessageCircle className="size-4" aria-hidden="true" />
          Hubungi toko via WhatsApp
        </a>
      ) : null}
    </div>
  );
}
