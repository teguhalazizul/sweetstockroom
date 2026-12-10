"use client";

import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { fmtDate, fmtDateTime, rp } from "@/lib/format";
import { Button, Dialog, ErrorState, LoadingRows, MoneyInput, cx, toast } from "@/components/ui";
import { stDataTd, stDataTh, stField } from "@/components/dash/st";
import { PurchaseStatus } from "./purchase-list";
import { usePayMethods } from "./purchase-form";

type Detail = {
  id: string;
  no_pembelian: string;
  tanggal: string;
  no_faktur: string | null;
  subtotal: number;
  diskon: number;
  total: number;
  dibayar: number;
  sisa: number;
  status_bayar: "lunas" | "belum_lunas";
  status: "selesai" | "batal";
  jatuh_tempo: string | null;
  catatan: string | null;
  alasan_batal: string | null;
  created_at: string;
  suppliers: { nama: string; telepon: string | null } | null;
  profiles: { nama: string } | null;
  purchase_items: { id: string; nama_produk: string; label_varian: string | null; sku: string | null; qty: number; harga_beli: number; total: number }[];
  purchase_payments: { id: string; tanggal: string; jumlah: number; metode: string; catatan: string | null; created_at: string }[];
};

export function PurchaseDetail({ id, onClose, onChanged }: { id: string | null; onClose: () => void; onChanged: () => void }) {
  const [d, setD] = useState<Detail | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [mode, setMode] = useState<"bayar" | "batal" | null>(null);

  async function load(pid: string) {
    setD(null);
    setErr(null);
    const { data, error } = await supabaseBrowser()
      .from("purchases")
      .select(
        "id,no_pembelian,tanggal,no_faktur,subtotal,diskon,total,dibayar,sisa,status_bayar,status,jatuh_tempo,catatan,alasan_batal,created_at,suppliers(nama,telepon),profiles(nama),purchase_items(id,nama_produk,label_varian,sku,qty,harga_beli,total),purchase_payments(id,tanggal,jumlah,metode,catatan,created_at)",
      )
      .eq("id", pid)
      .single();
    if (error) return setErr(errMsg(error));
    const x = data as unknown as Detail;
    x.purchase_payments.sort((a, b) => a.created_at.localeCompare(b.created_at));
    setD(x);
  }
  useEffect(() => {
    setMode(null);
    if (id) void load(id);
  }, [id]);

  function done() {
    setMode(null);
    if (id) void load(id);
    onChanged();
  }

  const info = (label: string, value: React.ReactNode) => (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-sm font-medium text-heading">{value}</dd>
    </div>
  );

  return (
    <Dialog open={!!id} onClose={onClose} title={d ? `Pembelian ${d.no_pembelian}` : "Detail Pembelian"} side>
      {err ? (
        <ErrorState message={err} onRetry={() => id && load(id)} />
      ) : !d ? (
        <LoadingRows rows={5} label="Memuat pembelian" />
      ) : (
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center gap-2">
            <PurchaseStatus r={d} />
            {d.status === "batal" && d.alasan_batal ? <span className="text-sm text-muted">Alasan: {d.alasan_batal}</span> : null}
          </div>
          <dl className="grid grid-cols-2 gap-3">
            {info("Supplier", d.suppliers?.nama ?? "-")}
            {info("Tanggal", fmtDate(d.tanggal))}
            {info("No. Faktur Supplier", d.no_faktur || "-")}
            {info("Jatuh Tempo", d.jatuh_tempo ? fmtDate(d.jatuh_tempo) : "-")}
            {info("Dicatat oleh", d.profiles?.nama ?? "-")}
            {info("Dicatat pada", fmtDateTime(d.created_at))}
          </dl>
          {d.catatan ? <p className="rounded-[var(--radius-st)] bg-canvas px-3 py-2 text-sm">{d.catatan}</p> : null}

          <div className="min-w-0 overflow-x-auto rounded-[var(--radius-st-md)] border border-line">
            <table className="w-full min-w-[480px] border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <th className={cx(stDataTh, "pl-3")}>Barang</th>
                  <th className={cx(stDataTh, "text-right")}>Qty</th>
                  <th className={cx(stDataTh, "text-right")}>Harga Beli</th>
                  <th className={cx(stDataTh, "pr-3 text-right")}>Total</th>
                </tr>
              </thead>
              <tbody>
                {d.purchase_items.map((it) => (
                  <tr key={it.id}>
                    <td className={cx(stDataTd, "pl-3")}>
                      <span className="font-medium text-heading">{it.nama_produk}</span>
                      <span className="block text-xs text-muted">{[it.sku, it.label_varian].filter(Boolean).join(" · ")}</span>
                    </td>
                    <td className={cx(stDataTd, "num text-right")}>{it.qty}</td>
                    <td className={cx(stDataTd, "num whitespace-nowrap text-right")}>{rp(it.harga_beli)}</td>
                    <td className={cx(stDataTd, "num whitespace-nowrap pr-3 text-right")}>{rp(it.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <dl className="flex flex-col gap-1.5 text-sm">
            {[
              ["Subtotal", rp(d.subtotal)],
              ["Diskon", d.diskon > 0 ? `-${rp(d.diskon)}` : "-"],
              ["Total", rp(d.total)],
              ["Dibayar", rp(d.dibayar)],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between">
                <dt className="text-muted">{k}</dt>
                <dd className={cx("num", k === "Total" && "font-semibold text-heading")}>{v}</dd>
              </div>
            ))}
            <div className="flex justify-between border-t border-line pt-2">
              <dt className="font-medium">Sisa hutang</dt>
              <dd className={cx("num font-bold", d.sisa > 0 && d.status === "selesai" ? "text-[#b45309]" : "text-heading")}>{rp(d.status === "batal" ? 0 : d.sisa)}</dd>
            </div>
          </dl>

          <div>
            <h3 className="mb-2 text-sm font-semibold text-heading">Riwayat pembayaran</h3>
            {d.purchase_payments.length ? (
              <ul className="flex flex-col divide-y divide-line rounded-[var(--radius-st-md)] border border-line">
                {d.purchase_payments.map((py) => (
                  <li key={py.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                    <span>
                      <span className="block text-heading">{fmtDate(py.tanggal)} · {py.metode}</span>
                      {py.catatan ? <span className="block text-xs text-muted">{py.catatan}</span> : null}
                    </span>
                    <span className="num font-medium text-heading">{rp(py.jumlah)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">Belum ada pembayaran.</p>
            )}
          </div>

          {d.status === "selesai" ? (
            mode === "bayar" ? (
              <BayarForm d={d} onCancel={() => setMode(null)} onDone={done} />
            ) : mode === "batal" ? (
              <BatalForm d={d} onCancel={() => setMode(null)} onDone={done} />
            ) : (
              <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
                <Button variant="danger" onClick={() => setMode("batal")}>
                  Batalkan Pembelian
                </Button>
                {d.sisa > 0 ? (
                  <Button variant="primary" onClick={() => setMode("bayar")}>
                    Bayar Hutang
                  </Button>
                ) : null}
              </div>
            )
          ) : null}
        </div>
      )}
    </Dialog>
  );
}

function BayarForm({ d, onCancel, onDone }: { d: Detail; onCancel: () => void; onDone: () => void }) {
  const methods = usePayMethods();
  const [jumlah, setJumlah] = useState(Number(d.sisa));
  const [metode, setMetode] = useState("Tunai");
  const [catatan, setCatatan] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (jumlah <= 0) return setErr("Isi jumlah bayar.");
    if (jumlah > d.sisa) return setErr(`Jumlah bayar melebihi sisa hutang ${rp(d.sisa)}.`);
    setBusy(true);
    const { error } = await supabaseBrowser().rpc("pay_purchase", { p_id: d.id, p_jumlah: jumlah, p_metode: metode, p_catatan: catatan });
    setBusy(false);
    if (error) return setErr(errMsg(error));
    toast.ok(jumlah >= d.sisa ? "Hutang lunas." : "Pembayaran hutang dicatat.");
    onDone();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-[var(--radius-st-md)] border border-line p-4">
      <h3 className="text-sm font-semibold text-heading">Bayar hutang</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="bayar-jumlah" className="text-sm font-medium">
            Jumlah
          </label>
          <MoneyInput id="bayar-jumlah" value={jumlah} onChange={setJumlah} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="bayar-metode" className="text-sm font-medium">
            Metode
          </label>
          <select id="bayar-metode" value={metode} onChange={(e) => setMetode(e.target.value)} className={cx(stField, "px-3")}>
            {methods.map((m) => (
              <option key={m}>{m}</option>
            ))}
          </select>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="bayar-catatan" className="text-sm font-medium">
          Catatan
        </label>
        <input id="bayar-catatan" value={catatan} onChange={(e) => setCatatan(e.target.value)} className={cx(stField, "px-3")} />
      </div>
      {err ? (
        <p role="alert" className="text-sm text-bad">
          {err}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>
          Batal
        </Button>
        <Button type="submit" variant="primary" loading={busy}>
          Simpan Pembayaran
        </Button>
      </div>
    </form>
  );
}

function BatalForm({ d, onCancel, onDone }: { d: Detail; onCancel: () => void; onDone: () => void }) {
  const [alasan, setAlasan] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!alasan.trim()) return setErr("Isi alasan pembatalan.");
    setBusy(true);
    const { error } = await supabaseBrowser().rpc("cancel_purchase", { p_id: d.id, p_alasan: alasan });
    setBusy(false);
    if (error) return setErr(errMsg(error));
    toast.ok(`Pembelian ${d.no_pembelian} dibatalkan.`);
    onDone();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-[var(--radius-st-md)] border border-[#f3b8b1] bg-[#fff8f7] p-4">
      <h3 className="text-sm font-semibold text-heading">Batalkan pembelian?</h3>
      <p className="text-sm text-heading">
        Stok barang di pembelian ini dikurangi kembali. Harga beli terakhir tidak ikut dikembalikan. Tindakan ini tidak bisa diurungkan.
      </p>
      {d.dibayar > 0 ? (
        <p className="rounded-[var(--radius-st)] bg-[#fff1d6] px-3 py-2 text-sm text-[#653e00]">
          Sudah dibayar {rp(d.dibayar)} ke supplier. Bila uangnya dikembalikan, catat di Transaksi › Keuangan sebagai pemasukan.
        </p>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <label htmlFor="batal-alasan" className="text-sm font-medium">
          Alasan
        </label>
        <input id="batal-alasan" autoFocus value={alasan} onChange={(e) => setAlasan(e.target.value)} placeholder="Contoh: salah input qty" className={cx(stField, "px-3")} />
      </div>
      {err ? (
        <p role="alert" className="text-sm text-bad">
          {err}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>
          Kembali
        </Button>
        <Button type="submit" variant="danger" loading={busy}>
          Batalkan Pembelian
        </Button>
      </div>
    </form>
  );
}
