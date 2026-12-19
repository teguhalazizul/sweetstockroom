"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Download, Plus, Search } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { fmtDate, rp, todayWIB } from "@/lib/format";
import { Button, DataState, Dialog, MoneyInput, Segmented, cx, toast } from "@/components/ui";
import { PageHead, PeriodFilter, Shell, usePeriod } from "@/components/dash/page-head";
import { StPagination, StPill, stBtnOutline, stBtnPrimary, stDataTd, stDataTh, stField, stRowBtn } from "@/components/dash/st";
import { usePayMethods } from "../pembelian/purchase-form";
import { useCan } from "@/components/access";

type Jenis = "masuk" | "keluar";
type Entry = { id: string; tanggal: string; jenis: Jenis; kategori: string; nominal: number; metode: string; catatan: string | null };
type FormValue = Omit<Entry, "id"> & { id?: string };

/** Kategori yang sering dipakai toko; tetap bisa diketik bebas */
const KATEGORI: Record<Jenis, string[]> = {
  keluar: ["Gaji karyawan", "Sewa tempat", "Listrik & air", "Internet & pulsa", "Ongkos kirim", "Perlengkapan toko", "Iklan & promosi", "Perawatan alat", "Konsumsi", "Lain-lain"],
  masuk: ["Modal masuk", "Pengembalian dana supplier", "Jasa servis", "Lain-lain"],
};

const rowBtnDanger =
  "inline-flex min-h-11 items-center justify-center rounded-[var(--radius-st)] border border-[#f3b8b1] bg-panel px-4 text-sm font-medium text-[#b3261e] hover:bg-[#ffedea] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose lg:min-h-9";

