"use client";

import { useCallback, useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { fmtDateTime, rp } from "@/lib/format";
import { Button, DataState, Input, PayStatusTag, Select, Table, td, tdR, th, thR } from "@/components/ui";
import { PageHead, PeriodFilter, Shell, usePeriod } from "@/components/dash/page-head";
import { TransactionDetail } from "@/components/trx/transaction-detail";

type Row = {
  id: string;
  no_nota: string;
  created_at: string;
  total: number;
  sisa: number;
  status: string;
  status_bayar: string;
  customers: { nama: string } | null;
  kasir: { nama: string } | null;
  payments: { metode: string }[];
};

const PAGE = 50;

export function TransactionList() {
  const p = usePeriod("hari_ini");
  const [kasirs, setKasirs] = useState<{ id: string; nama: string }[]>([]);
  const [methods, setMethods] = useState<string[]>([]);
  const [kasir, setKasir] = useState("");
  const [metode, setMetode] = useState("");
  const [bayar, setBayar] = useState("");
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<string | null>(null);
  const { from, to } = p.range;

  useEffect(() => {
    const sb = supabaseBrowser();
    void sb.from("profiles").select("id,nama").order("nama").then(({ data }) => setKasirs(data ?? []));
    void sb.from("payment_methods").select("nama").order("urutan").then(({ data }) => setMethods((data ?? []).map((m) => m.nama as string)));
  }, []);

  const load = useCallback(
    async (offset = 0) => {
      setLoading(offset === 0);
      setError(null);
      let query = supabaseBrowser()
        .from("transactions")
        .select(
          `id,no_nota,created_at,total,sisa,status,status_bayar,customers(nama),kasir:profiles!transactions_kasir_id_fkey(nama),payments${metode ? "!inner" : ""}(metode)`,
        )
        .gte("created_at", from)
        .lt("created_at", to)
        .order("created_at", { ascending: false })
        .range(offset, offset + PAGE - 1);
      if (kasir) query = query.eq("kasir_id", kasir);
      if (metode) query = query.eq("payments.metode", metode);
      if (bayar) query = query.eq("status_bayar", bayar);
      if (status) query = query.eq("status", status);
      const nota = q.trim().replace(/[,()*%\\]/g, "");
      if (nota) query = query.ilike("no_nota", `%${nota}%`);
      const { data, error } = await query;
      setLoading(false);
      if (error) return setError(errMsg(error));
      const list = (data ?? []) as unknown as Row[];
      setRows((r) => (offset === 0 ? list : [...r, ...list]));
      setMore(list.length === PAGE);
    },
    [from, to, kasir, metode, bayar, status, q],
  );

  useEffect(() => {
    const t = setTimeout(() => void load(0), 250);
    return () => clearTimeout(t);
  }, [load]);

  const aktif = rows.filter((r) => r.status === "selesai");

  return (
    <Shell>
      <PageHead title="Transaksi">
        <PeriodFilter p={p} />
      </PageHead>
      <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari no. nota" aria-label="Cari nomor nota" />
        <Select value={kasir} onChange={(e) => setKasir(e.target.value)} aria-label="Filter kasir">
          <option value="">Semua kasir</option>
          {kasirs.map((k) => (
            <option key={k.id} value={k.id}>
              {k.nama}
            </option>
          ))}
        </Select>
        <Select value={metode} onChange={(e) => setMetode(e.target.value)} aria-label="Filter metode bayar">
          <option value="">Semua metode</option>
          {methods.map((m) => (
            <option key={m}>{m}</option>
          ))}
        </Select>
        <Select value={bayar} onChange={(e) => setBayar(e.target.value)} aria-label="Filter status bayar">
          <option value="">Lunas & belum lunas</option>
          <option value="lunas">Lunas</option>
          <option value="belum_lunas">Belum lunas</option>
        </Select>
        <Select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter status transaksi">
          <option value="">Selesai & batal</option>
          <option value="selesai">Selesai</option>
          <option value="batal">Batal</option>
        </Select>
      </div>

      <p className="mb-2 text-sm text-muted">
        Menampilkan {rows.length} transaksi{more ? " (ada lagi)" : ""} · total selesai <span className="num font-medium text-ink">{rp(aktif.reduce((s, r) => s + Number(r.total), 0))}</span>
      </p>

      <DataState loading={loading} error={error} empty={!rows.length} onRetry={() => load(0)} emptyTitle="Tidak ada transaksi" emptyText="Ubah periode atau filter.">
        <Table>
          <thead>
            <tr>
              <th className={th}>No. Nota</th>
              <th className={th}>Waktu</th>
              <th className={th}>Pelanggan</th>
              <th className={th}>Kasir</th>
              <th className={th}>Metode</th>
              <th className={thR}>Total</th>
              <th className={thR}>Sisa</th>
              <th className={th}>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className={r.status === "batal" ? "text-muted" : ""}>
                <td className={td}>
                  <button type="button" onClick={() => setDetail(r.id)} className="num min-h-10 font-medium underline underline-offset-2">
                    {r.no_nota}
                  </button>
                </td>
                <td className={td}>{fmtDateTime(r.created_at)}</td>
                <td className={td}>{r.customers?.nama ?? "Umum"}</td>
                <td className={td}>{r.kasir?.nama ?? "-"}</td>
                <td className={td}>{[...new Set(r.payments.map((x) => x.metode))].join(", ") || "-"}</td>
                <td className={tdR}>{rp(r.total)}</td>
                <td className={tdR}>{Number(r.sisa) > 0 ? rp(r.sisa) : "-"}</td>
                <td className={td}>
                  <PayStatusTag status={r.status_bayar} trxStatus={r.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
        {more ? (
          <div className="mt-3 flex justify-center">
            <Button onClick={() => load(rows.length)}>Muat lebih banyak</Button>
          </div>
        ) : null}
      </DataState>
      <TransactionDetail id={detail} onClose={() => setDetail(null)} canCancel pelunasanHref="/kasir/pelunasan" onChanged={() => load(0)} />
    </Shell>
  );
}
