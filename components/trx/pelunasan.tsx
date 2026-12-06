"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Printer, MessageCircle } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { rp, fmtDate, fmtDateTime, waDisplay } from "@/lib/format";
import { usePosData } from "@/lib/pos-data";
import { printReceipt, waShareUrl } from "@/lib/print";
import { Button, DataState, Dialog, Input, Table, td, tdR, th, thR, toast } from "@/components/ui";
import { PaymentForm, mergeDraft, payPayload, type Draft, type PayLine } from "@/components/pos/payment-dialog";

type Row = {
  id: string;
  no_nota: string;
  created_at: string;
  total: number;
  dibayar: number;
  sisa: number;
  struk_token: string;
  customers: { nama: string; whatsapp: string | null } | null;
  payments: { metode: string; jumlah: number; jenis: string; created_at: string }[];
};

export function PelunasanClient({ initialQuery }: { initialQuery: string }) {
  const { methods, loadedAt, load: loadPos } = usePosData();
  const [q, setQ] = useState(initialQuery);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sel, setSel] = useState<Row | null>(null);
  const [lines, setLines] = useState<PayLine[]>([]);
  const [draft, setDraft] = useState<Draft>({ methodId: "", amount: 0, ref: "" });
  const [busy, setBusy] = useState(false);
  const [payErr, setPayErr] = useState<string | null>(null);
  const [done, setDone] = useState<{ no_nota: string; struk_token: string; sisa: number; kembalian: number; wa: string | null } | null>(null);

  useEffect(() => {
    if (!loadedAt) void loadPos();
  }, [loadedAt, loadPos]);

  async function load() {
    setLoading(true);
    setError(null);
    const { data, error } = await supabaseBrowser()
      .from("transactions")
      .select("id,no_nota,created_at,total,dibayar,sisa,struk_token,customers(nama,whatsapp),payments(metode,jumlah,jenis,created_at)")
      .eq("status", "selesai")
      .gt("sisa", 0)
      .order("created_at", { ascending: true })
      .limit(500);
    setLoading(false);
    if (error) return setError(errMsg(error));
    setRows((data ?? []) as unknown as Row[]);
  }
  useEffect(() => {
    void load();
  }, []);

  useEffect(() => {
    if (initialQuery && rows.length && !sel) {
      const hit = rows.find((r) => r.no_nota === initialQuery);
      if (hit) openPay(hit);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);

  function openPay(r: Row) {
    setSel(r);
    setLines([]);
    setDraft({ methodId: methods[0]?.id ?? "", amount: 0, ref: "" });
    setPayErr(null);
  }

  const needle = q.trim().toLowerCase();
  const filtered = rows.filter(
    (r) =>
      !needle ||
      r.no_nota.toLowerCase().includes(needle) ||
      r.customers?.nama.toLowerCase().includes(needle) ||
      (r.customers?.whatsapp ?? "").includes(needle.replace(/^0/, "62")),
  );

  async function submit() {
    if (!sel) return;
    const all = mergeDraft(lines, draft, methods, Number(sel.sisa));
    if (!all.length) return setPayErr("Isi nominal pembayaran.");
    setBusy(true);
    setPayErr(null);
    const { data, error } = await supabaseBrowser().rpc("add_payment", { p_transaction_id: sel.id, p_payments: payPayload(all) });
    setBusy(false);
    if (error) return setPayErr(errMsg(error));
    const r = data as { no_nota: string; struk_token: string; sisa: number; kembalian: number };
    setDone({ ...r, wa: sel.customers?.whatsapp ?? null });
    setSel(null);
    printReceipt(r.struk_token);
    toast.ok(Number(r.sisa) > 0 ? `Pembayaran diterima, sisa ${rp(r.sisa)}` : `${r.no_nota} lunas`);
    void load();
  }

  const all = sel ? mergeDraft(lines, draft, methods, Number(sel.sisa)) : [];
  const payNow = all.reduce((s, l) => s + l.jumlah, 0);

  return (
    <main className="mx-auto w-full max-w-6xl p-3 sm:p-4">
      <h1 className="mb-3 text-lg font-semibold">Pelunasan tagihan</h1>
      <Input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Cari nomor nota, nama, atau nomor WhatsApp pelanggan"
        aria-label="Cari transaksi belum lunas"
        className="mb-3 sm:max-w-md"
      />
      <DataState
        loading={loading}
        error={error}
        empty={!filtered.length}
        onRetry={load}
        emptyTitle={rows.length ? "Tidak ada yang cocok" : "Tidak ada transaksi belum lunas"}
        emptyText={rows.length ? undefined : "Semua tagihan pelanggan sudah lunas."}
      >
        <Table>
          <thead>
            <tr>
              <th className={th}>No. Nota</th>
              <th className={th}>Tanggal</th>
              <th className={th}>Pelanggan</th>
              <th className={thR}>Total</th>
              <th className={thR}>Dibayar</th>
              <th className={thR}>Sisa</th>
              <th className={th}>
                <span className="sr-only">Aksi</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => (
              <tr key={r.id}>
                <td className={`${td} num font-medium`}>{r.no_nota}</td>
                <td className={td}>{fmtDate(r.created_at)}</td>
                <td className={td}>
                  {r.customers?.nama ?? "-"}
                  <span className="block text-xs text-muted">{waDisplay(r.customers?.whatsapp)}</span>
                </td>
                <td className={tdR}>{rp(r.total)}</td>
                <td className={tdR}>{rp(r.dibayar)}</td>
                <td className={`${tdR} font-semibold text-warn`}>{rp(r.sisa)}</td>
                <td className={`${td} text-right`}>
                  <Button variant="primary" onClick={() => openPay(r)} className="min-h-10">
                    Terima pelunasan
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </DataState>

      <Dialog
        open={!!sel}
        onClose={() => setSel(null)}
        title={sel ? `Pelunasan ${sel.no_nota}` : "Pelunasan"}
        size="lg"
        footer={
          <>
            <Button onClick={() => setSel(null)}>Kembali</Button>
            <Button variant="accent" onClick={submit} loading={busy} disabled={!payNow}>
              Simpan & Cetak Struk Pelunasan
            </Button>
          </>
        }
      >
        {sel ? (
          <>
            <div className="mb-4 grid grid-cols-3 gap-2 rounded-[var(--radius-ui)] bg-cream p-3 text-center">
              <div>
                <p className="text-xs text-muted">Total</p>
                <p className="num font-semibold">{rp(sel.total)}</p>
              </div>
              <div>
                <p className="text-xs text-muted">Sudah dibayar</p>
                <p className="num font-semibold">{rp(sel.dibayar)}</p>
              </div>
              <div>
                <p className="text-xs text-muted">Sisa setelah ini</p>
                <p className="num font-semibold text-warn">{rp(Math.max(Number(sel.sisa) - payNow, 0))}</p>
              </div>
            </div>
            <h3 className="mb-1 text-sm font-semibold">Riwayat pembayaran</h3>
            <ul className="mb-4 text-sm">
              {sel.payments.map((p, i) => (
                <li key={i} className="flex justify-between border-b border-line py-1.5">
                  <span>
                    {p.jenis === "pelunasan" ? "Pelunasan" : "DP"} · {p.metode} · {fmtDateTime(p.created_at)}
                  </span>
                  <span className="num">{rp(p.jumlah)}</span>
                </li>
              ))}
              {!sel.payments.length ? <li className="text-muted">Belum ada pembayaran.</li> : null}
            </ul>
            <PaymentForm methods={methods} tagihan={Number(sel.sisa)} lines={lines} setLines={setLines} draft={draft} setDraft={setDraft} />
            {payErr ? (
              <p role="alert" className="mt-3 rounded-[var(--radius-ui)] bg-bad-bg px-3 py-2 text-sm text-bad">
                {payErr}
              </p>
            ) : null}
          </>
        ) : null}
      </Dialog>

      <Dialog
        open={!!done}
        onClose={() => setDone(null)}
        title="Pelunasan tersimpan"
        size="sm"
        footer={
          <Button variant="primary" onClick={() => setDone(null)} autoFocus>
            Selesai
          </Button>
        }
      >
        {done ? (
          <div className="flex flex-col items-center gap-2 text-center">
            <CheckCircle2 className="size-10 text-ok" aria-hidden="true" />
            <p className="num">{done.no_nota}</p>
            <p className="font-semibold">{Number(done.sisa) > 0 ? `Sisa tagihan ${rp(done.sisa)}` : "Lunas"}</p>
            {Number(done.kembalian) > 0 ? <p className="text-ok">Kembalian {rp(done.kembalian)}</p> : null}
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              <Button onClick={() => printReceipt(done.struk_token)}>
                <Printer className="size-4" aria-hidden="true" />
                Cetak ulang
              </Button>
              <a
                href={waShareUrl(done.struk_token, done.no_nota, done.wa)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-ui)] border border-line-strong bg-panel px-4 text-sm font-medium hover:bg-cream"
              >
                <MessageCircle className="size-4" aria-hidden="true" />
                Kirim WhatsApp
              </a>
            </div>
          </div>
        ) : null}
      </Dialog>
    </main>
  );
}
