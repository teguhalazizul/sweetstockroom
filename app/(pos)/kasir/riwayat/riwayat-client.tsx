"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { rp, fmtDate, fmtDateTimeSec, todayWIB, addDays, wibRange } from "@/lib/format";
import { DataState, Input, PayStatusTag, Segmented, Select, Table, cx, td, tdR, th, thR } from "@/components/ui";
import { StPagination } from "@/components/dash/st";
import { TransactionDetail } from "@/components/trx/transaction-detail";

type Row = {
  id: string;
  no_nota: string;
  created_at: string;
  total: number;
  sisa: number;
  status: string;
  status_bayar: string;
  kasir_id: string;
  customers: { nama: string } | null;
  /** nama dari tab Nama Saja, tidak tersimpan sebagai pelanggan */
  nama_pelanggan: string | null;
  kasir: { nama: string } | null;
  penjual: { nama: string } | null;
  payments: { metode: string; jumlah: number; tipe_metode: string; jenis: string }[];
  transaction_items: { qty: number }[];
};

export function RiwayatKasir({ canCancel }: { canCancel: boolean }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<"semua" | "selesai" | "batal">("semua");
  const [penjual, setPenjual] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const permintaan = useRef(0);
  // Riwayat kasir hanya bulan berjalan; bulan sebelumnya ada di Dashboard › Laporan
  const today = todayWIB();
  const awalBulan = `${today.slice(0, 8)}01`;
  const kemarin = addDays(today, -1);
  const [periode, setPeriode] = useState<"hari_ini" | "kemarin" | "bulan_ini" | "tanggal">("hari_ini");
  const [tanggal, setTanggal] = useState(today);
  const range =
    periode === "hari_ini"
      ? { a: today, b: today }
      : periode === "kemarin"
        ? { a: kemarin, b: kemarin }
        : periode === "bulan_ini"
          ? { a: awalBulan, b: today }
          : { a: tanggal, b: tanggal };

  async function load() {
    // Periode bisa diganti saat data lama masih dimuat: hanya permintaan terakhir yang dipakai
    const nomor = ++permintaan.current;
    setLoading(true);
    setError(null);
    const { from, to } = wibRange(range.a, range.b);
    const semua: Row[] = [];
    // Supabase membatasi 1.000 baris per permintaan
    for (let off = 0; ; off += 1000) {
      const { data, error } = await supabaseBrowser()
        .from("transactions")
        .select("id,no_nota,created_at,total,sisa,status,status_bayar,kasir_id,nama_pelanggan,customers(nama),kasir:profiles!transactions_kasir_id_fkey(nama),penjual:profiles!transactions_penjual_id_fkey(nama),payments(metode,jumlah,tipe_metode,jenis),transaction_items(qty)")
        .gte("created_at", from)
        .lt("created_at", to)
        .order("created_at", { ascending: false })
        .order("id")
        .range(off, off + 999);
      if (nomor !== permintaan.current) return;
      if (error) {
        setLoading(false);
        return setError(errMsg(error));
      }
      semua.push(...((data ?? []) as unknown as Row[]));
      if (!data || data.length < 1000) break;
    }
    setLoading(false);
    setRows(semua);
  }
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range.a, range.b]);
  const judulPeriode = range.a === range.b ? (range.a === today ? "Hari Ini" : fmtDate(`${range.a}T12:00:00+07:00`)) : "Bulan Ini";

  // transaksi tanpa penjual tercatat atas nama kasirnya
  const namaPenjual = (r: Row) => r.penjual?.nama ?? r.kasir?.nama ?? "-";
  const daftarPenjual = useMemo(() => [...new Set(rows.map(namaPenjual))].sort((a, b) => a.localeCompare(b, "id")), [rows]);

  const filtered = useMemo(
    () =>
      rows.filter(
        (r) =>
          (tab === "semua" ? true : tab === "batal" ? r.status === "batal" : r.status === "selesai") &&
          (!penjual || namaPenjual(r) === penjual) &&
          (!q || r.no_nota.toLowerCase().includes(q.toLowerCase()) || (r.customers?.nama ?? r.nama_pelanggan ?? "").toLowerCase().includes(q.toLowerCase())),
      ),
    [rows, q, tab, penjual],
  );

  useEffect(() => setPage(1), [q, tab, penjual, size, range.a, range.b]);
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const current = Math.min(page, pages);
  const tampil = filtered.slice((current - 1) * size, current * size);

  const ok = rows.filter((r) => r.status === "selesai");
  const tunai = ok.flatMap((r) => r.payments).filter((p) => p.tipe_metode === "tunai").reduce((s, p) => s + Number(p.jumlah), 0);
  const nonTunai = ok.flatMap((r) => r.payments).filter((p) => p.tipe_metode !== "tunai").reduce((s, p) => s + Number(p.jumlah), 0);

  return (
    <main className="mx-auto w-full max-w-6xl p-3 sm:p-4">
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="text-lg font-semibold">Riwayat Transaksi {judulPeriode}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            label="Periode"
            value={periode}
            onChange={setPeriode}
            options={[
              { value: "hari_ini", label: "Hari Ini" },
              // tanggal 1: kemarin sudah bulan lalu
              ...(kemarin >= awalBulan ? [{ value: "kemarin" as const, label: "Kemarin" }] : []),
              { value: "bulan_ini", label: "Bulan Ini" },
            ]}
          />
          <Input
            type="date"
            aria-label="Pilih Tanggal Di Bulan Ini"
            min={awalBulan}
            max={today}
            value={periode === "tanggal" ? tanggal : ""}
            onChange={(e) => {
              const v = e.target.value;
              if (!v || v < awalBulan || v > today) return;
              setTanggal(v);
              setPeriode("tanggal");
            }}
            className="w-auto"
          />
        </div>
      </div>
      <dl className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ["Transaksi", String(ok.length)],
          ["Penjualan", rp(ok.reduce((s, r) => s + Number(r.total), 0))],
          ["Diterima Tunai", rp(tunai)],
          ["Diterima Non-Tunai", rp(nonTunai)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-[var(--radius-ui)] border border-line bg-panel px-3 py-2">
            <dt className="text-xs text-muted">{k}</dt>
            <dd className="num text-base font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari no. transaksi atau nama pelanggan" aria-label="Cari Transaksi" className="sm:max-w-xs" />
        <Segmented
          label="Filter Status"
          value={tab}
          onChange={setTab}
          options={[
            { value: "semua", label: "Semua" },
            { value: "selesai", label: "Selesai" },
            { value: "batal", label: "Batal" },
          ]}
        />
        <Select value={penjual} onChange={(e) => setPenjual(e.target.value)} aria-label="Filter Staff" className="sm:w-48">
          <option value="">Semua Staff</option>
          {daftarPenjual.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </Select>
      </div>
      <DataState
        loading={loading}
        error={error}
        empty={!filtered.length}
        onRetry={load}
        emptyTitle={rows.length ? "Tidak Ada Yang Cocok" : `Belum Ada Transaksi ${judulPeriode}`}
      >
        <Table>
          <thead>
            <tr>
              <th className={th}>Tanggal</th>
              <th className={th}>No. Transaksi</th>
              <th className={th}>Pelanggan</th>
              <th className={th}>Staff</th>
              <th className={thR}>Item</th>
              <th className={th}>Metode Pembayaran</th>
              <th className={thR}>Total</th>
              <th className={th}>Status</th>
            </tr>
          </thead>
          <tbody>
            {tampil.map((r) => (
              <tr key={r.id} className="hv-row transition-colors">
                <td className={cx(td, "num whitespace-nowrap")}>{fmtDateTimeSec(r.created_at)}</td>
                <td className={td}>
                  <button type="button" onClick={() => setOpen(r.id)} className="num whitespace-nowrap font-medium underline underline-offset-2 hover:text-hover">
                    {r.no_nota}
                  </button>
                </td>
                <td className={td}>{r.customers?.nama ?? r.nama_pelanggan ?? "Umum"}</td>
                <td className={td}>{namaPenjual(r)}</td>
                <td className={tdR}>{r.transaction_items.reduce((s, i) => s + i.qty, 0)}</td>
                <td className={td}>{[...new Set(r.payments.map((p) => p.metode))].join(", ") || "-"}</td>
                <td className={tdR}>{rp(r.total)}</td>
                <td className={td}>
                  <PayStatusTag status={r.status_bayar} trxStatus={r.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
        <StPagination page={current} pages={pages} total={filtered.length} size={size} noun="transaksi" onPage={setPage} onSize={setSize} />
      </DataState>
      <TransactionDetail id={open} onClose={() => setOpen(null)} canCancel={canCancel} onChanged={load} />
    </main>
  );
}
