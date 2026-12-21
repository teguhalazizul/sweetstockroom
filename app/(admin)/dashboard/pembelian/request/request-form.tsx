"use client";

import { useEffect, useMemo, useState } from "react";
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

/** Satu baris barang di form request / terima barang */
export type ReqLine = { variant_id: string; nama: string; label: string; stok: number | null; qty: number; harga: number };

export const lineFromVariant = (v: PickVariant): ReqLine => ({
  variant_id: v.id,
  nama: v.products.nama,
  label: [v.sku, pickLabel(v)].filter(Boolean).join(" · "),
  stok: v.stok,
  qty: 1,
  harga: pickCost(v),
});

export type Supplier = { id: string; nama: string };

export function useSuppliers() {
  const [list, setList] = useState<Supplier[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    void supabaseBrowser()
      .from("suppliers")
      .select("id,nama")
      .eq("aktif", true)
      .order("nama")
      .then(({ data, error }) => {
        if (error) return setError(errMsg(error));
        setList((data ?? []) as Supplier[]);
      });
  }, []);
  return { list, error };
}

type Loaded = {
  supplier_id: string | null;
  tanggal: string;
  catatan: string | null;
  status: string;
  no_request: string;
  purchase_request_items: { variant_id: string; nama_produk: string; label_varian: string | null; sku: string | null; qty_request: number; harga_beli: number; tambahan: boolean }[];
};

