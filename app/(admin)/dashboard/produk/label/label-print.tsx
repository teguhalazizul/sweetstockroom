"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { Minus, Plus, Printer, Search, X } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { rp, variantLabel } from "@/lib/format";
import { scanPayload } from "@/lib/search";
import { DataState, cx } from "@/components/ui";
import { labelPrinter, usePrinterConfig } from "@/lib/printers";
import { PageHead, Shell } from "@/components/dash/page-head";
import { stBtnOutline as btnOutline, stBtnPrimary as btnPrimary, stField as field } from "@/components/dash/st";

type V = {
  id: string;
  sku: string;
  warna: string | null;
  ukuran: string | null;
  sph: number | null;
  cyl: number | null;
  harga_jual: number;
  products: { id: string; nama: string; aktif: boolean };
};

/** Ukuran label stiker dalam mm */
const SIZES = {
  kecil: { w: 38, h: 25, qr: 17, label: "Kecil 38 × 25 mm" },
  sedang: { w: 50, h: 30, qr: 22, label: "Sedang 50 × 30 mm" },
  besar: { w: 60, h: 40, qr: 30, label: "Besar 60 × 40 mm" },
  lebar: { w: 100, h: 50, qr: 40, label: "Lebar 100 × 50 mm" },
} as const;
type Size = keyof typeof SIZES;
type Dim = { w: number; h: number; qr: number; label: string };

/**
 * Cetak label QR per varian. Isi QR: "Nama Produk;SKU".
 * Kasir cukup scan label ini di layar kasir, SKU dipakai sebagai kode unik.
 */
