"use client";

import { useEffect, useState } from "react";
import { MessageCircle } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { rp, fmtDate, todayWIB, addDays } from "@/lib/format";
import { ORDER_STATUS } from "@/lib/types";
import { Button, DataState, Tag, toast, cx } from "@/components/ui";
import { TransactionDetail } from "./transaction-detail";
import { rxSummary } from "@/components/pos/pos-dialogs";

type Order = {
  id: string;
  status: "diproses" | "siap" | "selesai" | "batal";
  estimasi_ambil: string | null;
  catatan_lab: string | null;
  updated_at: string;
  customers: { nama: string; whatsapp: string | null } | null;
  prescriptions: Record<string, number | null> | null;
  transactions: { id: string; no_nota: string; total: number; sisa: number; transaction_items: { nama_produk: string; label_varian: string | null }[] };
};

const COLS: Order["status"][] = ["diproses", "siap", "selesai", "batal"];

export function OrdersBoard({ canCancel, pelunasanHref }: { canCancel: boolean; pelunasanHref: string }) {
  const [rows, setRows] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [detail, setDetail] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    const since = `${addDays(todayWIB(), -30)}T00:00:00+07:00`;
    const { data, error } = await supabaseBrowser()
      .from("orders")
      .select(
        "id,status,estimasi_ambil,catatan_lab,updated_at,customers(nama,whatsapp),prescriptions(od_sph,od_cyl,od_axis,os_sph,os_cyl,os_axis,pd),transactions(id,no_nota,total,sisa,transaction_items(nama_produk,label_varian))",
      )
      .or(`status.in.(diproses,siap),updated_at.gte.${since}`)
      .order("estimasi_ambil", { ascending: true, nullsFirst: false });
    setLoading(false);
    if (error) return setError(errMsg(error));
    setRows((data ?? []) as unknown as Order[]);
  }
  useEffect(() => {
    void load();
  }, []);

  async function move(o: Order, status: Order["status"]) {
    setBusy(o.id);
    const { error } = await supabaseBrowser().rpc("set_order_status", { p_id: o.id, p_status: status });
    setBusy(null);
    if (error) return toast.bad(errMsg(error));
    toast.ok(`Pesanan ${o.transactions.no_nota}: ${ORDER_STATUS[status]}`);
    await load();
  }

  const today = todayWIB();
  return (
    <>
      <DataState loading={loading} error={error} empty={!rows.length} onRetry={load} emptyTitle="Belum ada pesanan kacamata" emptyText="Pesanan dibuat dari layar kasir lewat tombol Pesanan resep.">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {COLS.map((col) => {
            const list = rows.filter((r) => r.status === col);
            return (
              <section key={col} aria-label={ORDER_STATUS[col]} className="flex flex-col gap-2 rounded-[var(--radius-ui)] bg-line/40 p-2">
                <h2 className="flex items-center justify-between px-1 py-1 text-sm font-semibold">
                  {ORDER_STATUS[col]} <span className="num text-muted">{list.length}</span>
                </h2>
                {list.length === 0 ? <p className="px-1 pb-2 text-xs text-muted">Kosong</p> : null}
                {list.map((o) => {
                  const late = o.status === "diproses" && o.estimasi_ambil && o.estimasi_ambil < today;
                  const unpaid = Number(o.transactions.sisa) > 0;
                  const msg =
                    o.status === "siap"
                      ? `Halo ${o.customers?.nama ?? ""}, kacamata Anda (nota ${o.transactions.no_nota}) sudah siap diambil di Sweet Stockroom.${unpaid ? ` Sisa pembayaran ${rp(o.transactions.sisa)}.` : ""}`
                      : `Halo ${o.customers?.nama ?? ""}, kami ingin memberi kabar tentang pesanan kacamata Anda (nota ${o.transactions.no_nota}).`;
                  return (
                    <article key={o.id} className="rounded-[var(--radius-ui)] border border-line bg-panel p-3 text-sm">
                      <div className="flex items-start justify-between gap-2">
                        <button type="button" onClick={() => setDetail(o.transactions.id)} className="num text-left font-medium underline underline-offset-2">
                          {o.transactions.no_nota}
                        </button>
                        {unpaid ? <Tag tone="warn">Sisa {rp(o.transactions.sisa)}</Tag> : <Tag tone="ok">Lunas</Tag>}
                      </div>
                      <p className="mt-1 font-medium">{o.customers?.nama ?? "-"}</p>
                      <p className="text-xs text-muted">
                        {o.transactions.transaction_items.map((i) => [i.nama_produk, i.label_varian].filter(Boolean).join(" ")).join(" + ")}
                      </p>
                      {o.prescriptions ? <p className="mt-1 text-xs">{rxSummary(o.prescriptions)}</p> : null}
                      {o.catatan_lab ? <p className="mt-1 text-xs italic text-muted">Lab: {o.catatan_lab}</p> : null}
                      <p className={cx("mt-1 text-xs", late ? "font-semibold text-bad" : "text-muted")}>
                        Estimasi ambil {fmtDate(o.estimasi_ambil)}
                        {late ? " (terlambat)" : ""}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {o.status === "diproses" ? (
                          <Button variant="primary" className="min-h-10" loading={busy === o.id} onClick={() => move(o, "siap")}>
                            Tandai siap diambil
                          </Button>
                        ) : null}
                        {o.status === "siap" ? (
                          unpaid ? (
                            <a
                              href={`${pelunasanHref}?nota=${encodeURIComponent(o.transactions.no_nota)}`}
                              className="inline-flex min-h-10 items-center rounded-[var(--radius-ui)] bg-ink px-3 text-sm font-medium text-white hover:bg-ink-soft"
                            >
                              Terima pelunasan dulu
                            </a>
                          ) : (
                            <Button variant="primary" className="min-h-10" loading={busy === o.id} onClick={() => move(o, "selesai")}>
                              Tandai selesai
                            </Button>
                          )
                        ) : null}
                        {o.status === "siap" ? (
                          <Button className="min-h-10" onClick={() => move(o, "diproses")} disabled={busy === o.id}>
                            Kembali ke diproses
                          </Button>
                        ) : null}
                        {o.customers?.whatsapp && (o.status === "diproses" || o.status === "siap") ? (
                          <a
                            href={`https://wa.me/${o.customers.whatsapp}?text=${encodeURIComponent(msg)}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-10 items-center gap-1.5 rounded-[var(--radius-ui)] border border-line-strong px-3 text-sm hover:bg-cream"
                          >
                            <MessageCircle className="size-4" aria-hidden="true" />
                            Kabari
                          </a>
                        ) : null}
                      </div>
                    </article>
                  );
                })}
              </section>
            );
          })}
        </div>
      </DataState>
      <TransactionDetail id={detail} onClose={() => setDetail(null)} canCancel={canCancel} pelunasanHref={pelunasanHref} onChanged={load} />
    </>
  );
}
