"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { addDays, fmtDate, fmtDateTime, num, rp } from "@/lib/format";
import { DataState, Segmented, Table, Tag, cx, td, tdR, th, thR } from "@/components/ui";
import { PageHead, PeriodFilter, Shell, usePeriod } from "@/components/dash/page-head";
import { DailyBarChart } from "@/components/dash/bar-chart";
import { TransactionDetail } from "@/components/trx/transaction-detail";
import { DataTransaksi } from "./data-transaksi";
import { LaporanRetur } from "./retur";
import { StSelect, StSortTh, type SortState } from "@/components/dash/st";

const TABS = [
  { value: "transaksi", label: "Data Transaksi" },
  { value: "retur", label: "Retur" },
  { value: "penjualan", label: "Penjualan Harian" },
  { value: "produk", label: "Penjualan Barang" },
  { value: "kategori", label: "Penjualan Kategori" },
  { value: "kasir", label: "Penjualan Kasir" },
  { value: "penjual", label: "Penjualan Penjual" },
  { value: "metode", label: "Penjualan Metode Pembayaran" },
  { value: "hutang", label: "Hutang Supplier" },
  { value: "shift", label: "Shift Kasir" },
] as const;
type Tab = (typeof TABS)[number]["value"];

/** sort: nilai untuk mengurutkan; kolom tanpa sort tidak bisa diklik */
type Col<T> = { label: string; right?: boolean; cell: (r: T) => ReactNode; total?: (rows: T[]) => ReactNode; sort?: (r: T) => number | string };

