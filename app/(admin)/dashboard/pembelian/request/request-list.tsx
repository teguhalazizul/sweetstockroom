"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { PackageCheck, Pencil, Plus, Printer, Search } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { fmtDate, fmtDateTime, rp } from "@/lib/format";
import { Button, DataState, Dialog, ErrorState, LoadingRows, cx, toast } from "@/components/ui";
import { PageHead, PeriodFilter, Shell, usePeriod } from "@/components/dash/page-head";
import { StPagination, StPill, StSelect, stBtnOutline, stBtnPrimary, stDataTd, stDataTh, stField, stRowBtn } from "@/components/dash/st";
import { SelisihPill } from "./receive-form";
import { RequestPrint } from "./request-print";

type Item = {
  id: string;
  nama_produk: string;
  label_varian: string | null;
  sku: string | null;
  qty_request: number;
  harga_beli: number;
  qty_diterima: number | null;
  harga_diterima: number | null;
  tambahan: boolean;
};

type Row = {
  id: string;
  no_request: string;
  tanggal: string;
  status: "diajukan" | "diterima" | "batal";
  catatan: string | null;
  catatan_terima: string | null;
  alasan_batal: string | null;
  created_at: string;
  diterima_at: string | null;
  suppliers: { nama: string } | null;
  pembuat: { nama: string } | null;
  penerima: { nama: string } | null;
  purchases: { id: string; no_pembelian: string } | null;
  purchase_request_items: Item[];
};

const SELECT =
  "id,no_request,tanggal,status,catatan,catatan_terima,alasan_batal,created_at,diterima_at,suppliers(nama),pembuat:profiles!purchase_requests_user_id_fkey(nama),penerima:profiles!purchase_requests_diterima_oleh_fkey(nama),purchases(id,no_pembelian),purchase_request_items(id,nama_produk,label_varian,sku,qty_request,harga_beli,qty_diterima,harga_diterima,tambahan)";

export function RequestStatus({ r }: { r: Pick<Row, "status" | "purchase_request_items"> }) {
  if (r.status === "batal") return <StPill tone="neutral">Batal</StPill>;
  if (r.status === "diajukan") return <StPill tone="warn">Menunggu Barang</StPill>;
  const kurang = r.purchase_request_items.some((i) => !i.tambahan && (i.qty_diterima ?? 0) !== i.qty_request) || r.purchase_request_items.some((i) => i.tambahan);
  return kurang ? <StPill tone="bad">Diterima, Ada Selisih</StPill> : <StPill tone="ok">Diterima Lengkap</StPill>;
}

const estimasi = (r: Row) => r.purchase_request_items.filter((i) => !i.tambahan).reduce((s, i) => s + i.qty_request * Number(i.harga_beli), 0);
const jumlahRequest = (r: Row) => r.purchase_request_items.filter((i) => !i.tambahan).reduce((s, i) => s + i.qty_request, 0);
const jumlahDiterima = (r: Row) => r.purchase_request_items.reduce((s, i) => s + (i.qty_diterima ?? 0), 0);

