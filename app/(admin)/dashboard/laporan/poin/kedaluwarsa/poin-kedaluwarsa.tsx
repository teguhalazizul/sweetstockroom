"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { MessageCircle, Search } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { fmtDate, rp, waDisplay } from "@/lib/format";
import { waPengingatUrl, type TokoPoin } from "@/lib/poin";
import { DataState, cx } from "@/components/ui";
import { PageHead, Shell } from "@/components/dash/page-head";
import { StPagination, StPill, StSelect, stDataTd, stDataTh, stField } from "@/components/dash/st";

type Row = { customer_id: string; nama: string; whatsapp: string | null; poin: number; terakhir: string; kedaluwarsa: string | null };
type Toko = TokoPoin;

const DAY = 86_400_000;
const angka = (n: number) => new Intl.NumberFormat("id-ID").format(Math.round(n));

/** Sisa hari sampai poin hangus (dibulatkan ke atas; 0 = hangus hari ini) */
function sisaHari(iso: string | null) {
  if (!iso) return null;
  return Math.ceil((new Date(iso).getTime() - Date.now()) / DAY);
}

const FILTER = [
  { value: "30", label: "Hangus Dalam 30 Hari" },
  { value: "90", label: "Hangus Dalam 90 Hari" },
  { value: "semua", label: "Semua Saldo Poin" },
] as const;

