"use client";

import { useEffect, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { rp } from "@/lib/format";
import { Button, Dialog, Field, IconButton, Segmented, Textarea, cx, toast } from "@/components/ui";

export type ReturItem = { id: string; nama_produk: string; label_varian: string | null; qty: number; total: number };

type Kondisi = "stok" | "rusak";
type Row = { qty: number; kondisi: Kondisi };

/**
 * Pilihan retur per barang. Nilai refund di sini perkiraan dari harga yang dibayar (sudah termasuk
 * diskon) ditambah bagian pajak; angka akhir dihitung RPC create_return (migrasi 20261221000002).
 * items berisi sisa yang masih bisa diretur: qty = sisa unit, total = nilai sisa unit.
 */
export function ReturDialog({
  open,
  onClose,
  onDone,
  trx,
  needPin,
}: {
  open: boolean;
  onClose: () => void;
  onDone: () => void;
  trx: { id: string; no_nota: string; pajak: number; items: ReturItem[]; metodeBayar: string[] };
  /** true bila user tidak punya izin batal/retur langsung: wajib PIN Owner */
  needPin: boolean;
}) {
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [alasan, setAlasan] = useState("");
  const [metode, setMetode] = useState("tunai");
  const [pin, setPin] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setRows(Object.fromEntries(trx.items.map((i) => [i.id, { qty: 0, kondisi: "stok" as Kondisi }])));
    setAlasan("");
    setMetode("tunai");
    setPin("");
    setErr(null);
  }, [open, trx.items]);

  const nonTunai = [...new Set(trx.metodeBayar.filter((m) => m.toLowerCase() !== "tunai"))];
  const sumTotal = trx.items.reduce((s, i) => s + Number(i.total), 0);
  const dipilih = trx.items.filter((i) => (rows[i.id]?.qty ?? 0) > 0);
  const nilaiBarang = dipilih.reduce((s, i) => s + (Number(i.total) / i.qty) * rows[i.id].qty, 0);
  const bagianPajak = sumTotal > 0 ? (Number(trx.pajak) * nilaiBarang) / sumTotal : 0;
  const refund = Math.round(nilaiBarang + bagianPajak);
  const jumlahUnit = dipilih.reduce((s, i) => s + rows[i.id].qty, 0);

  const setRow = (id: string, p: Partial<Row>) => setRows((r) => ({ ...r, [id]: { ...r[id], ...p } }));

  async function simpan() {
    setErr(null);
    if (!dipilih.length) return setErr("Pilih minimal 1 barang yang diretur.");
    if (!alasan.trim()) return setErr("Alasan retur wajib diisi.");
    if (needPin && pin.length !== 6) return setErr("Minta Owner mengisi PIN 6 digit.");
    setBusy(true);
    const { data, error } = await supabaseBrowser().rpc("create_return", {
      p: {
        transaction_id: trx.id,
        alasan: alasan.trim(),
        refund_metode: metode,
        pin: needPin ? pin : null,
        items: dipilih.map((i) => ({ transaction_item_id: i.id, qty: rows[i.id].qty, kondisi: rows[i.id].kondisi })),
      },
    });
    setBusy(false);
    if (error) {
      // Fungsi belum ada di database: migrasi retur belum dijalankan
      if (error.code === "PGRST202" || /could not find the function/i.test(error.message)) {
        return setErr("Retur belum aktif di database. Minta admin menjalankan pembaruan database retur terlebih dahulu.");
      }
      return setErr(errMsg(error));
    }
    const hasil = data as { no_retur: string; refund: number } | null;
    toast.ok(`Retur ${hasil?.no_retur ?? trx.no_nota} tersimpan, ${rp(hasil?.refund ?? refund)} dikembalikan`);
    onDone();
  }

  return (
    <Dialog
      open={open}
      onClose={busy ? () => {} : onClose}
      title={`Retur ${trx.no_nota}`}
      size="md"
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Kembali
          </Button>
          <Button variant="primary" onClick={simpan} loading={busy} disabled={!dipilih.length}>
            {dipilih.length ? `Simpan retur ${rp(refund)}` : "Simpan Retur"}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 text-sm">
        <div>
          <h3 className="mb-1 font-semibold">Barang Yang Dikembalikan</h3>
          <ul className="divide-y divide-line rounded-[var(--radius-ui)] border border-line">
            {trx.items.map((i) => {
              const r = rows[i.id] ?? { qty: 0, kondisi: "stok" as Kondisi };
              const aktif = r.qty > 0;
              return (
                <li key={i.id} className={cx("flex flex-col gap-2 px-3 py-2", aktif && "bg-cream")}>
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{i.nama_produk}</p>
                      <p className="text-xs text-muted">
                        {i.label_varian ? `${i.label_varian} · ` : ""}bisa diretur {i.qty} · dibayar {rp(Number(i.total) / i.qty)}/unit
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <IconButton label={`Kurangi Retur ${i.nama_produk}`} onClick={() => setRow(i.id, { qty: Math.max(0, r.qty - 1) })} disabled={r.qty === 0}>
                        <Minus className="size-4" aria-hidden="true" />
                      </IconButton>
                      <span className="num w-10 text-center font-medium" aria-live="polite">
                        {r.qty}
                      </span>
                      <IconButton label={`Tambah Retur ${i.nama_produk}`} onClick={() => setRow(i.id, { qty: Math.min(i.qty, r.qty + 1) })} disabled={r.qty >= i.qty}>
                        <Plus className="size-4" aria-hidden="true" />
                      </IconButton>
                    </div>
                  </div>
                  {aktif ? (
                    <Segmented
                      label={`Kondisi ${i.nama_produk}`}
                      value={r.kondisi}
                      onChange={(v) => setRow(i.id, { kondisi: v })}
                      options={[
                        { value: "stok", label: "Baik, Masuk Stok Lagi" },
                        { value: "rusak", label: "Rusak, Tidak Masuk Stok" },
                      ]}
                    />
                  ) : null}
                </li>
              );
            })}
          </ul>
        </div>

        <div>
          <h3 className="mb-1 font-semibold">Uang Dikembalikan Lewat</h3>
          <Segmented
            label="Uang Dikembalikan Lewat"
            value={metode}
            onChange={setMetode}
            options={[{ value: "tunai", label: "Tunai Dari Laci" }, ...nonTunai.map((m) => ({ value: m, label: m }))]}
          />
        </div>

        <Field label="Alasan Retur" htmlFor="retur-alasan">
          <Textarea id="retur-alasan" value={alasan} onChange={(e) => setAlasan(e.target.value)} placeholder="Contoh: frame retak, ukuran tidak cocok" />
        </Field>

        {needPin ? (
          <Field label="PIN Owner" htmlFor="retur-pin" hint="Akun ini perlu persetujuan Owner untuk retur.">
            <input
              id="retur-pin"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={6}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
              className="num min-h-11 w-40 rounded-[var(--radius-ui)] border border-line-strong px-3 text-center text-lg tracking-[0.4em]"
            />
          </Field>
        ) : null}

        <div className="rounded-[var(--radius-ui)] bg-cream px-3 py-2">
          <div className="flex items-center justify-between">
            <span className="text-muted">{jumlahUnit ? `${jumlahUnit} unit diretur` : "Belum Ada Barang Dipilih"}</span>
            <span className="num text-base font-semibold">{rp(refund)}</span>
          </div>
          {bagianPajak > 0 ? <p className="mt-1 text-xs text-muted">Termasuk bagian pajak {rp(Math.round(bagianPajak))}.</p> : null}
          <p className="mt-1 text-xs text-muted">Nilai mengikuti harga yang dibayar setelah diskon. Angka akhir dihitung ulang oleh sistem saat disimpan.</p>
        </div>

        {err ? (
          <p role="alert" className="text-sm text-bad">
            {err}
          </p>
        ) : null}
      </div>
    </Dialog>
  );
}
