"use client";

import { useEffect, useState } from "react";
import { Download, FileUp } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { fileStamp, num, rp, variantLabel } from "@/lib/format";
import { readWorkbook } from "@/lib/kasirpintar";
import { parseStok, type StokImport } from "@/lib/stok-import";
import { buatTemplateStok, unduhXlsx, type BarisTemplate } from "@/lib/stok-template";
import { Button, Dialog, cx, toast } from "@/components/ui";
import { stBtnOutline, stDataTd, stDataTh } from "@/components/dash/st";
import type { StockRow } from "./stock-list";

const PARALEL = 5;
type Sisa = { nama: string; alasan: string };

const namaLengkap = (r: StockRow) => [r.products.nama, variantLabel(r)].filter(Boolean).join(" - ");

/** Impor stok dari Excel: Stok Tambahan (+/-) per kode. Tambah lewat stock_in, kurang lewat adjust_stock. */
export function ImportStokDialog({ open, onClose, rows, canTemplate, onDone }: { open: boolean; onClose: () => void; rows: StockRow[]; canTemplate: boolean; onDone: () => void }) {
  const [fileName, setFileName] = useState("");
  const [membaca, setMembaca] = useState(false);
  const [hasil, setHasil] = useState<StokImport<StockRow> | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [selesai, setSelesai] = useState<number | null>(null);
  const [akhir, setAkhir] = useState<{ sukses: number; sisa: Sisa[]; file: BarisTemplate[] } | null>(null);
  const menyimpan = selesai !== null;

  useEffect(() => {
    if (!open) return;
    setFileName("");
    setHasil(null);
    setErr(null);
    setAkhir(null);
  }, [open]);

  async function unduh(isi: BarisTemplate[], nama: string, denganAlasan = false) {
    try {
      unduhXlsx(await buatTemplateStok(isi, denganAlasan), nama);
    } catch (e) {
      toast.bad(errMsg(e));
    }
  }
  const template = () =>
    unduh(
      rows.map((r) => ({ nama: namaLengkap(r), kode: r.sku, stok: r.stok })),
      `template-import-stok-${fileStamp()}.xlsx`,
    );

  async function onFile(file: File | undefined) {
    if (!file) return;
    setFileName(file.name);
    setMembaca(true);
    setErr(null);
    setHasil(null);
    try {
      setHasil(parseStok(await readWorkbook(file), rows));
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setMembaca(false);
    }
  }

  async function simpan() {
    if (!hasil?.ubah.length || menyimpan) return;
    setErr(null);
    setSelesai(0);
    const sb = supabaseBrowser();
    const sisa: Sisa[] = [];
    const file: BarisTemplate[] = [];
    let sukses = 0;
    for (let i = 0; i < hasil.ubah.length; i += PARALEL) {
      await Promise.all(
        hasil.ubah.slice(i, i + PARALEL).map(async ({ row, delta, harga }) => {
          try {
            const dasar = Number(row.variant_costs?.harga_beli ?? 0);
            const catatan = `Import stok (${fileName})`;
            const { error } =
              delta > 0
                ? await sb.rpc("stock_in", { p_variant: row.id, p_qty: delta, p_harga_beli: harga ?? (dasar > 1 ? dasar : null), p_catatan: catatan })
                : await sb.rpc("adjust_stock", { p_variant: row.id, p_delta: delta, p_alasan: catatan });
            if (error) throw error;
            sukses++;
          } catch (e) {
            const alasan = errMsg(e);
            sisa.push({ nama: namaLengkap(row), alasan });
            file.push({ alasan, nama: namaLengkap(row), kode: row.sku, stok: row.stok, tambah: delta, harga: harga ?? "" });
          }
        }),
      );
      setSelesai(Math.min(i + PARALEL, hasil.ubah.length));
    }
    setSelesai(null);
    setAkhir({
      sukses,
      sisa: [...sisa, ...hasil.gagal.map((g) => ({ nama: g.nama || g.kode || `Baris ${g.baris}`, alasan: g.alasan }))],
      file: [...file, ...hasil.gagal],
    });
    if (sukses) {
      toast.ok(`Stok ${sukses} barang diperbarui.`);
      onDone();
    }
  }

  const tutup = () => {
    if (!menyimpan) onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={tutup}
      title="Import Stok"
      size="lg"
      footer={
        akhir ? (
          <Button variant="primary" onClick={tutup}>
            Selesai
          </Button>
        ) : (
          <>
            <Button variant="ghost" onClick={tutup} disabled={menyimpan}>
              Batal
            </Button>
            <Button variant="primary" onClick={simpan} loading={menyimpan} disabled={!hasil?.ubah.length}>
              {menyimpan ? `Menyimpan ${selesai} Dari ${hasil?.ubah.length}` : hasil?.ubah.length ? `Simpan ${num(hasil.ubah.length)} Perubahan` : "Simpan Perubahan"}
            </Button>
          </>
        )
      }
    >
      {akhir ? (
        <div className="flex flex-col gap-3 text-sm" role="status">
          <p className="text-heading">
            <strong className="num">{num(akhir.sukses)}</strong> barang diperbarui{akhir.sisa.length ? <>, <strong className="num">{num(akhir.sisa.length)}</strong> tidak diubah</> : null}. Perubahannya tercatat di Log tiap barang.
          </p>
          {akhir.sisa.length ? (
            <ul className="max-h-64 space-y-1 overflow-y-auto rounded-[var(--radius-st)] bg-warn-bg px-4 py-3 text-warn">
              {akhir.sisa.map((s, i) => (
                <li key={i}>
                  {s.nama}: {s.alasan}
                </li>
              ))}
            </ul>
          ) : null}
          {akhir.file.length ? (
            <>
              <button type="button" onClick={() => unduh(akhir.file, `import-stok-gagal-${fileStamp()}.xlsx`, true)} className={cx(stBtnOutline, "self-start")}>
                <Download className="size-4" aria-hidden="true" />
                Download Baris Gagal
              </button>
              <p className="text-xs leading-5 text-muted">
                Perbaiki file ini lalu import lagi. Jangan import ulang file pertama, karena barang yang sudah berhasil akan bertambah dua kali. Bila gagal karena koneksi, cek Log barangnya dulu.
              </p>
            </>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-col gap-4 text-sm">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <ol className="list-decimal space-y-1 pl-5 leading-6 text-muted">
              <li>Download template berisi daftar barang dan stok sekarang.</li>
              <li>
                Isi kolom kuning <strong className="font-semibold text-heading">Stok Tambahan</strong>: tulis 5 untuk menambah, -5 untuk mengurangi. Kosongkan bila tidak berubah.
              </li>
              <li>Pilih filenya di bawah, periksa hasilnya, lalu simpan.</li>
            </ol>
            <button type="button" hidden={!canTemplate} onClick={template} disabled={menyimpan} className={cx(stBtnOutline, "shrink-0")}>
              <Download className="size-4" aria-hidden="true" />
              Download Template
            </button>
          </div>
          <label
            className={cx(
              "flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-[var(--radius-st)] border-2 border-dashed border-line-strong px-4 py-5 text-center focus-within:ring-2 focus-within:ring-rose hover:bg-cream",
              (membaca || menyimpan) && "pointer-events-none opacity-60",
            )}
          >
            <FileUp className="size-6 text-muted" aria-hidden="true" />
            <span className="font-medium text-heading [overflow-wrap:anywhere]">{membaca ? "Membaca file..." : fileName ? `Ganti file (${fileName})` : "Pilih file .xls, .xlsx, atau .csv"}</span>
            <span className="text-xs text-muted">Belum ada yang berubah sampai Anda menekan Simpan.</span>
            <input
              type="file"
              accept=".xls,.xlsx,.csv"
              className="sr-only"
              disabled={membaca || menyimpan}
              onChange={(e) => {
                void onFile(e.target.files?.[0]);
                e.target.value = ""; // file yang sama bisa dipilih lagi setelah diperbaiki
              }}
            />
          </label>
          {err ? (
            <p role="alert" className="rounded-[var(--radius-st)] bg-bad-bg px-3 py-2 text-bad">
              {err}
            </p>
          ) : null}
          {hasil ? (
            <>
              <p role="status" className="text-heading">
                {num(hasil.ubah.length)} barang berubah, {num(hasil.kosong)} dilewati karena tidak diisi, {num(hasil.gagal.length)} bermasalah.
              </p>
              {hasil.beda ? (
                <p role="alert" className="rounded-[var(--radius-st)] bg-warn-bg px-4 py-3 text-warn">
                  Stok {num(hasil.beda)} barang sudah berubah sejak file ini dibuat. Ini wajar bila ada penjualan, tapi pastikan file ini belum pernah diimport supaya stok tidak bertambah dua kali.
                </p>
              ) : null}
              {hasil.gagal.length ? (
                <details className="rounded-[var(--radius-st)] bg-bad-bg px-4 py-3 text-bad">
                  <summary className="cursor-pointer font-medium">{num(hasil.gagal.length)} baris bermasalah, tidak ikut disimpan</summary>
                  <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto">
                    {hasil.gagal.map((g) => (
                      <li key={g.baris}>
                        Baris {g.baris} ({g.kode || "tanpa kode"}): {g.alasan}
                      </li>
                    ))}
                  </ul>
                  <button type="button" onClick={() => unduh(hasil.gagal, `import-stok-gagal-${fileStamp()}.xlsx`, true)} className={cx(stBtnOutline, "mt-3")}>
                    <Download className="size-4" aria-hidden="true" />
                    Download Baris Gagal
                  </button>
                </details>
              ) : null}
              {hasil.ubah.length ? (
                <div className="max-h-72 min-w-0 overflow-auto rounded-[var(--radius-st)] border border-line">
                  <table className="w-full min-w-[600px] border-separate border-spacing-0 text-sm">
                    <thead>
                      <tr>
                        <th className={cx(stDataTh, "pl-4")}>Barang</th>
                        <th className={cx(stDataTh, "text-right")}>Stok Sekarang</th>
                        <th className={cx(stDataTh, "text-right")}>Tambahan</th>
                        <th className={cx(stDataTh, "text-right")}>Stok Baru</th>
                        <th className={cx(stDataTh, "pr-4 text-right")}>Harga Beli</th>
                      </tr>
                    </thead>
                    <tbody>
                      {hasil.ubah.map(({ row, delta, harga }) => (
                        <tr key={row.id}>
                          <td className={cx(stDataTd, "pl-4")}>
                            <span className="font-medium text-heading">{row.products.nama}</span>
                            <span className="block text-xs text-muted">{[row.sku, variantLabel(row)].filter(Boolean).join(" · ")}</span>
                          </td>
                          <td className={cx(stDataTd, "num text-right")}>{num(row.stok)}</td>
                          <td className={cx(stDataTd, "num text-right font-medium", delta < 0 ? "text-[#b3261e]" : "text-[#005320]")}>
                            {delta > 0 ? "+" : "−"}
                            {num(Math.abs(delta))}
                          </td>
                          <td className={cx(stDataTd, "num text-right font-medium text-heading")}>{num(row.stok + delta)}</td>
                          <td className={cx(stDataTd, "num whitespace-nowrap pr-4 text-right")}>{harga ? rp(harga) : <span className="text-muted">Tetap</span>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </>
          ) : null}
        </div>
      )}
    </Dialog>
  );
}
