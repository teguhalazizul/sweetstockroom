"use client";

import { useEffect, useState } from "react";
import { MapPin } from "lucide-react";
import { Dialog, Spinner, cx, toast } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import { usePosData } from "@/lib/pos-data";

type Lokasi = { id: string; nama: string; jenis: "bazar" | "cabang" };

/** Lokasi jualan kasir. Stok di layar kasir dan penjualan mengikuti lokasi ini. */
export function PilihLokasi() {
  const { lokasi, setLokasi } = usePosData();
  const [open, setOpen] = useState(false);
  const [list, setList] = useState<Lokasi[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    supabaseBrowser()
      .from("branches")
      .select("id,nama,jenis")
      .eq("aktif", true)
      .order("nama")
      .then(({ data }) => setList((data ?? []) as Lokasi[]));
  }, []);

  // Tanpa cabang aktif tidak ada yang perlu dipilih
  if (!list?.length && !lokasi.id) return null;

  async function pilih(id: string | null) {
    if (id === lokasi.id) return setOpen(false);
    setBusy(id ?? "utama");
    try {
      await setLokasi(id);
      setOpen(false);
      toast.ok(`Lokasi jualan: ${id ? list?.find((l) => l.id === id)?.nama : "Toko Utama"}`);
    } catch (e) {
      toast.bad(e instanceof Error ? e.message : "Gagal mengganti lokasi.");
    }
    setBusy(null);
  }

  const opsi = [{ id: null, nama: "Toko Utama", ket: "Stok Gudang Toko" }, ...(list ?? []).map((l) => ({ id: l.id as string | null, nama: l.nama, ket: l.jenis === "bazar" ? "Bazar / Event" : "Cabang" }))];

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Lokasi Jualan"
        className={cx(
          "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-[var(--radius-ui)] px-3 text-sm hover:bg-line/60",
          lokasi.id ? "font-medium text-ink" : "text-muted",
        )}
      >
        <MapPin className="size-4" aria-hidden="true" />
        <span className="hidden max-w-28 truncate md:inline">{lokasi.nama}</span>
        <span className="sr-only md:hidden">Lokasi jualan: {lokasi.nama}</span>
      </button>
      <Dialog open={open} onClose={() => (busy ? undefined : setOpen(false))} title="Lokasi Jualan" size="sm">
        <p className="mb-3 text-sm text-muted">Stok yang tampil dan barang yang terjual mengikuti lokasi ini.</p>
        <div className="flex flex-col gap-1.5">
          {opsi.map((o) => {
            const aktif = o.id === lokasi.id;
            return (
              <button
                key={o.id ?? "utama"}
                type="button"
                disabled={!!busy}
                onClick={() => void pilih(o.id)}
                aria-pressed={aktif}
                className={cx(
                  "flex min-h-11 items-center gap-3 rounded-[var(--radius-ui)] border px-3 py-2 text-left disabled:opacity-60",
                  aktif ? "border-ink bg-accent-bg" : "border-line hover:bg-line/40",
                )}
              >
                <span className="min-w-0 flex-1 truncate text-sm text-ink">{o.nama}</span>
                {busy === (o.id ?? "utama") ? <Spinner /> : <span className="shrink-0 text-xs text-muted">{aktif ? "Dipakai" : o.ket}</span>}
              </button>
            );
          })}
        </div>
      </Dialog>
    </>
  );
}
