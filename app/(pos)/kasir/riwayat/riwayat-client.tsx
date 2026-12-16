"use client";

import { useEffect, useMemo, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { rp, fmtTime, todayWIB, wibRange } from "@/lib/format";
import { DataState, Input, PayStatusTag, Segmented, Select, Table, td, tdR, th, thR } from "@/components/ui";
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

  async function load() {
    setLoading(true);
    setError(null);
    const today = todayWIB();
    const { from, to } = wibRange(today, today);
    const { data, error } = await supabaseBrowser()
      .from("transactions")
      .select("id,no_nota,created_at,total,sisa,status,status_bayar,kasir_id,customers(nama),kasir:profiles!transactions_kasir_id_fkey(nama),penjual:profiles!transactions_penjual_id_fkey(nama),payments(metode,jumlah,tipe_metode,jenis),transaction_items(qty)")
      .gte("created_at", from)
      .lt("created_at", to)
      .order("created_at", { ascending: false });
    setLoading(false);
    if (error) return setError(errMsg(error));
    setRows((data ?? []) as unknown as Row[]);
  }
  useEffect(() => {
    void load();
  }, []);

  // transaksi tanpa penjual tercatat atas nama kasirnya
  const namaPenjual = (r: Row) => r.penjual?.nama ?? r.kasir?.nama ?? "-";
  const daftarPenjual = useMemo(() => [...new Set(rows.map(namaPenjual))].sort((a, b) => a.localeCompare(b, "id")), [rows]);

  const filtered = useMemo(
    () =>
      rows.filter(
        (r) =>
          (tab === "semua" ? true : tab === "batal" ? r.status === "batal" : r.status === "selesai") &&
          (!penjual || namaPenjual(r) === penjual) &&
          (!q || r.no_nota.toLowerCase().includes(q.toLowerCase()) || r.customers?.nama.toLowerCase().includes(q.toLowerCase())),
      ),
    [rows, q, tab, penjual],
  );

  const ok = rows.filter((r) => r.status === "selesai");
  const tunai = ok.flatMap((r) => r.payments).filter((p) => p.tipe_metode === "tunai").reduce((s, p) => s + Number(p.jumlah), 0);
  const nonTunai = ok.flatMap((r) => r.payments).filter((p) => p.tipe_metode !== "tunai").reduce((s, p) => s + Number(p.jumlah), 0);

  return (
    <main className="mx-auto w-full max-w-6xl p-3 sm:p-4">
      <h1 className="mb-3 text-lg font-semibold">Riwayat transaksi hari ini</h1>
      <dl className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ["Transaksi", String(ok.length)],
          ["Penjualan", rp(ok.reduce((s, r) => s + Number(r.total), 0))],
          ["Diterima tunai", rp(tunai)],
          ["Diterima non-tunai", rp(nonTunai)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-[var(--radius-ui)] border border-line bg-panel px-3 py-2">
            <dt className="text-xs text-muted">{k}</dt>
            <dd className="num text-base font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nomor nota atau nama pelanggan" aria-label="Cari transaksi" className="sm:max-w-xs" />
        <Segmented
          label="Filter status"
          value={tab}
          onChange={setTab}
          options={[
            { value: "semua", label: "Semua" },
            { value: "selesai", label: "Selesai" },
            { value: "batal", label: "Batal" },
          ]}
        />
        <Select value={penjual} onChange={(e) => setPenjual(e.target.value)} aria-label="Filter penjual" className="sm:w-48">
          <option value="">Semua penjual</option>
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
        emptyTitle={rows.length ? "Tidak ada yang cocok" : "Belum ada transaksi hari ini"}
      >
        <Table>
          <thead>
            <tr>
              <th className={th}>Jam</th>
              <th className={th}>No. Nota</th>
              <th className={th}>Pelanggan</th>
              <th className={th}>Penjual</th>
              <th className={thR}>Item</th>
              <th className={th}>Metode</th>
              <th className={thR}>Total</th>
              <th className={th}>Status</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => (
              <tr key={r.id} className="hover:bg-cream/60">
                <td className={td}>{fmtTime(r.created_at)}</td>
                <td className={td}>
                  <button type="button" onClick={() => setOpen(r.id)} className="num font-medium underline underline-offset-2">
                    {r.no_nota}
                  </button>
                </td>
                <td className={td}>{r.customers?.nama ?? "Umum"}</td>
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
      </DataState>
      <TransactionDetail id={open} onClose={() => setOpen(null)} canCancel={canCancel} onChanged={load} />
    </main>
  );
}
