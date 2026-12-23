"use client";

import { useEffect, useState } from "react";
import { Button, Dialog, ErrorState, LoadingRows, Segmented, Tag } from "@/components/ui";
import { TransactionDetail } from "@/components/trx/transaction-detail";
import { RxDialog } from "@/components/rx-form-dialog";
import { RxTable } from "@/components/rx-table";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { fmtDate, fmtDateTimeSec, rp, todayWIB, waDisplay } from "@/lib/format";
import { waPengingatUrl, type TokoPoin } from "@/lib/poin";
import { MessageCircle } from "lucide-react";
import { SUMBER_RESEP, type Prescription } from "@/lib/types";

type Pelanggan = { id: string; nama: string; whatsapp: string | null };

type Trx = { id: string; no_nota: string; created_at: string; total: number; status: string };

/**
 * Detail member di layar kasir: total poin, riwayat transaksi (klik untuk detail nota beserta resepnya),
 * dan resep mata tersimpan yang bisa ditambah dan diubah.
 */
export function ResepDialog({ customer, onClose }: { customer: Pelanggan | null; onClose: () => void }) {
  const [rx, setRx] = useState<Prescription[] | null>(null);
  const [catatan, setCatatan] = useState<string | null>(null);
  const [alamat, setAlamat] = useState<string | null>(null);
  const [poin, setPoin] = useState<number | null>(null);
  const [hangus, setHangus] = useState<string | null>(null);
  const [toko, setToko] = useState<TokoPoin | null>(null);
  const [trx, setTrx] = useState<Trx[] | null>(null);
  const [tab, setTab] = useState<"riwayat" | "resep">("riwayat");
  const [open, setOpen] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [edit, setEdit] = useState<Partial<Prescription> | null>(null);
  const id = customer?.id;

  useEffect(() => {
    if (!id) return;
    let off = false;
    setRx(null);
    setTrx(null);
    setErr(null);
    const sb = supabaseBrowser();
    Promise.all([
      sb.from("prescriptions").select("*").eq("customer_id", id).order("tanggal", { ascending: false }),
      sb.from("customers").select("catatan,alamat,poin").eq("id", id).maybeSingle(),
      sb.from("transactions").select("id,no_nota,created_at,total,status").eq("customer_id", id).order("created_at", { ascending: false }).limit(100),
      sb.rpc("poin_kedaluwarsa", { p_customer: id }),
      sb.from("store_settings").select("nama_toko,poin_nilai,poin_masa_berlaku").eq("id", 1).maybeSingle(),
    ]).then(([r, c, t, k, s]) => {
      if (off) return;
      if (r.error) return setErr(errMsg(r.error));
      if (t.error) return setErr(errMsg(t.error));
      setRx((r.data ?? []) as Prescription[]);
      setTrx((t.data ?? []) as Trx[]);
      setCatatan((c.data?.catatan as string | null) ?? null);
      setAlamat((c.data?.alamat as string | null) ?? null);
      setPoin(c.data ? Number(c.data.poin ?? 0) : null);
      // tanggal hangus poin; kosong bila masa berlaku tidak diatur atau fitur belum dipasang
      setHangus(((k.data ?? []) as { kedaluwarsa: string | null }[])[0]?.kedaluwarsa ?? null);
      setToko((s.data as TokoPoin | null) ?? null);
    });
    return () => {
      off = true;
    };
  }, [id, tick]);

  return (
    <>
    <Dialog
      open={!!customer}
      onClose={onClose}
      title={customer ? customer.nama : "Detail Pelanggan"}
      size="md"
      footer={
        tab === "resep" ? (
          <Button variant="primary" onClick={() => setEdit({ tanggal: todayWIB(), sumber: "toko" })} disabled={!rx}>
            Tambah Resep
          </Button>
        ) : undefined
      }
    >
      <dl className="mb-4 grid grid-cols-3 gap-2 text-sm">
        {[
          ["Total poin", poin === null ? "-" : String(poin)],
          ["Transaksi", trx ? String(trx.filter((x) => x.status === "selesai").length) : "-"],
          ["Total belanja", trx ? rp(trx.filter((x) => x.status === "selesai").reduce((s, x) => s + Number(x.total), 0)) : "-"],
        ].map(([k, v]) => (
          <div key={k} className="rounded-[var(--radius-ui)] border border-line px-3 py-2">
            <dt className="text-xs text-muted">{k}</dt>
            <dd className="num font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      {poin && poin > 0 && (hangus || customer?.whatsapp) ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-ui)] border border-line bg-cream px-3 py-2 text-sm">
          <span>{hangus ? <>Poin hangus <strong className="font-semibold">{fmtDate(hangus)}</strong></> : "Poin tidak hangus"}</span>
          {customer?.whatsapp && toko ? (
            <a
              href={waPengingatUrl({ nama: customer.nama, whatsapp: customer.whatsapp, poin, kedaluwarsa: hangus }, toko)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1.5 font-medium text-ink underline underline-offset-2 hover:decoration-2 hover:text-hover"
            >
              <MessageCircle className="size-4" aria-hidden="true" />
              Kirim Pengingat
            </a>
          ) : null}
        </div>
      ) : null}
      {customer?.whatsapp || alamat || catatan ? (
        <div className="mb-4 text-sm text-muted">
          {customer?.whatsapp ? <p className="num">{waDisplay(customer.whatsapp)}</p> : null}
          {alamat ? <p className="mt-1">{alamat}</p> : null}
          {catatan ? <p className="mt-1 text-ink">{catatan}</p> : null}
        </div>
      ) : null}
      <Segmented
        label="Bagian Detail Pelanggan"
        value={tab}
        onChange={setTab}
        options={[
          { value: "riwayat", label: "Riwayat Transaksi" },
          { value: "resep", label: `Resep${rx ? ` (${rx.length})` : ""}` },
        ]}
      />
      <div className="mt-3">
      {err ? (
        <ErrorState message={err} onRetry={() => setTick((t) => t + 1)} />
      ) : tab === "riwayat" ? (
        !trx ? (
          <LoadingRows rows={3} label="Memuat Riwayat" />
        ) : trx.length === 0 ? (
          <p className="text-sm text-muted">Pelanggan ini belum pernah bertransaksi.</p>
        ) : (
          <ul className="divide-y divide-line rounded-[var(--radius-ui)] border border-line">
            {trx.map((x) => (
              <li key={x.id}>
                <button type="button" onClick={() => setOpen(x.id)} className="flex min-h-11 w-full items-center gap-3 px-3 py-2 text-left text-sm hv">
                  <span className="min-w-0 flex-1">
                    <span className="num block font-medium underline underline-offset-2">{x.no_nota}</span>
                    <span className="num block text-xs text-muted">{fmtDateTimeSec(x.created_at)}</span>
                  </span>
                  {x.status === "batal" ? <Tag tone="bad">Batal</Tag> : null}
                  <span className="num">{rp(x.total)}</span>
                </button>
              </li>
            ))}
          </ul>
        )
      ) : !rx ? (
        <LoadingRows rows={3} label="Memuat Resep" />
      ) : rx.length === 0 ? (
        <p className="text-sm text-muted">Belum ada resep tersimpan untuk pelanggan ini. Klik Tambah resep untuk mencatat hasil periksa mata.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {rx.map((r, i) => (
            <li key={r.id} className="rounded-[var(--radius-ui)] border border-line p-3">
              <div className="mb-2 flex items-center gap-2">
                <p className="min-w-0 flex-1 text-sm font-medium">
                  {fmtDate(r.tanggal)} <span className="font-normal text-muted">· {SUMBER_RESEP[r.sumber]}</span>
                  {i === 0 ? <span className="ml-2 text-xs font-normal text-ok">Terbaru</span> : null}
                </p>
                <Button variant="ghost" className="min-h-10 px-3 text-xs" onClick={() => setEdit(r)}>
                  Ubah
                </Button>
              </div>
              <RxTable r={r} />
              {r.catatan ? <p className="mt-2 text-xs text-muted">{r.catatan}</p> : null}
            </li>
          ))}
        </ul>
      )}
      </div>
    </Dialog>
    <TransactionDetail id={open} onClose={() => setOpen(null)} canCancel={false} />
    {customer ? <RxDialog customerId={customer.id} rx={edit} onClose={() => setEdit(null)} onSaved={() => setTick((t) => t + 1)} /> : null}
    </>
  );
}
