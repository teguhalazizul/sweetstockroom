"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { fmtDateTime, rp, variantLabel } from "@/lib/format";
import { DataState, Tag, Table, td, tdR, th, thR } from "@/components/ui";
import { PageHead, Shell } from "@/components/dash/page-head";

type Move = {
  id: string;
  tipe: "in" | "sale" | "adjust" | "cancel" | "import";
  qty: number;
  stok_sebelum: number;
  stok_sesudah: number;
  harga_beli: number | null;
  alasan: string | null;
  ref_id: string | null;
  created_at: string;
  profiles: { nama: string } | null;
};

const TIPE: Record<Move["tipe"], string> = {
  in: "Stok masuk",
  sale: "Penjualan",
  adjust: "Penyesuaian",
  cancel: "Batal transaksi",
  import: "Import",
};

export function StockHistory({ variantId }: { variantId: string }) {
  const [head, setHead] = useState<{ nama: string; label: string; sku: string; stok: number } | null>(null);
  const [rows, setRows] = useState<Move[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    const sb = supabaseBrowser();
    const [v, m] = await Promise.all([
      sb.from("product_variants").select("sku,warna,ukuran,sph,cyl,stok,products(nama)").eq("id", variantId).maybeSingle(),
      sb
        .from("stock_movements")
        .select("id,tipe,qty,stok_sebelum,stok_sesudah,harga_beli,alasan,ref_id,created_at,profiles(nama)")
        .eq("variant_id", variantId)
        .order("created_at", { ascending: false })
        .limit(500),
    ]);
    setLoading(false);
    if (v.error || m.error) return setError(errMsg(v.error ?? m.error));
    if (!v.data) return setError("Varian tidak ditemukan.");
    const d = v.data as unknown as { sku: string; stok: number; products: { nama: string } } & Parameters<typeof variantLabel>[0];
    setHead({ nama: d.products.nama, label: variantLabel(d), sku: d.sku, stok: d.stok });
    setRows((m.data ?? []) as unknown as Move[]);
  }
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [variantId]);

  return (
    <Shell>
      <PageHead title={head ? `Riwayat stok: ${head.nama}` : "Riwayat stok"} desc={head ? `${head.label || head.sku} · stok sekarang ${head.stok}` : undefined}>
        <Link href="/dashboard/stok" className="inline-flex min-h-11 items-center rounded-[var(--radius-ui)] border border-line-strong bg-panel px-4 text-sm font-medium hover:bg-cream">
          Kembali ke stok
        </Link>
      </PageHead>
      <DataState loading={loading} error={error} empty={!rows.length} onRetry={load} emptyTitle="Belum ada pergerakan stok">
        <Table>
          <thead>
            <tr>
              <th className={th}>Waktu</th>
              <th className={th}>Jenis</th>
              <th className={thR}>Qty</th>
              <th className={thR}>Sebelum</th>
              <th className={thR}>Sesudah</th>
              <th className={thR}>Harga beli</th>
              <th className={th}>Keterangan</th>
              <th className={th}>Oleh</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className={td}>{fmtDateTime(r.created_at)}</td>
                <td className={td}>
                  <Tag tone={r.tipe === "adjust" ? "warn" : r.tipe === "sale" ? "neutral" : "ok"}>{TIPE[r.tipe]}</Tag>
                </td>
                <td className={tdR}>{r.qty > 0 ? `+${r.qty}` : r.qty}</td>
                <td className={tdR}>{r.stok_sebelum}</td>
                <td className={tdR}>{r.stok_sesudah}</td>
                <td className={tdR}>{r.harga_beli !== null ? rp(r.harga_beli) : "-"}</td>
                <td className={td}>{r.alasan ?? "-"}</td>
                <td className={td}>{r.profiles?.nama ?? "Sistem"}</td>
              </tr>
            ))}
          </tbody>
        </Table>
      </DataState>
    </Shell>
  );
}
