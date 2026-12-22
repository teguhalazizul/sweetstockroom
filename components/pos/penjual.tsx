"use client";

import { useEffect, useState } from "react";
import { BadgeCheck } from "lucide-react";
import { Button, Dialog, Field, Input, Spinner, cx, toast } from "@/components/ui";
import { StAvatar } from "@/components/dash/st";
import { usePosData, type Penjual } from "@/lib/pos-data";

/** Penjual yang sedang dipilih di akun kasir ini; null bila belum dipilih */
export function usePenjualAktif() {
  const list = usePosData((s) => s.penjualList);
  return { tersedia: list !== null, penjual: list?.find((p) => p.dipilih) ?? null };
}

/** Baris "Penjual" di bawah rincian total keranjang. Tidak tampil bila fitur belum ada di database. */
export function PenjualBar({ onPilih }: { onPilih: () => void }) {
  const { tersedia, penjual } = usePenjualAktif();
  if (!tersedia) return null;
  return (
    <div className={cx("mt-3 flex items-center gap-2 rounded-[var(--radius-ui)] border px-3 py-1.5", penjual ? "border-line" : "border-warn/40 bg-warn/10")}>
      {penjual ? <StAvatar nama={penjual.nama} warna /> : <BadgeCheck className="size-5 shrink-0 text-warn" aria-hidden="true" />}
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted">Penjual</p>
        <p className={cx("truncate text-sm font-semibold", penjual ? "text-ink" : "text-warn")}>{penjual ? penjual.nama : "Belum Dipilih"}</p>
      </div>
      <Button onClick={onPilih} variant={penjual ? undefined : "primary"} className="min-h-10" title="Ctrl+J">
        {penjual ? "Ganti" : "Pilih Penjual"}
      </Button>
    </div>
  );
}

/** Pilih penjual: ketuk nama, lalu PIN penjual 4 angka (akun sendiri tanpa PIN) */
export function PenjualDialog({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone?: () => void }) {
  const { penjualList, loadPenjual, setPenjual } = usePosData();
  const [pilih, setPilih] = useState<Penjual | null>(null);
  const [pin, setPin] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPilih(null);
    setPin("");
    setErr(null);
    void loadPenjual();
  }, [open, loadPenjual]);

  async function simpan(p: Penjual, kode?: string) {
    setBusy(true);
    setErr(null);
    try {
      await setPenjual(p.id, kode);
      toast.ok(`Penjual: ${p.nama}`);
      onClose();
      onDone?.();
    } catch (e) {
      setPin("");
      setErr(e instanceof Error ? e.message : "Gagal memilih penjual.");
    }
    setBusy(false);
  }

  function ketuk(p: Penjual) {
    if (p.saya || p.dipilih) return void (p.dipilih ? onClose() : simpan(p));
    setPilih(p);
    setPin("");
    setErr(null);
  }

  function kirimPin(e: React.FormEvent) {
    e.preventDefault();
    if (!pilih) return;
    if (!/^\d{4}$/.test(pin)) return setErr("PIN penjual 4 angka.");
    void simpan(pilih, pin);
  }

  return (
    <Dialog
      open={open}
      onClose={busy ? () => {} : onClose}
      title={pilih ? `PIN ${pilih.nama}` : "Siapa yang melayani?"}
      size="sm"
      footer={
        pilih ? (
          <>
            <Button onClick={() => setPilih(null)} disabled={busy}>
              Kembali
            </Button>
            <Button type="submit" form="form-pin-penjual" variant="primary" loading={busy}>
              Pilih
            </Button>
          </>
        ) : undefined
      }
    >
      {pilih ? (
        <form id="form-pin-penjual" onSubmit={kirimPin} className="flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <StAvatar nama={pilih.nama} warna size="lg" />
            <p className="text-sm text-muted">Masukkan PIN penjual milik {pilih.nama}. Penjualan berikutnya tercatat atas namanya.</p>
          </div>
          <Field label="PIN Penjual" htmlFor="pin-penjual" error={err}>
            <Input
              id="pin-penjual"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              autoFocus
              value={pin}
              onChange={(e) => {
                const v = e.target.value.replace(/\D/g, "").slice(0, 4);
                setPin(v);
                setErr(null);
                if (v.length === 4 && !busy) void simpan(pilih, v);
              }}
              className="num text-center text-2xl tracking-[0.6em]"
            />
          </Field>
        </form>
      ) : penjualList === null ? (
        <p className="flex items-center gap-2 text-sm text-muted">
          <Spinner /> Memuat daftar staf...
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted">Ketuk nama karyawan yang melayani pembeli ini. Pilihan tetap terpasang sampai diganti.</p>
          <div className="grid max-h-80 grid-cols-1 gap-1.5 overflow-y-auto sm:grid-cols-2">
            {penjualList.map((p) => {
              const tanpaPin = !p.saya && !p.punya_pin;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={busy || tanpaPin}
                  onClick={() => ketuk(p)}
                  aria-pressed={p.dipilih}
                  className={cx(
                    "flex min-h-14 items-center gap-3 rounded-[var(--radius-ui)] border px-3 py-2 text-left disabled:cursor-not-allowed disabled:opacity-55",
                    p.dipilih ? "border-ink bg-accent-bg" : "border-line hover:bg-line/40",
                  )}
                >
                  <StAvatar nama={p.nama} warna />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">{p.nama}</span>
                    <span className="block text-xs text-muted">{p.dipilih ? "Sedang Dipilih" : p.saya ? "Akun Ini, Tanpa PIN" : tanpaPin ? "PIN belum diatur" : "Pakai PIN"}</span>
                  </span>
                </button>
              );
            })}
          </div>
          {err ? (
            <p role="alert" className="text-sm text-bad">
              {err}
            </p>
          ) : null}
          {penjualList.some((p) => !p.saya && !p.punya_pin) ? (
            <p className="text-xs text-muted">Nama yang pudar belum punya PIN penjual. Owner mengaturnya di Pengaturan › Data Staff.</p>
          ) : null}
        </div>
      )}
    </Dialog>
  );
}
