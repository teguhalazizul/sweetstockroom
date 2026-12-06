"use client";

import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { usePosData } from "@/lib/pos-data";
import { errMsg } from "@/lib/errors";
import { rp, fmtDateTime } from "@/lib/format";
import { Button, Dialog, Field, MoneyInput, Textarea, LoadingRows, ErrorState, toast } from "@/components/ui";

type Recap = {
  metode: { metode: string; tipe: string; jumlah: number; transaksi: number }[];
  tunai: number;
  kas_seharusnya: number;
  transaksi: number;
  penjualan: number;
  shift: { kas_awal: number; dibuka: string; ditutup: string | null; kas_akhir_fisik: number | null };
};

export function ShiftDialogs({
  mode,
  onClose,
  kasirNama,
}: {
  mode: "buka" | "tutup" | null;
  onClose: () => void;
  kasirNama: string;
}) {
  const { shift, loadShift } = usePosData();
  const [kasAwal, setKasAwal] = useState(0);
  const [fisik, setFisik] = useState(0);
  const [catatan, setCatatan] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [recap, setRecap] = useState<Recap | null>(null);
  const [recapErr, setRecapErr] = useState<string | null>(null);
  const [closed, setClosed] = useState<Recap | null>(null);

  async function loadRecap() {
    if (!shift) return;
    setRecapErr(null);
    setRecap(null);
    const { data, error } = await supabaseBrowser().rpc("shift_recap", { p_shift: shift.id });
    if (error) setRecapErr(errMsg(error));
    else setRecap(data as Recap);
  }

  useEffect(() => {
    if (mode === "tutup") void loadRecap();
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  async function open() {
    setBusy(true);
    setError(null);
    const { error } = await supabaseBrowser().rpc("open_shift", { p_kas_awal: kasAwal });
    setBusy(false);
    if (error) return setError(errMsg(error));
    await loadShift();
    toast.ok("Shift dibuka");
    onClose();
  }

  async function close() {
    setBusy(true);
    setError(null);
    const { data, error } = await supabaseBrowser().rpc("close_shift", { p_kas_fisik: fisik, p_catatan: catatan });
    setBusy(false);
    if (error) return setError(errMsg(error));
    setClosed(data as Recap);
    await loadShift();
  }

  if (closed) {
    const selisih = Number(closed.shift.kas_akhir_fisik ?? 0) - Number(closed.kas_seharusnya);
    return (
      <Dialog
        open
        onClose={() => {
          setClosed(null);
          onClose();
        }}
        title="Shift ditutup"
        footer={
          <>
            <Button onClick={() => window.print()}>Cetak rekap</Button>
            <Button
              variant="primary"
              onClick={() => {
                setClosed(null);
                onClose();
              }}
            >
              Selesai
            </Button>
          </>
        }
      >
        <RecapTable recap={closed} />
        <dl className="mt-3 grid grid-cols-2 gap-y-1 text-sm">
          <dt>Uang fisik di laci</dt>
          <dd className="num text-right">{rp(closed.shift.kas_akhir_fisik)}</dd>
          <dt className="font-semibold">Selisih</dt>
          <dd className={`num text-right font-semibold ${selisih === 0 ? "text-ok" : "text-bad"}`}>{rp(selisih)}</dd>
        </dl>
      </Dialog>
    );
  }

  if (mode === "buka")
    return (
      <Dialog
        open
        onClose={onClose}
        title="Buka Shift"
        size="sm"
        footer={
          <Button variant="primary" onClick={open} loading={busy}>
            Buka Shift
          </Button>
        }
      >
        <p className="mb-4 text-sm text-muted">Halo {kasirNama}. Hitung uang di laci sebelum mulai transaksi.</p>
        <Field label="Kas awal" htmlFor="kas-awal" error={error}>
          <MoneyInput id="kas-awal" value={kasAwal} onChange={setKasAwal} autoFocus />
        </Field>
        <div className="mt-3 flex flex-wrap gap-2">
          {[100000, 200000, 500000].map((v) => (
            <Button key={v} onClick={() => setKasAwal(v)} className="num">
              {rp(v)}
            </Button>
          ))}
        </div>
      </Dialog>
    );

  if (mode === "tutup")
    return (
      <Dialog
        open
        onClose={onClose}
        title="Tutup Shift"
        footer={
          <Button variant="primary" onClick={close} loading={busy} disabled={!recap}>
            Tutup Shift
          </Button>
        }
      >
        {recapErr ? <ErrorState message={recapErr} onRetry={loadRecap} /> : !recap ? <LoadingRows rows={4} /> : <RecapTable recap={recap} />}
        <div className="mt-4 flex flex-col gap-3">
          <Field label="Uang fisik di laci" htmlFor="kas-fisik" hint="Hitung semua uang tunai yang ada di laci sekarang">
            <MoneyInput id="kas-fisik" value={fisik} onChange={setFisik} />
          </Field>
          {recap ? (
            <p className="text-sm">
              Selisih:{" "}
              <span className={`num font-semibold ${fisik - recap.kas_seharusnya === 0 ? "text-ok" : "text-bad"}`}>
                {rp(fisik - recap.kas_seharusnya)}
              </span>
            </p>
          ) : null}
          <Field label="Catatan" htmlFor="shift-catatan">
            <Textarea id="shift-catatan" value={catatan} onChange={(e) => setCatatan(e.target.value)} />
          </Field>
          {error ? (
            <p role="alert" className="text-sm text-bad">
              {error}
            </p>
          ) : null}
        </div>
      </Dialog>
    );

  return null;
}

function RecapTable({ recap }: { recap: Recap }) {
  return (
    <div className="text-sm">
      <p className="mb-2 text-muted">Dibuka {fmtDateTime(recap.shift.dibuka)}</p>
      <table className="w-full">
        <tbody>
          <tr className="border-b border-line">
            <td className="py-1.5">Kas awal</td>
            <td className="num py-1.5 text-right">{rp(recap.shift.kas_awal)}</td>
          </tr>
          {recap.metode.length === 0 ? (
            <tr className="border-b border-line">
              <td className="py-1.5 text-muted" colSpan={2}>
                Belum ada pembayaran di shift ini.
              </td>
            </tr>
          ) : (
            recap.metode.map((m) => (
              <tr key={m.metode} className="border-b border-line">
                <td className="py-1.5">
                  {m.metode} <span className="text-muted">({m.transaksi} transaksi)</span>
                </td>
                <td className="num py-1.5 text-right">{rp(m.jumlah)}</td>
              </tr>
            ))
          )}
          <tr>
            <td className="py-1.5 font-semibold">Tunai seharusnya di laci</td>
            <td className="num py-1.5 text-right font-semibold">{rp(recap.kas_seharusnya)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
