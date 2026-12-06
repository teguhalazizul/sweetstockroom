"use client";

import { useEffect } from "react";
import { Printer, MessageCircle } from "lucide-react";

export function AutoPrint() {
  useEffect(() => {
    const id = setTimeout(() => window.print(), 300);
    return () => clearTimeout(id);
  }, []);
  return null;
}

export function ReceiptActions({ storeWa, noNota }: { storeWa: string | null; noNota: string }) {
  return (
    <div className="no-print mx-auto mt-4 flex max-w-sm flex-col gap-2 sm:flex-row">
      <button
        type="button"
        onClick={() => window.print()}
        className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[var(--radius-ui)] bg-ink px-4 text-sm font-medium text-white hover:bg-ink-soft"
      >
        <Printer className="size-4" aria-hidden="true" />
        Simpan sebagai PDF / Cetak
      </button>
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
