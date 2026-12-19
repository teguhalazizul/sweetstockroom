"use client";

import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { todayWIB } from "@/lib/format";
import { SUMBER_RESEP, type Prescription } from "@/lib/types";
import { Button, Dialog, Field, Input, Select, toast } from "@/components/ui";

const RX_KEYS = ["od_sph", "od_cyl", "od_axis", "od_add", "os_sph", "os_cyl", "os_axis", "os_add", "pd"] as const;
type RxKey = (typeof RX_KEYS)[number];

/** Form tambah/ubah resep mata. Dipakai di detail pelanggan (Dashboard) dan di layar kasir. */
export function RxDialog({ customerId, rx, onClose, onSaved }: { customerId: string; rx: Partial<Prescription> | null; onClose: () => void; onSaved: () => void }) {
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
      title={rx?.id ? "Ubah Resep" : "Tambah Resep"}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Batal</Button>
          <Button variant="primary" onClick={save} loading={busy}>Simpan Resep</Button>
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
        <Field label="Tanggal Periksa" htmlFor="rx-tgl">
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
