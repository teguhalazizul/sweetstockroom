"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { rp, todayWIB } from "@/lib/format";
import { Button, ErrorState, LoadingRows, MoneyInput, cx, toast } from "@/components/ui";
import { PageHead, Shell } from "@/components/dash/page-head";
import { stDataTd, stDataTh, stField } from "@/components/dash/st";
import { VariantPicker, pickCost, pickLabel, useStockVariants, type PickVariant } from "@/components/dash/variant-picker";
import { pushWithProgress } from "@/components/nav-progress";

type Line = { v: PickVariant; qty: number; harga: number };
type Supplier = { id: string; nama: string };

/** Nama metode bayar aktif dari Pengaturan (fallback bila belum ada) */
export function usePayMethods() {
  const [list, setList] = useState<string[]>(["Tunai", "Transfer"]);
  useEffect(() => {
    void supabaseBrowser()
      .from("payment_methods")
      .select("nama")
      .eq("aktif", true)
      .order("urutan")
      .then(({ data }) => {
        if (data?.length) setList(data.map((m) => m.nama as string));
      });
  }, []);
  return list;
}

export function PurchaseForm() {
  const router = useRouter();
  const variants = useStockVariants();
  const methods = usePayMethods();
  const [suppliers, setSuppliers] = useState<Supplier[] | null>(null);
  const [supErr, setSupErr] = useState<string | null>(null);
  const [supplierId, setSupplierId] = useState("");
  const [tanggal, setTanggal] = useState(todayWIB());
  const [faktur, setFaktur] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [diskon, setDiskon] = useState(0);
  const [lunas, setLunas] = useState(true);
  const [dibayar, setDibayar] = useState(0);
  const [metode, setMetode] = useState("Tunai");
  const [tempo, setTempo] = useState("");
  const [catatan, setCatatan] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function loadSuppliers() {
    setSupErr(null);
    const { data, error } = await supabaseBrowser().from("suppliers").select("id,nama").eq("aktif", true).order("nama");
    if (error) return setSupErr(errMsg(error));
    setSuppliers((data ?? []) as Supplier[]);
  }
  useEffect(() => {
    void loadSuppliers();
  }, []);

  const subtotal = useMemo(() => lines.reduce((s, l) => s + l.qty * l.harga, 0), [lines]);
  const total = Math.max(0, subtotal - diskon);
  const bayar = lunas ? total : Math.min(dibayar, total);
  const exclude = useMemo(() => new Set(lines.map((l) => l.v.id)), [lines]);

  function add(v: PickVariant) {
    setLines((ls) => [...ls, { v, qty: 1, harga: pickCost(v) }]);
  }
  const update = (i: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (!supplierId) return setErr("Pilih supplier.");
    if (!lines.length) return setErr("Tambahkan minimal satu barang.");
    if (lines.some((l) => !l.qty || l.qty <= 0)) return setErr("Qty setiap barang harus lebih dari 0.");
    if (diskon > subtotal) return setErr("Diskon melebihi subtotal.");
    if (!lunas && bayar < total && !tempo) return setErr("Isi tanggal jatuh tempo untuk pembelian yang belum lunas.");
    setBusy(true);
    const { data, error } = await supabaseBrowser().rpc("create_purchase", {
      p: {
        supplier_id: supplierId,
        tanggal,
        no_faktur: faktur,
        diskon,
        catatan,
        jatuh_tempo: bayar < total ? tempo : "",
        dibayar: bayar,
        metode,
        items: lines.map((l) => ({ variant_id: l.v.id, qty: l.qty, harga_beli: l.harga })),
      },
    });
    setBusy(false);
    if (error) return setErr(errMsg(error));
    toast.ok("Pembelian disimpan. Stok dan harga beli sudah diperbarui.");
    pushWithProgress(router, `/dashboard/pembelian?baru=${data as string}`);
  }

  const label = "text-sm font-medium text-heading";

  return (
    <Shell>
      <PageHead title="Tambah Pembelian" crumbs={["Database", "Pembelian"]} />
      <form onSubmit={submit} className="flex flex-col gap-4">
        <section aria-label="Data pembelian" className="grid gap-4 rounded-[var(--radius-st-md)] border border-line bg-panel p-4 sm:grid-cols-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="pb-supplier" className={label}>
              Supplier <span className="text-bad">*</span>
            </label>
            {supErr ? (
              <p className="text-sm text-bad">{supErr}</p>
            ) : (
              <select id="pb-supplier" value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className={cx(stField, "px-3")} disabled={!suppliers}>
                <option value="">{suppliers ? "Pilih supplier" : "Memuat..."}</option>
                {suppliers?.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nama}
                  </option>
                ))}
              </select>
            )}
            {suppliers && !suppliers.length ? (
              <p className="text-xs text-muted">
                Belum ada supplier.{" "}
                <Link href="/dashboard/supplier" className="font-medium underline">
                  Tambah supplier
                </Link>
              </p>
            ) : null}
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="pb-tanggal" className={label}>
              Tanggal
            </label>
            <input id="pb-tanggal" type="date" value={tanggal} max={todayWIB()} onChange={(e) => setTanggal(e.target.value)} className={cx(stField, "px-3")} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="pb-faktur" className={label}>
              No. Faktur Supplier
            </label>
            <input id="pb-faktur" value={faktur} onChange={(e) => setFaktur(e.target.value)} placeholder="Opsional" className={cx(stField, "px-3 placeholder:text-muted")} />
          </div>
        </section>

        <section aria-label="Barang dibeli" className="rounded-[var(--radius-st-md)] border border-line bg-panel p-4">
          <h2 className="mb-3 text-base font-semibold text-heading">Barang</h2>
          {variants.error ? (
            <ErrorState message={variants.error} onRetry={variants.reload} />
          ) : variants.loading ? (
            <LoadingRows rows={2} label="Memuat barang" />
          ) : (
            <VariantPicker rows={variants.rows} onPick={add} exclude={exclude} />
          )}
          {lines.length ? (
            <div className="mt-4 min-w-0 overflow-x-auto">
              <table className="w-full min-w-[720px] border-separate border-spacing-0 text-sm">
                <thead>
                  <tr>
                    <th className={cx(stDataTh, "pl-3")}>Barang</th>
                    <th className={cx(stDataTh, "text-right")}>Stok</th>
                    <th className={cx(stDataTh, "w-28 text-right")}>Qty</th>
                    <th className={cx(stDataTh, "w-48 text-right")}>Harga Beli</th>
                    <th className={cx(stDataTh, "text-right")}>Total</th>
                    <th className={cx(stDataTh, "w-px pr-3")}>
                      <span className="sr-only">Hapus</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l, i) => (
                    <tr key={l.v.id}>
                      <td className={cx(stDataTd, "pl-3")}>
                        <span className="font-medium text-heading">{l.v.products.nama}</span>
                        <span className="block text-xs text-muted">{[l.v.sku, pickLabel(l.v)].filter(Boolean).join(" · ")}</span>
                      </td>
                      <td className={cx(stDataTd, "num text-right text-muted")}>{l.v.stok}</td>
                      <td className={stDataTd}>
                        <input
                          type="number"
                          min={1}
                          inputMode="numeric"
                          aria-label={`Qty ${l.v.products.nama}`}
                          value={l.qty || ""}
                          onChange={(e) => update(i, { qty: Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
                          className={cx(stField, "num px-3 text-right")}
                        />
                      </td>
                      <td className={stDataTd}>
                        <MoneyInput value={l.harga} onChange={(n) => update(i, { harga: n })} aria-label={`Harga beli ${l.v.products.nama}`} />
                      </td>
                      <td className={cx(stDataTd, "num whitespace-nowrap text-right font-medium text-heading")}>{rp(l.qty * l.harga)}</td>
                      <td className={cx(stDataTd, "pr-3")}>
                        <button
                          type="button"
                          onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}
                          aria-label={`Hapus ${l.v.products.nama}`}
                          className="inline-flex size-11 items-center justify-center rounded-[var(--radius-st)] text-[#b3261e] hover:bg-[#ffedea] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose lg:size-9"
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-4 rounded-[var(--radius-st)] border border-dashed border-line-strong px-4 py-6 text-center text-sm text-muted">
              Cari barang di atas lalu pilih untuk menambahkannya. Harga beli terisi dari harga dasar terakhir dan bisa diubah.
            </p>
          )}
        </section>

        <div className="grid gap-4 lg:grid-cols-2">
          <section aria-label="Pembayaran" className="flex flex-col gap-4 rounded-[var(--radius-st-md)] border border-line bg-panel p-4">
            <h2 className="text-base font-semibold text-heading">Pembayaran</h2>
            <fieldset className="flex flex-wrap gap-2">
              <legend className="sr-only">Status pembayaran</legend>
              {[
                { v: true, t: "Lunas" },
                { v: false, t: "Belum lunas / tempo" },
              ].map((o) => (
                <label
                  key={o.t}
                  className={cx(
                    "flex min-h-11 cursor-pointer items-center gap-2 rounded-[var(--radius-st)] border px-4 text-sm font-medium",
                    lunas === o.v ? "border-ink bg-ink text-white" : "border-line-strong text-heading hover:bg-cream",
                  )}
                >
                  <input type="radio" name="lunas" className="sr-only" checked={lunas === o.v} onChange={() => setLunas(o.v)} />
                  {o.t}
                </label>
              ))}
            </fieldset>
            <div className="grid gap-4 sm:grid-cols-2">
              {!lunas ? (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="pb-dibayar" className={label}>
                    Dibayar sekarang (DP)
                  </label>
                  <MoneyInput id="pb-dibayar" value={dibayar} onChange={setDibayar} />
                </div>
              ) : null}
              {bayar > 0 ? (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="pb-metode" className={label}>
                    Metode bayar
                  </label>
                  <select id="pb-metode" value={metode} onChange={(e) => setMetode(e.target.value)} className={cx(stField, "px-3")}>
                    {methods.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </div>
              ) : null}
              {!lunas ? (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="pb-tempo" className={label}>
                    Jatuh tempo <span className="text-bad">*</span>
                  </label>
                  <input id="pb-tempo" type="date" value={tempo} min={tanggal} onChange={(e) => setTempo(e.target.value)} className={cx(stField, "px-3")} />
                </div>
              ) : null}
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="pb-catatan" className={label}>
                Catatan
              </label>
              <textarea id="pb-catatan" rows={2} value={catatan} onChange={(e) => setCatatan(e.target.value)} className={cx(stField, "px-3 py-2")} />
            </div>
          </section>

          <section aria-label="Ringkasan" className="flex flex-col gap-3 rounded-[var(--radius-st-md)] border border-line bg-panel p-4 text-sm">
            <h2 className="text-base font-semibold text-heading">Ringkasan</h2>
            <div className="flex justify-between">
              <span className="text-muted">Subtotal ({lines.reduce((s, l) => s + l.qty, 0)} pcs)</span>
              <span className="num">{rp(subtotal)}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <label htmlFor="pb-diskon" className="text-muted">
                Diskon dari supplier
              </label>
              <div className="w-44">
                <MoneyInput id="pb-diskon" value={diskon} onChange={setDiskon} />
              </div>
            </div>
            <div className="flex justify-between border-t border-line pt-3 text-base font-semibold text-heading">
              <span>Total</span>
              <span className="num">{rp(total)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted">Dibayar</span>
              <span className="num">{rp(bayar)}</span>
            </div>
            <div className="flex justify-between font-medium">
              <span>Sisa hutang</span>
              <span className={cx("num", total - bayar > 0 ? "text-[#b45309]" : "text-heading")}>{rp(total - bayar)}</span>
            </div>
            {err ? (
              <p role="alert" className="rounded-[var(--radius-st)] bg-[#ffedea] px-3 py-2 text-[#93000b]">
                {err}
              </p>
            ) : null}
            <div className="mt-auto flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => pushWithProgress(router, "/dashboard/pembelian")}>
                Batal
              </Button>
              <Button type="submit" variant="primary" loading={busy} disabled={!lines.length}>
                Simpan Pembelian
              </Button>
            </div>
          </section>
        </div>
      </form>
    </Shell>
  );
}
