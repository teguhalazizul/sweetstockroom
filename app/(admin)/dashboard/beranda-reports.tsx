"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { UTAMA_ID } from "@/lib/cabang";
import { rp, num, fmtDateTime, variantLabel } from "@/lib/format";
import { StEmpty, StError, StPanel, StSkeleton, stTd, stTdR, stTh, stThR } from "@/components/dash/st";
import { fetchAll, one, type One } from "./beranda-lokasi";

/**
 * Laporan ringkas Beranda: penjualan barang, penjualan staff, dan manajemen stok untuk periode yang dipilih.
 * Data dimuat sekali lewat useBerandaReports, panelnya ditaruh terpisah di Beranda.
 */

type ItemRow = {
  variant_id: string;
  sku: string | null;
  nama_produk: string;
  label_varian: string | null;
  qty: number;
  total: number;
  transaction_id: string;
  transaction_item_costs: One<{ harga_beli: number }>;
  transactions: One<{ kasir_id: string; penjual_id: string | null }>;
};

type BarangRow = { key: string; kode: string; nama: string; label: string | null; qty: number; trx: number; laba: number; pendapatan: number };
type StaffRow = { id: string; email: string; nama: string; trx: number; laba: number; pendapatan: number };
export type BerandaReportData = ReturnType<typeof useBerandaReports>;
type StokRow = {
  id: string;
  created_at: string;
  tipe: string;
  qty: number;
  /** Stok semua lokasi setelah gerakan; null untuk transfer (stok total tidak berubah) */
  stok_sesudah: number | null;
  ref_id: string | null;
  alasan: string | null;
  product_variants: One<{ sku: string; warna: string | null; ukuran: string | null; sph: number | null; cyl: number | null; products: One<{ nama: string }> }>;
  profiles: One<{ email: string | null; nama: string }>;
};

const MODE: Record<string, string> = {
  in: "Stok Masuk",
  sale: "Penjualan",
  adjust: "Penyesuaian",
  cancel: "Batal Transaksi",
  import: "Import",
  retur: "Retur",
  transfer: "Transfer",
};

/**
 * Gerakan stok milik satu lokasi, sama dengan trigger _branch_stock_movement: hanya penjualan dan batal transaksi
 * yang mengikuti lokasi transaksinya, gerakan lain (termasuk retur) masuk ke Toko Utama. Transfer ditambahkan sebagai baris sendiri.
 */
async function stokLokasi(moves: StokRow[], from: string, to: string, lokasi: string): Promise<StokRow[]> {
  const sb = supabaseBrowser();
  const ikutTrx = (m: StokRow) => (m.tipe === "sale" || m.tipe === "cancel") && m.ref_id;
  const ids = [...new Set(moves.filter(ikutTrx).map((m) => m.ref_id as string))];
  const cabangTrx = new Map<string, string | null>();
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await sb.from("transactions").select("id,branch_id").in("id", ids.slice(i, i + 100));
    if (error) throw error;
    for (const t of data ?? []) cabangTrx.set(t.id as string, t.branch_id as string | null);
  }
  type TransferRow = {
    id: string;
    no: string;
    dari: string | null;
    ke: string | null;
    staf: string;
    created_at: string;
    asal: One<{ nama: string }>;
    tujuan: One<{ nama: string }>;
    stock_transfer_items: { kode: string; nama: string; varian: string; qty: number }[];
  };
  const transfer = await fetchAll<TransferRow>(
    (a, b) =>
      sb
        .from("stock_transfers")
        .select("id,no,dari,ke,staf,created_at,asal:branches!stock_transfers_dari_fkey(nama),tujuan:branches!stock_transfers_ke_fkey(nama),stock_transfer_items(kode,nama,varian,qty)")
        .or(lokasi === UTAMA_ID ? "dari.is.null,ke.is.null" : `dari.eq.${lokasi},ke.eq.${lokasi}`)
        .gte("created_at", from)
        .lt("created_at", to)
        .order("id")
        .range(a, b) as unknown as PromiseLike<{ data: TransferRow[] | null; error: unknown }>,
  );
  const baris = transfer.flatMap((t) =>
    t.stock_transfer_items.map((i, n): StokRow => ({
      id: `${t.id}-${n}`,
      created_at: t.created_at,
      tipe: "transfer",
      qty: (t.ke ?? UTAMA_ID) === lokasi ? i.qty : -i.qty,
      stok_sesudah: null,
      ref_id: null,
      alasan: `${t.no}: ${one(t.asal)?.nama ?? "Toko Utama"} ke ${one(t.tujuan)?.nama ?? "Toko Utama"}`,
      product_variants: { sku: i.kode, warna: i.varian || null, ukuran: null, sph: null, cyl: null, products: { nama: i.nama } },
      profiles: { email: t.staf || null, nama: t.staf },
    })),
  );
  return [...moves.filter((m) => ((ikutTrx(m) ? cabangTrx.get(m.ref_id as string) : null) ?? UTAMA_ID) === lokasi), ...baris].sort(
    (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at),
  );
}

