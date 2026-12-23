"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Download, Search } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { fmtDateTime, rp, waDisplay } from "@/lib/format";
import { Button, DataState, Dialog, Field, Input, cx, toast } from "@/components/ui";
import { PageHead, PeriodFilter, Shell, usePeriod } from "@/components/dash/page-head";
import { StPagination, StSelect, stBtnPrimary, stDataTh, stDataTd, stField } from "@/components/dash/st";
import { useCan } from "@/components/access";

type Jenis = "pelanggan" | "penukaran" | "penjualan";
type Col = { label: string; right?: boolean };
type Cell = string | number;
type Row = { key: string; customerId: string | null; cells: Cell[]; search: string; href?: string; koreksi?: { id: string; nama: string; saldo: number } };

const angka = (n: number) => new Intl.NumberFormat("id-ID").format(Math.round(n));

const COLS: Record<Jenis, Col[]> = {
  pelanggan: [{ label: "Nama" }, { label: "WhatsApp" }, { label: "Poin Didapat", right: true }, { label: "Poin Ditukar", right: true }, { label: "Transaksi", right: true }, { label: "Saldo Poin", right: true }],
  penukaran: [{ label: "Tanggal" }, { label: "No. Nota" }, { label: "Pelanggan" }, { label: "Poin Ditukar", right: true }, { label: "Potongan", right: true }, { label: "Total Bayar", right: true }],
  penjualan: [{ label: "Nama Barang" }, { label: "Kode" }, { label: "Poin / Unit", right: true }, { label: "Transaksi", right: true }, { label: "Qty", right: true }, { label: "Poin Diberikan", right: true }, { label: "Penjualan", right: true }],
};
/** Kolom angka yang dijumlah di baris Total */
const SUM: Record<Jenis, number[]> = { pelanggan: [2, 3, 4, 5], penukaran: [3, 4, 5], penjualan: [3, 4, 5, 6] };
const MONEY: Record<Jenis, number[]> = { pelanggan: [], penukaran: [4, 5], penjualan: [6] };
const TITLE: Record<Jenis, string> = { pelanggan: "Poin Pelanggan", penukaran: "Penukaran Poin", penjualan: "Penjualan Barang Berpoin" };
const NOUN: Record<Jenis, string> = { pelanggan: "pelanggan", penukaran: "transaksi", penjualan: "barang" };

type Ledger = { customer_id: string; transaction_id: string | null; tipe: string; poin: number; customers: { nama: string; whatsapp: string | null; poin: number } };
type Tukar = { id: string; no_nota: string; created_at: string; poin_dipakai: number; diskon_poin: number; total: number; customer_id: string; customers: { nama: string } | null };
type Item = {
  qty: number;
  total: number;
  diskon_alokasi: number;
  sku: string | null;
  nama_produk: string;
  label_varian: string | null;
  product_variants: { products: { id: string; poin: number } } | null;
  transactions: { id: string; customer_id: string | null; status: string; created_at: string };
};

/** Ambil semua halaman hasil query (PostgREST membatasi 1000 baris per permintaan) */
async function all<T>(q: (from: number, to: number) => PromiseLike<{ data: unknown; error: unknown }>) {
  const out: T[] = [];
  for (let off = 0; ; off += 1000) {
    const { data, error } = await q(off, off + 999);
    if (error) throw error;
    const list = (data ?? []) as T[];
    out.push(...list);
    if (list.length < 1000) break;
  }
  return out;
}