export function CashList() {
  const p = usePeriod("bulan_ini");
  const [rows, setRows] = useState<Entry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<"semua" | Jenis>("semua");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [form, setForm] = useState<FormValue | null>(null);
  const [hapus, setHapus] = useState<Entry | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const { data, error } = await supabaseBrowser()
      .from("cash_entries")
      .select("id,tanggal,jenis,kategori,nominal,metode,catatan")
      .gte("tanggal", p.dates.from)
      .lte("tanggal", p.dates.to)
      .order("tanggal", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(5000);
    setLoading(false);
    if (error) return setError(errMsg(error));
    setRows((data ?? []) as Entry[]);
  }, [p.dates.from, p.dates.to]);
  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase();
    return rows.filter((r) => (tab === "semua" || r.jenis === tab) && (!n || [r.kategori, r.catatan, r.metode].filter(Boolean).join(" ").toLowerCase().includes(n)));
  }, [rows, tab, q]);

  useEffect(() => setPage(1), [q, tab, size, p.dates.from, p.dates.to]);
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const current = Math.min(page, pages);
  const shown = filtered.slice((current - 1) * size, current * size);
  const masuk = rows.filter((r) => r.jenis === "masuk").reduce((s, r) => s + Number(r.nominal), 0);
  const keluar = rows.filter((r) => r.jenis === "keluar").reduce((s, r) => s + Number(r.nominal), 0);

  const canExport = useCan("data.ekspor");
  async function exportData() {
    if (!canExport) return;
    const XLSX = await import("xlsx");
    const head = ["Tanggal", "Jenis", "Kategori", "Nominal", "Metode", "Catatan"];
    const body = filtered.map((r) => [r.tanggal, r.jenis === "masuk" ? "Pemasukan" : "Pengeluaran", r.kategori, Number(r.nominal), r.metode, r.catatan ?? ""]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([head, ...body]), "KEUANGAN");
    XLSX.writeFile(wb, `keuangan-${p.dates.from}-${p.dates.to}.xlsx`);
  }

  const blank = (jenis: Jenis): FormValue => ({ tanggal: todayWIB(), jenis, kategori: "", nominal: 0, metode: "Tunai", catatan: "" });

  return (
    <Shell>
      <PageHead title="Keuangan" crumbs={["Database"]} desc="Pemasukan dan pengeluaran di luar penjualan dan pembelian barang">
        <PeriodFilter p={p} />
      </PageHead>

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        {[
          { label: "Pemasukan Lain", value: masuk, tone: "text-[#005320]" },
          { label: "Pengeluaran Lain", value: keluar, tone: "text-[#93000b]" },
          { label: "Selisih", value: masuk - keluar, tone: "text-heading" },
        ].map((c) => (
          <div key={c.label} className="rounded-[var(--radius-st-md)] border border-line bg-panel p-4">
            <p className="text-xs font-medium text-muted">{c.label}</p>
            <p className={cx("num mt-1 text-xl font-bold", c.tone)}>{c.value < 0 ? `-${rp(-c.value)}` : rp(c.value)}</p>
          </div>
        ))}
      </div>

      <section aria-label="Aksi" className="mb-4 rounded-[var(--radius-st-md)] border border-line bg-panel p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setForm(blank("keluar"))} className={stBtnPrimary}>
              <Plus className="size-4" aria-hidden="true" />
              Catat Pengeluaran
            </button>
            <button type="button" onClick={() => setForm(blank("masuk"))} className={stBtnOutline}>
              <Plus className="size-4" aria-hidden="true" />
              Catat Pemasukan
            </button>
            <button type="button" hidden={!canExport} onClick={exportData} disabled={!filtered.length} className={stBtnOutline}>
              <Download className="size-4" aria-hidden="true" />
              Export Excel
            </button>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <Segmented
              label="Jenis"
              value={tab}
              onChange={setTab}
              options={[
                { value: "semua", label: "Semua" },
                { value: "masuk", label: "Pemasukan" },
                { value: "keluar", label: "Pengeluaran" },
              ]}
            />
            <label className="relative block w-full sm:w-64">
              <span className="sr-only">Cari catatan keuangan</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Cari kategori, catatan"
                className={cx(stField, "pl-9 pr-3 placeholder:text-muted")}
              />
            </label>
          </div>
        </div>
      </section>

      <DataState
        loading={loading}
        error={error}
        empty={!filtered.length}
        onRetry={load}
        emptyTitle={rows.length ? "Tidak Ada Catatan Yang Cocok" : "Belum ada catatan di periode ini"}
        emptyText={rows.length ? undefined : "Catat biaya seperti gaji, sewa, dan listrik supaya Laporan Laba Rugi akurat."}
      >
        <section aria-label="Daftar Catatan Keuangan" className="min-w-0 rounded-[var(--radius-st-md)] border border-line bg-panel">
          <div className="min-w-0 overflow-x-auto">
            <table className="w-full min-w-[760px] border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <th className={cx(stDataTh, "pl-4")}>Tanggal</th>
                  <th className={stDataTh}>Jenis</th>
                  <th className={stDataTh}>Kategori</th>
                  <th className={cx(stDataTh, "text-right")}>Nominal</th>
                  <th className={stDataTh}>Metode</th>
                  <th className={stDataTh}>Catatan</th>
                  <th className={cx(stDataTh, "w-px pr-4 text-right")}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id}>
                    <td className={cx(stDataTd, "whitespace-nowrap pl-4")}>{fmtDate(r.tanggal)}</td>
                    <td className={stDataTd}>
                      <StPill tone={r.jenis === "masuk" ? "ok" : "bad"}>{r.jenis === "masuk" ? "Pemasukan" : "Pengeluaran"}</StPill>
                    </td>
                    <td className={cx(stDataTd, "font-medium text-heading")}>{r.kategori}</td>
                    <td className={cx(stDataTd, "num whitespace-nowrap text-right font-medium", r.jenis === "masuk" ? "text-[#005320]" : "text-[#93000b]")}>
                      {r.jenis === "masuk" ? "+" : "-"}
                      {rp(r.nominal)}
                    </td>
                    <td className={stDataTd}>{r.metode}</td>
                    <td className={cx(stDataTd, "max-w-[280px] text-muted")}>{r.catatan || "-"}</td>
                    <td className={cx(stDataTd, "pr-4")}>
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setForm({ ...r, catatan: r.catatan ?? "" })} className={stRowBtn} aria-label={`Edit ${r.kategori} ${fmtDate(r.tanggal)}`}>
                          Edit
                        </button>
                        <button type="button" onClick={() => setHapus(r)} className={rowBtnDanger} aria-label={`Hapus ${r.kategori} ${fmtDate(r.tanggal)}`}>
                          Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <StPagination page={current} pages={pages} total={filtered.length} size={size} noun="catatan" onPage={setPage} onSize={setSize} />
        </section>
      </DataState>

      <EntryDialog value={form} onClose={() => setForm(null)} onDone={load} />
      <HapusDialog item={hapus} onClose={() => setHapus(null)} onDone={load} />
    </Shell>
  );
}

