"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { fmtDate, rp, todayWIB } from "@/lib/format";
import { Button, ErrorState, LoadingRows, MoneyInput, cx, toast } from "@/components/ui";
import { PageHead, Shell } from "@/components/dash/page-head";
import { StPill, stDataTd, stDataTh, stField } from "@/components/dash/st";
import { VariantPicker, useStockVariants } from "@/components/dash/variant-picker";
import { pushWithProgress } from "@/components/nav-progress";
import { usePayMethods } from "../purchase-form";
import { lineFromVariant, useSuppliers, type ReqLine } from "./request-form";

type ReqItem = { id: string; variant_id: string; nama_produk: string; label_varian: string | null; sku: string | null; qty_request: number; harga_beli: number; tambahan: boolean };
type Req = { id: string; no_request: string; tanggal: string; supplier_id: string | null; catatan: string | null; status: string; purchase_request_items: ReqItem[] };
type Cek = { qty: number; harga: number };

/** Selisih qty diterima terhadap request, untuk penanda di tiap baris */
export function SelisihPill({ request, diterima }: { request: number; diterima: number }) {
  if (diterima === request) return <StPill tone="ok">Sesuai</StPill>;
  if (diterima === 0) return <StPill tone="bad">Tidak Datang</StPill>;
  if (diterima < request) return <StPill tone="warn">Kurang {request - diterima}</StPill>;
  return <StPill tone="neutral">Lebih {diterima - request}</StPill>;
}

