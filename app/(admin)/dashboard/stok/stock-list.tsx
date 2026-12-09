"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { rp, num, variantLabel } from "@/lib/format";
import type { Category } from "@/lib/types";
import { Button, DataState, Dialog, Field, Input, MoneyInput, Segmented, Select, Tag, Textarea, cx, toast, td, tdR, th, thR } from "@/components/ui";
import { PageHead, Shell } from "@/components/dash/page-head";

type Row = {
  id: string;
  sku: string;
  kode_lama: string | null;
  warna: string | null;
  ukuran: string | null;
  sph: number | null;
  cyl: number | null;
  stok: number;
  stok_min: number;
  aktif: boolean;
  variant_costs: { harga_beli: number } | null;
  products: { nama: string; category_id: string | null; aktif: boolean; tipe: string; lacak_stok: boolean };
};

const ALASAN = ["Barang rusak", "Barang hilang", "Selisih stock opname", "Dipakai sendiri / display", "Retur ke supplier", "Lainnya"];

export function StockList({ initialLow }: { initialLow: boolean }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [cats, setCats] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [low, setLow] = useState(initialLow);
  const [act, setAct] = useState<{ mode: "in" | "adjust"; row: Row } | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    const sb = supabaseBrowser();
    const all: Row[] = [];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb
        .from("product_variants")
        .select("id,sku,kode_lama,warna,ukuran,sph,cyl,stok,stok_min,aktif,variant_costs(harga_beli),products!inner(nama,category_id,aktif,tipe,lacak_stok)")
        .eq("aktif", true)
        .eq("is_rx", false)
        .eq("products.tipe", "barang")
        .eq("products.lacak_stok", true)
        .eq("products.aktif", true)
        .order("sku")
        .range(from, from + 999);
      if (error) {
        setLoading(false);
        return setError(errMsg(error));
      }
      all.push(...((data ?? []) as unknown as Row[]));
      if (!data || data.length < 1000) break;
    }
    const c = await sb.from("categories").select("*").order("nama");
    setCats((c.data ?? []) as Category[]);
    setRows(all.sort((a, b) => a.products.nama.localeCompare(b.products.nama) || a.sku.localeCompare(b.sku)));
    setLoading(false);
  }
  useEffect(() => {
    void load();
  }, []);

  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (low && r.stok > r.stok_min) return false;
      if (cat && r.products.category_id !== cat) return false;
      if (n && ![r.products.nama, r.sku, r.kode_lama, r.warna].filter(Boolean).join(" ").toLowerCase().includes(n)) return false;
      return true;
    });
  }, [rows, q, cat, low]);

  const totalQty = filtered.reduce((s, r) => s + r.stok, 0);
  const totalNilai = filtered.reduce((s, r) => s + r.stok * Number(r.variant_costs?.harga_beli ?? 0), 0);

  return (
    <Shell>
      <PageHead title="Manajemen Stok" desc="Hanya produk barang yang dilacak stoknya. Lensa tanpa lacak stok dan varian RX tidak tampil di sini." />
      <div className="mb-4 grid gap-2 sm:grid-cols-[1fr_220px_auto]">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama, SKU, kode lama" aria-label="Cari stok" />
        <Select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Filter kategori">
          <option value="">Semua kategori</option>
          {cats.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nama}
            </option>
          ))}
        </Select>
        <button
          type="button"
          aria-pressed={low}
          onClick={() => setLow(!low)}
          className={cx("min-h-11 rounded-[var(--radius-ui)] border px-4 text-sm", low ? "border-ink bg-ink text-white" : "border-line-strong bg-panel hover:bg-cream")}
        >
          Menipis & habis
        </button>
      </div>

      <dl className="mb-4 grid grid-cols-3 gap-px overflow-hidden rounded-[var(--radius-ui)] border border-line bg-line">
        {[
          ["Varian", num(filtered.length)],
          ["Total qty", num(totalQty)],
          ["Nilai stok (harga beli)", rp(totalNilai)],
        ].map(([k, v]) => (
          <div key={k} className="bg-panel px-4 py-3">
            <dt className="text-xs text-muted">{k}</dt>
            <dd className="num text-lg font-semibold">{v}</dd>
          </div>
        ))}
      </dl>

      <DataState
        loading={loading}
        error={error}
        empty={!filtered.length}
        onRetry={load}
        emptyTitle={low ? "Tidak ada stok yang menipis" : "Belum ada varian yang dilacak"}
        emptyText={low ? "Semua varian masih di atas stok minimum." : "Tambah produk barang dengan Lacak stok aktif."}
      >
        <div className="overflow-x-auto rounded-[var(--radius-ui)] border border-line bg-panel">
          <table className="w-full min-w-[860px] text-sm">
            <thead>
              <tr>
                <th className={th}>Produk</th>
                <th className={th}>SKU</th>
                <th className={thR}>Stok</th>
                <th className={thR}>Min</th>
                <th className={thR}>Harga beli</th>
                <th className={thR}>Nilai</th>
                <th className={th}>
                  <span className="sr-only">Aksi</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => {
                const hb = Number(r.variant_costs?.harga_beli ?? 0);
                return (
                  <tr key={r.id}>
                    <td className={td}>
                      <span className="font-medium">{r.products.nama}</span>
                      <span className="block text-xs text-muted">{variantLabel(r) || "Tanpa varian"}</span>
                    </td>
                    <td className={td}>
                      {r.sku}
                      {r.kode_lama && r.kode_lama.toUpperCase() !== r.sku ? <span className="block text-xs text-muted">Lama: {r.kode_lama}</span> : null}
                    </td>
                    <td className={tdR}>
                      {r.stok <= 0 ? <Tag tone="bad">Habis</Tag> : r.stok <= r.stok_min ? <Tag tone="warn">{r.stok}</Tag> : r.stok}
                    </td>
                    <td className={tdR}>{r.stok_min}</td>
                    <td className={tdR}>{hb <= 1 ? <span className="text-warn">belum diisi</span> : rp(hb)}</td>
                    <td className={tdR}>{rp(r.stok * hb)}</td>
                    <td className={td}>
                      <div className="flex justify-end gap-1">
                        <Button className="min-h-10" onClick={() => setAct({ mode: "in", row: r })}>
                          Stok masuk
                        </Button>
                        <Button variant="ghost" className="min-h-10" onClick={() => setAct({ mode: "adjust", row: r })}>
                          Sesuaikan
                        </Button>
                        <Link href={`/dashboard/stok/${r.id}`} className="inline-flex min-h-10 items-center rounded-[var(--radius-ui)] px-3 text-sm hover:bg-line/60">
                          Riwayat
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </DataState>

      <StockDialog act={act} onClose={() => setAct(null)} onDone={load} />
    </Shell>
  );
}

