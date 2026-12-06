"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { fmtDate, fmtDateTime, normalizeWa, power, rp, todayWIB, waDisplay } from "@/lib/format";
import { ORDER_STATUS, SUMBER_RESEP, type Customer, type Prescription } from "@/lib/types";
import { Button, Card, DataState, Dialog, ErrorState, Field, Input, LoadingRows, PayStatusTag, Select, Tag, Textarea, toast, td, tdR, th, thR, Table } from "@/components/ui";
import { PageHead, Shell } from "@/components/dash/page-head";
import { TransactionDetail } from "@/components/trx/transaction-detail";

type Trx = { id: string; no_nota: string; created_at: string; total: number; sisa: number; status: string; status_bayar: string };
type Ord = { id: string; status: string; estimasi_ambil: string | null; transactions: { no_nota: string } | null };

const RX_KEYS = ["od_sph", "od_cyl", "od_axis", "od_add", "os_sph", "os_cyl", "os_axis", "os_add", "pd"] as const;
type RxKey = (typeof RX_KEYS)[number];

export function CustomerDetail({ id }: { id: string }) {
  const [c, setC] = useState<Customer | null>(null);
  const [trx, setTrx] = useState<Trx[]>([]);
  const [rx, setRx] = useState<Prescription[]>([]);
  const [orders, setOrders] = useState<Ord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<{ nama: string; wa: string; catatan: string } | null>(null);
  const [rxEdit, setRxEdit] = useState<Partial<Prescription> | null>(null);
  const [detail, setDetail] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    const sb = supabaseBrowser();
    const [a, b, d, e] = await Promise.all([
      sb.from("customers").select("*").eq("id", id).maybeSingle(),
      sb.from("transactions").select("id,no_nota,created_at,total,sisa,status,status_bayar").eq("customer_id", id).order("created_at", { ascending: false }).limit(200),
      sb.from("prescriptions").select("*").eq("customer_id", id).order("tanggal", { ascending: false }),
      sb.from("orders").select("id,status,estimasi_ambil,transactions(no_nota)").eq("customer_id", id).order("created_at", { ascending: false }),
    ]);
    setLoading(false);
    const err = a.error ?? b.error ?? d.error ?? e.error;
    if (err) return setError(errMsg(err));
    if (!a.data) return setError("Pelanggan tidak ditemukan.");
    setC(a.data as Customer);
    setTrx((b.data ?? []) as Trx[]);
    setRx((d.data ?? []) as Prescription[]);
    setOrders((e.data ?? []) as unknown as Ord[]);
  }
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (loading && !c) return <Shell><LoadingRows rows={6} /></Shell>;
  if (error || !c) return <Shell><ErrorState message={error ?? "Gagal memuat."} onRetry={load} /></Shell>;

  const ok = trx.filter((t) => t.status === "selesai");
  const belanja = ok.reduce((s, t) => s + Number(t.total), 0);
  const sisa = ok.reduce((s, t) => s + Number(t.sisa), 0);

  return (
    <Shell>
      <PageHead title={c.nama} desc={`WhatsApp ${waDisplay(c.whatsapp)}${c.catatan ? ` · ${c.catatan}` : ""}`}>
        <Link href="/dashboard/pelanggan" className="inline-flex min-h-11 items-center rounded-[var(--radius-ui)] px-4 text-sm font-medium hover:bg-line/60">
          Semua pelanggan
        </Link>
        <Button onClick={() => setEdit({ nama: c.nama, wa: c.whatsapp ? `0${c.whatsapp.slice(2)}` : "", catatan: c.catatan ?? "" })}>Ubah data</Button>
      </PageHead>

      <dl className="mb-4 grid grid-cols-3 gap-px overflow-hidden rounded-[var(--radius-ui)] border border-line bg-line">
        {[
          ["Transaksi", String(ok.length)],
          ["Total belanja", rp(belanja)],
          ["Sisa tagihan", rp(sisa)],
        ].map(([k, v]) => (
          <div key={k} className="bg-panel px-4 py-3">
            <dt className="text-xs text-muted">{k}</dt>
            <dd className={`num text-lg font-semibold ${k === "Sisa tagihan" && sisa > 0 ? "text-warn" : ""}`}>{v}</dd>
          </div>
        ))}
      </dl>
      {sisa > 0 ? (
        <p className="mb-4 text-sm">
          <Link href={`/kasir/pelunasan?nota=${encodeURIComponent(ok.find((t) => Number(t.sisa) > 0)?.no_nota ?? "")}`} className="font-medium underline underline-offset-2">
            Terima pelunasan di layar kasir
          </Link>
        </p>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Resep" action={<Button className="min-h-10" onClick={() => setRxEdit({ tanggal: todayWIB(), sumber: "toko" })}>Tambah resep</Button>}>
          {rx.length === 0 ? (
            <p className="text-sm text-muted">Belum ada resep tersimpan.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {rx.map((r) => (
                <li key={r.id} className="rounded-[var(--radius-ui)] border border-line p-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-sm font-medium">
                      {fmtDate(r.tanggal)} <span className="font-normal text-muted">· {SUMBER_RESEP[r.sumber]}</span>
                    </span>
                    <Button variant="ghost" className="min-h-10" onClick={() => setRxEdit(r)}>
                      Ubah
                    </Button>
                  </div>
                  <RxTable r={r} />
                  {r.catatan ? <p className="mt-2 text-xs text-muted">{r.catatan}</p> : null}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Pesanan kacamata">
          {orders.length === 0 ? (
            <p className="text-sm text-muted">Belum ada pesanan.</p>
          ) : (
            <ul className="divide-y divide-line text-sm">
              {orders.map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-2 py-2">
                  <span className="num">{o.transactions?.no_nota}</span>
                  <span className="text-muted">Ambil {o.estimasi_ambil ? fmtDate(o.estimasi_ambil) : "-"}</span>
                  <Tag tone={o.status === "siap" ? "ok" : o.status === "batal" ? "bad" : o.status === "selesai" ? "neutral" : "warn"}>{ORDER_STATUS[o.status]}</Tag>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <h2 className="mb-2 mt-6 text-base font-semibold">Riwayat transaksi</h2>
      <DataState loading={false} error={null} empty={!trx.length} emptyTitle="Belum ada transaksi">
        <Table>
          <thead>
            <tr>
              <th className={th}>No. Nota</th>
              <th className={th}>Waktu</th>
              <th className={thR}>Total</th>
              <th className={thR}>Sisa</th>
              <th className={th}>Status</th>
            </tr>
          </thead>
          <tbody>
            {trx.map((t) => (
              <tr key={t.id}>
                <td className={td}>
                  <button type="button" className="num min-h-10 font-medium underline underline-offset-2" onClick={() => setDetail(t.id)}>
                    {t.no_nota}
                  </button>
                </td>
                <td className={td}>{fmtDateTime(t.created_at)}</td>
                <td className={tdR}>{rp(t.total)}</td>
                <td className={tdR}>{Number(t.sisa) > 0 && t.status === "selesai" ? rp(t.sisa) : "-"}</td>
                <td className={td}>
                  <PayStatusTag status={t.status_bayar} trxStatus={t.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </DataState>

      <TransactionDetail id={detail} onClose={() => setDetail(null)} canCancel pelunasanHref="/kasir/pelunasan" onChanged={load} />
      <EditCustomer c={c} form={edit} setForm={setEdit} onSaved={load} />
      <RxDialog customerId={c.id} rx={rxEdit} onClose={() => setRxEdit(null)} onSaved={load} />
    </Shell>
  );
}

function RxTable({ r }: { r: Prescription }) {
  const v = (n: number | null, isPower = true) => (n === null ? "-" : isPower ? power(n) : String(n));
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-xs text-muted">
          <th className="text-left font-semibold">Mata</th>
          <th className="text-right font-semibold">SPH</th>
          <th className="text-right font-semibold">CYL</th>
          <th className="text-right font-semibold">AXIS</th>
          <th className="text-right font-semibold">ADD</th>
        </tr>
      </thead>
      <tbody className="num">
        <tr>
          <th scope="row" className="text-left font-medium">OD</th>
          <td className="text-right">{v(r.od_sph)}</td>
          <td className="text-right">{v(r.od_cyl)}</td>
          <td className="text-right">{v(r.od_axis, false)}</td>
          <td className="text-right">{v(r.od_add)}</td>
        </tr>
        <tr>
          <th scope="row" className="text-left font-medium">OS</th>
          <td className="text-right">{v(r.os_sph)}</td>
          <td className="text-right">{v(r.os_cyl)}</td>
          <td className="text-right">{v(r.os_axis, false)}</td>
          <td className="text-right">{v(r.os_add)}</td>
        </tr>
      </tbody>
      {r.pd ? (
        <tfoot>
          <tr>
            <td colSpan={5} className="pt-1 text-xs text-muted">
              PD {r.pd} mm
            </td>
          </tr>
        </tfoot>
      ) : null}
    </table>
  );
}

function EditCustomer({
  c,
  form,
  setForm,
  onSaved,
}: {
  c: Customer;
  form: { nama: string; wa: string; catatan: string } | null;
  setForm: (f: { nama: string; wa: string; catatan: string } | null) => void;
  onSaved: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    if (!form.nama.trim()) return setErr("Nama wajib diisi.");
    const wa = normalizeWa(form.wa);
    setBusy(true);
    const { error } = await supabaseBrowser().from("customers").update({ nama: form.nama.trim(), whatsapp: wa || null, catatan: form.catatan.trim() || null }).eq("id", c.id);
    setBusy(false);
    if (error) return setErr(error.code === "23505" ? "Nomor WhatsApp ini sudah dipakai pelanggan lain." : errMsg(error));
    toast.ok("Data pelanggan disimpan.");
    setForm(null);
    onSaved();
  }
  return (
    <Dialog open={!!form} onClose={() => setForm(null)} title="Ubah data pelanggan" size="sm">
      {form ? (
        <form onSubmit={save} className="flex flex-col gap-4">
          <Field label="Nama" htmlFor="e-nama">
            <Input id="e-nama" value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} />
          </Field>
          <Field label="WhatsApp" htmlFor="e-wa">
            <Input id="e-wa" inputMode="tel" value={form.wa} onChange={(e) => setForm({ ...form, wa: e.target.value })} />
          </Field>
          <Field label="Catatan" htmlFor="e-cat">
            <Textarea id="e-cat" value={form.catatan} onChange={(e) => setForm({ ...form, catatan: e.target.value })} />
          </Field>
          {err ? <p role="alert" className="text-sm text-bad">{err}</p> : null}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setForm(null)}>Batal</Button>
            <Button type="submit" variant="primary" loading={busy}>Simpan</Button>
          </div>
        </form>
      ) : null}
    </Dialog>
  );
}

function RxDialog({ customerId, rx, onClose, onSaved }: { customerId: string; rx: Partial<Prescription> | null; onClose: () => void; onSaved: () => void }) {
  const [vals, setVals] = useState<Record<RxKey, string>>({} as Record<RxKey, string>);
  const [tanggal, setTanggal] = useState(todayWIB());
  const [sumber, setSumber] = useState<Prescription["sumber"]>("toko");
  const [catatan, setCatatan] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!rx) return;
    const v = {} as Record<RxKey, string>;
    RX_KEYS.forEach((k) => (v[k] = rx[k] === null || rx[k] === undefined ? "" : String(rx[k])));
    setVals(v);
    setTanggal(rx.tanggal ?? todayWIB());
    setSumber(rx.sumber ?? "toko");
    setCatatan(rx.catatan ?? "");
    setErr(null);
  }, [rx]);

  async function save() {
    const payload: Record<string, unknown> = { customer_id: customerId, tanggal, sumber, catatan: catatan.trim() || null };
    for (const k of RX_KEYS) {
      const s = (vals[k] ?? "").trim().replace(",", ".");
      const n = s === "" ? null : Number(s);
      if (n !== null && Number.isNaN(n)) return setErr("Isi resep dengan angka, contoh -2.25.");
      payload[k] = n;
    }
    for (const a of [payload.od_axis, payload.os_axis] as (number | null)[]) if (a !== null && (a < 0 || a > 180)) return setErr("AXIS harus 0 sampai 180.");
    setBusy(true);
    const sb = supabaseBrowser();
    const { error } = rx?.id ? await sb.from("prescriptions").update(payload).eq("id", rx.id) : await sb.from("prescriptions").insert(payload);
    setBusy(false);
    if (error) return setErr(errMsg(error));
    toast.ok("Resep disimpan.");
    onClose();
    onSaved();
  }

  const cell = (k: RxKey, label: string) => (
    <Input aria-label={label} inputMode="decimal" className="num min-h-10 px-2 text-center" value={vals[k] ?? ""} onChange={(e) => setVals({ ...vals, [k]: e.target.value })} />
  );

  return (
    <Dialog
      open={!!rx}
      onClose={onClose}
      title={rx?.id ? "Ubah resep" : "Tambah resep"}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Batal</Button>
          <Button variant="primary" onClick={save} loading={busy}>Simpan resep</Button>
        </>
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[420px] text-sm">
          <thead>
            <tr className="text-xs text-muted">
              <th className="py-1 text-left font-semibold">Mata</th>
              <th className="py-1 font-semibold">SPH</th>
              <th className="py-1 font-semibold">CYL</th>
              <th className="py-1 font-semibold">AXIS</th>
              <th className="py-1 font-semibold">ADD</th>
            </tr>
          </thead>
          <tbody>
            {(["od", "os"] as const).map((eye) => (
              <tr key={eye}>
                <th scope="row" className="py-1 pr-2 text-left font-medium">{eye === "od" ? "OD (Kanan)" : "OS (Kiri)"}</th>
                <td className="p-1">{cell(`${eye}_sph`, `SPH ${eye === "od" ? "kanan" : "kiri"}`)}</td>
                <td className="p-1">{cell(`${eye}_cyl`, `CYL ${eye === "od" ? "kanan" : "kiri"}`)}</td>
                <td className="p-1">{cell(`${eye}_axis`, `AXIS ${eye === "od" ? "kanan" : "kiri"}`)}</td>
                <td className="p-1">{cell(`${eye}_add`, `ADD ${eye === "od" ? "kanan" : "kiri"}`)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <Field label="PD (mm)" htmlFor="rx-pd">
          <Input id="rx-pd" inputMode="decimal" value={vals.pd ?? ""} onChange={(e) => setVals({ ...vals, pd: e.target.value })} />
        </Field>
        <Field label="Tanggal periksa" htmlFor="rx-tgl">
          <Input id="rx-tgl" type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
        </Field>
        <Field label="Sumber" htmlFor="rx-src">
          <Select id="rx-src" value={sumber} onChange={(e) => setSumber(e.target.value as Prescription["sumber"])}>
            {Object.entries(SUMBER_RESEP).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </Select>
        </Field>
        <Field label="Catatan" htmlFor="rx-cat" className="sm:col-span-3">
          <Input id="rx-cat" value={catatan} onChange={(e) => setCatatan(e.target.value)} />
        </Field>
      </div>
      {err ? <p role="alert" className="mt-3 text-sm text-bad">{err}</p> : null}
    </Dialog>
  );
}