function EntryDialog({ value, onClose, onDone }: { value: FormValue | null; onClose: () => void; onDone: () => void }) {
  const methods = usePayMethods();
  const [f, setF] = useState<FormValue | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (value) {
      setF(value);
      setErr(null);
    }
  }, [value]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!f) return;
    if (!f.kategori.trim()) return setErr("Isi kategori.");
    if (!f.nominal || f.nominal <= 0) return setErr("Isi nominal.");
    if (!f.tanggal) return setErr("Isi tanggal.");
    const row = { tanggal: f.tanggal, jenis: f.jenis, kategori: f.kategori.trim(), nominal: f.nominal, metode: f.metode, catatan: (f.catatan ?? "").trim() || null };
    setBusy(true);
    const sb = supabaseBrowser();
    const { error } = f.id ? await sb.from("cash_entries").update(row).eq("id", f.id) : await sb.from("cash_entries").insert(row);
    setBusy(false);
    if (error) return setErr(errMsg(error));
    toast.ok(f.id ? "Catatan disimpan." : f.jenis === "masuk" ? "Pemasukan dicatat." : "Pengeluaran dicatat.");
    onClose();
    onDone();
  }

  const noun = f?.jenis === "masuk" ? "Pemasukan" : "Pengeluaran";
  const label = "text-sm font-medium text-heading";
  return (
    <Dialog
      open={!!value}
      onClose={onClose}
      title={f?.id ? `Edit ${noun}` : `Catat ${noun}`}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" form="form-cash" variant="primary" loading={busy}>
            Simpan
          </Button>
        </>
      }
    >
      {f ? (
        <form id="form-cash" noValidate onSubmit={submit} className="flex flex-col gap-4">
          {err ? (
            <p role="alert" className="rounded-[var(--radius-st)] bg-[#ffedea] px-3 py-2 text-sm text-[#93000b]">
              {err}
            </p>
          ) : null}
          <Segmented
            label="Jenis"
            value={f.jenis}
            onChange={(j) => setF({ ...f, jenis: j })}
            options={[
              { value: "keluar", label: "Pengeluaran" },
              { value: "masuk", label: "Pemasukan" },
            ]}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="cash-tgl" className={label}>
                Tanggal
              </label>
              <input id="cash-tgl" type="date" value={f.tanggal} max={todayWIB()} onChange={(e) => setF({ ...f, tanggal: e.target.value })} className={cx(stField, "px-3")} />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="cash-nominal" className={label}>
                Nominal <span className="text-bad">*</span>
              </label>
              <MoneyInput id="cash-nominal" value={f.nominal} onChange={(n) => setF({ ...f, nominal: n })} />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="cash-kat" className={label}>
              Kategori <span className="text-bad">*</span>
            </label>
            <input
              id="cash-kat"
              list="cash-kat-list"
              value={f.kategori}
              onChange={(e) => setF({ ...f, kategori: e.target.value })}
              placeholder="Pilih atau ketik kategori"
              className={cx(stField, "px-3 placeholder:text-muted")}
            />
            <datalist id="cash-kat-list">
              {KATEGORI[f.jenis].map((k) => (
                <option key={k} value={k} />
              ))}
            </datalist>
            <div className="flex flex-wrap gap-1.5">
              {KATEGORI[f.jenis].slice(0, 6).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setF({ ...f, kategori: k })}
                  className={cx(
                    "min-h-9 rounded-full border px-3 text-xs font-medium",
                    f.kategori === k ? "border-ink bg-ink text-white" : "border-line-strong text-heading hover:bg-cream",
                  )}
                >
                  {k}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="cash-metode" className={label}>
              Metode
            </label>
            <select id="cash-metode" value={f.metode} onChange={(e) => setF({ ...f, metode: e.target.value })} className={cx(stField, "px-3")}>
              {[...new Set([...methods, f.metode])].map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="cash-catatan" className={label}>
              Catatan
            </label>
            <textarea id="cash-catatan" rows={2} value={f.catatan ?? ""} onChange={(e) => setF({ ...f, catatan: e.target.value })} className={cx(stField, "px-3 py-2")} />
          </div>
        </form>
      ) : null}
    </Dialog>
  );
}

function HapusDialog({ item, onClose, onDone }: { item: Entry | null; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => setErr(null), [item]);

  async function hapus() {
    if (!item) return;
    setBusy(true);
    const { error } = await supabaseBrowser().from("cash_entries").delete().eq("id", item.id);
    setBusy(false);
    if (error) return setErr(errMsg(error));
    toast.ok("Catatan dihapus.");
    onClose();
    onDone();
  }

  return (
    <Dialog
      open={!!item}
      onClose={onClose}
      title="Hapus Catatan"
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button variant="danger" onClick={hapus} loading={busy}>
            Hapus
          </Button>
        </>
      }
    >
      {item ? (
        <div className="flex flex-col gap-3 text-sm text-heading">
          <p>
            Hapus {item.jenis === "masuk" ? "pemasukan" : "pengeluaran"} <strong>{item.kategori}</strong> {rp(item.nominal)} tanggal {fmtDate(item.tanggal)}? Tindakan ini tidak bisa
            dibatalkan.
          </p>
          {err ? (
            <p role="alert" className="text-bad">
              {err}
            </p>
          ) : null}
        </div>
      ) : null}
    </Dialog>
  );
}
