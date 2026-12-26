"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { fmtDate, fmtDateTime, normalizeWa, rp, todayWIB, waDisplay } from "@/lib/format";
import { SUMBER_RESEP, type Customer, type Prescription } from "@/lib/types";
import { Button, Card, DataState, Dialog, ErrorState, Field, Input, LoadingRows, Tag, Textarea, toast, td, tdR, th, thR, Table } from "@/components/ui";
import { PageHead, Shell } from "@/components/dash/page-head";
import { TransactionDetail } from "@/components/trx/transaction-detail";
import { KoreksiDialog } from "../../laporan/poin/poin-report";
import { RxTable } from "@/components/rx-table";
import { RxDialog } from "@/components/rx-form-dialog";

type Form = { nama: string; wa: string; alamat: string; catatan: string };

type Trx = { id: string; no_nota: string; created_at: string; total: number; status: string };


export function CustomerDetail({ id }: { id: string }) {
  const [c, setC] = useState<Customer | null>(null);
  const [koreksi, setKoreksi] = useState(false);
  const [trx, setTrx] = useState<Trx[]>([]);
  const [rx, setRx] = useState<Prescription[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<Form | null>(null);
  const [rxEdit, setRxEdit] = useState<Partial<Prescription> | null>(null);
  const [rxHapus, setRxHapus] = useState<Prescription | null>(null);
  const [detail, setDetail] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    const sb = supabaseBrowser();
    const [a, b, d] = await Promise.all([
      sb.from("customers").select("*").eq("id", id).maybeSingle(),
      sb.from("transactions").select("id,no_nota,created_at,total,status").eq("customer_id", id).order("created_at", { ascending: false }).limit(200),
      sb.from("prescriptions").select("*").eq("customer_id", id).order("tanggal", { ascending: false }),
    ]);
    setLoading(false);
    const err = a.error ?? b.error ?? d.error;
    if (err) return setError(errMsg(err));
    if (!a.data) return setError("Pelanggan tidak ditemukan.");
    setC(a.data as Customer);
    setTrx((b.data ?? []) as Trx[]);
    setRx((d.data ?? []) as Prescription[]);
  }
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (loading && !c) return <Shell><LoadingRows rows={6} /></Shell>;
  if (error || !c) return <Shell><ErrorState message={error ?? "Gagal memuat."} onRetry={load} /></Shell>;

  const ok = trx.filter((t) => t.status === "selesai");
  const belanja = ok.reduce((s, t) => s + Number(t.total), 0);

  return (
    <Shell>
      <PageHead title={c.nama} desc={`WhatsApp ${waDisplay(c.whatsapp)}${c.alamat ? ` · ${c.alamat}` : ""}${c.catatan ? ` · ${c.catatan}` : ""}`}>
        <Link href="/dashboard/pelanggan" className="inline-flex min-h-11 items-center rounded-[var(--radius-ui)] px-4 text-sm font-medium hv">
          Semua Pelanggan
        </Link>
        <Button onClick={() => setKoreksi(true)}>Koreksi Poin</Button>
        <Button onClick={() => setEdit({ nama: c.nama, wa: c.whatsapp ? `0${c.whatsapp.slice(2)}` : "", alamat: c.alamat ?? "", catatan: c.catatan ?? "" })}>Ubah Data</Button>
      </PageHead>

      <dl className="mb-4 grid grid-cols-3 gap-px overflow-hidden rounded-[var(--radius-ui)] border border-line bg-line">
        {[
          ["Transaksi", String(ok.length)],
          ["Total belanja", rp(belanja)],
          ["Saldo poin", String((c as { poin?: number }).poin ?? 0)],
        ].map(([k, v]) => (
          <div key={k} className="bg-panel px-4 py-3">
            <dt className="text-xs text-muted">{k}</dt>
            <dd className="num text-lg font-semibold">{v}</dd>
          </div>
        ))}
      </dl>

      <KoreksiDialog target={koreksi ? { id: c.id, nama: c.nama, saldo: (c as { poin?: number }).poin ?? 0 } : null} onClose={() => setKoreksi(false)} onDone={load} />

      <div className="grid gap-4">
        <Card title="Resep" action={<Button className="min-h-10" onClick={() => setRxEdit({ tanggal: todayWIB(), sumber: "toko" })}>Tambah Resep</Button>}>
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
                    <div className="flex shrink-0 gap-1">
                      <Button variant="ghost" className="min-h-11 lg:min-h-10" onClick={() => setRxEdit(r)}>
                        Ubah
                      </Button>
                      <Button variant="ghost" className="min-h-11 lg:min-h-10" aria-label={`Hapus resep ${fmtDate(r.tanggal)}`} onClick={() => setRxHapus(r)}>
                        Hapus
                      </Button>
                    </div>
                  </div>
                  <RxTable r={r} />
                  {r.catatan ? <p className="mt-2 text-xs text-muted">{r.catatan}</p> : null}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <h2 className="mb-2 mt-6 text-base font-semibold">Riwayat Transaksi</h2>
      <DataState loading={false} error={null} empty={!trx.length} emptyTitle="Belum Ada Transaksi">
        <Table>
          <thead>
            <tr>
              <th className={th}>No. Nota</th>
              <th className={th}>Waktu</th>
              <th className={thR}>Total</th>
              <th className={th}>Status</th>
            </tr>
          </thead>
          <tbody>
            {trx.map((t) => (
              <tr key={t.id}>
                <td className={td}>
                  <button type="button" className="num min-h-10 font-medium underline underline-offset-2 hover:text-hover" onClick={() => setDetail(t.id)}>
                    {t.no_nota}
                  </button>
                </td>
                <td className={td}>{fmtDateTime(t.created_at)}</td>
                <td className={tdR}>{rp(t.total)}</td>
                <td className={td}>
                  {t.status === "batal" ? <Tag tone="bad">Batal</Tag> : <Tag tone="ok">Selesai</Tag>}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </DataState>

      <TransactionDetail id={detail} onClose={() => setDetail(null)} canCancel onChanged={load} />
      <EditCustomer c={c} form={edit} setForm={setEdit} onSaved={load} />
      <RxDialog customerId={c.id} rx={rxEdit} onClose={() => setRxEdit(null)} onSaved={load} />
      <HapusResepDialog rx={rxHapus} nama={c.nama} onClose={() => setRxHapus(null)} onDone={load} />
    </Shell>
  );
}

function HapusResepDialog({ rx, nama, onClose, onDone }: { rx: Prescription | null; nama: string; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => setErr(null), [rx]);

  async function hapus() {
    if (!rx) return;
    setBusy(true);
    setErr(null);
    // tanpa hak hapus, database tidak memberi error dan hanya mengembalikan 0 baris
    const { data, error } = await supabaseBrowser().from("prescriptions").delete().eq("id", rx.id).select("id");
    setBusy(false);
    if (error) return setErr(error.code === "23503" ? "Resep ini dipakai di pesanan lensa, jadi tidak bisa dihapus." : errMsg(error));
    if (!data?.length) return setErr("Resep tidak terhapus. Mungkin sudah dihapus, atau akun Anda tidak punya akses.");
    toast.ok("Resep dihapus.");
    onClose();
    onDone();
  }

  return (
    <Dialog
      open={!!rx}
      onClose={onClose}
      title="Hapus Resep"
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Batal</Button>
          <Button variant="danger" onClick={hapus} loading={busy}>Hapus</Button>
        </>
      }
    >
      {rx ? (
        <div className="flex flex-col gap-3 text-sm text-heading">
          <p>
            Hapus resep <strong>{nama}</strong> tanggal <strong>{fmtDate(rx.tanggal)}</strong>? Tindakan ini tidak bisa dibatalkan.
          </p>
          <RxTable r={rx} />
          <p className="text-muted">Resep ini juga tidak tampil lagi di invoice transaksi sebelumnya.</p>
          {err ? <p role="alert" className="text-bad">{err}</p> : null}
        </div>
      ) : null}
    </Dialog>
  );
}

function EditCustomer({
  c,
  form,
  setForm,
  onSaved,
}: {
  c: Customer;
  form: Form | null;
  setForm: (f: Form | null) => void;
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
    const { error } = await supabaseBrowser().from("customers").update({ nama: form.nama.trim(), whatsapp: wa || null, alamat: form.alamat.trim() || null, catatan: form.catatan.trim() || null }).eq("id", c.id);
    setBusy(false);
    if (error) return setErr(error.code === "23505" ? "Nomor WhatsApp ini sudah dipakai pelanggan lain." : errMsg(error));
    toast.ok("Data pelanggan disimpan.");
    setForm(null);
    onSaved();
  }
  return (
    <Dialog open={!!form} onClose={() => setForm(null)} title="Ubah Data Pelanggan" size="sm">
      {form ? (
        <form onSubmit={save} className="flex flex-col gap-4">
          <Field label="Nama" htmlFor="e-nama">
            <Input id="e-nama" value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} />
          </Field>
          <Field label="WhatsApp" htmlFor="e-wa">
            <Input id="e-wa" inputMode="tel" value={form.wa} onChange={(e) => setForm({ ...form, wa: e.target.value })} />
          </Field>
          <Field label="Alamat" htmlFor="e-alamat">
            <Textarea id="e-alamat" value={form.alamat} onChange={(e) => setForm({ ...form, alamat: e.target.value })} placeholder="Opsional, tampil di invoice" />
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

