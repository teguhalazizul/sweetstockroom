"use client";

import { rp } from "@/lib/format";
import { KONEKSI, areaCetak, strukPrinter, usePrinterConfig } from "@/lib/printers";
import { PrintSheet } from "../[token]/receipt-client";

export function TestReceipt({ printerId }: { printerId: string | null }) {
  const cfg = usePrinterConfig();
  const p = strukPrinter(cfg, printerId);
  const lebar = p?.lebar ?? 80;
  const now = new Date().toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });

  return (
    <PrintSheet fallbackLebar={80} printerId={printerId}>
      <article aria-label="Struk tes printer" className="mx-auto bg-white text-[12px] leading-snug text-black">
        <header className="text-center">
          <p className="text-sm font-semibold lowercase tracking-wide">sweet stockroom</p>
          <p className="font-bold">TES PRINTER</p>
        </header>
        <hr className="my-2 border-dashed border-black" />
        <dl className="grid grid-cols-[auto_1fr] gap-x-2">
          <dt>Printer</dt>
          <dd className="text-right">{p?.nama ?? "Belum dipilih"}</dd>
          <dt>Model</dt>
          <dd className="text-right">{p?.model ?? "-"}</dd>
          <dt>Koneksi</dt>
          <dd className="text-right">{p ? KONEKSI[p.koneksi] : "-"}</dd>
          <dt>Kertas</dt>
          <dd className="text-right">
            {lebar} mm (area {areaCetak(lebar)} mm)
          </dd>
          <dt>Waktu</dt>
          <dd className="text-right">{now}</dd>
        </dl>
        <hr className="my-2 border-dashed border-black" />
        <p className="flex justify-between">
          <span>Contoh barang 1 x {rp(150000)}</span>
          <span className="num">{rp(150000)}</span>
        </p>
        <p className="flex justify-between text-[14px] font-bold">
          <span>TOTAL</span>
          <span className="num">{rp(150000)}</span>
        </p>
        <hr className="my-2 border-dashed border-black" />
        <p className="text-center">Garis di bawah harus utuh dari kiri ke kanan:</p>
        <div className="my-1 h-[2px] w-full bg-black" />
        <p className="text-center">Jika terpotong, kecilkan lebar kertas atau atur ukuran kertas di driver printer.</p>
      </article>
    </PrintSheet>
  );
}
