"use client";

import { useEffect, useMemo, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import Link from "next/link";
import { ArrowLeftRight, CalendarDays, MapPin, Plus, Undo2 } from "lucide-react";
import { cx } from "@/components/ui";
import { PageHead, Shell } from "@/components/dash/page-head";
import { StSkeleton, stBtnOutline, stBtnPrimary, stRowBtn } from "@/components/dash/st";
import { UTAMA_ID, hitungStok, rentangAcara, useBarang, useCabang } from "@/lib/cabang";
import { JenisPill, angka } from "./shared";

/** Kartu per cabang aktif: stok, nilai stok (harga jual), dan transfer */
export function RingkasanCabang() {
  const { cabang, transfer, stokCabang } = useCabang();
  const { barang, loading } = useBarang();
  const stok = useMemo(() => hitungStok(barang, stokCabang), [barang, stokCabang]);
  const aktif = cabang.filter((c) => c.aktif);
  const arsip = cabang.length - aktif.length;
  const jual = useJual30Hari();

  return (
    <Shell>
      <PageHead title="Ringkasan Cabang" crumbs={["Cabang"]}>
        <Link href="/dashboard/cabang/pengaturan" className={stBtnOutline}>
          <Plus className="size-4" aria-hidden="true" />
          Tambah Cabang
        </Link>
        <Link href="/dashboard/cabang/transfer" className={stBtnPrimary}>
          <ArrowLeftRight className="size-4" aria-hidden="true" />
          Transfer Barang
        </Link>
      </PageHead>

      {aktif.length === 1 ? (
        <div className="mb-4 rounded-[var(--radius-st-md)] border border-dashed border-line-strong bg-panel px-4 py-5 text-sm text-muted">
          <p className="font-medium text-heading">Baru ada Toko Utama.</p>
          <p className="mt-1">
            Mau ikut bazar? Tambahkan bazarnya di{" "}
            <Link href="/dashboard/cabang/pengaturan" className="font-medium text-ink underline underline-offset-2 hover:decoration-2 hover:text-hover">
              Pengaturan Cabang
            </Link>
            , lalu kirim barang lewat Transfer Barang.
          </p>
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {aktif.map((c) => {
          const jenis = barang.filter((b) => stok(c.id, b.id) > 0);
          const qty = jenis.reduce((s, b) => s + stok(c.id, b.id), 0);
          const nilai = jenis.reduce((s, b) => s + stok(c.id, b.id) * b.hargaJual, 0);
          const masuk = transfer.filter((t) => t.ke === c.id).length;
          const keluar = transfer.filter((t) => t.dari === c.id).length;
          return (
            <section key={c.id} aria-label={c.nama} className="flex flex-col rounded-[var(--radius-st-md)] border border-line bg-panel p-4">
              <div className="flex items-start justify-between gap-3">
                <h2 className="min-w-0 text-base font-semibold text-heading [overflow-wrap:anywhere]">{c.nama}</h2>
                <JenisPill c={c} />
              </div>
              <div className="mt-1 space-y-0.5 text-xs text-muted">
                {c.alamat ? (
                  <p className="flex items-start gap-1.5">
                    <MapPin className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                    {c.alamat}
                  </p>
                ) : null}
                {c.mulai ? (
                  <p className="flex items-center gap-1.5">
                    <CalendarDays className="size-3.5 shrink-0" aria-hidden="true" />
                    {rentangAcara(c)}
                  </p>
                ) : null}
              </div>
              {loading ? (
                <div className="mt-4">
                  <StSkeleton rows={2} />
                </div>
              ) : (
                <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-line pt-4">
                  <Stat label="Jenis Barang" value={angka(jenis.length)} />
                  <Stat label="Total Stok" value={angka(qty)} />
                  <Stat label="Nilai Stok (Harga Jual)" value={`Rp${angka(nilai)}`} wide />
                  <Stat label="Transfer Masuk" value={`${angka(masuk)} kali`} />
                  <Stat label="Transfer Keluar" value={`${angka(keluar)} kali`} />
                  <Stat
                    label="Penjualan 30 Hari"
                    value={jual ? `Rp${angka(jual.get(c.id)?.total ?? 0)} · ${angka(jual.get(c.id)?.n ?? 0)} transaksi` : "..."}
                    wide
                  />
                </dl>
              )}
              <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
                <Link href={`/dashboard/cabang/barang?cabang=${c.id}`} className={stRowBtn}>
                  Lihat Stok
                </Link>
                {c.id !== UTAMA_ID && qty > 0 ? (
                  <Link href={`/dashboard/cabang/transfer?dari=${c.id}&ke=${UTAMA_ID}&semua=1`} className={cx(stRowBtn, "gap-1.5")}>
                    <Undo2 className="size-3.5" aria-hidden="true" />
                    Tarik Sisa Ke Toko Utama
                  </Link>
                ) : null}
              </div>
            </section>
          );
        })}
      </div>

      {arsip ? (
        <p className="mt-4 text-xs text-muted">
          {angka(arsip)} cabang diarsipkan.{" "}
          <Link href="/dashboard/cabang/pengaturan" className="font-medium text-ink underline underline-offset-2 hover:decoration-2 hover:text-hover">
            Lihat Di Pengaturan Cabang
          </Link>
        </p>
      ) : null}
    </Shell>
  );
}

/** Total penjualan selesai 30 hari terakhir per lokasi (kunci UTAMA_ID untuk Toko Utama) */
function useJual30Hari() {
  const [data, setData] = useState<Map<string, { total: number; n: number }> | null>(null);
  useEffect(() => {
    let off = false;
    (async () => {
      const sb = supabaseBrowser();
      const dari = new Date(Date.now() - 30 * 86400000).toISOString();
      const m = new Map<string, { total: number; n: number }>();
      for (let from = 0; ; from += 1000) {
        const { data: rows, error } = await sb
          .from("transactions")
          .select("branch_id,total")
          .eq("status", "selesai")
          .gte("created_at", dari)
          .range(from, from + 999);
        if (error || off) break;
        for (const t of rows as { branch_id: string | null; total: number }[]) {
          const k = t.branch_id ?? UTAMA_ID;
          const v = m.get(k) ?? { total: 0, n: 0 };
          m.set(k, { total: v.total + Number(t.total), n: v.n + 1 });
        }
        if (rows.length < 1000) break;
      }
      if (!off) setData(m);
    })();
    return () => {
      off = true;
    };
  }, []);
  return data;
}

function Stat({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={cx("min-w-0", wide && "col-span-2")}>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="num mt-0.5 text-base font-bold text-heading [overflow-wrap:anywhere]">{value}</dd>
    </div>
  );
}