/** Laporan > Poin > Poin Kedaluwarsa: saldo poin, tanggal hangus, dan kirim pengingat lewat WhatsApp */
export function PoinKedaluwarsa() {
  const [rows, setRows] = useState<Row[]>([]);
  const [toko, setToko] = useState<Toko | null>(null);
  const [hangus, setHangus] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<(typeof FILTER)[number]["value"]>("30");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);

  async function load() {
    setLoading(true);
    setError(null);
    const sb = supabaseBrowser();
    // hanguskan dulu yang sudah lewat, supaya daftar ini sama dengan saldo sebenarnya
    const h = await sb.rpc("hanguskan_poin");
    const [list, s] = await Promise.all([
      sb.rpc("poin_kedaluwarsa", { p_customer: null }),
      sb.from("store_settings").select("nama_toko,poin_nilai,poin_masa_berlaku").eq("id", 1).single(),
    ]);
    setLoading(false);
    const err = h.error ?? list.error ?? s.error;
    if (err) {
      return setError(
        err.code === "PGRST202" || err.code === "42703"
          ? "Fitur poin kedaluwarsa aktif setelah pembaruan database dijalankan."
          : errMsg(err),
      );
    }
    setHangus(Number(h.data ?? 0));
    setRows((list.data ?? []) as Row[]);
    setToko(s.data as Toko);
  }
  useEffect(() => {
    void load();
  }, []);

  const aktif = Number(toko?.poin_masa_berlaku ?? 0) > 0;
  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (n && !`${r.nama} ${r.whatsapp ?? ""}`.toLowerCase().includes(n)) return false;
      if (filter === "semua" || !aktif) return true;
      const d = sisaHari(r.kedaluwarsa);
      return d !== null && d <= Number(filter);
    });
  }, [rows, q, filter, aktif]);
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const shown = filtered.slice((page - 1) * size, page * size);
  const totalPoin = filtered.reduce((s, r) => s + r.poin, 0);

  return (
    <Shell>
      <PageHead title="Poin Kedaluwarsa" crumbs={["Laporan", "Poin"]} />

      {toko && !aktif ? (
        <div role="note" className="mb-4 rounded-[var(--radius-st-md)] border border-info bg-info-bg px-4 py-3 text-sm text-ink">
          <strong className="font-semibold">Masa berlaku poin belum diatur.</strong> Poin tidak pernah hangus. Atur di{" "}
          <Link href="/dashboard/pengaturan?tab=poin" className="font-medium underline underline-offset-2 hover:text-hover">
            Pengaturan, Poin Pelanggan
          </Link>
          . Daftar di bawah tetap bisa dipakai untuk mengirim info saldo poin.
        </div>
      ) : null}
      {hangus > 0 ? (
        <p role="status" className="mb-4 rounded-[var(--radius-st-md)] border border-line bg-panel px-4 py-3 text-sm">
          Poin {hangus} pelanggan baru saja hangus karena lewat masa berlaku. Rinciannya tercatat di buku poin.
        </p>
      ) : null}

      <section aria-label="Ringkasan" className="mb-4 rounded-[var(--radius-st-md)] border border-line bg-panel p-4">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
          <div>
            <dt className="text-xs text-muted">Pelanggan</dt>
            <dd className="num mt-0.5 text-lg font-bold text-heading">{angka(filtered.length)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Total Poin</dt>
            <dd className="num mt-0.5 text-lg font-bold text-heading">{angka(totalPoin)}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Nilai Poin</dt>
            <dd className="num mt-0.5 text-lg font-bold text-heading">{rp(totalPoin * Number(toko?.poin_nilai ?? 0))}</dd>
          </div>
        </dl>
        <p className="mt-3 border-t border-line pt-3 text-xs text-muted">
          {aktif
            ? `Poin hangus bila pelanggan tidak mendapat poin baru selama ${toko?.poin_masa_berlaku} bulan. Tombol Kirim Pengingat membuka WhatsApp dengan pesan yang sudah terisi.`
            : "Tombol Kirim Pengingat membuka WhatsApp dengan pesan saldo poin yang sudah terisi."}
        </p>
      </section>

      <section aria-label="Daftar Poin Pelanggan" className="min-w-0 rounded-[var(--radius-st-md)] border border-line bg-panel">
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          {aktif ? (
            <StSelect
              label="Tampilkan"
              value={filter}
              onChange={(v) => {
                setFilter(v as typeof filter);
                setPage(1);
              }}
              className="sm:w-64"
            >
              {FILTER.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </StSelect>
          ) : (
            <span />
          )}
          <label className="relative block w-full sm:w-80">
            <span className="sr-only">Cari pelanggan</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Cari Nama Atau WhatsApp"
              className={cx(stField, "pl-9 pr-3 placeholder:text-muted")}
            />
          </label>
        </div>
        <DataState
          loading={loading}
          error={error}
          empty={!filtered.length}
          onRetry={load}
          emptyTitle={rows.length ? "Tidak Ada Poin Yang Akan Hangus" : "Belum Ada Pelanggan Dengan Saldo Poin"}
          emptyText={rows.length && filter !== "semua" ? "Pilih Semua Saldo Poin untuk melihat semua pelanggan." : undefined}
        >
          <div className="min-w-0 overflow-x-auto border-t border-line">
            <table className="w-full min-w-[760px] border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <th className={cx(stDataTh, "pl-4")}>Nama</th>
                  <th className={stDataTh}>WhatsApp</th>
                  <th className={cx(stDataTh, "text-right")}>Saldo Poin</th>
                  <th className={stDataTh}>Terakhir Dapat Poin</th>
                  <th className={stDataTh}>Hangus</th>
                  <th className={cx(stDataTh, "pr-4 text-right")}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => {
                  const d = sisaHari(r.kedaluwarsa);
                  return (
                    <tr key={r.customer_id}>
                      <td className={cx(stDataTd, "pl-4")}>
                        <Link href={`/dashboard/pelanggan/${r.customer_id}`} className="font-medium text-heading hover:underline hover:text-hover">
                          {r.nama}
                        </Link>
                      </td>
                      <td className={cx(stDataTd, "num whitespace-nowrap")}>{r.whatsapp ? waDisplay(r.whatsapp) : "-"}</td>
                      <td className={cx(stDataTd, "num text-right font-semibold")}>{angka(r.poin)}</td>
                      <td className={cx(stDataTd, "whitespace-nowrap")}>{fmtDate(r.terakhir)}</td>
                      <td className={cx(stDataTd, "whitespace-nowrap")}>
                        {r.kedaluwarsa ? (
                          <span className="flex items-center gap-2">
                            {fmtDate(r.kedaluwarsa)}
                            {d !== null && d <= 30 ? <StPill tone="warn">{d <= 0 ? "Hari Ini" : `${d} Hari Lagi`}</StPill> : null}
                          </span>
                        ) : (
                          <span className="text-muted">Tidak Hangus</span>
                        )}
                      </td>
                      <td className={cx(stDataTd, "pr-4 text-right")}>
                        {r.whatsapp && toko ? (
                          <a
                            href={waPengingatUrl(r, toko)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap text-sm font-medium text-ink underline underline-offset-2 hover:decoration-2 hover:text-hover lg:min-h-0"
                          >
                            <MessageCircle className="size-4" aria-hidden="true" />
                            Kirim Pengingat
                          </a>
                        ) : (
                          <span className="text-xs text-muted">Tanpa WhatsApp</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <StPagination page={page} pages={pages} total={filtered.length} size={size} noun="pelanggan" onPage={setPage} onSize={(n) => (setSize(n), setPage(1))} />
        </DataState>
      </section>
    </Shell>
  );
}