/** Laporan > Poin: dari buku poin (point_ledger), transaksi tukar poin, dan barang berpoin yang terjual */
export function PoinReport({ jenis }: { jenis: Jenis }) {
  const cols = COLS[jenis];
  const p = usePeriod("bulan_ini");
  const { from, to } = p.range;
  const canExport = useCan("data.ekspor");
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aktif, setAktif] = useState<boolean | null>(null);
  const [pelanggan, setPelanggan] = useState("");
  const [daftar, setDaftar] = useState<{ id: string; nama: string }[]>([]);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [koreksi, setKoreksi] = useState<Row["koreksi"] | null>(null);

  useEffect(() => {
    const sb = supabaseBrowser();
    void sb
      .from("customers")
      .select("id,nama")
      .order("nama")
      .then(({ data }) => setDaftar((data ?? []) as { id: string; nama: string }[]));
    void sb
      .from("store_settings")
      .select("poin_aktif")
      .eq("id", 1)
      .single()
      .then(({ data }) => setAktif(Boolean(data?.poin_aktif)));
  }, []);

  async function load() {
    setLoading(true);
    setError(null);
    const sb = supabaseBrowser();
    try {
      if (jenis === "pelanggan") {
        const list = await all<Ledger>((a, b) =>
          sb.from("point_ledger").select("customer_id,transaction_id,tipe,poin,customers(nama,whatsapp,poin)").gte("created_at", from).lt("created_at", to).order("id").range(a, b),
        );
        const m = new Map<string, { c: Ledger["customers"]; dapat: number; tukar: number; trx: Set<string> }>();
        for (const l of list) {
          const e = m.get(l.customer_id) ?? { c: l.customers, dapat: 0, tukar: 0, trx: new Set<string>() };
          if (l.tipe === "hangus") {
            // poin kedaluwarsa: bukan didapat atau ditukar, hanya mengurangi saldo
          } else if (l.tipe === "dapat") e.dapat += l.poin;
          else if (l.tipe === "tukar") e.tukar += -l.poin;
          else if (l.tipe === "batal") {
            // pembatalan mengembalikan poin tukar dan menarik poin didapat
            if (l.poin > 0) e.tukar -= l.poin;
            else e.dapat += l.poin;
          } else if (l.poin > 0) e.dapat += l.poin;
          else e.tukar += -l.poin;
          if (l.transaction_id && l.tipe !== "batal") e.trx.add(l.transaction_id);
          m.set(l.customer_id, e);
        }
        setRows(
          [...m.entries()]
            .sort((x, y) => y[1].dapat - x[1].dapat)
            .map(([id, e]) => ({
              key: id,
              customerId: id,
              href: `/dashboard/pelanggan/${id}`,
              cells: [e.c.nama, e.c.whatsapp ? waDisplay(e.c.whatsapp) : "-", e.dapat, e.tukar, e.trx.size, e.c.poin],
              search: `${e.c.nama} ${e.c.whatsapp ?? ""}`.toLowerCase(),
              koreksi: { id, nama: e.c.nama, saldo: e.c.poin },
            })),
        );
      } else if (jenis === "penukaran") {
        const list = await all<Tukar>((a, b) =>
          sb
            .from("transactions")
            .select("id,no_nota,created_at,poin_dipakai,diskon_poin,total,customer_id,customers(nama)")
            .eq("status", "selesai")
            .gt("poin_dipakai", 0)
            .gte("created_at", from)
            .lt("created_at", to)
            .order("created_at", { ascending: false })
            .range(a, b),
        );
        setRows(
          list.map((t) => ({
            key: t.id,
            customerId: t.customer_id,
            cells: [fmtDateTime(t.created_at), t.no_nota, t.customers?.nama ?? "-", t.poin_dipakai, Number(t.diskon_poin), Number(t.total)],
            search: `${t.no_nota} ${t.customers?.nama ?? ""}`.toLowerCase(),
          })),
        );
      } else {
        const list = await all<Item>((a, b) =>
          sb
            .from("transaction_items")
            .select("qty,total,diskon_alokasi,sku,nama_produk,label_varian,product_variants!inner(products!inner(id,poin)),transactions!inner(id,customer_id,status,created_at)")
            .gt("product_variants.products.poin", 0)
            .eq("transactions.status", "selesai")
            .not("transactions.customer_id", "is", null)
            .gte("transactions.created_at", from)
            .lt("transactions.created_at", to)
            .order("id")
            .range(a, b),
        );
        const m = new Map<string, { nama: string; kode: string; poin: number; trx: Set<string>; cust: Set<string>; qty: number; jual: number }>();
        for (const i of list) {
          const pr = i.product_variants?.products;
          if (!pr) continue;
          const key = `${pr.id}|${i.sku ?? ""}`;
          const e = m.get(key) ?? { nama: [i.nama_produk, i.label_varian].filter(Boolean).join(" "), kode: i.sku ?? "-", poin: pr.poin, trx: new Set<string>(), cust: new Set<string>(), qty: 0, jual: 0 };
          e.trx.add(i.transactions.id);
          if (i.transactions.customer_id) e.cust.add(i.transactions.customer_id);
          e.qty += i.qty;
          e.jual += Number(i.total);
          m.set(key, e);
        }
        setRows(
          [...m.entries()]
            .sort((x, y) => y[1].qty - x[1].qty)
            .map(([k, e]) => ({
              key: k,
              customerId: null,
              cells: [e.nama, e.kode, e.poin, e.trx.size, e.qty, e.poin * e.qty, e.jual],
              search: `${e.nama} ${e.kode}`.toLowerCase(),
            })),
        );
      }
    } catch (e) {
      setError(errMsg(e));
    }
    setLoading(false);
  }
  useEffect(() => {
    void load();
    setPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jenis, from, to]);

  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase();
    return rows.filter((r) => (!pelanggan || r.customerId === pelanggan) && (!n || r.search.includes(n)));
  }, [rows, q, pelanggan]);
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const shown = filtered.slice((page - 1) * size, page * size);
  const sums = SUM[jenis].map((i) => filtered.reduce((s, r) => s + Number(r.cells[i]), 0));
  const fmt = (i: number, v: Cell) => (typeof v === "number" ? (MONEY[jenis].includes(i) ? rp(v) : angka(v)) : v);
  const sumOf = (i: number) => sums[SUM[jenis].indexOf(i)] ?? 0;

  const stats: { label: string; value: string }[] =
    jenis === "pelanggan"
      ? [
          { label: "Total Poin Didapat", value: angka(sumOf(2)) },
          { label: "Total Poin Ditukar", value: angka(sumOf(3)) },
          { label: "Pelanggan", value: angka(filtered.length) },
        ]
      : jenis === "penukaran"
        ? [
            { label: "Total Poin Ditukar", value: angka(sumOf(3)) },
            { label: "Total Potongan", value: rp(sumOf(4)) },
            { label: "Transaksi", value: angka(filtered.length) },
          ]
        : [
            { label: "Total Poin Diberikan", value: angka(sumOf(5)) },
            { label: "Total Qty", value: angka(sumOf(4)) },
            { label: "Total Penjualan", value: rp(sumOf(6)) },
          ];

  async function download() {
    if (!canExport) return;
    try {
      const XLSX = await import("xlsx");
      const data = filtered.map((r) => Object.fromEntries(cols.map((c, i) => [c.label, r.cells[i]])));
      const ws = XLSX.utils.json_to_sheet(data);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Poin");
      XLSX.writeFile(wb, `poin-${jenis}-${p.dates.from}_${p.dates.to}.xlsx`);
    } catch (e) {
      toast.bad(errMsg(e));
    }
  }

  const withAksi = jenis === "pelanggan";

  return (
    <Shell>
      <PageHead title={TITLE[jenis]} crumbs={["Laporan", "Poin"]}>
        <PeriodFilter p={p} />
      </PageHead>

      {aktif === false ? (
        <div role="note" className="mb-4 rounded-[var(--radius-st-md)] border border-info bg-info-bg px-4 py-3 text-sm text-ink">
          <strong className="font-semibold">Program poin belum aktif.</strong> Aktifkan dan atur nilainya di{" "}
          <Link href="/dashboard/pengaturan?tab=poin" className="font-medium underline underline-offset-2 hover:text-hover">
            Pengaturan, Poin Pelanggan
          </Link>
          .
        </div>
      ) : null}

      <section aria-label="Ringkasan Poin" className="mb-4 rounded-[var(--radius-st-md)] border border-line bg-panel p-4">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3">
          {stats.map((s) => (
            <div key={s.label} className="min-w-0">
              <dt className="text-xs text-muted">{s.label}</dt>
              <dd className="num mt-0.5 text-lg font-bold text-heading">{s.value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-4 flex justify-end border-t border-line pt-4">
          <button type="button" hidden={!canExport} onClick={download} disabled={loading || !filtered.length} className={stBtnPrimary}>
            <Download className="size-4" aria-hidden="true" />
            Download Laporan
          </button>
        </div>
      </section>

      <section aria-label={TITLE[jenis]} className="min-w-0 rounded-[var(--radius-st-md)] border border-line bg-panel">
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          {jenis !== "penjualan" ? (
            <StSelect
              label="Pelanggan"
              value={pelanggan}
              onChange={(v) => {
                setPelanggan(v);
                setPage(1);
              }}
              className="sm:w-72"
            >
              <option value="">Semua Pelanggan</option>
              {daftar.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.nama}
                </option>
              ))}
            </StSelect>
          ) : (
            <span />
          )}
          <label className="relative block w-full sm:w-80">
            <span className="sr-only">Cari laporan</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Cari Laporan"
              className={cx(stField, "pl-9 pr-3 placeholder:text-muted")}
            />
          </label>
        </div>
        <DataState loading={loading} error={error} empty={!filtered.length} onRetry={load} emptyTitle="Belum Ada Data Poin" emptyText="Tidak ada data poin untuk periode atau filter yang dipilih.">
          <div className="min-w-0 overflow-x-auto border-t border-line">
            <table className="w-full min-w-[720px] border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  {cols.map((col, i) => (
                    <th key={col.label} className={cx(stDataTh, col.right && "text-right", i === 0 && "pl-4", !withAksi && i === cols.length - 1 && "pr-4")}>
                      {col.label}
                    </th>
                  ))}
                  {withAksi ? <th className={cx(stDataTh, "pr-4 text-right")}>Aksi</th> : null}
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.key}>
                    {r.cells.map((v, i) => (
                      <td key={i} className={cx(stDataTd, typeof v === "number" && "num text-right", i === 0 && "pl-4", !withAksi && i === cols.length - 1 && "pr-4")}>
                        {i === 0 && r.href ? (
                          <Link href={r.href} className="font-medium text-heading hover:underline hover:text-hover">
                            {v}
                          </Link>
                        ) : (
                          fmt(i, v)
                        )}
                      </td>
                    ))}
                    {withAksi ? (
                      <td className={cx(stDataTd, "pr-4 text-right")}>
                        <button type="button" onClick={() => setKoreksi(r.koreksi)} className="text-sm font-medium text-ink underline underline-offset-2 hover:decoration-2 hover:text-hover">
                          Koreksi Poin
                        </button>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-semibold text-heading">
                  {cols.map((col, i) => (
                    <td key={col.label} className={cx("num bg-canvas px-2.5 py-3", col.right && "text-right", i === 0 && "pl-4")}>
                      {i === 0 ? "Total" : SUM[jenis].includes(i) ? fmt(i, sumOf(i)) : null}
                    </td>
                  ))}
                  {withAksi ? <td className="bg-canvas" /> : null}
                </tr>
              </tfoot>
            </table>
          </div>
          <StPagination page={page} pages={pages} total={filtered.length} size={size} noun={NOUN[jenis]} onPage={setPage} onSize={(n) => (setSize(n), setPage(1))} />
        </DataState>
      </section>

      <KoreksiDialog target={koreksi ?? null} onClose={() => setKoreksi(null)} onDone={load} />
    </Shell>
  );
}

