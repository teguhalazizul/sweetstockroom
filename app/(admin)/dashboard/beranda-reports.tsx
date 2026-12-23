"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { rp, num, fmtDateTime, variantLabel } from "@/lib/format";
import { StEmpty, StError, StPanel, StSkeleton, stTd, stTdR, stTh, stThR } from "@/components/dash/st";

/**
 * Laporan ringkas Beranda: penjualan barang, penjualan staff, dan manajemen stok untuk periode yang dipilih.
 * Data dimuat sekali lewat useBerandaReports, panelnya ditaruh terpisah di Beranda.
 */

const PAGE = 1000;

/** Ambil semua baris (PostgREST membatasi 1000 baris per permintaan). */
async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const rows: T[] = [];
  for (let start = 0; ; start += PAGE) {
    const { data, error } = await page(start, start + PAGE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}

type One<T> = T | T[] | null;
const one = <T,>(v: One<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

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
  stok_sesudah: number;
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
};

export function useBerandaReports(from: string, to: string) {
  const [barang, setBarang] = useState<BarangRow[]>([]);
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [stok, setStok] = useState<StokRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const sb = supabaseBrowser();
    try {
      const [items, cashiers, moves] = await Promise.all([
        fetchAll<ItemRow>((a, b) =>
          sb
            .from("transaction_items")
            .select(
              "variant_id,sku,nama_produk,label_varian,qty,total,transaction_id,transaction_item_costs(harga_beli),transactions!inner(kasir_id,penjual_id)",
            )
            .eq("transactions.status", "selesai")
            .gte("transactions.created_at", from)
            .lt("transactions.created_at", to)
            .order("id")
            .range(a, b) as unknown as PromiseLike<{ data: ItemRow[] | null; error: unknown }>,
        ),
        // staff = penjual yang dipilih di kasir; transaksi tanpa penjual dihitung atas akun kasirnya
        sb.rpc("report_penjual", { p_from: from, p_to: to }),
        fetchAll<StokRow>((a, b) =>
          sb
            .from("stock_movements")
            .select(
              "id,created_at,tipe,qty,stok_sesudah,alasan,product_variants(sku,warna,ukuran,sph,cyl,products(nama)),profiles(email,nama)",
            )
            .gte("created_at", from)
            .lt("created_at", to)
            .order("created_at", { ascending: false })
            .range(a, b) as unknown as PromiseLike<{ data: StokRow[] | null; error: unknown }>,
        ),
      ]);
      if (cashiers.error) throw cashiers.error;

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
      setBarang(
        [...byItem.values()]
          .map(({ trxSet, ...r }) => ({ ...r, trx: trxSet.size }))
          .sort((a, b) => b.pendapatan - a.pendapatan),
      );

      const cash = (cashiers.data ?? []) as { penjual_id: string; nama: string | null; transaksi: number; bersih: number }[];
      const ids = cash.map((c) => c.penjual_id).filter(Boolean);
      const emails = new Map<string, string>();
      if (ids.length) {
        const { data, error } = await sb.from("profiles").select("id,email").in("id", ids);
        if (error) throw error;
        for (const p of data ?? []) emails.set(p.id as string, (p.email as string | null) ?? "");
      }
      setStaff(
        cash.map((c) => ({
          id: c.penjual_id,
          email: emails.get(c.penjual_id) || "",
          nama: c.nama ?? "-",
          trx: Number(c.transaksi),
          laba: labaStaff.get(c.penjual_id) ?? 0,
          pendapatan: Number(c.bersih),
        })),
      );
      setStok(moves);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }, [from, to]);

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

export function StokPanel({ r, periodText }: { r: BerandaReportData; periodText: string }) {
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
                  <th scope="col" className={stThR}>Stok</th>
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
                      <td className={`${stTdR} font-medium`}>{num(m.stok_sesudah)}</td>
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