function ReportTable<T>({ rows, cols, rowKey }: { rows: T[]; cols: Col<T>[]; rowKey: (r: T, i: number) => string }) {
  const hasTotal = cols.some((c) => c.total);
  // kosong = urutan asli dari laporan
  const [sort, setSort] = useState<SortState<string>>({ key: "", dir: 1 });
  const sorted = useMemo(() => {
    const f = cols.find((c) => c.label === sort.key)?.sort;
    if (!f) return rows;
    return [...rows].sort((a, b) => {
      const x = f(a);
      const y = f(b);
      const d = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "id");
      return d * sort.dir;
    });
  }, [rows, cols, sort]);
  return (
    <Table>
      <thead>
        <tr>
          {cols.map((c) =>
            c.sort ? (
              <StSortTh key={c.label} k={c.label} label={c.label} sort={sort} onSort={setSort} right={c.right} className="px-4" />
            ) : (
              <th key={c.label} className={c.right ? thR : th}>
                {c.label}
              </th>
            ),
          )}
        </tr>
      </thead>
      <tbody>
        {sorted.map((r, i) => (
          <tr key={rowKey(r, i)}>
            {cols.map((c) => (
              <td key={c.label} className={c.right ? tdR : td}>
                {c.cell(r)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
      {hasTotal ? (
        <tfoot>
          <tr className="font-semibold">
            {cols.map((c, i) => (
              <td key={c.label} className={c.right ? tdR : td}>
                {c.total ? c.total(rows) : i === 0 ? "Total" : ""}
              </td>
            ))}
          </tr>
        </tfoot>
      ) : null}
    </Table>
  );
}

const sum = <T,>(rows: T[], f: (r: T) => number | string) => rows.reduce((s, r) => s + Number(f(r) ?? 0), 0);

type Daily = { tanggal: string; transaksi: number; kotor: number; diskon: number; bersih: number; hpp: number; laba: number };
type Item = { variant_id: string; nama: string; label: string | null; kategori: string | null; qty: number; kotor: number; bersih: number; hpp: number; laba: number };
type Cat = { kategori: string; qty: number; bersih: number; hpp: number; laba: number };
type Method = { metode: string; jenis: string; transaksi: number; jumlah: number };
type Cashier = { kasir_id: string; nama: string | null; transaksi: number; bersih: number };
type Seller = { penjual_id: string; nama: string | null; transaksi: number; bersih: number };
type Hutang = { id: string; no_pembelian: string; tanggal: string; jatuh_tempo: string | null; total: number; dibayar: number; sisa: number; suppliers: { nama: string } | null };
type Shift = {
  id: string;
  dibuka: string;
  ditutup: string | null;
  kas_awal: number;
  kas_seharusnya: number | null;
  kas_akhir_fisik: number | null;
  catatan: string | null;
  profiles: { nama: string } | null;
};

const JENIS: Record<string, string> = { bayar: "Pembayaran", pelunasan: "Pelunasan", refund: "Retur" };

export function Reports({ initialTab }: { initialTab: string }) {
  const [tab, setTab] = useState<Tab>((TABS.find((t) => t.value === initialTab)?.value ?? "penjualan") as Tab);
  const p = usePeriod("bulan_ini");
  const { from, to } = p.range;
  const [data, setData] = useState<unknown[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<string | null>(null);
  /** naik setiap transaksi berubah lewat detail, supaya laporan Retur dimuat ulang */
  const [versi, setVersi] = useState(0);

  // Pindah laporan lewat sidebar (?tab=...) tanpa memuat ulang halaman
  const urlTab = useSearchParams().get("tab") ?? initialTab;
  useEffect(() => {
    const t = TABS.find((x) => x.value === urlTab)?.value;
    if (t && t !== tab) {
      setTab(t);
      setData([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlTab]);

  const load = useCallback(async () => {
    if (tab === "transaksi" || tab === "retur") return; // dimuat sendiri oleh komponennya
    setLoading(true);
    setError(null);
    const sb = supabaseBrowser();
    const args = { p_from: from, p_to: to };
    const res =
      tab === "hutang"
        ? await sb
            .from("purchases")
            .select("id,no_pembelian,tanggal,jatuh_tempo,total,dibayar,sisa,suppliers(nama)")
            .eq("status", "selesai")
            .gt("sisa", 0)
            .order("jatuh_tempo", { ascending: true, nullsFirst: false })
        : tab === "penjualan"
        ? await sb.rpc("report_daily", args)
        : tab === "produk"
          ? await sb.rpc("report_items", args)
          : tab === "kategori"
            ? await sb.rpc("report_categories", args)
            : tab === "metode"
              ? await sb.rpc("report_methods", args)
              : tab === "kasir"
                ? await sb.rpc("report_cashiers", args)
                : tab === "penjual"
                ? await sb.rpc("report_penjual", args)
                : await sb
                      .from("shifts")
                      .select("id,dibuka,ditutup,kas_awal,kas_seharusnya,kas_akhir_fisik,catatan,profiles(nama)")
                      .gte("dibuka", from)
                      .lt("dibuka", to)
                      .order("dibuka", { ascending: false });
    setLoading(false);
    if (res.error)
      return setError(
        tab === "penjual" && res.error.code === "PGRST202"
          ? "Laporan penjual aktif setelah pembaruan database fitur penjual dijalankan."
          : errMsg(res.error),
      );
    setData((res.data ?? []) as unknown[]);
  }, [tab, from, to, p.dates.from, p.dates.to]);

  useEffect(() => {
    void load();
  }, [load]);

  function changeTab(t: Tab) {
    setTab(t);
    setData([]);
    window.history.replaceState(null, "", `?tab=${t}`);
  }

  const periodic = tab !== "hutang";

  let body: ReactNode = null;
  if (tab === "penjualan") {
    const rows = data as Daily[];
    const map = new Map(rows.map((r) => [r.tanggal, Number(r.bersih)]));
    const days: { tanggal: string; nilai: number }[] = [];
    for (let d = p.dates.from; d <= p.dates.to; d = addDays(d, 1)) days.push({ tanggal: d, nilai: map.get(d) ?? 0 });
    body = (
      <>
        {days.length > 1 ? (
          <div className="mb-4 rounded-[var(--radius-ui)] border border-line bg-panel p-4">
            <h2 className="mb-2 text-sm font-semibold">Penjualan Bersih Per Hari</h2>
            <DailyBarChart data={days} label="Grafik Penjualan Bersih Per Hari" />
          </div>
        ) : null}
        <ReportTable<Daily>
          rows={rows}
          rowKey={(r) => r.tanggal}
          cols={[
            { label: "Tanggal", cell: (r) => fmtDate(r.tanggal) },
            { label: "Transaksi", right: true, cell: (r) => num(r.transaksi), total: (x) => num(sum(x, (r) => r.transaksi)) },
            { label: "Penjualan Kotor", right: true, cell: (r) => rp(r.kotor), total: (x) => rp(sum(x, (r) => r.kotor)) },
            { label: "Diskon", right: true, cell: (r) => rp(r.diskon), total: (x) => rp(sum(x, (r) => r.diskon)) },
            { label: "Penjualan Bersih", right: true, cell: (r) => rp(r.bersih), total: (x) => rp(sum(x, (r) => r.bersih)) },
          ]}
        />
      </>
    );
  } else if (tab === "produk") {
    body = (
      <ReportTable<Item>
        rows={data as Item[]}
        rowKey={(r, i) => r.variant_id ?? String(i)}
        cols={[
          { label: "Produk", sort: (r) => `${r.nama} ${r.label ?? ""}`, cell: (r) => (<><span className="font-medium">{r.nama}</span>{r.label ? <span className="block text-xs text-muted">{r.label}</span> : null}</>) },
          { label: "Kategori", sort: (r) => r.kategori ?? "", cell: (r) => r.kategori ?? "-" },
          { label: "Qty", right: true, sort: (r) => Number(r.qty), cell: (r) => num(r.qty), total: (x) => num(sum(x, (r) => r.qty)) },
          { label: "Kotor", right: true, sort: (r) => Number(r.kotor), cell: (r) => rp(r.kotor), total: (x) => rp(sum(x, (r) => r.kotor)) },
          { label: "Bersih", right: true, sort: (r) => Number(r.bersih), cell: (r) => rp(r.bersih), total: (x) => rp(sum(x, (r) => r.bersih)) },
          { label: "HPP", right: true, sort: (r) => Number(r.hpp), cell: (r) => rp(r.hpp), total: (x) => rp(sum(x, (r) => r.hpp)) },
          { label: "Laba Kotor", right: true, sort: (r) => Number(r.laba), cell: (r) => rp(r.laba), total: (x) => rp(sum(x, (r) => r.laba)) },
        ]}
      />
    );
  } else if (tab === "kategori") {
    body = (
      <ReportTable<Cat>
        rows={data as Cat[]}
        rowKey={(r) => r.kategori}
        cols={[
          { label: "Kategori", sort: (r) => r.kategori, cell: (r) => r.kategori },
          { label: "Qty", right: true, sort: (r) => Number(r.qty), cell: (r) => num(r.qty), total: (x) => num(sum(x, (r) => r.qty)) },
          { label: "Penjualan Bersih", right: true, sort: (r) => Number(r.bersih), cell: (r) => rp(r.bersih), total: (x) => rp(sum(x, (r) => r.bersih)) },
          { label: "HPP", right: true, sort: (r) => Number(r.hpp), cell: (r) => rp(r.hpp), total: (x) => rp(sum(x, (r) => r.hpp)) },
          { label: "Laba Kotor", right: true, sort: (r) => Number(r.laba), cell: (r) => rp(r.laba), total: (x) => rp(sum(x, (r) => r.laba)) },
        ]}
      />
    );
  } else if (tab === "metode") {
    body = (
      <>
        <p className="mb-3 text-sm text-muted">Dihitung dari tanggal uang diterima, termasuk pelunasan transaksi lama.</p>
        <ReportTable<Method>
          rows={data as Method[]}
          rowKey={(r) => `${r.metode}-${r.jenis}`}
          cols={[
            { label: "Metode", sort: (r) => r.metode, cell: (r) => r.metode },
            { label: "Jenis", sort: (r) => JENIS[r.jenis] ?? r.jenis, cell: (r) => JENIS[r.jenis] ?? r.jenis },
            { label: "Transaksi", right: true, sort: (r) => Number(r.transaksi), cell: (r) => num(r.transaksi) },
            { label: "Jumlah Diterima", right: true, sort: (r) => Number(r.jumlah), cell: (r) => rp(r.jumlah), total: (x) => rp(sum(x, (r) => r.jumlah)) },
          ]}
        />
      </>
    );
  } else if (tab === "kasir") {
    body = (
      <ReportTable<Cashier>
        rows={data as Cashier[]}
        rowKey={(r) => r.kasir_id}
        cols={[
          { label: "Kasir", sort: (r) => r.nama ?? "", cell: (r) => r.nama ?? "-" },
          { label: "Transaksi", right: true, sort: (r) => Number(r.transaksi), cell: (r) => num(r.transaksi), total: (x) => num(sum(x, (r) => r.transaksi)) },
          { label: "Penjualan Bersih", right: true, sort: (r) => Number(r.bersih), cell: (r) => rp(r.bersih), total: (x) => rp(sum(x, (r) => r.bersih)) },
        ]}
      />
    );
  } else if (tab === "penjual") {
    body = (
      <>
        <p className="mb-3 text-sm text-muted">Penjualan dihitung atas nama karyawan yang dipilih sebagai penjual di layar kasir. Transaksi sebelum fitur ini ada tercatat atas nama akun kasirnya.</p>
        <ReportTable<Seller>
          rows={data as Seller[]}
          rowKey={(r) => r.penjual_id}
          cols={[
            { label: "Penjual", sort: (r) => r.nama ?? "", cell: (r) => r.nama ?? "-" },
            { label: "Transaksi", right: true, sort: (r) => Number(r.transaksi), cell: (r) => num(r.transaksi), total: (x) => num(sum(x, (r) => r.transaksi)) },
            { label: "Penjualan Bersih", right: true, sort: (r) => Number(r.bersih), cell: (r) => rp(r.bersih), total: (x) => rp(sum(x, (r) => r.bersih)) },
          ]}
        />
        <PenjualLog from={from} to={to} />
      </>
    );
  } else if (tab === "hutang") {
    const today = new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
    body = (
      <ReportTable<Hutang>
        rows={data as Hutang[]}
        rowKey={(r) => r.id}
        cols={[
          {
            label: "No. Pembelian",
            cell: (r) => (
              <Link href={`/dashboard/pembelian?filter=hutang&baru=${r.id}`} className="num font-medium underline underline-offset-2 hover:text-hover">
                {r.no_pembelian}
              </Link>
            ),
          },
          { label: "Tanggal", cell: (r) => fmtDate(r.tanggal) },
          { label: "Supplier", cell: (r) => r.suppliers?.nama ?? "-" },
          {
            label: "Jatuh Tempo",
            cell: (r) => (r.jatuh_tempo ? (r.jatuh_tempo < today ? <Tag tone="bad">{fmtDate(r.jatuh_tempo)}</Tag> : fmtDate(r.jatuh_tempo)) : "-"),
          },
          { label: "Total", right: true, cell: (r) => rp(r.total) },
          { label: "Dibayar", right: true, cell: (r) => rp(r.dibayar) },
          { label: "Sisa", right: true, cell: (r) => <span className="font-medium text-warn">{rp(r.sisa)}</span>, total: (x) => rp(sum(x, (r) => r.sisa)) },
        ]}
      />
    );
  } else {
    body = (
      <ReportTable<Shift>
        rows={data as Shift[]}
        rowKey={(r) => r.id}
        cols={[
          { label: "Kasir", cell: (r) => r.profiles?.nama ?? "-" },
          { label: "Dibuka", cell: (r) => fmtDateTime(r.dibuka) },
          { label: "Ditutup", cell: (r) => (r.ditutup ? fmtDateTime(r.ditutup) : <Tag tone="ok">Masih Buka</Tag>) },
          { label: "Kas Awal", right: true, cell: (r) => rp(r.kas_awal) },
          { label: "Kas Seharusnya", right: true, cell: (r) => (r.kas_seharusnya !== null ? rp(r.kas_seharusnya) : "-") },
          { label: "Kas Fisik", right: true, cell: (r) => (r.kas_akhir_fisik !== null ? rp(r.kas_akhir_fisik) : "-") },
          {
            label: "Selisih",
            right: true,
            cell: (r) => {
              if (r.kas_akhir_fisik === null || r.kas_seharusnya === null) return "-";
              const d = Number(r.kas_akhir_fisik) - Number(r.kas_seharusnya);
              return d === 0 ? <Tag tone="ok">Pas</Tag> : <Tag tone={d < 0 ? "bad" : "warn"}>{d > 0 ? `+${rp(d)}` : `-${rp(-d)}`}</Tag>;
            },
          },
          { label: "Catatan", cell: (r) => r.catatan ?? "-" },
        ]}
      />
    );
  }

  return (
    <Shell>
      <PageHead title={TABS.find((t) => t.value === tab)?.label ?? "Laporan"} crumbs={["Laporan"]}>{periodic ? <PeriodFilter p={p} /> : null}</PageHead>
      <div className="mb-4 hidden lg:block">
        <Segmented label="Jenis Laporan" value={tab} onChange={changeTab} options={[...TABS]} />
      </div>
      <StSelect label="Jenis Laporan" value={tab} onChange={(v) => changeTab(v as Tab)} className="mb-4 lg:hidden">
        {TABS.map((t) => (
          <option key={t.value} value={t.value}>
            {t.label}
          </option>
        ))}
      </StSelect>
      {tab === "hutang" ? <p className="mb-3 text-sm text-muted">Semua pembelian ke supplier yang belum lunas, tanpa batas periode. Klik nomor untuk membayar.</p> : null}
      {tab === "transaksi" ? (
        <DataTransaksi from={from} to={to} onDetail={setDetail} />
      ) : tab === "retur" ? (
        <LaporanRetur versi={versi} from={from} to={to} onDetail={setDetail} />
      ) : (
        <DataState
        loading={loading}
        error={error}
        empty={!data.length}
        onRetry={load}
        emptyTitle={tab === "hutang" ? "Tidak Ada Hutang Ke Supplier" : tab === "shift" ? "Tidak ada shift di periode ini" : "Belum ada data di periode ini"}
        emptyText={tab === "shift" ? "Shift hanya tercatat bila fitur shift diaktifkan di Pengaturan." : undefined}
      >
        {body}
      </DataState>
      )}
      <TransactionDetail id={detail} onClose={() => setDetail(null)} canCancel onChanged={() => { setVersi((v) => v + 1); void load(); }} />
    </Shell>
  );
}

type LogRow = {
  id: number;
  created_at: string;
  akun: { nama: string } | null;
  dari: { nama: string } | null;
  ke: { nama: string } | null;
};

/** Riwayat pergantian penjual di layar kasir pada periode yang sama */
function PenjualLog({ from, to }: { from: string; to: string }) {
  const [rows, setRows] = useState<LogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error } = await supabaseBrowser()
      .from("penjual_log")
      .select("id,created_at,akun:profiles!penjual_log_akun_id_fkey(nama),dari:profiles!penjual_log_dari_id_fkey(nama),ke:profiles!penjual_log_ke_id_fkey(nama)")
      .gte("created_at", from)
      .lt("created_at", to)
      .order("created_at", { ascending: false })
      .limit(500);
    setLoading(false);
    if (error) {
      // tabel belum ada: migrasi riwayat penjual belum dijalankan
      return setError(error.code === "42P01" || error.code === "PGRST205" ? "Riwayat ganti penjual aktif setelah pembaruan database dijalankan." : errMsg(error));
    }
    setRows((data ?? []) as unknown as LogRow[]);
  }, [from, to]);
  useEffect(() => {
    void load();
  }, [load]);

  // akun kasir yang login, atau penjual kosong = akun itu sendiri
  const nama = (p: { nama: string } | null, akun: LogRow["akun"]) => p?.nama ?? `${akun?.nama ?? "-"} (akun sendiri)`;

  return (
    <section aria-labelledby="penjual-log-judul" className="mt-6">
      <h2 id="penjual-log-judul" className="mb-1 text-base font-semibold text-heading">
        Riwayat Ganti Penjual
      </h2>
      <p className="mb-3 text-sm text-muted">Dicatat setiap kali penjual diganti di layar kasir, termasuk akun yang sedang login saat itu.</p>
      <DataState loading={loading} error={error} empty={!rows.length} onRetry={load} emptyTitle="Belum ada pergantian penjual di periode ini">
        <Table>
          <thead>
            <tr>
              <th className={th}>Waktu</th>
              <th className={th}>Akun Kasir</th>
              <th className={th}>Dari</th>
              <th className={th}>Menjadi</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className={td}>{fmtDateTime(r.created_at)}</td>
                <td className={td}>{r.akun?.nama ?? "-"}</td>
                <td className={td}>{nama(r.dari, r.akun)}</td>
                <td className={cx(td, "font-medium")}>{nama(r.ke, r.akun)}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      </DataState>
    </section>
  );
}