/** Tambah atau kurangi poin pelanggan secara manual; tercatat di buku poin sebagai koreksi */
export function KoreksiDialog({ target, onClose, onDone }: { target: { id: string; nama: string; saldo: number } | null; onClose: () => void; onDone: () => void }) {
  const [n, setN] = useState(0);
  const [ket, setKet] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (target) {
      setN(0);
      setKet("");
    }
  }, [target]);
  if (!target) return null;
  async function save() {
    if (!target || !n) return toast.bad("Isi jumlah poin. Pakai minus untuk mengurangi, misalnya -10.");
    if (!ket.trim()) return toast.bad("Isi alasan koreksi.");
    setBusy(true);
    const { data, error } = await supabaseBrowser().rpc("adjust_points", { p_customer: target.id, p_poin: n, p_keterangan: ket.trim() });
    setBusy(false);
    if (error) return toast.bad(errMsg(error));
    toast.ok(`Poin ${target.nama} sekarang ${data} poin.`);
    onClose();
    onDone();
  }
  return (
    <Dialog
      open
      onClose={onClose}
      title={`Koreksi Poin ${target.nama}`}
      size="sm"
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button variant="primary" onClick={save} loading={busy}>
            Simpan
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 text-sm">
        <p>
          Saldo sekarang <strong className="num">{target.saldo} poin</strong>.
        </p>
        <Field label="Tambah Atau Kurangi Poin" htmlFor="koreksi-n" hint={`Pakai minus untuk mengurangi. Saldo setelah koreksi: ${target.saldo + n} poin.`}>
          <Input id="koreksi-n" type="number" value={n || ""} onChange={(e) => setN(Math.round(Number(e.target.value) || 0))} className="num w-32" autoFocus />
        </Field>
        <Field label="Alasan" htmlFor="koreksi-ket">
          <Input id="koreksi-ket" value={ket} onChange={(e) => setKet(e.target.value)} placeholder="Contoh: bonus pelanggan setia" />
        </Field>
      </div>
    </Dialog>
  );
}
