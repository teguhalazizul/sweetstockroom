"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { fmtDate, fmtDateTime, rp } from "@/lib/format";
import { DataState, Dialog, ErrorState, LoadingRows, cx } from "@/components/ui";
import { PageHead, PeriodFilter, Shell, usePeriod } from "@/components/dash/page-head";
import { StPagination, StPill, stBtnPrimary, stDataTd, stDataTh, stField, stRowBtn } from "@/components/dash/st";

type Item = { id: string; nama_produk: string; label_varian: string | null; sku: string | null; stok_sistem: number; stok_fisik: number; selisih: number; harga_beli: number };
type Opname = {
  id: string;
  no_opname: string;
  tanggal: string;
  catatan: string | null;
  created_at: string;
  profiles: { nama: string } | null;
  stock_opname_items: Item[];
};

const angka = (n: number) => new Intl.NumberFormat("id-ID").format(n);
const signed = (n: number) => (n > 0 ? `+${angka(n)}` : angka(n));
const nilai = (n: number) => (n < 0 ? `-${rp(-n)}` : n > 0 ? `+${rp(n)}` : rp(0));

export function SelisihPill({ n }: { n: number }) {
  if (n === 0) return <StPill tone="ok">Sesuai</StPill>;
  return <StPill tone={n < 0 ? "bad" : "warn"}>{signed(n)}</StPill>;
}

