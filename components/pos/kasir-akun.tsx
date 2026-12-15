"use client";

import { useEffect, useState } from "react";
import { ChevronDown, MapPin } from "lucide-react";
import { Button, Dialog, Field, Input, Spinner, cx, toast } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase/client";
import { usePosData } from "@/lib/pos-data";
import { errMsg } from "@/lib/errors";
import { switchAccount } from "@/app/(pos)/kasir/actions";

type Akun = { id: string; nama: string; peran: string };

/** Nama user di header kasir; diklik untuk ganti akun (pilih akun + kata sandi). Owner tidak pernah tampil. */
export function GantiAkun({ nama, peran }: { nama: string; peran: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Ganti akun"
        className="inline-flex min-h-11 max-w-44 shrink-0 items-center gap-1.5 rounded-[var(--radius-ui)] px-3 text-left hover:bg-line/60"
      >
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium text-ink">{nama}</span>
          <span className="hidden truncate text-xs text-muted sm:block">{peran}</span>
        </span>
        <ChevronDown className="size-4 shrink-0 text-muted" aria-hidden="true" />
        <span className="sr-only">, ganti akun</span>
      </button>
      {open ? <GantiAkunDialog onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function GantiAkunDialog({ onClose }: { onClose: () => void }) {
  const [akun, setAkun] = useState<Akun[] | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [pilih, setPilih] = useState<string | null>(null);
  const [sandi, setSandi] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let off = false;
    supabaseBrowser()
      .rpc("list_switch_accounts")
      .then(({ data, error }) => {
        if (off) return;
        if (error) setLoadErr(errMsg(error));
        else setAkun((data ?? []) as Akun[]);
      });
    return () => {
      off = true;
    };
  }, []);

  async function masuk(e: React.FormEvent) {
    e.preventDefault();
    if (!pilih) return setErr("Pilih akunnya dulu.");
    if (!sandi) return setErr("Isi kata sandi akun ini.");
    setBusy(true);
    setErr(null);
    const r = await switchAccount({ id: pilih, password: sandi });
    if (!r.ok) {
      setBusy(false);
      setSandi("");
      return setErr(r.error);
    }
    // Muat ulang penuh supaya keranjang, shift, dan hak akses ikut akun baru
    window.location.assign("/kasir");
  }

  const dipilih = akun?.find((a) => a.id === pilih);

  return (
    <Dialog
      open
      onClose={busy ? () => {} : onClose}
      title="Ganti akun"
      size="sm"
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Batal
          </Button>
          <Button type="submit" form="form-ganti-akun" variant="primary" loading={busy} disabled={!pilih}>
            {busy ? "Masuk..." : "Masuk"}
          </Button>
        </>
      }
    >
      <form id="form-ganti-akun" onSubmit={masuk} className="flex flex-col gap-4">
        {loadErr ? (
          <p role="alert" className="text-sm text-bad">
            {loadErr}
          </p>
        ) : !akun ? (
          <p className="flex items-center gap-2 text-sm text-muted">
            <Spinner /> Memuat daftar akun...
          </p>
        ) : akun.length === 0 ? (
          <p className="text-sm text-muted">Belum ada akun staf lain yang bisa membuka layar kasir.</p>
        ) : (
          <fieldset>
            <legend className="mb-2 text-sm font-medium text-ink">Masuk sebagai</legend>
            <div className="flex max-h-64 flex-col gap-1.5 overflow-y-auto">
              {akun.map((a) => (
                <label
                  key={a.id}
                  className={cx(
                    "flex min-h-11 cursor-pointer items-center gap-3 rounded-[var(--radius-ui)] border px-3 py-2",
                    pilih === a.id ? "border-ink bg-ink/5" : "border-line hover:bg-line/40",
                  )}
                >
                  <input
                    type="radio"
                    name="akun"
                    value={a.id}
                    checked={pilih === a.id}
                    onChange={() => {
                      setPilih(a.id);
                      setErr(null);
                    }}
                    className="size-4 accent-ink"
                  />
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">{a.nama}</span>
                  <span className="shrink-0 text-xs text-muted">{a.peran}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}

        {dipilih ? (
          <Field label={`Kata sandi ${dipilih.nama}`} htmlFor="sandi-ganti" error={err}>
            <Input
              id="sandi-ganti"
              type="password"
              autoComplete="current-password"
              autoFocus
              value={sandi}
              onChange={(e) => {
                setSandi(e.target.value);
                setErr(null);
              }}
            />
          </Field>
        ) : err ? (
          <p role="alert" className="text-xs text-bad">
            {err}
          </p>
        ) : null}
      </form>
    </Dialog>
  );
}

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

  const opsi = [{ id: null, nama: "Toko Utama", ket: "Stok gudang toko" }, ...(list ?? []).map((l) => ({ id: l.id as string | null, nama: l.nama, ket: l.jenis === "bazar" ? "Bazar / Event" : "Cabang" }))];

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="Lokasi jualan"
        className={cx(
          "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-[var(--radius-ui)] px-3 text-sm hover:bg-line/60",
          lokasi.id ? "font-medium text-ink" : "text-muted",
        )}
      >
        <MapPin className="size-4" aria-hidden="true" />
        <span className="hidden max-w-28 truncate md:inline">{lokasi.nama}</span>
        <span className="sr-only md:hidden">Lokasi jualan: {lokasi.nama}</span>
      </button>
      <Dialog open={open} onClose={() => (busy ? undefined : setOpen(false))} title="Lokasi jualan" size="sm">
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
                  aktif ? "border-ink bg-ink/5" : "border-line hover:bg-line/40",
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