/** Buat request pembelian baru, atau ubah request yang masih diajukan (editId) */
export function RequestForm({ editId }: { editId: string | null }) {
  const router = useRouter();
  const variants = useStockVariants();
  const sup = useSuppliers();
  const [supplierId, setSupplierId] = useState("");
  const [tanggal, setTanggal] = useState(todayWIB());
  const [catatan, setCatatan] = useState("");
  const [lines, setLines] = useState<ReqLine[]>([]);
  const [noRequest, setNoRequest] = useState<string | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [loading, setLoading] = useState(!!editId);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!editId) return;
    void supabaseBrowser()
      .from("purchase_requests")
      .select("supplier_id,tanggal,catatan,status,no_request,purchase_request_items(variant_id,nama_produk,label_varian,sku,qty_request,harga_beli,tambahan)")
      .eq("id", editId)
      .single()
      .then(({ data, error }) => {
        setLoading(false);
        if (error) return setLoadErr(errMsg(error));
        const r = data as unknown as Loaded;
        if (r.status !== "diajukan") return setLoadErr(`Request ${r.no_request} sudah ${r.status} dan tidak bisa diubah.`);
        setNoRequest(r.no_request);
        setSupplierId(r.supplier_id ?? "");
        setTanggal(r.tanggal);
        setCatatan(r.catatan ?? "");
        setLines(
          r.purchase_request_items
            .filter((i) => !i.tambahan)
            .map((i) => ({ variant_id: i.variant_id, nama: i.nama_produk, label: [i.sku, i.label_varian].filter(Boolean).join(" · "), stok: null, qty: i.qty_request, harga: Number(i.harga_beli) })),
        );
      });
  }, [editId]);

  // Stok terkini untuk baris hasil muat request
  const stokById = useMemo(() => new Map(variants.rows.map((v) => [v.id, v.stok])), [variants.rows]);
  const exclude = useMemo(() => new Set(lines.map((l) => l.variant_id)), [lines]);
  const total = lines.reduce((s, l) => s + l.qty * l.harga, 0);
  const update = (i: number, patch: Partial<ReqLine>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (!lines.length) return setErr("Tambahkan minimal satu barang.");
    if (lines.some((l) => !l.qty || l.qty <= 0)) return setErr("Qty setiap barang harus lebih dari 0.");
    setBusy(true);
    const { data, error } = await supabaseBrowser().rpc("save_purchase_request", {
      p: {
        id: editId ?? "",
        supplier_id: supplierId,
        tanggal,
        catatan,
        items: lines.map((l) => ({ variant_id: l.variant_id, qty: l.qty, harga_beli: l.harga })),
      },
    });
    setBusy(false);
    if (error) return setErr(errMsg(error));
    toast.ok(editId ? "Request pembelian diperbarui." : "Request pembelian dibuat. Stok berubah setelah barang diterima.");
    pushWithProgress(router, `/dashboard/pembelian/request?buka=${data as string}`);
  }

  const label = "text-sm font-medium text-heading";
  const title = editId ? `Ubah Request ${noRequest ?? ""}`.trim() : "Buat Request Pembelian";

  if (loading || loadErr) {
    return (
      <Shell>
        <PageHead title={title} crumbs={["Database", "Pembelian", "Request Pembelian"]} />
        {loadErr ? <ErrorState message={loadErr} /> : <LoadingRows rows={4} label="Memuat Request" />}
      </Shell>
    );
  }

  return (
    <Shell>
      <PageHead title={title} crumbs={["Database", "Pembelian", "Request Pembelian"]} />
      <form onSubmit={submit} className="flex flex-col gap-4">
        <section aria-label="Data Request" className="grid gap-4 rounded-[var(--radius-st-md)] border border-line bg-panel p-4 sm:grid-cols-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="rq-supplier" className={label}>
              Supplier
            </label>
            {sup.error ? (
              <p className="text-sm text-bad">{sup.error}</p>
            ) : (
              <select id="rq-supplier" value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className={cx(stField, "px-3")} disabled={!sup.list}>
                <option value="">{sup.list ? "Belum Ditentukan" : "Memuat..."}</option>
                {sup.list?.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nama}
                  </option>
                ))}
              </select>
            )}
            <p className="text-xs text-muted">Boleh dikosongkan, wajib diisi saat barang diterima.</p>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="rq-tanggal" className={label}>
              Tanggal Request
            </label>
            <input id="rq-tanggal" type="date" value={tanggal} max={todayWIB()} onChange={(e) => setTanggal(e.target.value)} className={cx(stField, "px-3")} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="rq-catatan" className={label}>
              Catatan
            </label>
            <input id="rq-catatan" value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Opsional" className={cx(stField, "px-3 placeholder:text-muted")} />
          </div>
        </section>

        <section aria-label="Barang Yang Diminta" className="rounded-[var(--radius-st-md)] border border-line bg-panel p-4">
          <h2 className="mb-3 text-base font-semibold text-heading">Barang Yang Diminta</h2>
          {variants.error ? (
            <ErrorState message={variants.error} onRetry={variants.reload} />
          ) : variants.loading ? (
            <LoadingRows rows={2} label="Memuat Barang" />
          ) : (
            <VariantPicker rows={variants.rows} onPick={(v) => setLines((ls) => [...ls, lineFromVariant(v)])} exclude={exclude} />
          )}
          {lines.length ? (
            <div className="mt-4 min-w-0 overflow-x-auto">
              <table className="w-full min-w-[720px] border-separate border-spacing-0 text-sm">
                <thead>
                  <tr>
                    <th className={cx(stDataTh, "pl-3")}>Barang</th>
                    <th className={cx(stDataTh, "text-right")}>Stok Sekarang</th>
                    <th className={cx(stDataTh, "w-28 text-right")}>Qty Request</th>
                    <th className={cx(stDataTh, "w-48 text-right")}>Perkiraan Harga Beli</th>
                    <th className={cx(stDataTh, "text-right")}>Total</th>
                    <th className={cx(stDataTh, "w-px pr-3")}>
                      <span className="sr-only">Hapus</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((l, i) => (
                    <tr key={l.variant_id}>
                      <td className={cx(stDataTd, "pl-3")}>
                        <span className="font-medium text-heading">{l.nama}</span>
                        <span className="block text-xs text-muted">{l.label}</span>
                      </td>
                      <td className={cx(stDataTd, "num text-right text-muted")}>{l.stok ?? stokById.get(l.variant_id) ?? "-"}</td>
                      <td className={stDataTd}>
                        <input
                          type="number"
                          min={1}
                          inputMode="numeric"
                          aria-label={`Qty Request ${l.nama}`}
                          value={l.qty || ""}
                          onChange={(e) => update(i, { qty: Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
                          className={cx(stField, "num px-3 text-right")}
                        />
                      </td>
                      <td className={stDataTd}>
                        <MoneyInput value={l.harga} onChange={(n) => update(i, { harga: n })} aria-label={`Perkiraan Harga Beli ${l.nama}`} />
                      </td>
                      <td className={cx(stDataTd, "num whitespace-nowrap text-right font-medium text-heading")}>{rp(l.qty * l.harga)}</td>
                      <td className={cx(stDataTd, "pr-3")}>
                        <button
                          type="button"
                          onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}
                          aria-label={`Hapus ${l.nama}`}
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
              Cari barang di atas lalu pilih untuk menambahkannya ke request. Stok belum berubah sampai barang diterima.
            </p>
          )}
        </section>

        <section aria-label="Ringkasan" className="flex flex-col gap-3 rounded-[var(--radius-st-md)] border border-line bg-panel p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
          <p>
            <span className="text-muted">{lines.reduce((s, l) => s + l.qty, 0)} pcs · Perkiraan total </span>
            <span className="num text-base font-semibold text-heading">{rp(total)}</span>
          </p>
          <div className="flex flex-col items-end gap-2">
            {err ? (
              <p role="alert" className="rounded-[var(--radius-st)] bg-[#ffedea] px-3 py-2 text-[#93000b]">
                {err}
              </p>
            ) : null}
            <div className="flex gap-2">
              <Button variant="ghost" onClick={() => pushWithProgress(router, "/dashboard/pembelian/request")}>
                Batal
              </Button>
              <Button type="submit" variant="primary" loading={busy} disabled={!lines.length}>
                {editId ? "Simpan Perubahan" : "Simpan Request"}
              </Button>
            </div>
          </div>
        </section>
      </form>
    </Shell>
  );
}