type PenjualRow = { penjual_id: string; nama: string | null; transaksi: number; bersih: number };

/** Sama dengan report_penjual, untuk satu lokasi */
async function penjualLokasi(from: string, to: string, lokasi: string): Promise<{ data: PenjualRow[]; error: null }> {
  type T = { total: number; kasir_id: string; penjual_id: string | null };
  const rows = await fetchAll<T>((a, b) => {
    const q = supabaseBrowser().from("transactions").select("total,kasir_id,penjual_id").eq("status", "selesai").gte("created_at", from).lt("created_at", to);
    return (lokasi === UTAMA_ID ? q.is("branch_id", null) : q.eq("branch_id", lokasi)).order("id").range(a, b);
  });
  const m = new Map<string, PenjualRow>();
  for (const t of rows) {
    const id = t.penjual_id ?? t.kasir_id;
    const r = m.get(id) ?? { penjual_id: id, nama: null, transaksi: 0, bersih: 0 };
    r.transaksi += 1;
    r.bersih += Number(t.total);
    m.set(id, r);
  }
  return { data: [...m.values()].sort((a, b) => b.bersih - a.bersih), error: null };
}

/** lokasi: "" = semua lokasi digabung */
export function useBerandaReports(from: string, to: string, lokasi: string) {
  const urutan = useRef(0);
  const [barang, setBarang] = useState<BarangRow[]>([]);
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [stok, setStok] = useState<StokRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const no = ++urutan.current;
    setLoading(true);
    setError(null);
    const sb = supabaseBrowser();
    try {
      const [items, cashiers, moves] = await Promise.all([
        fetchAll<ItemRow>((a, b) => {
          const q = sb
            .from("transaction_items")
            .select(
              "variant_id,sku,nama_produk,label_varian,qty,total,transaction_id,transaction_item_costs(harga_beli),transactions!inner(kasir_id,penjual_id)",
            )
            .eq("transactions.status", "selesai")
            .gte("transactions.created_at", from)
            .lt("transactions.created_at", to);
          const f = !lokasi ? q : lokasi === UTAMA_ID ? q.is("transactions.branch_id", null) : q.eq("transactions.branch_id", lokasi);
          return f.order("id").range(a, b) as unknown as PromiseLike<{ data: ItemRow[] | null; error: unknown }>;
        }),
        // staff = penjual yang dipilih di kasir; transaksi tanpa penjual dihitung atas akun kasirnya
        lokasi ? penjualLokasi(from, to, lokasi) : sb.rpc("report_penjual", { p_from: from, p_to: to }),
        fetchAll<StokRow>((a, b) =>
          sb
            .from("stock_movements")
            .select(
              "id,created_at,tipe,qty,stok_sesudah,ref_id,alasan,product_variants(sku,warna,ukuran,sph,cyl,products(nama)),profiles(email,nama)",
            )
            .gte("created_at", from)
            .lt("created_at", to)
            .order("created_at", { ascending: false })
            .range(a, b) as unknown as PromiseLike<{ data: StokRow[] | null; error: unknown }>,
        ),
      ]);
      if (cashiers.error) throw cashiers.error;
      const gerakan = lokasi ? await stokLokasi(moves, from, to, lokasi) : moves;

      // Penjualan per barang dan laba per staff dari baris item
      const byItem = new Map<string, BarangRow & { trxSet: Set<string> }>();
      const labaStaff = new Map<string, number>();
      for (const it of items) {
        const hb = Number(one(it.transaction_item_costs)?.harga_beli ?? 0);
        const laba = Number(it.total) - hb * it.qty;
        const row =
          byItem.get(it.variant_id) ??
          { key: it.variant_id, kode: it.sku ?? "-", nama: it.nama_produk, label: it.label_varian, qty: 0, trx: 0, laba: 0, pendapatan: 0, trxSet: new Set<string>() };
        row.qty += it.qty;
        row.laba += laba;
        row.pendapatan += Number(it.total);
        row.trxSet.add(it.transaction_id);
        byItem.set(it.variant_id, row);
        const t = one(it.transactions);
        const k = t?.penjual_id ?? t?.kasir_id;
        if (k) labaStaff.set(k, (labaStaff.get(k) ?? 0) + laba);
      }
      const daftarBarang = [...byItem.values()]
        .map(({ trxSet, ...r }) => ({ ...r, trx: trxSet.size }))
        .sort((a, b) => b.pendapatan - a.pendapatan);

      const cash = (cashiers.data ?? []) as PenjualRow[];
      const ids = cash.map((c) => c.penjual_id).filter(Boolean);
      const emails = new Map<string, string>();
      const namaStaff = new Map<string, string>();
      if (ids.length) {
        const { data, error } = await sb.from("profiles").select("id,email,nama").in("id", ids);
        if (error) throw error;
        for (const p of data ?? []) {
          emails.set(p.id as string, (p.email as string | null) ?? "");
          namaStaff.set(p.id as string, p.nama as string);
        }
      }
      if (no !== urutan.current) return;
      setBarang(daftarBarang);
      setStaff(
        cash.map((c) => ({
          id: c.penjual_id,
          email: emails.get(c.penjual_id) || "",
          nama: c.nama ?? namaStaff.get(c.penjual_id) ?? "-",
          trx: Number(c.transaksi),
          laba: labaStaff.get(c.penjual_id) ?? 0,
          pendapatan: Number(c.bersih),
        })),
      );
      setStok(gerakan);
    } catch (e) {
      if (no === urutan.current) setError(errMsg(e));
    } finally {
      if (no === urutan.current) setLoading(false);
    }
  }, [from, to, lokasi]);

  useEffect(() => {
    void load();
  }, [load]);

  return { barang, staff, stok, loading, error, load };
}