export function RequestList({ openId }: { openId: string | null }) {
  const p = usePeriod("bulan_ini");
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [detail, setDetail] = useState<string | null>(openId);
  const [cetak, setCetak] = useState<Row[] | null>(null);
  const selesaiCetak = useCallback(() => setCetak(null), []);
  // Request yang masih menunggu barang selalu tampil, tanpa batas periode
  const menunggu = status === "diajukan";

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    let query = supabaseBrowser().from("purchase_requests").select(SELECT).order("tanggal", { ascending: false }).order("no_request", { ascending: false });
    if (menunggu) query = query.eq("status", "diajukan");
    else query = query.gte("tanggal", p.dates.from).lte("tanggal", p.dates.to);
    const { data, error } = await query.limit(2000);
    setLoading(false);
    if (error) {
      const belum = error.code === "42P01" || error.code === "PGRST205";
      return setError(belum ? "Request Pembelian aktif setelah pembaruan database dijalankan." : errMsg(error));
    }
    setRows((data ?? []) as unknown as Row[]);
  }, [menunggu, p.dates.from, p.dates.to]);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (status && r.status !== status) return false;
      if (n && ![r.no_request, r.suppliers?.nama, r.purchases?.no_pembelian, ...r.purchase_request_items.map((i) => i.nama_produk)].filter(Boolean).join(" ").toLowerCase().includes(n)) return false;
      return true;
    });
  }, [rows, q, status]);

  useEffect(() => setPage(1), [q, status, size, p.dates.from, p.dates.to]);
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const current = Math.min(page, pages);
  const shown = filtered.slice((current - 1) * size, current * size);
  // yang dicetak sekaligus hanya yang barangnya belum diterima, supaya tidak diambil dua kali
  const belumDiterima = filtered.filter((r) => r.status === "diajukan");
  const active = rows.find((r) => r.id === detail) ?? null;

  return (
    <Shell>
      <PageHead title="Request Pembelian" desc="Ajukan barang ke supplier, lalu cek saat barang datang. Stok bertambah setelah barang diterima." crumbs={["Database", "Pembelian"]}>
        {menunggu ? null : <PeriodFilter p={p} />}
      </PageHead>

      <section aria-label="Aksi" className="mb-4 rounded-[var(--radius-st-md)] border border-line bg-panel p-4">
        <div className="flex flex-col gap-3">
          {/* Baris 1: aksi. Baris 2: cari dan filter */}
          <div className="grid grid-cols-2 gap-2 sm:flex">
            <Link href="/dashboard/pembelian/request/baru" className={stBtnPrimary}>
              <Plus className="size-4" aria-hidden="true" />
              Request
            </Link>
            <Link href="/dashboard/pembelian" className={stBtnOutline}>
              Daftar Pembelian
            </Link>
            <button type="button" onClick={() => setCetak(belumDiterima)} disabled={!belumDiterima.length} className={cx(stBtnOutline, "col-span-2 disabled:cursor-not-allowed disabled:opacity-50 sm:ml-auto")}>
              <Printer className="size-4" aria-hidden="true" />
              Cetak Yang Menunggu ({belumDiterima.length})
            </button>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <label className="relative block w-full sm:flex-1">
              <span className="sr-only">Cari request</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari no. request, supplier, barang" className={cx(stField, "pl-9 pr-3 placeholder:text-muted")} />
            </label>
            <StSelect label="Status" value={status} onChange={setStatus} className="sm:w-52">
              <option value="">Semua Status</option>
              <option value="diajukan">Menunggu Barang</option>
              <option value="diterima">Diterima</option>
              <option value="batal">Batal</option>
            </StSelect>
          </div>
        </div>
        {menunggu ? <p className="mt-3 text-sm text-muted">Menampilkan semua request yang barangnya belum datang, tanpa batas periode.</p> : null}
      </section>

      <DataState
        loading={loading}
        error={error}
        empty={!filtered.length}
        onRetry={load}
        emptyTitle={rows.length ? "Tidak Ada Request Yang Cocok" : menunggu ? "Tidak Ada Request Yang Menunggu Barang" : "Belum Ada Request Di Periode Ini"}
        emptyText={rows.length ? undefined : "Buat request untuk mencatat barang yang dipesan ke supplier sebelum barangnya datang."}
      >
        <section aria-label="Daftar Request Pembelian" className="min-w-0 rounded-[var(--radius-st-md)] border border-line bg-panel">
          <div className="min-w-0 overflow-x-auto">
            <table className="w-full min-w-[900px] border-separate border-spacing-0 text-sm [&_td:not(:first-child):not(:last-child)]:px-2 [&_th:not(:first-child):not(:last-child)]:px-2">
              <thead>
                <tr>
                  <th className={cx(stDataTh, "pl-4")}>No. Request</th>
                  <th className={stDataTh}>Tanggal</th>
                  <th className={stDataTh}>Supplier</th>
                  <th className={cx(stDataTh, "text-right")}>Qty Request</th>
                  <th className={cx(stDataTh, "text-right")}>Qty Diterima</th>
                  <th className={cx(stDataTh, "text-right")}>Perkiraan Total</th>
                  <th className={stDataTh}>Status</th>
                  <th className={cx(stDataTh, "w-px pr-4 text-right")}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id} className={r.status === "batal" ? "text-muted" : undefined}>
                    <td className={cx(stDataTd, "num whitespace-nowrap pl-4 font-medium", r.status === "batal" ? "line-through" : "text-heading")}>{r.no_request}</td>
                    <td className={cx(stDataTd, "whitespace-nowrap")}>{fmtDate(r.tanggal)}</td>
                    <td className={cx(stDataTd, "min-w-[120px]")}>{r.suppliers?.nama ?? <span className="text-muted">Belum ditentukan</span>}</td>
                    <td className={cx(stDataTd, "num text-right")}>{jumlahRequest(r)}</td>
                    <td className={cx(stDataTd, "num text-right")}>{r.status === "diterima" ? jumlahDiterima(r) : "-"}</td>
                    <td className={cx(stDataTd, "num whitespace-nowrap text-right")}>{rp(estimasi(r))}</td>
                    <td className={stDataTd}>
                      <RequestStatus r={r} />
                    </td>
                    <td className={cx(stDataTd, "pr-4 text-right")}>
                      <span className="inline-flex gap-1">
                        {r.status === "diajukan" ? (
                          <Link href={`/dashboard/pembelian/request/terima?id=${r.id}`} className={cx(stRowBtn, "whitespace-nowrap !px-3")} aria-label={`Terima barang ${r.no_request}`}>
                            Terima
                          </Link>
                        ) : null}
                        {r.status !== "batal" ? (
                          <button type="button" onClick={() => setCetak([r])} className={cx(stRowBtn, "w-11 !px-0 lg:w-9")} aria-label={`Cetak ${r.no_request}`} title="Cetak">
                            <Printer className="size-4" aria-hidden="true" />
                          </button>
                        ) : null}
                        <button type="button" onClick={() => setDetail(r.id)} className={cx(stRowBtn, "!px-3")} aria-label={`Detail ${r.no_request}`}>
                          Detail
                        </button>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <StPagination page={current} pages={pages} total={filtered.length} size={size} noun="request" onPage={setPage} onSize={setSize} />
        </section>
      </DataState>

      <RequestDetail
        r={active}
        open={!!detail}
        loading={loading}
        onClose={() => setDetail(null)}
        onPrint={(r) => setCetak([r])}
        onChanged={() => {
          void load();
        }}
      />
      <RequestPrint requests={cetak} onDone={selesaiCetak} />
    </Shell>
  );
}

