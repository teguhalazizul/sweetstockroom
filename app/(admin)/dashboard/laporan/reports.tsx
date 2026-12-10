"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { addDays, fmtDate, fmtDateTime, num, rp } from "@/lib/format";
import { DataState, Segmented, Table, Tag, td, tdR, th, thR } from "@/components/ui";
import { PageHead, PeriodFilter, Shell, usePeriod } from "@/components/dash/page-head";
import { DailyBarChart } from "@/components/dash/bar-chart";
import { TransactionDetail } from "@/components/trx/transaction-detail";

const TABS = [
  { value: "penjualan", label: "Penjualan" },
  { value: "produk", label: "Produk" },
  { value: "kategori", label: "Kategori" },
  { value: "metode", label: "Metode bayar" },
  { value: "kasir", label: "Kasir" },
  { value: "laba", label: "Laba kotor" },
  { value: "labarugi", label: "Laba rugi" },
  { value: "piutang", label: "Piutang" },
  { value: "hutang", label: "Hutang" },
  { value: "shift", label: "Rekap shift" },
] as const;
type Tab = (typeof TABS)[number]["value"];

type Col<T> = { label: string; right?: boolean; cell: (r: T) => ReactNode; total?: (rows: T[]) => ReactNode };

function ReportTable<T>({ rows, cols, rowKey }: { rows: T[]; cols: Col<T>[]; rowKey: (r: T, i: number) => string }) {
  const hasTotal = cols.some((c) => c.total);
  return (
    <Table>
      <thead>
        <tr>
          {cols.map((c) => (
            <th key={c.label} className={c.right ? thR : th}>
              {c.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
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
type Debt = { id: string; no_nota: string; created_at: string; total: number; dibayar: number; sisa: number; customers: { nama: string; whatsapp: string | null } | null };
type Hutang = { id: string; no_pembelian: string; tanggal: string; jatuh_tempo: string | null; total: number; dibayar: number; sisa: number; suppliers: { nama: string } | null };
type Summary = { penjualan_bersih: number; hpp: number; laba_kotor: number; transaksi: number; harga_beli_kosong: number };
type LabaRugi = { s: Summary; c: { jenis: "masuk" | "keluar"; kategori: string; nominal: number }[] };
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

const JENIS: Record<string, string> = { bayar: "Pembayaran", pelunasan: "Pelunasan", refund: "Refund" };

export function Reports({ initialTab }: { initialTab: string }) {
  const [tab, setTab] = useState<Tab>((TABS.find((t) => t.value === initialTab)?.value ?? "penjualan") as Tab);
  const p = usePeriod("bulan_ini");
  const { from, to } = p.range;
  const [data, setData] = useState<unknown[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const sb = supabaseBrowser();
    const args = { p_from: from, p_to: to };
    if (tab === "labarugi") {
      const [s, c] = await Promise.all([
        sb.rpc("report_summary", args),
        sb.from("cash_entries").select("jenis,kategori,nominal").gte("tanggal", p.dates.from).lte("tanggal", p.dates.to).limit(10000),
      ]);
      setLoading(false);
      const e = s.error ?? c.error;
      if (e) return setError(errMsg(e));
      return setData([{ s: s.data, c: c.data ?? [] } as LabaRugi]);
    }
    const res =
      tab === "hutang"
        ? await sb
            .from("purchases")
            .select("id,no_pembelian,tanggal,jatuh_tempo,total,dibayar,sisa,suppliers(nama)")
            .eq("status", "selesai")
            .gt("sisa", 0)
            .order("jatuh_tempo", { ascending: true, nullsFirst: false })
        : tab === "penjualan" || tab === "laba"
        ? await sb.rpc("report_daily", args)
        : tab === "produk"
          ? await sb.rpc("report_items", args)
          : tab === "kategori"
            ? await sb.rpc("report_categories", args)
            : tab === "metode"
              ? await sb.rpc("report_methods", args)
              : tab === "kasir"
                ? await sb.rpc("report_cashiers", args)
                : tab === "piutang"
                  ? await sb
                      .from("transactions")
                      .select("id,no_nota,created_at,total,dibayar,sisa,customers(nama,whatsapp)")
                      .eq("status", "selesai")
                      .gt("sisa", 0)
                      .order("created_at")
                  : await sb
                      .from("shifts")
                      .select("id,dibuka,ditutup,kas_awal,kas_seharusnya,kas_akhir_fisik,catatan,profiles(nama)")
                      .gte("dibuka", from)
                      .lt("dibuka", to)
                      .order("dibuka", { ascending: false });
    setLoading(false);
    if (res.error) return setError(errMsg(res.error));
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

  const periodic = tab !== "piutang" && tab !== "hutang";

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
            <h2 className="mb-2 text-sm font-semibold">Penjualan bersih per hari</h2>
            <DailyBarChart data={days} label="Grafik penjualan bersih per hari" />
          </div>
        ) : null}
        <ReportTable<Daily>
          rows={rows}
          rowKey={(r) => r.tanggal}
          cols={[
            { label: "Tanggal", cell: (r) => fmtDate(r.tanggal) },
            { label: "Transaksi", right: true, cell: (r) => num(r.transaksi), total: (x) => num(sum(x, (r) => r.transaksi)) },
            { label: "Penjualan kotor", right: true, cell: (r) => rp(r.kotor), total: (x) => rp(sum(x, (r) => r.kotor)) },
            { label: "Diskon", right: true, cell: (r) => rp(r.diskon), total: (x) => rp(sum(x, (r) => r.diskon)) },
            { label: "Penjualan bersih", right: true, cell: (r) => rp(r.bersih), total: (x) => rp(sum(x, (r) => r.bersih)) },
          ]}
        />
      </>
    );
  } else if (tab === "laba") {
    const rows = data as Daily[];
    const pct = (laba: number, bersih: number) => (bersih > 0 ? `${((laba / bersih) * 100).toFixed(1).replace(".", ",")}%` : "-");
    body = (
      <>
        <p className="mb-3 rounded-[var(--radius-ui)] bg-warn-bg px-4 py-3 text-sm text-warn">
          Laba kotor = penjualan bersih dikurangi harga beli saat transaksi terjadi. Produk yang harga belinya masih 0 atau 1 membuat laba terlihat lebih besar dari aslinya.{" "}
          <Link href="/dashboard/produk?filter=harga_beli" className="font-semibold underline">
            Lengkapi harga beli
          </Link>
        </p>
        <ReportTable<Daily>
          rows={rows}
          rowKey={(r) => r.tanggal}
          cols={[
            { label: "Tanggal", cell: (r) => fmtDate(r.tanggal) },
            { label: "Penjualan bersih", right: true, cell: (r) => rp(r.bersih), total: (x) => rp(sum(x, (r) => r.bersih)) },
            { label: "HPP", right: true, cell: (r) => rp(r.hpp), total: (x) => rp(sum(x, (r) => r.hpp)) },
            { label: "Laba kotor", right: true, cell: (r) => rp(r.laba), total: (x) => rp(sum(x, (r) => r.laba)) },
            { label: "Margin", right: true, cell: (r) => pct(Number(r.laba), Number(r.bersih)), total: (x) => pct(sum(x, (r) => r.laba), sum(x, (r) => r.bersih)) },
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
          { label: "Produk", cell: (r) => (<><span className="font-medium">{r.nama}</span>{r.label ? <span className="block text-xs text-muted">{r.label}</span> : null}</>) },
          { label: "Kategori", cell: (r) => r.kategori ?? "-" },
          { label: "Qty", right: true, cell: (r) => num(r.qty), total: (x) => num(sum(x, (r) => r.qty)) },
          { label: "Kotor", right: true, cell: (r) => rp(r.kotor), total: (x) => rp(sum(x, (r) => r.kotor)) },
          { label: "Bersih", right: true, cell: (r) => rp(r.bersih), total: (x) => rp(sum(x, (r) => r.bersih)) },
          { label: "HPP", right: true, cell: (r) => rp(r.hpp), total: (x) => rp(sum(x, (r) => r.hpp)) },
          { label: "Laba kotor", right: true, cell: (r) => rp(r.laba), total: (x) => rp(sum(x, (r) => r.laba)) },
        ]}
      />
    );
  } else if (tab === "kategori") {
    body = (
      <ReportTable<Cat>
        rows={data as Cat[]}
        rowKey={(r) => r.kategori}
        cols={[
          { label: "Kategori", cell: (r) => r.kategori },
          { label: "Qty", right: true, cell: (r) => num(r.qty), total: (x) => num(sum(x, (r) => r.qty)) },
          { label: "Penjualan bersih", right: true, cell: (r) => rp(r.bersih), total: (x) => rp(sum(x, (r) => r.bersih)) },
          { label: "HPP", right: true, cell: (r) => rp(r.hpp), total: (x) => rp(sum(x, (r) => r.hpp)) },
          { label: "Laba kotor", right: true, cell: (r) => rp(r.laba), total: (x) => rp(sum(x, (r) => r.laba)) },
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
            { label: "Metode", cell: (r) => r.metode },
            { label: "Jenis", cell: (r) => JENIS[r.jenis] ?? r.jenis },
            { label: "Transaksi", right: true, cell: (r) => num(r.transaksi) },
            { label: "Jumlah diterima", right: true, cell: (r) => rp(r.jumlah), total: (x) => rp(sum(x, (r) => r.jumlah)) },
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
          { label: "Kasir", cell: (r) => r.nama ?? "-" },
          { label: "Transaksi", right: true, cell: (r) => num(r.transaksi), total: (x) => num(sum(x, (r) => r.transaksi)) },
          { label: "Penjualan bersih", right: true, cell: (r) => rp(r.bersih), total: (x) => rp(sum(x, (r) => r.bersih)) },
        ]}
      />
    );
  } else if (tab === "labarugi") {
    body = <LabaRugiView d={data[0] as LabaRugi} />;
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
              <Link href={`/dashboard/pembelian?filter=hutang&baru=${r.id}`} className="num font-medium underline underline-offset-2">
                {r.no_pembelian}
              </Link>
            ),
          },
          { label: "Tanggal", cell: (r) => fmtDate(r.tanggal) },
          { label: "Supplier", cell: (r) => r.suppliers?.nama ?? "-" },
          {
            label: "Jatuh tempo",
            cell: (r) => (r.jatuh_tempo ? (r.jatuh_tempo < today ? <Tag tone="bad">{fmtDate(r.jatuh_tempo)}</Tag> : fmtDate(r.jatuh_tempo)) : "-"),
          },
          { label: "Total", right: true, cell: (r) => rp(r.total) },
          { label: "Dibayar", right: true, cell: (r) => rp(r.dibayar) },
          { label: "Sisa", right: true, cell: (r) => <span className="font-medium text-warn">{rp(r.sisa)}</span>, total: (x) => rp(sum(x, (r) => r.sisa)) },
        ]}
      />
    );
  } else if (tab === "piutang") {
    body = (
      <ReportTable<Debt>
        rows={data as Debt[]}
        rowKey={(r) => r.id}
        cols={[
          {
            label: "No. Nota",
            cell: (r) => (
              <button type="button" className="num min-h-10 font-medium underline underline-offset-2" onClick={() => setDetail(r.id)}>
                {r.no_nota}
              </button>
            ),
          },
          { label: "Tanggal", cell: (r) => fmtDate(r.created_at) },
          { label: "Pelanggan", cell: (r) => r.customers?.nama ?? "Umum" },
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
          { label: "Ditutup", cell: (r) => (r.ditutup ? fmtDateTime(r.ditutup) : <Tag tone="ok">Masih buka</Tag>) },
          { label: "Kas awal", right: true, cell: (r) => rp(r.kas_awal) },
          { label: "Kas seharusnya", right: true, cell: (r) => (r.kas_seharusnya !== null ? rp(r.kas_seharusnya) : "-") },
          { label: "Kas fisik", right: true, cell: (r) => (r.kas_akhir_fisik !== null ? rp(r.kas_akhir_fisik) : "-") },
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
      <PageHead title="Laporan">{periodic ? <PeriodFilter p={p} /> : null}</PageHead>
      <div className="mb-4 overflow-x-auto">
        <Segmented label="Jenis laporan" value={tab} onChange={changeTab} options={[...TABS]} />
      </div>
      {tab === "piutang" ? <p className="mb-3 text-sm text-muted">Semua transaksi yang belum lunas, tanpa batas periode.</p> : null}
      {tab === "hutang" ? <p className="mb-3 text-sm text-muted">Semua pembelian ke supplier yang belum lunas, tanpa batas periode. Klik nomor untuk membayar.</p> : null}
      <DataState
        loading={loading}
        error={error}
        empty={!data.length}
        onRetry={load}
        emptyTitle={tab === "piutang" ? "Tidak ada piutang" : tab === "hutang" ? "Tidak ada hutang ke supplier" : tab === "shift" ? "Tidak ada shift di periode ini" : "Belum ada data di periode ini"}
        emptyText={tab === "shift" ? "Shift hanya tercatat bila fitur shift diaktifkan di Pengaturan." : undefined}
      >
        {body}
      </DataState>
      <TransactionDetail id={detail} onClose={() => setDetail(null)} canCancel pelunasanHref="/kasir/pelunasan" onChanged={load} />
    </Shell>
  );
}

function LabaRugiView({ d }: { d: LabaRugi }) {
  const group = (jenis: "masuk" | "keluar") => {
    const m = new Map<string, number>();
    for (const e of d.c.filter((x) => x.jenis === jenis)) m.set(e.kategori, (m.get(e.kategori) ?? 0) + Number(e.nominal));
    return [...m].sort((a, b) => b[1] - a[1]);
  };
  const masuk = group("masuk");
  const keluar = group("keluar");
  const totMasuk = masuk.reduce((s, [, n]) => s + n, 0);
  const totKeluar = keluar.reduce((s, [, n]) => s + n, 0);
  const bersih = Number(d.s.laba_kotor) + totMasuk - totKeluar;
  const neg = (n: number) => (n < 0 ? `-${rp(-n)}` : rp(n));
  return (
    <div className="flex flex-col gap-4">
      {Number(d.s.harga_beli_kosong) > 0 ? (
        <p className="rounded-[var(--radius-ui)] bg-warn-bg px-4 py-3 text-sm text-warn">
          {num(d.s.harga_beli_kosong)} barang belum punya harga beli, jadi HPP bisa lebih kecil dari aslinya.{" "}
          <Link href="/dashboard/produk?filter=harga_beli" className="font-semibold underline">
            Lengkapi harga beli
          </Link>
        </p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { label: "Laba kotor", value: Number(d.s.laba_kotor) },
          { label: "Pemasukan lain - pengeluaran lain", value: totMasuk - totKeluar },
          { label: "Laba bersih", value: bersih },
        ].map((c) => (
          <div key={c.label} className="rounded-[var(--radius-ui)] border border-line bg-panel p-4">
            <p className="text-xs font-medium text-muted">{c.label}</p>
            <p className={`num mt-1 text-xl font-bold ${c.value < 0 ? "text-bad" : "text-heading"}`}>{neg(c.value)}</p>
          </div>
        ))}
      </div>
      <div className="overflow-hidden rounded-[var(--radius-ui)] border border-line bg-panel">
        <LrRow label={`Penjualan bersih (${num(d.s.transaksi)} transaksi)`} value={rp(d.s.penjualan_bersih)} />
        <LrRow label="Harga pokok penjualan (HPP)" value={`-${rp(d.s.hpp)}`} />
        <LrRow label="Laba kotor" value={neg(Number(d.s.laba_kotor))} strong />
        <LrRow label="Pemasukan lain" value={rp(totMasuk)} />
        {masuk.map(([k, n]) => (
          <LrRow key={`m-${k}`} label={k} value={rp(n)} indent />
        ))}
        <LrRow label="Pengeluaran lain" value={`-${rp(totKeluar)}`} />
        {keluar.map(([k, n]) => (
          <LrRow key={`k-${k}`} label={k} value={`-${rp(n)}`} indent />
        ))}
        <div className="flex justify-between gap-4 bg-canvas px-4 py-3 text-base font-bold">
          <span>Laba bersih</span>
          <span className={`num ${bersih < 0 ? "text-bad" : ""}`}>{neg(bersih)}</span>
        </div>
      </div>
      <p className="text-sm text-muted">
        Pemasukan dan pengeluaran lain diambil dari menu{" "}
        <Link href="/dashboard/keuangan" className="font-medium underline">
          Transaksi › Keuangan
        </Link>
        . Pembelian barang tidak dihitung sebagai biaya di sini; biayanya masuk lewat HPP saat barang terjual.
      </p>
    </div>
  );
}

function LrRow({ label, value, strong, indent }: { label: string; value: string; strong?: boolean; indent?: boolean }) {
  return (
    <div className={`flex justify-between gap-4 border-b border-line px-4 py-2.5 text-sm ${strong ? "font-semibold" : ""}`}>
      <span className={indent ? "pl-4 text-muted" : ""}>{label}</span>
      <span className="num whitespace-nowrap">{value}</span>
    </div>
  );
}
