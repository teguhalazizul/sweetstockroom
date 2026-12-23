"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, Search } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { fmtDateTime, num, rp } from "@/lib/format";
import { DataState, Tag, cx, toast } from "@/components/ui";
import { StPagination, StSelect, StSortTh, stBtnPrimary, stDataTd, stField, type SortState } from "@/components/dash/st";
import { useCan } from "@/components/access";
import { UTAMA_ID } from "@/lib/cabang";

type Kondisi = "stok" | "rusak";
type Raw = {
  id: string;
  no_retur: string;
  created_at: string;
  alasan: string;
  refund_metode: string;
  refund: number;
  pembuat: { nama: string } | null;
  penyetuju: { nama: string } | null;
  transactions: { id: string; no_nota: string; nama_pelanggan: string | null; branch_id: string | null; cabang: { nama: string } | null; customers: { nama: string } | null } | null;
  return_items: { id: string; qty: number; kondisi: Kondisi; nilai: number; transaction_items: { nama_produk: string; label_varian: string | null } | null }[];
};

type Item = { id: string; nama: string; varian: string; qty: number; kondisi: Kondisi; nilai: number };
type Row = {
  id: string;
  no: string;
  waktu: string;
  trxId: string | null;
  nota: string;
  pelanggan: string;
  /** UTAMA_ID untuk Toko Utama (branch_id kosong) */
  cabangId: string;
  cabang: string;
  alasan: string;
  staf: string;
  penyetuju: string;
  metode: string;
  refund: number;
  items: Item[];
};

const COLS = [
  { key: "no", label: "No. Retur" },
  { key: "nota", label: "Nota Asal" },
  { key: "waktu", label: "Tanggal Retur" },
  { key: "barang", label: "Barang" },
  { key: "alasan", label: "Alasan" },
  { key: "pelanggan", label: "Pelanggan" },
  { key: "cabang", label: "Lokasi" },
  { key: "staf", label: "Diproses Oleh" },
  { key: "metode", label: "Uang Kembali Lewat" },
  { key: "refund", label: "Uang Kembali", right: true },
] as const;
type ColKey = (typeof COLS)[number]["key"];

const KONDISI: Record<Kondisi, string> = { stok: "Kondisi Baik", rusak: "Kondisi Rusak" };
const kapital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function toRow(r: Raw): Row {
  const t = r.transactions;
  return {
    id: r.id,
    no: r.no_retur,
    waktu: r.created_at,
    trxId: t?.id ?? null,
    nota: t?.no_nota ?? "-",
    pelanggan: t?.customers?.nama ?? t?.nama_pelanggan ?? "Umum",
    cabangId: t?.branch_id ?? UTAMA_ID,
    cabang: t?.cabang?.nama ?? "Toko Utama",
    alasan: r.alasan,
    staf: r.pembuat?.nama ?? "-",
    penyetuju: r.penyetuju?.nama ?? "-",
    metode: kapital(r.refund_metode),
    refund: Number(r.refund),
    items: r.return_items.map((i) => ({
      id: i.id,
      nama: i.transaction_items?.nama_produk ?? "-",
      varian: i.transaction_items?.label_varian ?? "",
      qty: i.qty,
      kondisi: i.kondisi,
      nilai: Number(i.nilai),
    })),
  };
}