function StockDialog({ act, onClose, onDone }: { act: { mode: "in" | "adjust"; row: Row } | null; onClose: () => void; onDone: () => void }) {
  const [qty, setQty] = useState(0);
  const [arah, setArah] = useState<"kurang" | "tambah">("kurang");
  const [harga, setHarga] = useState(0);
  const [ubahHarga, setUbahHarga] = useState(false);
  const [alasan, setAlasan] = useState(ALASAN[0]);
  const [catatan, setCatatan] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (act) {
      setQty(0);
      setArah("kurang");
      setHarga(Number(act.row.variant_costs?.harga_beli ?? 0));
      setUbahHarga(false);
      setAlasan(ALASAN[0]);
      setCatatan("");
      setErr(null);
    }
  }, [act]);

  if (!act) return <Dialog open={false} onClose={onClose} title="">{null}</Dialog>;
  const r = act.row;
  const delta = act.mode === "in" ? qty : arah === "kurang" ? -qty : qty;
  const after = r.stok + delta;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (qty <= 0) return setErr("Isi jumlah lebih dari 0.");
    if (act!.mode === "adjust" && alasan === "Lainnya" && !catatan.trim()) return setErr("Tulis alasan penyesuaian.");
    if (after < 0) return setErr(`Stok tidak boleh minus. Stok sekarang ${r.stok}.`);
    setBusy(true);
    const sb = supabaseBrowser();
    const { error } =
      act!.mode === "in"
        ? await sb.rpc("stock_in", { p_variant: r.id, p_qty: qty, p_harga_beli: ubahHarga ? harga : null, p_catatan: catatan })
        : await sb.rpc("adjust_stock", { p_variant: r.id, p_delta: delta, p_alasan: [alasan, catatan.trim()].filter(Boolean).join(": ") });
    setBusy(false);
    if (error) return setErr(errMsg(error));
    toast.ok(`Stok ${r.products.nama} sekarang ${after}.`);
    onClose();
    onDone();
  }

  return (
    <Dialog open={!!act} onClose={onClose} title={act.mode === "in" ? "Stok masuk" : "Penyesuaian stok"} size="sm">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <div className="text-sm">
          <p className="font-medium">{r.products.nama}</p>
          <p className="text-muted">
            {variantLabel(r) || r.sku} · stok sekarang <span className="num font-medium text-ink">{r.stok}</span>
          </p>
        </div>
        {act.mode === "adjust" ? (
          <Segmented
            label="Arah penyesuaian"
            value={arah}
            onChange={setArah}
            options={[
              { value: "kurang", label: "Kurangi" },
              { value: "tambah", label: "Tambah" },
            ]}
          />
        ) : null}
        <Field label="Jumlah" htmlFor="qty">
          <Input id="qty" type="number" min={1} inputMode="numeric" autoFocus className="num" value={qty || ""} onChange={(e) => setQty(Math.max(0, Math.floor(Number(e.target.value))))} />
        </Field>
        {act.mode === "in" ? (
          <>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" className="size-5 accent-ink" checked={ubahHarga} onChange={(e) => setUbahHarga(e.target.checked)} />
              Perbarui harga beli
            </label>
            {ubahHarga ? (
              <Field label="Harga beli per unit" htmlFor="hb">
                <MoneyInput id="hb" value={harga} onChange={setHarga} />
              </Field>
            ) : null}
            <Field label="Catatan" htmlFor="cat" hint="Opsional, contoh: nama supplier atau no. faktur">
              <Input id="cat" value={catatan} onChange={(e) => setCatatan(e.target.value)} />
            </Field>
          </>
        ) : (
          <>
            <Field label="Alasan" htmlFor="alasan">
              <Select id="alasan" value={alasan} onChange={(e) => setAlasan(e.target.value)}>
                {ALASAN.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </Select>
            </Field>
            <Field label={alasan === "Lainnya" ? "Keterangan (wajib)" : "Keterangan"} htmlFor="ket">
              <Textarea id="ket" value={catatan} onChange={(e) => setCatatan(e.target.value)} />
            </Field>
          </>
        )}
        <p className="text-sm">
          Stok setelah ini: <strong className={cx("num", after < 0 && "text-bad")}>{after}</strong>
        </p>
        {err ? (
          <p role="alert" className="text-sm text-bad">
            {err}
          </p>
        ) : null}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" variant="primary" loading={busy}>
            Simpan
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