export function OpnameList({ openId }: { openId: string | null }) {
  const p = usePeriod("30_hari");
  const [rows, setRows] = useState<Opname[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [detail, setDetail] = useState<string | null>(openId);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error } = await supabaseBrowser()
      .from("stock_opnames")
      .select("id,no_opname,tanggal,catatan,created_at,profiles(nama),stock_opname_items(id,nama_produk,label_varian,sku,stok_sistem,stok_fisik,selisih,harga_beli)")
      .gte("tanggal", p.dates.from)
      .lte("tanggal", p.dates.to)
      .order("created_at", { ascending: false })
      .limit(2000);
    setLoading(false);
    if (error) return setError(errMsg(error));
    setRows((data ?? []) as unknown as Opname[]);
  }, [p.dates.from, p.dates.to]);
  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase();
    return rows.filter((r) => !n || [r.no_opname, r.catatan, r.profiles?.nama].filter(Boolean).join(" ").toLowerCase().includes(n));
  }, [rows, q]);
  useEffect(() => setPage(1), [q, size, p.dates.from, p.dates.to]);
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const current = Math.min(page, pages);
  const shown = filtered.slice((current - 1) * size, current * size);
  const open = rows.find((r) => r.id === detail) ?? null;

  return (
    <Shell>
      <PageHead title="Stok Opname" crumbs={["Database"]} desc="Hitung stok fisik di toko, lalu sesuaikan stok sistem dengan hasil hitungan.">
        <PeriodFilter p={p} />
      </PageHead>

      <section aria-label="Aksi" className="mb-4 rounded-[var(--radius-st-md)] border border-line bg-panel p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <Link href="/dashboard/stok-opname/baru" className={cx(stBtnPrimary, "self-start")}>
            <Plus className="size-4" aria-hidden="true" />
            Tambah Stok Opname
          </Link>
          <label className="relative block w-full sm:w-72">
            <span className="sr-only">Cari stok opname</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nomor, petugas, catatan" className={cx(stField, "pl-9 pr-3 placeholder:text-muted")} />
          </label>
        </div>
      </section>

      <DataState
        loading={loading}
        error={error}
        empty={!filtered.length}
        onRetry={load}
        emptyTitle={rows.length ? "Tidak ada stok opname yang cocok" : "Belum ada stok opname di periode ini"}
        emptyText={rows.length ? undefined : "Lakukan stok opname rutin (misalnya tiap akhir bulan) agar stok di sistem sama dengan barang di etalase."}
      >
        <section aria-label="Daftar stok opname" className="min-w-0 rounded-[var(--radius-st-md)] border border-line bg-panel">
          <div className="min-w-0 overflow-x-auto">
            <table className="w-full min-w-[860px] border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <th className={cx(stDataTh, "pl-4")}>No. Opname</th>
                  <th className={stDataTh}>Tanggal</th>
                  <th className={stDataTh}>Petugas</th>
                  <th className={cx(stDataTh, "text-right")}>Barang Dihitung</th>
                  <th className={cx(stDataTh, "text-right")}>Barang Selisih</th>
                  <th className={cx(stDataTh, "text-right")}>Nilai Selisih</th>
                  <th className={stDataTh}>Catatan</th>
                  <th className={cx(stDataTh, "w-px pr-4 text-right")}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => {
                  const beda = r.stock_opname_items.filter((i) => i.selisih !== 0);
                  const nilaiSelisih = r.stock_opname_items.reduce((s, i) => s + i.selisih * Number(i.harga_beli), 0);
                  return (
                    <tr key={r.id}>
                      <td className={cx(stDataTd, "num pl-4 font-medium text-heading")}>{r.no_opname}</td>
                      <td className={cx(stDataTd, "whitespace-nowrap")}>{fmtDate(r.tanggal)}</td>
                      <td className={stDataTd}>{r.profiles?.nama ?? "-"}</td>
                      <td className={cx(stDataTd, "num text-right")}>{angka(r.stock_opname_items.length)}</td>
                      <td className={cx(stDataTd, "text-right")}>{beda.length ? <StPill tone="warn">{angka(beda.length)}</StPill> : <StPill tone="ok">Semua sesuai</StPill>}</td>
                      <td className={cx(stDataTd, "num whitespace-nowrap text-right", nilaiSelisih < 0 ? "text-[#93000b]" : "text-heading")}>{nilai(nilaiSelisih)}</td>
                      <td className={cx(stDataTd, "max-w-[240px] text-muted")}>{r.catatan || "-"}</td>
                      <td className={cx(stDataTd, "pr-4 text-right")}>
                        <button type="button" onClick={() => setDetail(r.id)} className={stRowBtn} aria-label={`Detail ${r.no_opname}`}>
                          Detail
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <StPagination page={current} pages={pages} total={filtered.length} size={size} noun="stok opname" onPage={setPage} onSize={setSize} />
        </section>
      </DataState>

      <Dialog open={!!detail} onClose={() => setDetail(null)} title={open ? `Stok Opname ${open.no_opname}` : "Detail Stok Opname"} side>
        {open ? <OpnameDetail o={open} /> : loading ? <LoadingRows rows={4} /> : <ErrorState message="Stok opname tidak ditemukan di periode yang dipilih." />}
      </Dialog>
    </Shell>
  );
}

function OpnameDetail({ o }: { o: Opname }) {
  const items = [...o.stock_opname_items].sort((a, b) => Math.abs(b.selisih) - Math.abs(a.selisih) || a.nama_produk.localeCompare(b.nama_produk));
  const total = items.reduce((s, i) => s + i.selisih * Number(i.harga_beli), 0);
  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-xs text-muted">Tanggal</dt>
          <dd className="font-medium">{fmtDate(o.tanggal)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Petugas</dt>
          <dd className="font-medium">{o.profiles?.nama ?? "-"}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Disesuaikan pada</dt>
          <dd className="font-medium">{fmtDateTime(o.created_at)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted">Nilai selisih</dt>
          <dd className={cx("num font-medium", total < 0 && "text-[#93000b]")}>{nilai(total)}</dd>
        </div>
      </dl>
      {o.catatan ? <p className="rounded-[var(--radius-st)] bg-canvas px-3 py-2 text-sm">{o.catatan}</p> : null}
      <div className="min-w-0 overflow-x-auto rounded-[var(--radius-st-md)] border border-line">
        <table className="w-full min-w-[480px] border-separate border-spacing-0 text-sm">
          <thead>
            <tr>
              <th className={cx(stDataTh, "pl-3")}>Barang</th>
              <th className={cx(stDataTh, "text-right")}>Sistem</th>
              <th className={cx(stDataTh, "text-right")}>Fisik</th>
              <th className={cx(stDataTh, "pr-3 text-right")}>Selisih</th>
            </tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id}>
                <td className={cx(stDataTd, "pl-3")}>
                  <span className="font-medium text-heading">{i.nama_produk}</span>
                  <span className="block text-xs text-muted">{[i.sku, i.label_varian].filter(Boolean).join(" · ")}</span>
                </td>
                <td className={cx(stDataTd, "num text-right")}>{angka(i.stok_sistem)}</td>
                <td className={cx(stDataTd, "num text-right")}>{angka(i.stok_fisik)}</td>
                <td className={cx(stDataTd, "pr-3 text-right")}>
                  <SelisihPill n={i.selisih} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