export function LabelPrint({ productIds }: { productIds: string[] }) {
  const [rows, setRows] = useState<V[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [q, setQ] = useState("");
  const [size, setSize] = useState<Size>("sedang");
  const [showHarga, setShowHarga] = useState(true);
  const [qr, setQr] = useState<Record<string, string>>({});
  const printer = labelPrinter(usePrinterConfig());
  // Printer label (mis. Xprinter XP-420B) mencetak satu stiker per lembar; tanpa printer label, label disusun di kertas biasa
  const [mode, setMode] = useState<"roll" | "lembar">("lembar");
  useEffect(() => {
    if (printer) setMode("roll");
  }, [printer]);

  async function load() {
    setLoading(true);
    setError(null);
    const { data, error } = await supabaseBrowser()
      .from("product_variants")
      .select("id,sku,warna,ukuran,sph,cyl,harga_jual,products!inner(id,nama,aktif)")
      .eq("aktif", true)
      .eq("products.aktif", true)
      .order("sku")
      .limit(5000);
    setLoading(false);
    if (error) return setError(errMsg(error));
    const list = (data ?? []) as unknown as V[];
    setRows(list);
    if (productIds.length) {
      const pick = new Set(productIds);
      setQty(Object.fromEntries(list.filter((v) => pick.has(v.products.id)).map((v) => [v.id, 1])));
    }
  }
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const chosen = useMemo(() => rows.filter((v) => (qty[v.id] ?? 0) > 0), [rows, qty]);
  const found = useMemo(() => {
    const n = q.trim().toLowerCase();
    if (!n) return [];
    return rows.filter((v) => !qty[v.id] && `${v.products.nama} ${v.sku} ${variantLabel(v)}`.toLowerCase().includes(n)).slice(0, 8);
  }, [rows, q, qty]);

  // QR dibuat sekali per varian terpilih
  useEffect(() => {
    let alive = true;
    void (async () => {
      const next: Record<string, string> = {};
      for (const v of chosen) {
        if (qr[v.id]) continue;
        next[v.id] = await QRCode.toString(scanPayload(v.products.nama, v.sku), { type: "svg", margin: 0, errorCorrectionLevel: "M" });
      }
      if (alive && Object.keys(next).length) setQr((o) => ({ ...o, ...next }));
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosen]);

  const set = (id: string, n: number) => setQty((o) => ({ ...o, [id]: Math.max(0, Math.min(500, n)) }));
  const total = chosen.reduce((s, v) => s + (qty[v.id] ?? 0), 0);
  const dim: Dim = SIZES[size];
  const labels = chosen.flatMap((v) => Array.from({ length: qty[v.id] ?? 0 }, (_, i) => ({ v, key: `${v.id}-${i}` })));

  return (
    <Shell>
      <div className="no-print">
        <PageHead title="Cetak Label Barang" crumbs={["Database", "Barang atau Jasa"]} desc="Label QR berisi nama barang dan kode unik (SKU), dipisah tanda ;">
          <Link href="/dashboard/produk" className={btnOutline}>
            Kembali
          </Link>
          <button type="button" onClick={() => window.print()} disabled={!total} className={btnPrimary}>
            <Printer className="size-4" aria-hidden="true" />
            Cetak {total ? `${total} label` : ""}
          </button>
        </PageHead>

        <DataState loading={loading} error={error} empty={!rows.length} onRetry={load} emptyTitle="Belum ada barang aktif">
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
            <section aria-label="Barang yang dicetak" className="rounded-[var(--radius-st-md)] border border-line bg-panel p-4">
              <label className="relative mb-3 block">
                <span className="sr-only">Cari barang untuk ditambahkan</span>
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama atau SKU lalu tambahkan" className={cx(field, "pl-9")} />
              </label>
              {found.length ? (
                <ul className="mb-3 divide-y divide-line rounded-[var(--radius-st)] border border-line">
                  {found.map((v) => (
                    <li key={v.id}>
                      <button
                        type="button"
                        onClick={() => {
                          set(v.id, 1);
                          setQ("");
                        }}
                        className="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-[#fff5f8]"
                      >
                        <span>
                          <span className="font-medium text-heading">{v.products.nama}</span>
                          <span className="block text-xs text-muted">{[variantLabel(v), v.sku].filter(Boolean).join(" · ")}</span>
                        </span>
                        <Plus className="size-4 text-muted" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}

              {chosen.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted">Belum ada barang. Cari di atas, atau pilih barang di daftar Barang atau Jasa lalu klik Cetak Label.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {chosen.map((v) => (
                    <li key={v.id} className="flex items-center gap-3 py-2.5">
                      <span className="min-w-0 flex-1 text-sm">
                        <span className="block truncate font-medium text-heading">{v.products.nama}</span>
                        <span className="num block truncate text-xs text-muted">{[variantLabel(v), v.sku].filter(Boolean).join(" · ")}</span>
                      </span>
                      <span className="flex items-center gap-1">
                        <button type="button" onClick={() => set(v.id, (qty[v.id] ?? 0) - 1)} className={cx(btnOutline, "size-10 px-0")} aria-label={`Kurangi label ${v.products.nama}`}>
                          <Minus className="size-4" aria-hidden="true" />
                        </button>
                        <input
                          type="number"
                          min={0}
                          max={500}
                          value={qty[v.id] ?? 0}
                          onChange={(e) => set(v.id, Number(e.target.value) || 0)}
                          aria-label={`Jumlah label ${v.products.nama} ${v.sku}`}
                          className={cx(field, "num w-16 text-center")}
                        />
                        <button type="button" onClick={() => set(v.id, (qty[v.id] ?? 0) + 1)} className={cx(btnOutline, "size-10 px-0")} aria-label={`Tambah label ${v.products.nama}`}>
                          <Plus className="size-4" aria-hidden="true" />
                        </button>
                        <button type="button" onClick={() => set(v.id, 0)} className="inline-flex size-10 items-center justify-center rounded text-muted hover:text-heading" aria-label={`Hapus ${v.products.nama} dari daftar`}>
                          <X className="size-4" aria-hidden="true" />
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-label="Pengaturan label" className="flex flex-col gap-4 rounded-[var(--radius-st-md)] border border-line bg-panel p-4 text-sm">
              <label className="flex flex-col gap-1.5">
                <span className="font-medium text-heading">Ukuran stiker</span>
                <select value={size} onChange={(e) => setSize(e.target.value as Size)} className={cx(field, "select-chevron")}>
                  {Object.entries(SIZES).map(([k, s]) => (
                    <option key={k} value={k}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="font-medium text-heading">Cara cetak</span>
                <select value={mode} onChange={(e) => setMode(e.target.value as "roll" | "lembar")} className={cx(field, "select-chevron")}>
                  <option value="roll">Printer label, 1 stiker per label{printer ? ` (${printer.nama})` : ""}</option>
                  <option value="lembar">Kertas biasa, label disusun berjajar</option>
                </select>
                <span className="text-xs text-muted">
                  {printer
                    ? `Printer label PC ini: ${printer.nama}. Atur ukuran kertas di driver printer sama dengan ukuran stiker.`
                    : "Belum ada printer label di PC ini. Tambah di Pengaturan > Printer."}
                </span>
              </label>
              <label className="flex min-h-11 items-center gap-2">
                <input type="checkbox" checked={showHarga} onChange={(e) => setShowHarga(e.target.checked)} className="size-4 accent-[#e11d74]" />
                Tampilkan harga
              </label>
              <p className="text-xs leading-5 text-muted">
                Scanner harus bisa membaca QR (scanner 2D). Isi QR contohnya <code className="num">Frame Rayban;SS-RAYBAN-HTM-4821</code>. Di layar kasir, hasil scan langsung masuk keranjang.
              </p>
              {chosen[0] ? (
                <div>
                  <p className="mb-2 font-medium text-heading">Contoh label</p>
                  <LabelCard v={chosen[0]} svg={qr[chosen[0].id]} dim={dim} showHarga={showHarga} />
                </div>
              ) : null}
            </section>
          </div>
        </DataState>
      </div>

      {/* Lembar cetak: hanya tampil saat dicetak */}
      {mode === "roll" ? (
        <style>{`@media print { @page { size: ${dim.w}mm ${dim.h}mm; margin: 0; } .label-sheet { display: block !important; gap: 0 !important; } .label-sheet > div { break-after: page; border: 0 !important; } .label-sheet > div:last-child { break-after: auto; } }`}</style>
      ) : null}
      <div className="label-sheet hidden print:flex print:flex-wrap print:gap-[2mm]">
        {labels.map(({ v, key }) => (
          <LabelCard key={key} v={v} svg={qr[v.id]} dim={dim} showHarga={showHarga} />
        ))}
      </div>
    </Shell>
  );
}

function LabelCard({ v, svg, dim, showHarga }: { v: V; svg?: string; dim: Dim; showHarga: boolean }) {
  const varian = variantLabel(v);
  return (
    <div
      className="flex items-center gap-[1.5mm] overflow-hidden border border-black bg-white p-[1.5mm] text-black [break-inside:avoid]"
      style={{ width: `${dim.w}mm`, height: `${dim.h}mm` }}
    >
      <div
        className="shrink-0 [&_svg]:h-full [&_svg]:w-full"
        style={{ width: `${dim.qr}mm`, height: `${dim.qr}mm` }}
        aria-label={`QR ${v.sku}`}
        role="img"
        // SVG dibuat sendiri oleh library qrcode dari teks barang, bukan dari input pengguna mentah
        dangerouslySetInnerHTML={svg ? { __html: svg } : undefined}
      />
      <div className="flex min-w-0 flex-1 flex-col justify-center leading-tight">
        <span className="line-clamp-2 text-[7pt] font-semibold">{v.products.nama}</span>
        {varian ? <span className="truncate text-[6pt]">{varian}</span> : null}
        <span className="num truncate text-[6pt]">{v.sku}</span>
        {showHarga ? <span className="num text-[7.5pt] font-bold">{rp(v.harga_jual)}</span> : null}
      </div>
    </div>
  );
}
