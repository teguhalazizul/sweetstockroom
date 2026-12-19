"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, PackagePlus, Search, Send, Trash2 } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { cx, toast, Spinner } from "@/components/ui";
import { PageHead, Shell } from "@/components/dash/page-head";
import { StSelect, StSkeleton, stBtnOutline, stBtnPrimary, stDataTd, stDataTh, stField } from "@/components/dash/st";
import { UTAMA_ID, hitungStok, useBarang, useCabang, type Barang } from "@/lib/cabang";
import { angka } from "../shared";
import { pushWithProgress } from "@/components/nav-progress";

type Baris = { variantId: string; qty: number };

export function TransferForm({ initial }: { initial: { dari?: string; ke?: string; semua?: boolean } }) {
  const router = useRouter();
  const { cabang, transfer, stokCabang, kirimTransfer } = useCabang();
  const { barang, loading } = useBarang();
  const aktif = cabang.filter((c) => c.aktif);
  const stok = useMemo(() => hitungStok(barang, stokCabang), [barang, stokCabang]);
  const byId = useMemo(() => new Map(barang.map((b) => [b.id, b])), [barang]);

  const [sending, setSending] = useState(false);
  const [dari, setDari] = useState(initial.dari ?? UTAMA_ID);
  const [ke, setKe] = useState(initial.ke ?? "");
  const [catatan, setCatatan] = useState("");
  const [rows, setRows] = useState<Baris[]>([]);
  const [q, setQ] = useState("");
  const [tried, setTried] = useState(false);
  const [staf, setStaf] = useState("");
  const prefilled = useRef(false);

  useEffect(() => {
    void supabaseBrowser()
      .auth.getUser()
      .then(({ data }) => setStaf(data.user?.email ?? ""));
  }, []);

  const tersedia = (id: string) => stok(dari, id);
  const semuaDiAsal = () => barang.filter((b) => tersedia(b.id) > 0).map((b) => ({ variantId: b.id, qty: tersedia(b.id) }));

  // Dari tombol "Tarik sisa": isi semua stok cabang asal sekali saja setelah data siap
  useEffect(() => {
    if (!initial.semua || prefilled.current || loading) return;
    prefilled.current = true;
    setRows(semuaDiAsal());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, initial.semua]);

  const hasil = useMemo(() => {
    const n = q.trim().toLowerCase();
    if (!n) return [];
    const sudah = new Set(rows.map((r) => r.variantId));
    return barang.filter((b) => !sudah.has(b.id) && `${b.kode} ${b.nama} ${b.varian}`.toLowerCase().includes(n)).slice(0, 8);
  }, [q, barang, rows]);

  const tambah = (b: Barang) => {
    setRows((r) => [...r, { variantId: b.id, qty: Math.min(1, tersedia(b.id)) }]);
    setQ("");
  };

  const errKe = !ke ? "Pilih cabang tujuan." : ke === dari ? "Cabang tujuan harus berbeda dari asal." : null;
  const errRows = rows.map((r) => {
    const max = tersedia(r.variantId);
    if (max <= 0) return "Stok di cabang asal habis.";
    if (!Number.isInteger(r.qty) || r.qty < 1) return "Minimal 1.";
    if (r.qty > max) return `Maksimal ${angka(max)}.`;
    return null;
  });
  const errKosong = rows.length ? null : "Tambahkan minimal satu barang.";
  const totalQty = rows.reduce((s, r) => s + (r.qty || 0), 0);
  const namaCabang = (id: string) => cabang.find((c) => c.id === id)?.nama ?? "-";

  async function kirim() {
    setTried(true);
    if (errKe || errKosong || errRows.some(Boolean)) {
      toast.bad("Periksa lagi isian transfer.");
      return;
    }
    if (sending) return;
    setSending(true);
    let t: { no: string };
    try {
      t = await kirimTransfer({
      dari,
      ke,
      catatan: catatan.trim(),
      staf: staf || "Owner",
      items: rows.map((r) => {
        const b = byId.get(r.variantId)!;
        return { variantId: b.id, kode: b.kode, nama: b.nama, varian: b.varian, qty: r.qty };
      }),
      });
    } catch (e) {
      setSending(false);
      toast.bad(e instanceof Error ? e.message : "Transfer gagal disimpan.");
      return;
    }
    toast.ok(`${t.no} tercatat: ${angka(totalQty)} barang ke ${namaCabang(ke)}.`);
    pushWithProgress(router, "/dashboard/cabang/laporan-transfer");
  }

  return (
    <Shell>
      <PageHead title="Transfer Barang" crumbs={["Cabang"]} />

      {aktif.length < 2 ? (
        <div className="rounded-[var(--radius-st-md)] border border-dashed border-line-strong bg-panel px-4 py-5 text-sm text-muted">
          <p className="font-medium text-heading">Belum ada cabang tujuan.</p>
          <p className="mt-1">Tambahkan bazar atau cabang dulu di Pengaturan Cabang.</p>
          <button type="button" onClick={() => pushWithProgress(router, "/dashboard/cabang/pengaturan")} className={cx(stBtnPrimary, "mt-3")}>
            Buka Pengaturan Cabang
          </button>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:items-start">
          <div className="min-w-0 space-y-4">
            <section aria-label="Asal Dan Tujuan" className="rounded-[var(--radius-st-md)] border border-line bg-panel p-4">
              <div className="grid items-end gap-3 sm:grid-cols-[1fr_auto_1fr]">
                <div>
                  <p className="mb-1.5 text-sm font-medium text-heading">Dari</p>
                  <StSelect
                    label="Cabang Asal"
                    value={dari}
                    onChange={(v) => {
                      setDari(v);
                      if (v === ke) setKe("");
                    }}
                  >
                    {aktif.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nama}
                      </option>
                    ))}
                  </StSelect>
                </div>
                <ArrowRight className="mx-auto mb-3 hidden size-5 text-muted sm:block" aria-hidden="true" />
                <div>
                  <p className="mb-1.5 text-sm font-medium text-heading">Ke</p>
                  <StSelect label="Cabang Tujuan" value={ke} onChange={setKe}>
                    <option value="">Pilih Cabang Tujuan</option>
                    {aktif
                      .filter((c) => c.id !== dari)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nama}
                        </option>
                      ))}
                  </StSelect>
                  {tried && errKe ? (
                    <p role="alert" className="mt-1 text-xs text-[#b3261e]">
                      {errKe}
                    </p>
                  ) : null}
                </div>
              </div>
            </section>

            <section aria-label="Barang Yang Dikirim" className="min-w-0 rounded-[var(--radius-st-md)] border border-line bg-panel">
              <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
                <div className="relative min-w-0 flex-1">
                  <label className="relative block">
                    <span className="sr-only">Cari barang untuk ditambahkan</span>
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
                    <input
                      type="search"
                      value={q}
                      onChange={(e) => setQ(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && hasil[0]) {
                          e.preventDefault();
                          tambah(hasil[0]);
                        }
                      }}
                      placeholder="Cari kode atau nama barang lalu pilih"
                      className={cx(stField, "pl-9 pr-3 placeholder:text-muted")}
                      disabled={loading}
                    />
                  </label>
                  {hasil.length ? (
                    <ul className="absolute inset-x-0 top-full z-20 mt-1 max-h-80 overflow-y-auto rounded-[var(--radius-st)] border border-line bg-panel py-1 shadow-[0_12px_32px_rgb(0_0_0/0.12)]">
                      {hasil.map((b) => {
                        const n = tersedia(b.id);
                        return (
                          <li key={b.id}>
                            <button
                              type="button"
                              disabled={n <= 0}
                              onClick={() => tambah(b)}
                              className="flex min-h-11 w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-cream disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <span className="min-w-0">
                                <span className="num block text-xs text-muted">{b.kode}</span>
                                <span className="font-medium text-heading">{b.nama}</span>
                                {b.varian ? <span className="text-muted"> · {b.varian}</span> : null}
                              </span>
                              <span className="num shrink-0 text-xs text-muted">{n > 0 ? `Stok ${angka(n)}` : "Stok Habis"}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  ) : q.trim() && !loading ? (
                    <p className="mt-1 text-xs text-muted">Tidak ada barang yang cocok.</p>
                  ) : null}
                </div>
                <button type="button" onClick={() => setRows(semuaDiAsal())} disabled={loading} className={cx(stBtnOutline, "shrink-0")}>
                  <PackagePlus className="size-4" aria-hidden="true" />
                  Semua stok {namaCabang(dari)}
                </button>
              </div>

              {loading ? (
                <div className="border-t border-line p-4">
                  <StSkeleton rows={3} />
                </div>
              ) : rows.length ? (
                <div className="min-w-0 overflow-x-auto border-t border-line">
                  <table className="w-full border-separate border-spacing-0 text-sm">
                    <thead>
                      <tr>
                        <th className={cx(stDataTh, "pl-4")}>Barang</th>
                        <th className={cx(stDataTh, "hidden text-right sm:table-cell")}>Stok Di Asal</th>
                        <th className={cx(stDataTh, "w-28 text-right sm:w-36")}>Qty Kirim</th>
                        <th className={cx(stDataTh, "w-12 pr-2 sm:w-16 sm:pr-4")}>
                          <span className="sr-only">Hapus</span>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r, i) => {
                        const b = byId.get(r.variantId);
                        const err = tried ? errRows[i] : null;
                        return (
                          <tr key={r.variantId}>
                            <td className={cx(stDataTd, "pl-4")}>
                              <span className="num block text-xs text-muted">{b?.kode}</span>
                              <span className="font-medium text-heading">{b?.nama}</span>
                              {b?.varian ? <span className="block text-xs text-muted">{b.varian}</span> : null}
                              <span className="num block text-xs text-muted sm:hidden">Stok di asal: {angka(tersedia(r.variantId))}</span>
                            </td>
                            <td className={cx(stDataTd, "num hidden text-right sm:table-cell")}>{angka(tersedia(r.variantId))}</td>
                            <td className={cx(stDataTd, "text-right")}>
                              <input
                                type="number"
                                inputMode="numeric"
                                min={1}
                                max={tersedia(r.variantId)}
                                value={r.qty || ""}
                                onChange={(e) => setRows((all) => all.map((x) => (x.variantId === r.variantId ? { ...x, qty: Math.floor(Number(e.target.value)) } : x)))}
                                aria-label={`Qty Kirim ${b?.nama ?? ""}`}
                                aria-invalid={!!err || undefined}
                                className={cx(stField, "num px-3 text-right", err && "border-[#b3261e]")}
                              />
                              {err ? (
                                <span role="alert" className="mt-1 block text-xs text-[#b3261e]">
                                  {err}
                                </span>
                              ) : null}
                            </td>
                            <td className={cx(stDataTd, "pr-2 sm:pr-4")}>
                              <button
                                type="button"
                                onClick={() => setRows((all) => all.filter((x) => x.variantId !== r.variantId))}
                                aria-label={`Hapus ${b?.nama ?? "barang"}`}
                                className="inline-flex size-11 items-center justify-center rounded-[var(--radius-st)] text-muted hover:bg-cream hover:text-[#b3261e] lg:size-9"
                              >
                                <Trash2 className="size-4" aria-hidden="true" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className={cx("border-t border-line px-4 py-8 text-center text-sm", tried ? "text-[#b3261e]" : "text-muted")}>
                  Belum ada barang. Cari barang di atas, atau pilih semua stok cabang asal.
                </p>
              )}
            </section>
          </div>

          <aside aria-label="Ringkasan Transfer" className="rounded-[var(--radius-st-md)] border border-line bg-panel p-4 lg:sticky lg:top-4">
            <h2 className="text-base font-semibold text-heading">Ringkasan</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Dari</dt>
                <dd className="text-right font-medium text-heading">{namaCabang(dari)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Ke</dt>
                <dd className="text-right font-medium text-heading">{ke ? namaCabang(ke) : "-"}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Jenis Barang</dt>
                <dd className="num font-medium text-heading">{angka(rows.length)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-muted">Total Qty</dt>
                <dd className="num font-medium text-heading">{angka(totalQty)}</dd>
              </div>
            </dl>
            <label htmlFor="catatan-transfer" className="mt-4 block text-sm font-medium text-heading">
              Catatan
            </label>
            <textarea
              id="catatan-transfer"
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              rows={3}
              placeholder="Opsional, mis. dibawa oleh Rina"
              className={cx(stField, "mt-1.5 px-3 py-2 placeholder:text-muted")}
            />
            <button type="button" onClick={kirim} disabled={loading || sending} aria-busy={sending || undefined} className={cx(stBtnPrimary, "mt-4 w-full")}>
              {sending ? <Spinner /> : <Send className="size-4" aria-hidden="true" />}
              {sending ? "Mengirim..." : "Kirim Transfer"}
            </button>
          </aside>
        </div>
      )}
    </Shell>
  );
}