/** Laporan > Penjualan > Retur: semua retur menurut tanggal retur, dengan barang, kondisi, dan uang kembali */
export function LaporanRetur({ from, to, versi, onDetail }: { from: string; to: string; versi: number; onDetail: (id: string) => void }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [cabangs, setCabangs] = useState<{ id: string; nama: string }[]>([]);
  const [cabang, setCabang] = useState("");
  const [kondisi, setKondisi] = useState("");
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<SortState<ColKey>>({ key: "waktu", dir: -1 });
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const canExport = useCan("data.ekspor");

  useEffect(() => {
    void supabaseBrowser().from("branches").select("id,nama").order("created_at").then(({ data }) => setCabangs((data ?? []) as { id: string; nama: string }[]));
  }, []);

  useEffect(() => {
    // Periode diganti saat data lama masih dimuat: hasil lama diabaikan
    let batal = false;
    async function load() {
      setLoading(true);
      setError(null);
      const sb = supabaseBrowser();
      const all: Row[] = [];
      for (let off = 0; ; off += 1000) {
        const { data, error } = await sb
          .from("returns")
          .select(
            "id,no_retur,created_at,alasan,refund_metode,refund,pembuat:profiles!returns_dibuat_oleh_fkey(nama),penyetuju:profiles!returns_disetujui_oleh_fkey(nama),transactions(id,no_nota,nama_pelanggan,branch_id,cabang:branches(nama),customers(nama)),return_items(id,qty,kondisi,nilai,transaction_items(nama_produk,label_varian))",
          )
          .gte("created_at", from)
          .lt("created_at", to)
          .order("created_at", { ascending: false })
          .order("id")
          .range(off, off + 999);
        if (batal) return;
        if (error) {
          setLoading(false);
          return setError(errMsg(error));
        }
        all.push(...((data ?? []) as unknown as Raw[]).map(toRow));
        if (!data || data.length < 1000) break;
      }
      setRows(all);
      setLoading(false);
    }
    void load();
    return () => {
      batal = true;
    };
  }, [from, to, versi, attempt]);

  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase();
    const val = (r: Row): string | number => {
      if (sort.key === "refund") return r.refund;
      if (sort.key === "waktu") return r.waktu;
      if (sort.key === "barang") return (r.items[0]?.nama ?? "").toLowerCase();
      return r[sort.key].toLowerCase();
    };
    return rows
      .filter(
        (r) =>
          (!cabang || r.cabangId === cabang) &&
          (!kondisi || r.items.some((i) => i.kondisi === kondisi)) &&
          (!n || [r.no, r.nota, r.pelanggan, r.alasan, ...r.items.map((i) => `${i.nama} ${i.varian}`)].join(" ").toLowerCase().includes(n)),
      )
      .sort((a, b) => {
        const x = val(a);
        const y = val(b);
        return (x < y ? -1 : x > y ? 1 : 0) * sort.dir;
      });
  }, [rows, cabang, kondisi, q, sort]);

  useEffect(() => setPage(1), [cabang, kondisi, q, size, from, to]);
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const current = Math.min(page, pages);
  const shown = filtered.slice((current - 1) * size, current * size);
  const unit = (k: Kondisi) => filtered.reduce((s, r) => s + r.items.reduce((a, i) => a + (i.kondisi === k ? i.qty : 0), 0), 0);
  const totalRefund = filtered.reduce((s, r) => s + r.refund, 0);

  async function download() {
    if (!canExport) return;
    try {
      const XLSX = await import("xlsx");
      const head = ["No. Retur", "Nota Asal", "Tanggal Retur", "Pelanggan", "Lokasi", "Barang", "Varian", "Jumlah", "Kondisi", "Nilai Barang", "Alasan", "Diproses Oleh", "Disetujui Oleh", "Uang Kembali Lewat", "Uang Kembali"];
      // Satu baris per barang; uang kembali hanya di baris pertama tiap retur supaya totalnya tidak dobel
      const body = filtered.flatMap((r) =>
        r.items.map((i, n) => [r.no, r.nota, fmtDateTime(r.waktu), r.pelanggan, r.cabang, i.nama, i.varian, i.qty, KONDISI[i.kondisi], i.nilai, r.alasan, r.staf, r.penyetuju, r.metode, n === 0 ? r.refund : ""]),
      );
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([head, ...body]), "RETUR");
      XLSX.writeFile(wb, `laporan-retur-${from.slice(0, 10)}_${to.slice(0, 10)}.xlsx`);
      toast.ok(`${filtered.length} retur diunduh.`);
    } catch (e) {
      toast.bad(errMsg(e));
    }
  }

  return (
    <>
      <section aria-label="Filter Retur" className="mb-4 rounded-[var(--radius-st-md)] border border-line bg-panel p-4">
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.4fr_auto]">
          <StSelect label="Lokasi" value={cabang} onChange={setCabang}>
            <option value="">Semua Lokasi</option>
            <option value={UTAMA_ID}>Toko Utama</option>
            {cabangs.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nama}
              </option>
            ))}
          </StSelect>
          <StSelect label="Kondisi Barang" value={kondisi} onChange={setKondisi}>
            <option value="">Semua Kondisi</option>
            <option value="stok">Kondisi Baik</option>
            <option value="rusak">Kondisi Rusak</option>
          </StSelect>
          <label className="relative block w-full">
            <span className="sr-only">Cari retur</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nota atau barang" className={cx(stField, "pl-9 pr-3 placeholder:text-muted")} />
          </label>
          <button type="button" hidden={!canExport} onClick={download} disabled={loading || !filtered.length} className={cx(stBtnPrimary, "shrink-0")}>
            <Download className="size-4" aria-hidden="true" />
            Download Laporan
          </button>
        </div>
      </section>

      <DataState
        loading={loading}
        error={error}
        empty={!filtered.length}
        onRetry={() => setAttempt((a) => a + 1)}
        emptyTitle={rows.length ? "Tidak Ada Retur Yang Cocok" : "Belum Ada Retur"}
        emptyText={rows.length ? "Ubah filter atau kata kunci." : "Tidak ada retur di periode ini. Pilih periode lain."}
      >
        <section aria-label="Daftar Retur" className="min-w-0 rounded-[var(--radius-st-md)] border border-line bg-panel">
          <div className="min-w-0 overflow-x-auto">
            <table className="w-full min-w-[1240px] border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  {COLS.map((c, i) => (
                    <StSortTh key={c.key} k={c.key} label={c.label} sort={sort} onSort={setSort} right={"right" in c && c.right} className={cx(i === 0 && "pl-4", i === COLS.length - 1 && "pr-4")} />
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id} className="align-top">
                    <td className={cx(stDataTd, "num whitespace-nowrap pl-4 font-medium text-heading")}>{r.no}</td>
                    <td className={stDataTd}>
                      {r.trxId ? (
                        <button
                          type="button"
                          onClick={() => onDetail(r.trxId!)}
                          className="num min-h-11 whitespace-nowrap text-left font-medium text-ink underline underline-offset-2 hover:decoration-2 hover:text-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink lg:min-h-0"
                        >
                          {r.nota}
                        </button>
                      ) : (
                        r.nota
                      )}
                    </td>
                    <td className={cx(stDataTd, "num whitespace-nowrap")}>{fmtDateTime(r.waktu)}</td>
                    <td className={cx(stDataTd, "min-w-[240px]")}>
                      <ul className="space-y-1.5">
                        {r.items.map((i) => (
                          <li key={i.id}>
                            <span className="text-heading">
                              {i.qty} x {i.nama}
                            </span>{" "}
                            <Tag tone={i.kondisi === "rusak" ? "bad" : "ok"}>{KONDISI[i.kondisi]}</Tag>
                            {i.varian ? <span className="block text-xs text-muted">{i.varian}</span> : null}
                          </li>
                        ))}
                      </ul>
                    </td>
                    <td className={cx(stDataTd, "min-w-[160px] max-w-[260px] break-words")}>{r.alasan}</td>
                    <td className={cx(stDataTd, "whitespace-nowrap")}>{r.pelanggan}</td>
                    <td className={cx(stDataTd, "whitespace-nowrap")}>{r.cabang}</td>
                    <td className={cx(stDataTd, "whitespace-nowrap")}>
                      <span className="text-heading">{r.staf}</span>
                      {r.penyetuju !== "-" && r.penyetuju !== r.staf ? <span className="block text-xs text-muted">Disetujui {r.penyetuju}</span> : null}
                    </td>
                    <td className={cx(stDataTd, "whitespace-nowrap")}>{r.metode}</td>
                    <td className={cx(stDataTd, "num whitespace-nowrap pr-4 text-right font-medium text-heading")}>{rp(r.refund)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-semibold text-heading">
                  <td colSpan={3} className="whitespace-nowrap border-t border-line bg-canvas py-3 pl-4 pr-2.5">Total {num(filtered.length)} retur</td>
                  <td colSpan={6} className="border-t border-line bg-canvas px-2.5 py-3">
                    {num(unit("stok"))} unit kondisi baik, {num(unit("rusak"))} unit kondisi rusak
                  </td>
                  <td className="num whitespace-nowrap border-t border-line bg-canvas py-3 pl-2.5 pr-4 text-right">{rp(totalRefund)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          <StPagination page={current} pages={pages} total={filtered.length} size={size} noun="retur" onPage={setPage} onSize={setSize} />
        </section>
      </DataState>
      <p className="mt-3 text-xs leading-5 text-muted">*) Periode mengikuti tanggal retur, bukan tanggal penjualan. Uang kembali sudah termasuk bagian pajak.</p>
    </>
  );
}