function RequestDetail({ r, open, loading, onClose, onPrint, onChanged }: { r: Row | null; open: boolean; loading: boolean; onClose: () => void; onPrint: (r: Row) => void; onChanged: () => void }) {
  const [batal, setBatal] = useState(false);
  const [alasan, setAlasan] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    setBatal(false);
    setAlasan("");
    setErr(null);
  }, [r?.id]);

  async function cancel() {
    if (!r) return;
    setErr(null);
    if (!alasan.trim()) return setErr("Isi alasan pembatalan.");
    setBusy(true);
    const { error } = await supabaseBrowser().rpc("cancel_purchase_request", { p_id: r.id, p_alasan: alasan.trim() });
    setBusy(false);
    if (error) return setErr(errMsg(error));
    toast.ok(`Request ${r.no_request} dibatalkan.`);
    setBatal(false);
    onChanged();
  }

  const info = (label: string, value: React.ReactNode) => (
    <div>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-sm font-medium text-heading">{value}</dd>
    </div>
  );
  const diterima = r?.status === "diterima";
  const items = r?.purchase_request_items ?? [];

  return (
    <Dialog open={open} onClose={onClose} title={r ? `Request ${r.no_request}` : "Detail Request"} side>
      {!r ? (
        loading ? <LoadingRows rows={5} label="Memuat Request" /> : <ErrorState message="Request tidak ada di daftar periode ini." />
      ) : (
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center gap-2">
            <RequestStatus r={r} />
            {r.status === "batal" && r.alasan_batal ? <span className="text-sm text-muted">Alasan: {r.alasan_batal}</span> : null}
            {r.status !== "batal" ? (
              <button type="button" onClick={() => onPrint(r)} className={cx(stBtnOutline, "ml-auto")}>
                <Printer className="size-4" aria-hidden="true" />
                Cetak
              </button>
            ) : null}
          </div>
          <dl className="grid grid-cols-2 gap-3">
            {info("Supplier", r.suppliers?.nama ?? "Belum ditentukan")}
            {info("Tanggal Request", fmtDate(r.tanggal))}
            {info("Dibuat oleh", r.pembuat?.nama ?? "-")}
            {info("Dibuat pada", fmtDateTime(r.created_at))}
            {diterima ? info("Diterima oleh", r.penerima?.nama ?? "-") : null}
            {diterima ? info("Diterima pada", fmtDateTime(r.diterima_at)) : null}
            {r.purchases ? info("Pembelian", r.purchases.no_pembelian) : null}
          </dl>
          {r.catatan ? <p className="rounded-[var(--radius-st)] bg-canvas px-3 py-2 text-sm">Catatan request: {r.catatan}</p> : null}
          {r.catatan_terima ? <p className="rounded-[var(--radius-st)] bg-canvas px-3 py-2 text-sm">Catatan penerimaan: {r.catatan_terima}</p> : null}

          <div className="min-w-0 overflow-x-auto rounded-[var(--radius-st-md)] border border-line">
            <table className="w-full min-w-[520px] border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <th className={cx(stDataTh, "pl-3")}>Barang</th>
                  <th className={cx(stDataTh, "text-right")}>Request</th>
                  {diterima ? <th className={cx(stDataTh, "text-right")}>Diterima</th> : null}
                  <th className={cx(stDataTh, "text-right")}>Harga Beli</th>
                  {diterima ? <th className={cx(stDataTh, "pr-3")}>Cek</th> : <th className={cx(stDataTh, "pr-3 text-right")}>Total</th>}
                </tr>
              </thead>
              <tbody>
                {items.map((i) => (
                  <tr key={i.id}>
                    <td className={cx(stDataTd, "pl-3")}>
                      <span className="font-medium text-heading">{i.nama_produk}</span>
                      <span className="block text-xs text-muted">{[i.sku, i.label_varian].filter(Boolean).join(" · ")}</span>
                    </td>
                    <td className={cx(stDataTd, "num text-right")}>{i.tambahan ? "-" : i.qty_request}</td>
                    {diterima ? <td className={cx(stDataTd, "num text-right")}>{i.qty_diterima ?? 0}</td> : null}
                    <td className={cx(stDataTd, "num whitespace-nowrap text-right")}>
                      {rp(diterima ? Number(i.harga_diterima ?? i.harga_beli) : i.harga_beli)}
                      {diterima && i.harga_diterima !== null && Number(i.harga_diterima) !== Number(i.harga_beli) && !i.tambahan ? (
                        <span className="block text-xs text-muted">Request {rp(i.harga_beli)}</span>
                      ) : null}
                    </td>
                    {diterima ? (
                      <td className={cx(stDataTd, "pr-3")}>{i.tambahan ? <StPill tone="neutral">Tambahan</StPill> : <SelisihPill request={i.qty_request} diterima={i.qty_diterima ?? 0} />}</td>
                    ) : (
                      <td className={cx(stDataTd, "num whitespace-nowrap pr-3 text-right")}>{rp(i.qty_request * Number(i.harga_beli))}</td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="flex justify-between text-sm">
            <span className="text-muted">Perkiraan total request</span>
            <span className="num font-semibold text-heading">{rp(estimasi(r))}</span>
          </p>

          {r.status === "diajukan" ? (
            batal ? (
              <div className="flex flex-col gap-2 rounded-[var(--radius-st-md)] border border-line p-3">
                <label htmlFor="rq-batal" className="text-sm font-medium">
                  Alasan Pembatalan
                </label>
                <input id="rq-batal" autoFocus value={alasan} onChange={(e) => setAlasan(e.target.value)} placeholder="Contoh: supplier kehabisan stok" className={cx(stField, "px-3")} />
                {err ? (
                  <p role="alert" className="text-sm text-bad">
                    {err}
                  </p>
                ) : null}
                <div className="flex justify-end gap-2">
                  <Button variant="ghost" onClick={() => setBatal(false)}>
                    Kembali
                  </Button>
                  <Button variant="danger" onClick={cancel} loading={busy}>
                    Batalkan Request
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2 border-t border-line pt-4">
                <Link href={`/dashboard/pembelian/request/terima?id=${r.id}`} className={stBtnPrimary}>
                  <PackageCheck className="size-4" aria-hidden="true" />
                  Terima Barang
                </Link>
                <Link href={`/dashboard/pembelian/request/baru?id=${r.id}`} className={stBtnOutline}>
                  <Pencil className="size-4" aria-hidden="true" />
                  Ubah Request
                </Link>
                <Button variant="danger" onClick={() => setBatal(true)} className="sm:ml-auto">
                  Batalkan
                </Button>
              </div>
            )
          ) : null}
          {r.purchases ? (
            <Link href={`/dashboard/pembelian?baru=${r.purchases.id}`} className={cx(stBtnOutline, "self-start")}>
              Lihat Pembelian {r.purchases.no_pembelian}
            </Link>
          ) : null}
        </div>
      )}
    </Dialog>
  );
}
