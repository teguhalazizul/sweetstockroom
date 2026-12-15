"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ListPlus, Trash2 } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { rp, todayWIB } from "@/lib/format";
import { Button, ErrorState, LoadingRows, cx, toast } from "@/components/ui";
import { PageHead, Shell } from "@/components/dash/page-head";
import { stBtnOutline, stDataTd, stDataTh, stField } from "@/components/dash/st";
import { VariantPicker, pickCost, pickLabel, useStockVariants, type PickVariant } from "@/components/dash/variant-picker";
import { SelisihPill } from "./opname-list";
import { pushWithProgress } from "@/components/nav-progress";

/** fisik null = belum dihitung */
type Line = { v: PickVariant; fisik: number | null };

export function OpnameForm() {
  const router = useRouter();
  const variants = useStockVariants();
  const [lines, setLines] = useState<Line[]>([]);
  const [tanggal, setTanggal] = useState(todayWIB());
  const [catatan, setCatatan] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  const exclude = useMemo(() => new Set(lines.map((l) => l.v.id)), [lines]);
  const counted = lines.filter((l) => l.fisik !== null);
  const beda = counted.filter((l) => l.fisik !== l.v.stok);
  const nilaiSelisih = counted.reduce((s, l) => s + ((l.fisik ?? 0) - l.v.stok) * pickCost(l.v), 0);

  const add = (v: PickVariant) => setLines((ls) => [...ls, { v, fisik: null }]);
  function addAll() {
    setLines((ls) => [...ls, ...variants.rows.filter((v) => !exclude.has(v.id)).map((v) => ({ v, fisik: null }))]);
  }
  const setFisik = (i: number, raw: string) =>
    setLines((ls) => ls.map((l, j) => (j === i ? { ...l, fisik: raw === "" ? null : Math.max(0, Math.floor(Number(raw) || 0)) } : l)));

  function review(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (!lines.length) return setErr("Tambahkan barang yang dihitung.");
    const kosong = lines.filter((l) => l.fisik === null);
    if (kosong.length) return setErr(`${kosong.length} barang belum diisi stok fisiknya. Isi angkanya (0 bila habis) atau hapus dari daftar.`);
    setConfirm(true);
  }

  async function save() {
    setBusy(true);
    const { data, error } = await supabaseBrowser().rpc("create_stock_opname", {
      p: { tanggal, catatan, items: lines.map((l) => ({ variant_id: l.v.id, stok_fisik: l.fisik })) },
    });
    setBusy(false);
    if (error) {
      setConfirm(false);
      return setErr(errMsg(error));
    }
    toast.ok(beda.length ? `Stok opname disimpan. ${beda.length} barang disesuaikan.` : "Stok opname disimpan. Semua stok sesuai.");
    pushWithProgress(router, `/dashboard/stok-opname?baru=${data as string}`);
  }

  return (
    <Shell>
      <PageHead title="Tambah Stok Opname" crumbs={["Database", "Stok Opname"]} />
      <form onSubmit={review} className="flex flex-col gap-4">
        <section aria-label="Data stok opname" className="grid gap-4 rounded-[var(--radius-st-md)] border border-line bg-panel p-4 sm:grid-cols-[200px_1fr]">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="so-tgl" className="text-sm font-medium text-heading">
              Tanggal hitung
            </label>
            <input id="so-tgl" type="date" value={tanggal} max={todayWIB()} onChange={(e) => setTanggal(e.target.value)} className={cx(stField, "px-3")} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="so-catatan" className="text-sm font-medium text-heading">
              Catatan
            </label>
            <input id="so-catatan" value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Contoh: opname akhir bulan, etalase depan" className={cx(stField, "px-3 placeholder:text-muted")} />
          </div>
        </section>

        <section aria-label="Barang dihitung" className="rounded-[var(--radius-st-md)] border border-line bg-panel p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-heading">Barang dihitung</h2>
            <button type="button" onClick={addAll} disabled={variants.loading || !variants.rows.length || exclude.size === variants.rows.length} className={stBtnOutline}>
              <ListPlus className="size-4" aria-hidden="true" />
              Tambah semua barang ({variants.rows.length})
            </button>
          </div>
          {variants.error ? (
            <ErrorState message={variants.error} onRetry={variants.reload} />
          ) : variants.loading ? (
            <LoadingRows rows={2} label="Memuat barang" />
          ) : (
            <VariantPicker rows={variants.rows} onPick={add} exclude={exclude} />
          )}

          {lines.length ? (
            <div className="mt-4 min-w-0 overflow-x-auto">
              <table className="w-full min-w-[640px] border-separate border-spacing-0 text-sm">
                <thead>
                  <tr>
                    <th className={cx(stDataTh, "pl-3")}>Barang</th>
                    <th className={cx(stDataTh, "text-right")}>Stok Sistem</th>
                    <th className={cx(stDataTh, "w-32 text-right")}>Stok Fisik</th>
                    <th className={cx(stDataTh, "text-right")}>Selisih</th>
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
                      <td className={cx(stDataTd, "num text-right")}>{l.v.stok}</td>
                      <td className={stDataTd}>
                        <input
                          type="number"
                          min={0}
                          inputMode="numeric"
                          aria-label={`Stok fisik ${l.v.products.nama} ${l.v.sku}`}
                          value={l.fisik ?? ""}
                          placeholder="-"
                          onChange={(e) => setFisik(i, e.target.value)}
                          className={cx(stField, "num px-3 text-right placeholder:text-muted")}
                        />
                      </td>
                      <td className={cx(stDataTd, "text-right")}>{l.fisik === null ? <span className="text-xs text-muted">Belum dihitung</span> : <SelisihPill n={l.fisik - l.v.stok} />}</td>
                      <td className={cx(stDataTd, "pr-3")}>
                        <button
                          type="button"
                          onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}
                          aria-label={`Hapus ${l.v.products.nama} ${l.v.sku}`}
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
              Cari barang satu per satu, atau klik Tambah semua barang lalu isi jumlah hasil hitungan.
            </p>
          )}
        </section>

        <section aria-label="Ringkasan" className="flex flex-col gap-3 rounded-[var(--radius-st-md)] border border-line bg-panel p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p className="text-muted">
            <span className="font-medium text-heading">{counted.length}</span> dari {lines.length} barang dihitung ·{" "}
            <span className="font-medium text-heading">{beda.length}</span> selisih · nilai selisih{" "}
            <span className={cx("num font-medium", nilaiSelisih < 0 ? "text-[#93000b]" : "text-heading")}>{nilaiSelisih < 0 ? `-${rp(-nilaiSelisih)}` : rp(nilaiSelisih)}</span>
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => pushWithProgress(router, "/dashboard/stok-opname")}>
              Batal
            </Button>
            <Button type="submit" variant="primary" disabled={!lines.length}>
              Simpan & Sesuaikan Stok
            </Button>
          </div>
        </section>
        {err ? (
          <p role="alert" className="rounded-[var(--radius-st)] bg-[#ffedea] px-3 py-2 text-sm text-[#93000b]">
            {err}
          </p>
        ) : null}
        {confirm ? (
          <div role="alertdialog" aria-labelledby="so-confirm" className="rounded-[var(--radius-st-md)] border border-ink bg-panel p-4">
            <p id="so-confirm" className="text-sm text-heading">
              {beda.length
                ? `Stok ${beda.length} barang akan diubah sesuai hitungan fisik dan tercatat sebagai penyesuaian di Log Barang. Lanjutkan?`
                : "Semua stok sudah sesuai. Hasil hitungan tetap disimpan sebagai catatan stok opname. Lanjutkan?"}
            </p>
            <div className="mt-3 flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setConfirm(false)}>
                Periksa lagi
              </Button>
              <Button variant="primary" onClick={save} loading={busy}>
                Ya, simpan
              </Button>
            </div>
          </div>
        ) : null}
      </form>
    </Shell>
  );
}
