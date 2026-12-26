"use client";

import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { fmtDate, fmtDateTime, num } from "@/lib/format";

export type CetakRequest = {
  id: string;
  no_request: string;
  tanggal: string;
  catatan: string | null;
  suppliers: { nama: string } | null;
  pembuat: { nama: string } | null;
  purchase_request_items: { id: string; nama_produk: string; label_varian: string | null; sku: string | null; qty_request: number; tambahan: boolean }[];
};

const thCetak = "border-b-2 border-black py-1.5 pr-3 text-left font-bold";
const tdCetak = "border-b border-neutral-400 py-2 pr-3 align-top";

/**
 * Lembar A4 untuk mengambil barang di gudang: kode, barang, jumlah, dan kotak centang.
 * Harga beli sengaja tidak dicetak. Tampil hanya saat dicetak; isi halaman lain disembunyikan.
 */
export function RequestPrint({ requests, onDone }: { requests: CetakRequest[] | null; onDone: () => void }) {
  const logo = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (!requests) return;
    let batal = false;
    // tunggu logo termuat supaya tidak kosong di kertas
    void Promise.resolve(logo.current?.decode())
      .catch(() => {})
      .then(() => {
        if (!batal) window.print();
      });
    // Dilepas saat halaman disentuh lagi, bukan saat afterprint: di HP event itu bisa datang sebelum lembarnya selesai dibaca printer
    window.addEventListener("pointerdown", onDone, { once: true });
    return () => {
      batal = true;
      window.removeEventListener("pointerdown", onDone);
    };
  }, [requests, onDone]);

  if (!requests) return null;
  return createPortal(
    <div className="lembar-request hidden bg-white text-[11pt] text-black print:block">
      <style>{`@media print { @page { size: A4; margin: 12mm; } html, body { background: #fff !important; } body > *:not(.lembar-request) { display: none !important; } }`}</style>
      <header className="mb-5 flex items-end justify-between gap-4">
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img ref={logo} src="/logo.svg" alt="Sweet Stockroom" className="mb-3 h-6 w-auto" />
          <h1 className="text-[16pt] font-bold leading-tight">Daftar Request Barang</h1>
        </div>
        <p className="text-right text-[9pt]">Dicetak {fmtDateTime(new Date())}</p>
      </header>

      {requests.map((r) => {
        const items = r.purchase_request_items
          .filter((i) => !i.tambahan)
          .sort((a, b) => a.nama_produk.localeCompare(b.nama_produk, "id") || (a.label_varian ?? "").localeCompare(b.label_varian ?? "", "id", { numeric: true }));
        return (
          <section key={r.id} className="mb-8">
            <div className="mb-2 [break-after:avoid]">
              <h2 className="num text-[13pt] font-bold">{r.no_request}</h2>
              <p className="text-[10pt]">
                {fmtDate(r.tanggal)} · Supplier: {r.suppliers?.nama ?? "Belum ditentukan"} · Dibuat oleh: {r.pembuat?.nama ?? "-"}
              </p>
              {r.catatan ? <p className="text-[10pt]">Catatan: {r.catatan}</p> : null}
            </div>
            <table className="w-full border-collapse text-[10pt]">
              <thead>
                <tr>
                  <th className={`${thCetak} w-[8mm]`}>No.</th>
                  <th className={`${thCetak} w-[42mm]`}>Kode</th>
                  <th className={thCetak}>Barang</th>
                  <th className={`${thCetak} w-[20mm] !text-right`}>Jumlah</th>
                  <th className={`${thCetak} w-[20mm] !pr-0 !text-center`}>Diambil</th>
                </tr>
              </thead>
              <tbody>
                {items.map((i, n) => (
                  <tr key={i.id} className="[break-inside:avoid]">
                    <td className={`${tdCetak} num`}>{n + 1}</td>
                    <td className={`${tdCetak} num [overflow-wrap:anywhere]`}>{i.sku ?? "-"}</td>
                    <td className={tdCetak}>
                      <span className="font-semibold">{i.nama_produk}</span>
                      {i.label_varian ? <span className="block">{i.label_varian}</span> : null}
                    </td>
                    <td className={`${tdCetak} num text-right text-[12pt] font-bold`}>{num(i.qty_request)}</td>
                    <td className={`${tdCetak} !pr-0`}>
                      <span className="mx-auto block size-[5mm] border-[1.5px] border-black" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-right text-[10pt] font-bold">
              {num(items.length)} jenis barang, total {num(items.reduce((s, i) => s + i.qty_request, 0))} pcs
            </p>
          </section>
        );
      })}

      <div className="mt-10 grid grid-cols-2 gap-10 text-[10pt] [break-inside:avoid]">
        {["Diambil Oleh", "Diperiksa Oleh"].map((t) => (
          <div key={t}>
            <p>{t}</p>
            <div className="mt-14 border-t border-black pt-1">Nama dan tanggal</div>
          </div>
        ))}
      </div>
    </div>,
    document.body,
  );
}