/** Barang dari request datang: cek qty dan harga per barang, lalu simpan sebagai Pembelian */
export function ReceiveForm({ id }: { id: string }) {
  const router = useRouter();
  const variants = useStockVariants();
  const sup = useSuppliers();
  const methods = usePayMethods();
  const [req, setReq] = useState<Req | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [cek, setCek] = useState<Record<string, Cek>>({});
  const [tambahan, setTambahan] = useState<ReqLine[]>([]);
  const [supplierId, setSupplierId] = useState("");
  const [tanggal, setTanggal] = useState(todayWIB());
  const [faktur, setFaktur] = useState("");
  const [diskon, setDiskon] = useState(0);
  const [lunas, setLunas] = useState(true);
  const [dibayar, setDibayar] = useState(0);
  const [metode, setMetode] = useState("Tunai");
  const [tempo, setTempo] = useState("");
  const [catatan, setCatatan] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    void supabaseBrowser()
      .from("purchase_requests")
      .select("id,no_request,tanggal,supplier_id,catatan,status,purchase_request_items(id,variant_id,nama_produk,label_varian,sku,qty_request,harga_beli,tambahan)")
      .eq("id", id)
      .single()
      .then(({ data, error }) => {
        if (error) return setLoadErr(errMsg(error));
        const r = data as unknown as Req;
        if (r.status !== "diajukan") return setLoadErr(`Request ${r.no_request} sudah ${r.status}.`);
        r.purchase_request_items = r.purchase_request_items.filter((i) => !i.tambahan);
        setReq(r);
        setSupplierId(r.supplier_id ?? "");
        // Awalnya dianggap datang sesuai request; tinggal ubah yang beda
        setCek(Object.fromEntries(r.purchase_request_items.map((i) => [i.id, { qty: i.qty_request, harga: Number(i.harga_beli) }])));
      });
  }, [id]);

  const items = req?.purchase_request_items ?? [];
  const exclude = useMemo(() => new Set([...items.map((i) => i.variant_id), ...tambahan.map((t) => t.variant_id)]), [items, tambahan]);
  const subtotal = items.reduce((s, i) => s + (cek[i.id]?.qty ?? 0) * (cek[i.id]?.harga ?? 0), 0) + tambahan.reduce((s, t) => s + t.qty * t.harga, 0);
  const total = Math.max(0, subtotal - diskon);
  const bayar = lunas ? total : Math.min(dibayar, total);
  const beda = items.filter((i) => (cek[i.id]?.qty ?? 0) !== i.qty_request).length + tambahan.length;
  const setItem = (iid: string, patch: Partial<Cek>) => setCek((c) => ({ ...c, [iid]: { ...c[iid], ...patch } }));
  const updTambahan = (i: number, patch: Partial<ReqLine>) => setTambahan((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (!req) return;
    if (!supplierId) return setErr("Pilih supplier.");
    if (subtotal <= 0 && !items.some((i) => (cek[i.id]?.qty ?? 0) > 0) && !tambahan.some((t) => t.qty > 0)) {
      return setErr("Belum ada barang yang diterima. Bila barang tidak jadi datang, batalkan request ini.");
    }
    if (diskon > subtotal) return setErr("Diskon melebihi subtotal.");
    if (!lunas && bayar < total && !tempo) return setErr("Isi tanggal jatuh tempo untuk pembelian yang belum lunas.");
    setBusy(true);
    const { data, error } = await supabaseBrowser().rpc("receive_purchase_request", {
      p: {
        request_id: req.id,
        supplier_id: supplierId,
        tanggal,
        no_faktur: faktur,
        diskon,
        dibayar: bayar,
        metode,
        jatuh_tempo: bayar < total ? tempo : "",
        catatan,
        items: items.map((i) => ({ item_id: i.id, qty_diterima: cek[i.id]?.qty ?? 0, harga_beli: cek[i.id]?.harga ?? 0 })),
        tambahan: tambahan.map((t) => ({ variant_id: t.variant_id, qty: t.qty, harga_beli: t.harga })),
      },
    });
    setBusy(false);
    if (error) return setErr(errMsg(error));
    toast.ok(`Barang ${req.no_request} diterima. Pembelian dibuat, stok dan harga beli sudah diperbarui.`);
    pushWithProgress(router, `/dashboard/pembelian?baru=${data as string}`);
  }

  const label = "text-sm font-medium text-heading";
  const title = req ? `Terima Barang ${req.no_request}` : "Terima Barang";

  if (!req) {
    return (
      <Shell>
        <PageHead title={title} crumbs={["Database", "Pembelian", "Request Pembelian"]} />
        {loadErr ? <ErrorState message={loadErr} /> : <LoadingRows rows={4} label="Memuat Request" />}
      </Shell>
    );
  }

  const qtyInput = (value: number, onChange: (n: number) => void, aria: string) => (
    <input
      type="number"
      min={0}
      inputMode="numeric"
      aria-label={aria}
      value={Number.isFinite(value) ? value : ""}
      onChange={(e) => onChange(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
      className={cx(stField, "num px-3 text-right")}
    />
  );

  return (
    <Shell>
      <PageHead title={title} desc={`Request tanggal ${fmtDate(req.tanggal)}${req.catatan ? ` · ${req.catatan}` : ""}`} crumbs={["Database", "Pembelian", "Request Pembelian"]} />
      <form onSubmit={submit} className="flex flex-col gap-4">
        <section aria-label="Data Penerimaan" className="grid gap-4 rounded-[var(--radius-st-md)] border border-line bg-panel p-4 sm:grid-cols-3">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="tr-supplier" className={label}>
              Supplier <span className="text-bad">*</span>
            </label>
            {sup.error ? (
              <p className="text-sm text-bad">{sup.error}</p>
            ) : (
              <select id="tr-supplier" value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className={cx(stField, "px-3")} disabled={!sup.list}>
                <option value="">{sup.list ? "Pilih Supplier" : "Memuat..."}</option>
                {sup.list?.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nama}
                  </option>
                ))}
              </select>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="tr-tanggal" className={label}>
              Tanggal Barang Datang
            </label>
            <input id="tr-tanggal" type="date" value={tanggal} max={todayWIB()} onChange={(e) => setTanggal(e.target.value)} className={cx(stField, "px-3")} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="tr-faktur" className={label}>
              No. Faktur Supplier
            </label>
            <input id="tr-faktur" value={faktur} onChange={(e) => setFaktur(e.target.value)} placeholder="Opsional" className={cx(stField, "px-3 placeholder:text-muted")} />
          </div>
        </section>

        <section aria-label="Cek Barang Datang" className="rounded-[var(--radius-st-md)] border border-line bg-panel p-4">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-base font-semibold text-heading">Cek Barang Datang</h2>
            <p className="text-sm text-muted">Ubah qty atau harga bila barang yang datang tidak sesuai request. Qty 0 berarti barang tidak datang.</p>
          </div>
          <div className="min-w-0 overflow-x-auto">
            <table className="w-full min-w-[760px] border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <th className={cx(stDataTh, "pl-3")}>Barang</th>
                  <th className={cx(stDataTh, "text-right")}>Qty Request</th>
                  <th className={cx(stDataTh, "w-28 text-right")}>Qty Diterima</th>
                  <th className={cx(stDataTh, "w-48 text-right")}>Harga Beli</th>
                  <th className={stDataTh}>Cek</th>
                  <th className={cx(stDataTh, "pr-3 text-right")}>Total</th>
                </tr>
              </thead>
              <tbody>
                {items.map((i) => {
                  const c = cek[i.id] ?? { qty: 0, harga: 0 };
                  return (
                    <tr key={i.id}>
                      <td className={cx(stDataTd, "pl-3")}>
                        <span className="font-medium text-heading">{i.nama_produk}</span>
                        <span className="block text-xs text-muted">{[i.sku, i.label_varian].filter(Boolean).join(" · ")}</span>
                      </td>
                      <td className={cx(stDataTd, "num text-right text-muted")}>{i.qty_request}</td>
                      <td className={stDataTd}>{qtyInput(c.qty, (n) => setItem(i.id, { qty: n }), `Qty Diterima ${i.nama_produk}`)}</td>
                      <td className={stDataTd}>
                        <MoneyInput value={c.harga} onChange={(n) => setItem(i.id, { harga: n })} aria-label={`Harga Beli ${i.nama_produk}`} />
                        {c.harga !== Number(i.harga_beli) ? <span className="mt-0.5 block text-right text-xs text-muted">Request {rp(i.harga_beli)}</span> : null}
                      </td>
                      <td className={stDataTd}>
                        <SelisihPill request={i.qty_request} diterima={c.qty} />
                      </td>
                      <td className={cx(stDataTd, "num whitespace-nowrap pr-3 text-right font-medium text-heading")}>{rp(c.qty * c.harga)}</td>
                    </tr>
                  );
                })}
                {tambahan.map((t, i) => (
                  <tr key={t.variant_id}>
                    <td className={cx(stDataTd, "pl-3")}>
                      <span className="font-medium text-heading">{t.nama}</span>
                      <span className="block text-xs text-muted">{t.label}</span>
                    </td>
                    <td className={cx(stDataTd, "num text-right text-muted")}>-</td>
                    <td className={stDataTd}>{qtyInput(t.qty, (n) => updTambahan(i, { qty: n }), `Qty Diterima ${t.nama}`)}</td>
                    <td className={stDataTd}>
                      <MoneyInput value={t.harga} onChange={(n) => updTambahan(i, { harga: n })} aria-label={`Harga Beli ${t.nama}`} />
                    </td>
                    <td className={stDataTd}>
                      <span className="inline-flex items-center gap-1">
                        <StPill tone="neutral">Tambahan</StPill>
                        <button
                          type="button"
                          onClick={() => setTambahan((ls) => ls.filter((_, j) => j !== i))}
                          aria-label={`Hapus ${t.nama}`}
                          className="inline-flex size-11 items-center justify-center rounded-[var(--radius-st)] text-[#b3261e] hover:bg-[#ffedea] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose lg:size-9"
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                        </button>
                      </span>
                    </td>
                    <td className={cx(stDataTd, "num whitespace-nowrap pr-3 text-right font-medium text-heading")}>{rp(t.qty * t.harga)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-4">
            <p className="mb-1.5 text-sm font-medium text-heading">Barang Tambahan Yang Ikut Datang</p>
            {variants.error ? (
              <ErrorState message={variants.error} onRetry={variants.reload} />
            ) : variants.loading ? (
              <LoadingRows rows={1} label="Memuat Barang" />
            ) : (
              <VariantPicker rows={variants.rows} onPick={(v) => setTambahan((ls) => [...ls, lineFromVariant(v)])} exclude={exclude} placeholder="Cari barang yang datang tapi tidak ada di request" />
            )}
          </div>
        </section>

        <div className="grid gap-4 lg:grid-cols-2">
          <section aria-label="Pembayaran" className="flex flex-col gap-4 rounded-[var(--radius-st-md)] border border-line bg-panel p-4">
            <h2 className="text-base font-semibold text-heading">Pembayaran</h2>
            <fieldset className="flex flex-wrap gap-2">
              <legend className="sr-only">Status Pembayaran</legend>
              {[
                { v: true, t: "Lunas" },
                { v: false, t: "Belum Lunas / Tempo" },
              ].map((o) => (
                <label
                  key={o.t}
                  className={cx(
                    "flex min-h-11 cursor-pointer items-center gap-2 rounded-[var(--radius-st)] border px-4 text-sm font-medium",
                    lunas === o.v ? "border-ink bg-ink text-white" : "border-line-strong text-heading hover:bg-cream",
                  )}
                >
                  <input type="radio" name="tr-lunas" className="sr-only" checked={lunas === o.v} onChange={() => setLunas(o.v)} />
                  {o.t}
                </label>
              ))}
            </fieldset>
            <div className="grid gap-4 sm:grid-cols-2">
              {!lunas ? (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="tr-dibayar" className={label}>
                    Dibayar Sekarang (DP)
                  </label>
                  <MoneyInput id="tr-dibayar" value={dibayar} onChange={setDibayar} />
                </div>
              ) : null}
              {bayar > 0 ? (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="tr-metode" className={label}>
                    Metode Bayar
                  </label>
                  <select id="tr-metode" value={metode} onChange={(e) => setMetode(e.target.value)} className={cx(stField, "px-3")}>
                    {methods.map((m) => (
                      <option key={m}>{m}</option>
                    ))}
                  </select>
                </div>
              ) : null}
              {!lunas ? (
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="tr-tempo" className={label}>
                    Jatuh Tempo <span className="text-bad">*</span>
                  </label>
                  <input id="tr-tempo" type="date" value={tempo} min={tanggal} onChange={(e) => setTempo(e.target.value)} className={cx(stField, "px-3")} />
                </div>
              ) : null}
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="tr-catatan" className={label}>
                Catatan Penerimaan
              </label>
              <textarea id="tr-catatan" rows={2} value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Contoh: 2 pcs menyusul minggu depan" className={cx(stField, "px-3 py-2 placeholder:text-muted")} />
            </div>
          </section>

          <section aria-label="Ringkasan" className="flex flex-col gap-3 rounded-[var(--radius-st-md)] border border-line bg-panel p-4 text-sm">
            <h2 className="text-base font-semibold text-heading">Ringkasan</h2>
            {beda ? (
              <p className="rounded-[var(--radius-st)] bg-[#fff4e5] px-3 py-2 text-[#8a4b00]">{beda} barang tidak sesuai request. Perbedaannya tercatat di riwayat request.</p>
            ) : (
              <p className="rounded-[var(--radius-st)] bg-[#e6f4ea] px-3 py-2 text-[#005320]">Semua barang datang sesuai request.</p>
            )}
            <div className="flex justify-between">
              <span className="text-muted">Subtotal ({items.reduce((s, i) => s + (cek[i.id]?.qty ?? 0), 0) + tambahan.reduce((s, t) => s + t.qty, 0)} pcs)</span>
              <span className="num">{rp(subtotal)}</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <label htmlFor="tr-diskon" className="text-muted">
                Diskon Dari Supplier
              </label>
              <div className="w-44">
                <MoneyInput id="tr-diskon" value={diskon} onChange={setDiskon} />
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
              <span>Sisa Hutang</span>
              <span className={cx("num", total - bayar > 0 ? "text-[#b45309]" : "text-heading")}>{rp(total - bayar)}</span>
            </div>
            {err ? (
              <p role="alert" className="rounded-[var(--radius-st)] bg-[#ffedea] px-3 py-2 text-[#93000b]">
                {err}
              </p>
            ) : null}
            <div className="mt-auto flex justify-end gap-2 pt-2">
              <Button variant="ghost" onClick={() => pushWithProgress(router, "/dashboard/pembelian/request")}>
                Kembali
              </Button>
              <Button type="submit" variant="primary" loading={busy}>
                Terima Dan Simpan Pembelian
              </Button>
            </div>
          </section>
        </div>
      </form>
    </Shell>
  );
}
