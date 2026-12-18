"use client";

import { useEffect, useState } from "react";
import { Button, Dialog, ErrorState, LoadingRows } from "@/components/ui";
import { RxDialog } from "@/components/rx-form-dialog";
import { RxTable } from "@/components/rx-table";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { fmtDate, todayWIB, waDisplay } from "@/lib/format";
import { SUMBER_RESEP, type Prescription } from "@/lib/types";

type Pelanggan = { id: string; nama: string; whatsapp: string | null };

/** Detail pelanggan di layar kasir: resep mata tersimpan (terbaru di atas), bisa tambah dan ubah resep. */
export function ResepDialog({ customer, onClose }: { customer: Pelanggan | null; onClose: () => void }) {
  const [rx, setRx] = useState<Prescription[] | null>(null);
  const [catatan, setCatatan] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [edit, setEdit] = useState<Partial<Prescription> | null>(null);
  const id = customer?.id;

  useEffect(() => {
    if (!id) return;
    let off = false;
    setRx(null);
    setErr(null);
    const sb = supabaseBrowser();
    Promise.all([
      sb.from("prescriptions").select("*").eq("customer_id", id).order("tanggal", { ascending: false }),
      sb.from("customers").select("catatan").eq("id", id).maybeSingle(),
    ]).then(([r, c]) => {
      if (off) return;
      if (r.error) return setErr(errMsg(r.error));
      setRx((r.data ?? []) as Prescription[]);
      setCatatan((c.data?.catatan as string | null) ?? null);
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
      title={customer ? `Resep ${customer.nama}` : "Resep"}
      size="md"
      footer={
        <Button variant="primary" onClick={() => setEdit({ tanggal: todayWIB(), sumber: "toko" })} disabled={!rx}>
          Tambah resep
        </Button>
      }
    >
      {customer?.whatsapp || catatan ? (
        <div className="mb-4 text-sm text-muted">
          {customer?.whatsapp ? <p className="num">{waDisplay(customer.whatsapp)}</p> : null}
          {catatan ? <p className="mt-1 text-ink">{catatan}</p> : null}
        </div>
      ) : null}
      {err ? (
        <ErrorState message={err} onRetry={() => setTick((t) => t + 1)} />
      ) : !rx ? (
        <LoadingRows rows={3} label="Memuat resep" />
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
    </Dialog>
    {customer ? <RxDialog customerId={customer.id} rx={edit} onClose={() => setEdit(null)} onSaved={() => setTick((t) => t + 1)} /> : null}
    </>
  );
}
