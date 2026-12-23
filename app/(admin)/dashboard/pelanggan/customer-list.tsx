"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Download } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { fileStamp, fmtDate, normalizeWa, rp, waDisplay, type PeriodKey } from "@/lib/format";
import { Button, cx, DataState, Dialog, Field, Input, Tag, Textarea, toast, td, tdR, th, thR } from "@/components/ui";
import { PageHead, PeriodFilter, Shell, usePeriod } from "@/components/dash/page-head";
import { StAvatar } from "@/components/dash/st";
import { useCan } from "@/components/access";

/** Pilihan periode belanja pelanggan */
const KEYS: PeriodKey[] = ["semua", "bulan_ini", "6_bulan", "tahun_ini", "custom"];

type Row = {
  id: string;
  nama: string;
  whatsapp: string | null;
  catatan: string | null;
  alamat: string | null;
  created_at: string;
  transactions: { total: number; status: string; created_at: string }[];
};

export function CustomerList() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [form, setForm] = useState<{ nama: string; wa: string; alamat: string; catatan: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);
  const p = usePeriod("semua");
  const { from, to } = p.range;
  const semua = p.key === "semua";
  const canExport = useCan("data.ekspor");

  async function load() {
    setLoading(true);
    setError(null);
    const { data, error } = await supabaseBrowser()
      .from("customers")
      .select("id,nama,whatsapp,catatan,alamat,created_at,transactions(total,status,created_at)")
      .order("nama")
      .limit(5000);
    setLoading(false);
    if (error) return setError(errMsg(error));
    setRows((data ?? []) as Row[]);
  }
  useEffect(() => {
    void load();
  }, []);

  const view = useMemo(() => {
    const n = q.trim().toLowerCase();
    const digits = q.replace(/\D/g, "");
    return rows
      .map((r) => {
        // transaksi selesai di periode terpilih (Semua Waktu = tanpa batas)
        const ok = r.transactions.filter(
          (t) => t.status === "selesai" && (semua || (new Date(t.created_at) >= new Date(from) && new Date(t.created_at) < new Date(to))),
        );
        return {
          ...r,
          belanja: ok.reduce((s, t) => s + Number(t.total), 0),
          terakhir: ok.map((t) => t.created_at).sort().at(-1) ?? null,
          jumlah: ok.length,
        };
      })
      // di periode tertentu, tampilkan pelanggan yang belanja di periode itu saja
      .filter((r) => semua || r.jumlah > 0)
      .filter((r) => (!n || r.nama.toLowerCase().includes(n) || (r.alamat ?? "").toLowerCase().includes(n) || (digits.length >= 3 && (r.whatsapp ?? "").includes(normalizeWa(digits)))));
  }, [rows, q, semua, from, to]);

  const totalBelanja = view.reduce((s, r) => s + r.belanja, 0);

  async function exportXlsx() {
    try {
      const XLSX = await import("xlsx");
      const ws = XLSX.utils.json_to_sheet(
        view.map((r) => ({
          Nama: r.nama,
          WhatsApp: r.whatsapp ? waDisplay(r.whatsapp) : "",
          Alamat: r.alamat ?? "",
          Transaksi: r.jumlah,
          "Total Belanja": r.belanja,
          "Terakhir Belanja": r.terakhir ? fmtDate(r.terakhir) : "",
          "Pelanggan Sejak": fmtDate(r.created_at),
        })),
      );
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Pelanggan");
      XLSX.writeFile(wb, `pelanggan-${semua ? "semua" : `${p.dates.from}_${p.dates.to}`}-${fileStamp()}.xlsx`);
    } catch (e) {
      toast.bad(errMsg(e));
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    if (!form.nama.trim()) return setFormErr("Nama wajib diisi.");
    const wa = normalizeWa(form.wa);
    if (form.wa.trim() && wa.length < 10) return setFormErr("Nomor WhatsApp terlalu pendek.");
    setBusy(true);
    const { error } = await supabaseBrowser().from("customers").insert({ nama: form.nama.trim(), whatsapp: wa || null, alamat: form.alamat.trim() || null, catatan: form.catatan.trim() || null });
    setBusy(false);
    if (error) return setFormErr(error.code === "23505" ? "Nomor WhatsApp ini sudah dipakai pelanggan lain." : errMsg(error));
    toast.ok("Pelanggan ditambahkan.");
    setForm(null);
    void load();
  }

  return (
    <Shell>
      <PageHead title="Pelanggan" desc={`${rows.length} pelanggan`}>
        {canExport ? (
          <Button onClick={exportXlsx} disabled={loading || !view.length}>
            <Download className="size-4" aria-hidden="true" />
            Export
          </Button>
        ) : null}
        <Button variant="primary" onClick={() => { setForm({ nama: "", wa: "", alamat: "", catatan: "" }); setFormErr(null); }}>
          Tambah Pelanggan
        </Button>
      </PageHead>
      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama, nomor WhatsApp, atau alamat" aria-label="Cari Pelanggan" className="lg:max-w-sm" />
        <PeriodFilter p={p} keys={KEYS} />
      </div>
      {!semua && !loading && !error ? (
        <p className="mb-3 text-sm text-muted">
          {view.length} pelanggan belanja di periode ini, total <span className="num font-semibold text-heading">{rp(totalBelanja)}</span>.
        </p>
      ) : null}
      <DataState
        loading={loading}
        error={error}
        empty={!view.length}
        onRetry={load}
        emptyTitle={!rows.length ? "Belum Ada Pelanggan" : !semua && !q ? "Belum Ada Pelanggan Yang Belanja Di Periode Ini" : "Tidak Ada Pelanggan Yang Cocok"}
        emptyText={rows.length ? undefined : "Pelanggan juga bisa ditambahkan langsung dari layar kasir."}
      >
        <div className="overflow-x-auto rounded-[var(--radius-ui)] border border-line bg-panel">
          <table className="w-full min-w-[880px] text-sm">
            <thead>
              <tr>
                <th className={th}>Nama</th>
                <th className={th}>WhatsApp</th>
                <th className={th}>Alamat</th>
                <th className={thR}>Transaksi</th>
                <th className={thR}>Total Belanja</th>
                <th className={th}>Terakhir Belanja</th>
              </tr>
            </thead>
            <tbody>
              {view.map((r) => (
                <tr key={r.id} className="hv-row transition-colors">
                  <td className={td}>
                    <Link href={`/dashboard/pelanggan/${r.id}`} className="group flex min-h-11 items-center gap-3">
                      <StAvatar nama={r.nama} warna />
                      <span className="min-w-0 shrink-0">
                        <span className="block whitespace-nowrap font-semibold text-heading group-hover:underline group-hover:text-hover group-hover:underline-offset-2">{r.nama}</span>
                        <span className="block whitespace-nowrap text-xs text-muted">Sejak {fmtDate(r.created_at)}</span>
                      </span>
                      {!r.jumlah ? <Tag className="whitespace-nowrap">Belum Belanja</Tag> : null}
                    </Link>
                  </td>
                  <td className={cx(td, "num whitespace-nowrap")}>{r.whatsapp ? waDisplay(r.whatsapp) : <span className="text-muted">-</span>}</td>
                  <td className={cx(td, "max-w-[240px]")}>
                    {r.alamat ? (
                      <span className="line-clamp-2" title={r.alamat}>
                        {r.alamat}
                      </span>
                    ) : (
                      <span className="text-muted">-</span>
                    )}
                  </td>
                  <td className={tdR}>{r.jumlah}</td>
                  <td className={cx(tdR, "font-semibold")}>{rp(r.belanja)}</td>
                  <td className={cx(td, "whitespace-nowrap")}>{r.terakhir ? fmtDate(r.terakhir) : <span className="text-muted">-</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </DataState>

      <Dialog open={!!form} onClose={() => setForm(null)} title="Tambah Pelanggan" size="sm">
        {form ? (
          <form onSubmit={save} className="flex flex-col gap-4">
            <Field label="Nama" htmlFor="c-nama">
              <Input id="c-nama" autoFocus value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} />
            </Field>
            <Field label="WhatsApp" htmlFor="c-wa" hint="Opsional. Contoh 0812-3456-7890">
              <Input id="c-wa" inputMode="tel" value={form.wa} onChange={(e) => setForm({ ...form, wa: e.target.value })} />
            </Field>
            <Field label="Alamat" htmlFor="c-alamat" hint="Opsional, tampil di invoice">
              <Textarea id="c-alamat" value={form.alamat} onChange={(e) => setForm({ ...form, alamat: e.target.value })} />
            </Field>
            <Field label="Catatan" htmlFor="c-cat">
              <Textarea id="c-cat" value={form.catatan} onChange={(e) => setForm({ ...form, catatan: e.target.value })} />
            </Field>
            {formErr ? (
              <p role="alert" className="text-sm text-bad">
                {formErr}
              </p>
            ) : null}
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setForm(null)}>
                Batal
              </Button>
              <Button type="submit" variant="primary" loading={busy}>
                Simpan
              </Button>
            </div>
          </form>
        ) : null}
      </Dialog>
    </Shell>
  );
}