function useBody(r: BerandaReportData) {
  return (empty: boolean, emptyText: string, table: React.ReactNode) =>
    r.loading ? <StSkeleton rows={3} /> : r.error ? <StError message={r.error} onRetry={r.load} /> : empty ? <StEmpty>{emptyText}</StEmpty> : table;
}

export function BarangPanel({ r, periodText }: { r: BerandaReportData; periodText: string }) {
  const { barang } = r;
  const body = useBody(r);
  return (
      <StPanel
        title="Laporan Penjualan Barang"
        aside={
          <Link href="/dashboard/laporan" className="inline-flex min-h-11 items-center font-medium text-ink underline underline-offset-2 hover:decoration-2 hover:text-hover lg:min-h-0">
            Laporan Lengkap
          </Link>
        }
      >
        <p className="-mt-3 mb-4 text-xs text-subtle">{periodText}</p>
        {body(
          barang.length === 0,
          "Belum ada barang terjual di periode ini.",
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-separate border-spacing-0">
              <thead>
                <tr>
                  <th scope="col" className={stTh}>Kode</th>
                  <th scope="col" className={stTh}>Nama</th>
                  <th scope="col" className={stThR}>Jumlah Barang</th>
                  <th scope="col" className={stThR}>Jumlah Transaksi</th>
                  <th scope="col" className={stThR}>Keuntungan (Rp)</th>
                  <th scope="col" className={stThR}>Pendapatan (Rp)</th>
                </tr>
              </thead>
              <tbody>
                {barang.map((r) => (
                  <tr key={r.key}>
                    <td className={`${stTd} num whitespace-nowrap text-subtle`}>{r.kode}</td>
                    <td className={`${stTd} min-w-[200px]`}>
                      <span className="font-medium">{r.nama}</span>
                      {r.label ? <span className="block text-xs text-subtle">{r.label}</span> : null}
                    </td>
                    <td className={stTdR}>{num(r.qty)}</td>
                    <td className={stTdR}>{num(r.trx)}</td>
                    <td className={stTdR}>{rp(r.laba)}</td>
                    <td className={`${stTdR} font-medium`}>{rp(r.pendapatan)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>,
        )}
      </StPanel>
  );
}

export function StaffPanel({ r, periodText }: { r: BerandaReportData; periodText: string }) {
  const { staff } = r;
  const body = useBody(r);
  return (
      <StPanel
        title="Laporan Penjualan Staff"
        aside={
          <Link href="/dashboard/laporan?tab=penjual" className="inline-flex min-h-11 items-center font-medium text-ink underline underline-offset-2 hover:decoration-2 hover:text-hover lg:min-h-0">
            Laporan Lengkap
          </Link>
        }
      >
        <p className="-mt-3 mb-4 text-xs text-subtle">{periodText} · dihitung dari staff yang dipilih sebagai penjual di kasir</p>
        {body(
          staff.length === 0,
          "Belum ada transaksi di periode ini.",
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] border-separate border-spacing-0">
              <thead>
                <tr>
                  <th scope="col" className={stTh}>Staff</th>
                  <th scope="col" className={stThR}>Jumlah Transaksi</th>
                  <th scope="col" className={stThR}>Keuntungan (Rp)</th>
                  <th scope="col" className={stThR}>Pendapatan (Rp)</th>
                </tr>
              </thead>
              <tbody>
                {staff.map((r) => (
                  <tr key={r.id}>
                    <td className={stTd}>
                      <span className="font-medium">{r.nama}</span>
                      {r.email ? <span className="block text-xs text-subtle">{r.email}</span> : null}
                    </td>
                    <td className={stTdR}>{num(r.trx)}</td>
                    <td className={stTdR}>{rp(r.laba)}</td>
                    <td className={`${stTdR} font-medium`}>{rp(r.pendapatan)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>,
        )}
      </StPanel>
  );
}

export function StokPanel({ r, lokasi, periodText }: { r: BerandaReportData; lokasi: string; periodText: string }) {
  const { stok } = r;
  const body = useBody(r);
  return (
      <StPanel
        title="Laporan Manajemen Stok"
        aside={
          <Link href="/dashboard/stok" className="inline-flex min-h-11 items-center font-medium text-ink underline underline-offset-2 hover:decoration-2 hover:text-hover lg:min-h-0">
            Buka Menu Stok
          </Link>
        }
      >
        <p className="-mt-3 mb-4 text-xs text-subtle">{periodText}</p>
        {body(
          stok.length === 0,
          "Belum ada pergerakan stok di periode ini.",
          <div className="max-h-[480px] overflow-auto">
            <table className="w-full min-w-[880px] border-separate border-spacing-0">
              <thead className="sticky top-0 z-10">
                <tr>
                  <th scope="col" className={stTh}>Tanggal</th>
                  <th scope="col" className={stTh}>Nama</th>
                  <th scope="col" className={stThR}>Masuk</th>
                  <th scope="col" className={stThR}>Keluar</th>
                  <th scope="col" className={stThR}>{lokasi ? "Stok Semua Lokasi" : "Stok"}</th>
                  <th scope="col" className={stTh}>Email</th>
                  <th scope="col" className={stTh}>Mode</th>
                  <th scope="col" className={stTh}>Keterangan</th>
                </tr>
              </thead>
              <tbody>
                {stok.map((m) => {
                  const v = one(m.product_variants);
                  const label = v ? variantLabel(v) : "";
                  return (
                    <tr key={m.id}>
                      <td className={`${stTd} whitespace-nowrap`}>{fmtDateTime(m.created_at)}</td>
                      <td className={stTd}>
                        <span className="font-medium">{one(v?.products ?? null)?.nama ?? "-"}</span>
                        <span className="block text-xs text-subtle">{label || v?.sku || ""}</span>
                      </td>
                      <td className={stTdR}>{m.qty > 0 ? num(m.qty) : "-"}</td>
                      <td className={stTdR}>{m.qty < 0 ? num(-m.qty) : "-"}</td>
                      <td className={`${stTdR} font-medium`}>{m.stok_sesudah === null ? "-" : num(m.stok_sesudah)}</td>
                      <td className={stTd}>{one(m.profiles)?.email ?? "-"}</td>
                      <td className={`${stTd} whitespace-nowrap`}>{MODE[m.tipe] ?? m.tipe}</td>
                      <td className={`${stTd} text-subtle`}>{m.alasan ?? "-"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>,
        )}
      </StPanel>
  );
}
