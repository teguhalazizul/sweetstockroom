"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, Download, FileUp } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { power, rp } from "@/lib/format";
import { downloadTemplate, parseRows, readWorkbook, type ImportProduct, type ParseResult } from "@/lib/kasirpintar";
import { Button, Card, EmptyState, Input, Select, Tag, cx, toast, td, tdR, th, thR } from "@/components/ui";
import { PageHead, Shell } from "@/components/dash/page-head";

type Done = { berhasil: number; dilewati: { sku: string; alasan: string }[] };

export function ImportClient() {
  const [fileName, setFileName] = useState("");
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [result, setResult] = useState<ParseResult | null>(null);
  const [products, setProducts] = useState<(ImportProduct & { pilih: boolean })[]>([]);
  const [cats, setCats] = useState<string[]>([]);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const [filter, setFilter] = useState("semua");

  useEffect(() => {
    void supabaseBrowser()
      .from("categories")
      .select("nama")
      .eq("aktif", true)
      .order("nama")
      .then(({ data }) => setCats((data ?? []).map((c) => c.nama as string)));
  }, []);

  async function onFile(file: File | undefined) {
    if (!file) return;
    setFileName(file.name);
    setParsing(true);
    setParseError(null);
    setResult(null);
    setDone(null);
    try {
      const rows = await readWorkbook(file);
      const r = parseRows(rows);
      setResult(r);
      setProducts(r.products.map((p) => ({ ...p, pilih: true })));
    } catch (e) {
      setParseError(errMsg(e));
    } finally {
      setParsing(false);
    }
  }

  const patch = (key: string, f: Partial<ImportProduct & { pilih: boolean }>) =>
    setProducts((ps) => ps.map((p) => (p.key === key ? { ...p, ...f } : p)));

  const allCats = useMemo(() => [...new Set([...cats, ...products.map((p) => p.kategori)])].filter(Boolean).sort(), [cats, products]);
  const chosen = products.filter((p) => p.pilih);
  const variantCount = chosen.reduce((s, p) => s + p.variants.length, 0);
  const shown = products.filter((p) => (filter === "semua" ? true : filter === "catatan" ? p.catatan.length > 0 : p.kategori === filter));

  async function save() {
    if (!result || !chosen.length) return;
    setSaving(true);
    const { data, error } = await supabaseBrowser().rpc("import_products", {
      p: {
        nama_file: fileName,
        jumlah_baris: result.jumlahBaris,
        gagal_parse: result.gagal.length,
        products: chosen.map((p) => ({
          nama: p.nama.trim(),
          kategori: p.kategori.trim(),
          brand: p.brand.trim(),
          tipe: p.tipe,
          lacak_stok: p.lacak_stok,
          favorit: p.favorit,
          aktif: p.aktif,
          diskon_tipe: p.diskon_tipe ?? "",
          diskon_nilai: p.diskon_nilai,
          letak_rak: p.letak_rak,
          keterangan: p.keterangan,
          lensa_indeks: p.lensa_indeks ?? "",
          lensa_jenis: p.lensa_jenis ?? "",
          variants: p.variants.map((v) => ({
            sku: v.sku,
            kode_lama: v.kode_lama,
            warna: v.warna ?? "",
            ukuran: v.ukuran ?? "",
            sph: v.sph,
            cyl: v.cyl,
            is_rx: v.is_rx,
            harga_jual: v.harga_jual,
            harga_beli: v.harga_beli,
            stok: p.lacak_stok && p.tipe === "barang" ? v.stok : 0,
            stok_min: v.stok_min,
            barcode: v.barcode ?? "",
          })),
        })),
      },
    });
    setSaving(false);
    if (error) return toast.bad(errMsg(error));
    setDone(data as Done);
    toast.ok(`${(data as Done).berhasil} varian berhasil diimpor.`);
  }

  return (
    <Shell>
      <PageHead
        title="Import Data Barang Atau Jasa"
        crumbs={["Database", "Barang atau Jasa"]}
        desc="Unggah file .xls, .xlsx, atau .csv dengan kolom sesuai template."
      >
        <Link href="/dashboard/produk" className="inline-flex min-h-11 items-center rounded-[var(--radius-ui)] px-4 text-sm font-medium hover:bg-cream">
          Kembali Ke Barang Atau Jasa
        </Link>
        <Button onClick={() => downloadTemplate().catch((e) => toast.bad(errMsg(e)))}>
          <Download className="size-4" aria-hidden="true" />
          Unduh Template
        </Button>
      </PageHead>

      {done ? (
        <Card title="Import Selesai">
          <p className="text-sm">
            <strong className="num">{done.berhasil}</strong> varian tersimpan dari {fileName}.
          </p>
          {done.dilewati.length ? (
            <div className="mt-3">
              <p className="text-sm font-medium">{done.dilewati.length} varian dilewati:</p>
              <ul className="mt-1 max-h-48 overflow-y-auto text-sm text-muted">
                {done.dilewati.map((d) => (
                  <li key={d.sku}>
                    {d.sku}: {d.alasan}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/dashboard/produk?filter=harga_beli" className="inline-flex min-h-11 items-center rounded-[var(--radius-ui)] bg-btn px-4 text-sm font-semibold text-ink hover:bg-btn-hover">
              Lengkapi Harga Beli
            </Link>
            <Button onClick={() => { setDone(null); setResult(null); setProducts([]); setFileName(""); }}>Import File Lain</Button>
          </div>
        </Card>
      ) : (
        <>
          <Card>
            <label
              className={cx(
                "flex min-h-32 cursor-pointer flex-col items-center justify-center gap-2 rounded-[var(--radius-ui)] border-2 border-dashed border-line-strong px-4 py-6 text-center hover:bg-cream",
                parsing && "opacity-60",
              )}
            >
              <FileUp className="size-6 text-muted" aria-hidden="true" />
              <span className="text-sm font-medium">{parsing ? "Membaca file..." : fileName ? `Ganti file (${fileName})` : "Pilih file .xls, .xlsx, atau .csv"}</span>
              <span className="text-xs text-muted">Baris petunjuk di dalam file dilewati otomatis. Belum ada yang disimpan sampai Anda menekan Simpan.</span>
              <input type="file" accept=".xls,.xlsx,.csv" className="sr-only" disabled={parsing} onChange={(e) => onFile(e.target.files?.[0])} />
            </label>
            {parseError ? (
              <p role="alert" className="mt-3 rounded-[var(--radius-ui)] bg-bad-bg px-3 py-2 text-sm text-bad">
                {parseError}
              </p>
            ) : null}
          </Card>

          {result ? (
            <div className="mt-4 flex flex-col gap-4">
              <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--radius-ui)] border border-line bg-line sm:grid-cols-4">
                {[
                  ["Baris dibaca", result.jumlahBaris],
                  ["Produk induk", products.length],
                  ["Varian dipilih", variantCount],
                  ["Baris gagal", result.gagal.length],
                ].map(([k, v]) => (
                  <div key={k} className="bg-panel px-4 py-3">
                    <dt className="text-xs text-muted">{k}</dt>
                    <dd className="num text-lg font-semibold">{v}</dd>
                  </div>
                ))}
              </dl>

              {result.kupon.length ? (
                <div role="status" className="rounded-[var(--radius-ui)] bg-warn-bg px-4 py-3 text-sm text-warn">
                  {result.kupon.length} baris kupon ({result.kupon.map((k) => k.kode).join(", ")}) tidak diimpor sebagai barang. Buat sebagai voucher di{" "}
                  <Link href="/dashboard/pengaturan?tab=voucher" className="font-semibold underline">
                    Pengaturan &gt; Voucher
                  </Link>
                  .
                </div>
              ) : null}
              {result.gagal.length ? (
                <details className="rounded-[var(--radius-ui)] bg-bad-bg px-4 py-3 text-sm text-bad">
                  <summary className="cursor-pointer font-medium">{result.gagal.length} baris tidak bisa dibaca</summary>
                  <ul className="mt-2">
                    {result.gagal.map((g) => (
                      <li key={g.baris}>
                        Baris {g.baris}: {g.alasan}
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}

              {products.length === 0 ? (
                <EmptyState title="Tidak Ada Produk Di File Ini">Periksa apakah file berisi baris data di bawah header.</EmptyState>
              ) : (
                <Card
                  title="Review Sebelum Simpan"
                  action={
                    <Select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Tampilkan" className="w-auto min-h-10">
                      <option value="semua">Semua Produk</option>
                      <option value="catatan">Perlu Dicek</option>
                      {allCats.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </Select>
                  }
                >
                  <p className="mb-3 text-xs text-muted">
                    Nama &quot;MODEL - Warna&quot; sudah dipecah menjadi produk induk + varian warna, dan nama lensa menjadi indeks, jenis, SPH, CYL. Ubah nama atau kategori bila tebakan kurang tepat. SKU yang sudah ada di database akan dilewati.
                  </p>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[820px] text-sm">
                      <thead>
                        <tr>
                          <th className={th}>
                            <input
                              type="checkbox"
                              className="size-5 accent-ink"
                              aria-label="Pilih Semua"
                              checked={chosen.length === products.length}
                              onChange={(e) => setProducts((ps) => ps.map((p) => ({ ...p, pilih: e.target.checked })))}
                            />
                          </th>
                          <th className={th}>Produk Induk</th>
                          <th className={th}>Kategori</th>
                          <th className={thR}>Varian</th>
                          <th className={th}>Pengaturan</th>
                          <th className={th}>Catatan</th>
                        </tr>
                      </thead>
                      <tbody>
                        {shown.map((p) => {
                          const isOpen = open.has(p.key);
                          return (
                            <Fragment key={p.key}>
                              <tr className={cx(!p.pilih && "text-muted")}>
                                <td className={td}>
                                  <input type="checkbox" className="size-5 accent-ink" checked={p.pilih} onChange={(e) => patch(p.key, { pilih: e.target.checked })} aria-label={`Impor ${p.nama}`} />
                                </td>
                                <td className={td}>
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      aria-expanded={isOpen}
                                      aria-label={`${isOpen ? "Tutup" : "Lihat"} Varian ${p.nama}`}
                                      onClick={() => setOpen((s) => {
                                        const n = new Set(s);
                                        if (n.has(p.key)) n.delete(p.key);
                                        else n.add(p.key);
                                        return n;
                                      })}
                                      className="inline-flex size-9 shrink-0 items-center justify-center rounded hover:bg-line/60"
                                    >
                                      {isOpen ? <ChevronDown className="size-4" aria-hidden="true" /> : <ChevronRight className="size-4" aria-hidden="true" />}
                                    </button>
                                    <Input className="min-h-10" value={p.nama} onChange={(e) => patch(p.key, { nama: e.target.value })} aria-label={`Nama Produk Induk ${p.nama}`} />
                                  </div>
                                </td>
                                <td className={td}>
                                  <Select className="min-h-10" value={p.kategori} onChange={(e) => patch(p.key, { kategori: e.target.value })} aria-label={`Kategori ${p.nama}`}>
                                    {allCats.map((c) => (
                                      <option key={c} value={c}>
                                        {c}
                                      </option>
                                    ))}
                                  </Select>
                                </td>
                                <td className={tdR}>{p.variants.length}</td>
                                <td className={td}>
                                  <div className="flex flex-wrap gap-1">
                                    {p.tipe === "jasa" ? <Tag>Jasa</Tag> : !p.lacak_stok ? <Tag>Tidak Lacak Stok</Tag> : null}
                                    {p.favorit ? <Tag tone="ink">Favorit</Tag> : null}
                                    {!p.aktif ? <Tag>Nonaktif</Tag> : null}
                                    {p.diskon_tipe ? <Tag tone="accent">Diskon {p.diskon_tipe === "persen" ? `${p.diskon_nilai}%` : rp(p.diskon_nilai)}</Tag> : null}
                                  </div>
                                </td>
                                <td className={td}>
                                  <div className="flex flex-wrap gap-1">
                                    {p.catatan.map((c) => (
                                      <Tag key={c} tone="warn">
                                        {c}
                                      </Tag>
                                    ))}
                                  </div>
                                </td>
                              </tr>
                              {isOpen ? (
                                <tr>
                                  <td colSpan={6} className="border-b border-line bg-cream/50 px-3 py-2">
                                    <table className="w-full text-xs">
                                      <thead>
                                        <tr className="text-left text-muted">
                                          <th className="py-1 font-semibold">Baris</th>
                                          <th className="py-1 font-semibold">Nama Asli</th>
                                          <th className="py-1 font-semibold">SKU</th>
                                          <th className="py-1 font-semibold">Varian</th>
                                          <th className="py-1 text-right font-semibold">Harga Beli</th>
                                          <th className="py-1 text-right font-semibold">Harga Jual</th>
                                          <th className="py-1 text-right font-semibold">Stok</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {p.variants.map((v) => (
                                          <tr key={v.sku} className="border-t border-line">
                                            <td className="num py-1.5">{v.baris}</td>
                                            <td className="py-1.5">{v.nama_asli}</td>
                                            <td className="py-1.5">{v.sku}</td>
                                            <td className="py-1.5">
                                              {p.lensa_indeks ? `SPH ${power(v.sph)}${v.cyl ? ` CYL ${power(v.cyl)}` : ""}` : v.warna ?? "-"}
                                              {v.is_rx ? <Tag tone="warn" className="ml-1">RX</Tag> : null}
                                            </td>
                                            <td className="num py-1.5 text-right">{v.harga_beli <= 1 ? <span className="text-warn">{rp(v.harga_beli)}</span> : rp(v.harga_beli)}</td>
                                            <td className="num py-1.5 text-right">{rp(v.harga_jual)}</td>
                                            <td className="num py-1.5 text-right">{p.lacak_stok && p.tipe === "barang" ? v.stok : "-"}</td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </td>
                                </tr>
                              ) : null}
                            </Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <div className="mt-4 flex flex-col items-end gap-2 sm:flex-row sm:items-center sm:justify-end">
                    <span className="text-sm text-muted">
                      {chosen.length} produk, {variantCount} varian akan disimpan
                    </span>
                    <Button variant="primary" onClick={save} loading={saving} disabled={!chosen.length}>
                      Simpan {chosen.length} produk
                    </Button>
                  </div>
                </Card>
              )}
            </div>
          ) : null}
        </>
      )}
    </Shell>
  );
}
