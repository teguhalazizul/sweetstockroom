"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, Search, X } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { rp, variantLabel } from "@/lib/format";
import { Button, DataState, Dialog, ErrorState, LoadingRows, Segmented, Switch, cx, toast } from "@/components/ui";
import { PageHead, Shell } from "@/components/dash/page-head";
import { StPagination, StPill, StSortTh, stBtnPrimary, stDataTd, stDataTh, stField, stRowBtn, type SortState } from "@/components/dash/st";

type Table = "categories" | "brands";
type Item = { id: string; nama: string; aktif: boolean };
const NOUN: Record<Table, string> = { categories: "Kategori", brands: "Brand" };
const FK: Record<Table, "category_id" | "brand_id"> = { categories: "category_id", brands: "brand_id" };

const angka = (n: number) => new Intl.NumberFormat("id-ID").format(Math.round(n));
const rowBtnDanger =
  "inline-flex min-h-11 items-center justify-center rounded-[var(--radius-st)] border border-[#f3b8b1] bg-panel px-4 text-sm font-medium text-[#b3261e] hover:bg-[#ffedea] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose lg:min-h-9";

type SortKey = "nama" | "jumlah" | "aktif";

function MasterTable({ table }: { table: Table }) {
  const noun = NOUN[table];
  const [items, setItems] = useState<Item[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<SortState<SortKey>>({ key: "nama", dir: 1 });
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [form, setForm] = useState<Item | "new" | null>(null);
  const [hapus, setHapus] = useState<Item | null>(null);
  const [detail, setDetail] = useState<Item | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    const sb = supabaseBrowser();
    const res = await sb.from(table).select("id,nama,aktif").order("nama");
    if (res.error) {
      setLoading(false);
      return setError(errMsg(res.error));
    }
    const c: Record<string, number> = {};
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from("products").select(FK[table]).not(FK[table], "is", null).range(from, from + 999);
      if (error) {
        setLoading(false);
        return setError(errMsg(error));
      }
      for (const p of (data ?? []) as Record<string, string>[]) c[p[FK[table]]] = (c[p[FK[table]]] ?? 0) + 1;
      if (!data || data.length < 1000) break;
    }
    setItems(res.data as Item[]);
    setCounts(c);
    setPicked(new Set());
    setLoading(false);
  }
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table]);

  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase();
    const list = items.filter((it) => !n || it.nama.toLowerCase().includes(n));
    const val = (it: Item): string | number =>
      sort.key === "nama" ? it.nama.toLowerCase() : sort.key === "jumlah" ? counts[it.id] ?? 0 : it.aktif ? 1 : 0;
    return [...list].sort((a, b) => {
      const x = val(a);
      const y = val(b);
      return (x < y ? -1 : x > y ? 1 : 0) * sort.dir;
    });
  }, [items, counts, q, sort]);

  useEffect(() => setPage(1), [q, size, table]);
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const current = Math.min(page, pages);
  const shown = filtered.slice((current - 1) * size, current * size);
  const allShown = shown.length > 0 && shown.every((it) => picked.has(it.id));

  async function setAktif(ids: string[], aktif: boolean) {
    const { error } = await supabaseBrowser().from(table).update({ aktif }).in("id", ids);
    if (error) return toast.bad(errMsg(error));
    setItems((xs) => xs.map((x) => (ids.includes(x.id) ? { ...x, aktif } : x)));
    if (ids.length > 1) {
      toast.ok(`${ids.length} ${noun.toLowerCase()} ${aktif ? "diaktifkan" : "dinonaktifkan"}.`);
      setPicked(new Set());
    }
  }

  function togglePick(id: string) {
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  return (
    <>
      <section aria-label="Aksi" className="mb-4 rounded-[var(--radius-st-md)] border border-line bg-panel p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <button type="button" onClick={() => setForm("new")} className={cx(stBtnPrimary, "self-start")}>
            <Plus className="size-4" aria-hidden="true" />
            Tambah {noun}
          </button>
          <label className="relative block w-full sm:w-80">
            <span className="sr-only">Cari {noun.toLowerCase()}</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={`Cari ${noun}`}
              className={cx(stField, "pl-9 pr-3 placeholder:text-muted")}
            />
          </label>
        </div>
      </section>

      {picked.size ? (
        <div role="region" aria-label="Aksi terpilih" className="mb-3 flex flex-wrap items-center gap-2 rounded-[var(--radius-st-md)] bg-ink px-4 py-2 text-sm text-white">
          <span className="mr-auto font-medium">{picked.size} dipilih</span>
          <button type="button" onClick={() => setAktif([...picked], true)} className="min-h-11 rounded-[8px] px-3 font-medium hover:bg-white/10 lg:min-h-9">
            Aktifkan
          </button>
          <button type="button" onClick={() => setAktif([...picked], false)} className="min-h-11 rounded-[8px] px-3 font-medium hover:bg-white/10 lg:min-h-9">
            Nonaktifkan
          </button>
          <button type="button" onClick={() => setPicked(new Set())} aria-label="Batalkan pilihan" className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-[8px] hover:bg-white/10 lg:min-h-9 lg:min-w-9">
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <DataState
        loading={loading}
        error={error}
        empty={!filtered.length}
        onRetry={load}
        emptyTitle={items.length ? `Tidak ada ${noun.toLowerCase()} yang cocok` : `Belum ada ${noun.toLowerCase()}`}
        emptyText={items.length ? "Ubah kata kunci pencarian." : `Klik Tambah ${noun} untuk membuat yang pertama.`}
      >
        <section aria-label={`Daftar ${noun.toLowerCase()}`} className="min-w-0 rounded-[var(--radius-st-md)] border border-line bg-panel">
          <div className="min-w-0 overflow-x-auto">
            <table className="w-full min-w-[640px] border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <th className={cx(stDataTh, "w-12 pl-4")}>
                    <input
                      type="checkbox"
                      aria-label="Pilih semua di halaman ini"
                      checked={allShown}
                      onChange={() =>
                        setPicked((s) => {
                          const n = new Set(s);
                          shown.forEach((it) => (allShown ? n.delete(it.id) : n.add(it.id)));
                          return n;
                        })
                      }
                      className="size-4 accent-[#e11d74]"
                    />
                  </th>
                  <StSortTh k="nama" label={noun} sort={sort} onSort={setSort} />
                  <StSortTh k="jumlah" label="Jumlah Barang" sort={sort} onSort={setSort} right className="w-36" />
                  <StSortTh k="aktif" label="Aktif" sort={sort} onSort={setSort} className="w-40 pl-6" />
                  <th className={cx(stDataTh, "w-px pr-4 text-right")}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((it) => (
                  <tr key={it.id} className={picked.has(it.id) ? "bg-[#fff5f8]" : undefined}>
                    <td className={cx(stDataTd, "pl-4")}>
                      <input type="checkbox" aria-label={`Pilih ${it.nama}`} checked={picked.has(it.id)} onChange={() => togglePick(it.id)} className="size-4 accent-[#e11d74]" />
                    </td>
                    <td className={cx(stDataTd, "min-w-[150px] font-medium", it.aktif ? "text-heading" : "text-muted")}>{it.nama}</td>
                    <td className={cx(stDataTd, "num text-right text-heading")}>{angka(counts[it.id] ?? 0)}</td>
                    <td className={cx(stDataTd, "pl-6")}>
                      <span className="inline-flex items-center gap-3">
                        <Switch checked={it.aktif} onChange={(v) => setAktif([it.id], v)} label={`Aktif: ${it.nama}`} />
                        <span className={cx("w-16 text-xs font-medium leading-6", it.aktif ? "text-[#005320]" : "text-muted")} aria-hidden="true">
                          {it.aktif ? "Aktif" : "Nonaktif"}
                        </span>
                      </span>
                    </td>
                    <td className={cx(stDataTd, "pr-4")}>
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => setForm(it)} className={stRowBtn} aria-label={`Edit ${it.nama}`}>
                          Edit
                        </button>
                        <button type="button" onClick={() => setDetail(it)} className={stRowBtn} aria-label={`Detail ${it.nama}`}>
                          Detail
                        </button>
                        <button type="button" onClick={() => setHapus(it)} className={rowBtnDanger} aria-label={`Hapus ${it.nama}`}>
                          Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <StPagination page={current} pages={pages} total={filtered.length} size={size} noun={noun.toLowerCase()} onPage={setPage} onSize={setSize} />
        </section>
      </DataState>

      <FormDialog table={table} value={form} onClose={() => setForm(null)} onDone={load} />
      <HapusDialog table={table} item={hapus} jumlah={hapus ? counts[hapus.id] ?? 0 : 0} onClose={() => setHapus(null)} onDone={load} />
      <DetailDialog table={table} item={detail} onClose={() => setDetail(null)} />
    </>
  );
}

function FormDialog({ table, value, onClose, onDone }: { table: Table; value: Item | "new" | null; onClose: () => void; onDone: () => void }) {
  const noun = NOUN[table];
  const [nama, setNama] = useState("");
  const [aktif, setAktif] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (value) {
      setNama(value === "new" ? "" : value.nama);
      setAktif(value === "new" ? true : value.aktif);
      setErr(null);
    }
  }, [value]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!nama.trim()) return setErr(`Isi nama ${noun.toLowerCase()}.`);
    setBusy(true);
    const sb = supabaseBrowser();
    const { error } =
      value === "new" ? await sb.from(table).insert({ nama: nama.trim(), aktif }) : await sb.from(table).update({ nama: nama.trim(), aktif }).eq("id", (value as Item).id);
    setBusy(false);
    if (error) return setErr(error.code === "23505" ? `${noun} "${nama.trim()}" sudah ada.` : errMsg(error));
    toast.ok(value === "new" ? `${noun} ditambahkan.` : `${noun} disimpan.`);
    onClose();
    onDone();
  }

  return (
    <Dialog
      open={!!value}
      onClose={onClose}
      title={value === "new" ? `Tambah ${noun}` : `Edit ${noun}`}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" form="form-master" variant="primary" loading={busy}>
            Simpan
          </Button>
        </>
      }
    >
      <form id="form-master" onSubmit={submit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="master-nama" className="text-sm font-medium text-heading">
            Nama {noun}
          </label>
          <input id="master-nama" autoFocus value={nama} onChange={(e) => setNama(e.target.value)} className={cx(stField, "px-3")} />
        </div>
        <div className="flex min-h-11 items-center justify-between gap-4 rounded-[var(--radius-st)] border border-line px-3">
          <label htmlFor="master-aktif" className="text-sm font-medium text-heading">
            Aktif
            <span className="block text-xs font-normal text-muted">Yang nonaktif tidak muncul di pilihan form produk.</span>
          </label>
          <Switch id="master-aktif" checked={aktif} onChange={setAktif} />
        </div>
        {err ? (
          <p role="alert" className="text-sm text-bad">
            {err}
          </p>
        ) : null}
      </form>
    </Dialog>
  );
}

function HapusDialog({ table, item, jumlah, onClose, onDone }: { table: Table; item: Item | null; jumlah: number; onClose: () => void; onDone: () => void }) {
  const noun = NOUN[table];
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => setErr(null), [item]);

  async function hapus() {
    if (!item) return;
    setBusy(true);
    const sb = supabaseBrowser();
    if (jumlah) {
      const u = await sb.from("products").update({ [FK[table]]: null }).eq(FK[table], item.id);
      if (u.error) {
        setBusy(false);
        return setErr(errMsg(u.error));
      }
    }
    const { error } = await sb.from(table).delete().eq("id", item.id);
    setBusy(false);
    if (error) return setErr(errMsg(error));
    toast.ok(`${noun} ${item.nama} dihapus.`);
    onClose();
    onDone();
  }

  return (
    <Dialog
      open={!!item}
      onClose={onClose}
      title={`Hapus ${noun}`}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button variant="danger" onClick={hapus} loading={busy}>
            Hapus
          </Button>
        </>
      }
    >
      {item ? (
        <div className="flex flex-col gap-3 text-sm text-heading">
          <p>
            Hapus {noun.toLowerCase()} <strong>{item.nama}</strong>? Tindakan ini tidak bisa dibatalkan.
          </p>
          {jumlah ? (
            <p className="rounded-[var(--radius-st)] bg-[#fff1d6] px-3 py-2 text-[#653e00]">
              {angka(jumlah)} barang memakai {noun.toLowerCase()} ini. Barangnya tetap ada, hanya {noun.toLowerCase()}-nya dikosongkan.
            </p>
          ) : null}
          <p className="text-muted">Bila hanya tidak dipakai lagi, matikan saja toggle Aktif.</p>
          {err ? (
            <p role="alert" className="text-bad">
              {err}
            </p>
          ) : null}
        </div>
      ) : null}
    </Dialog>
  );
}

type DetailRow = {
  id: string;
  nama: string;
  diskon_tipe: "persen" | "rupiah" | null;
  diskon_nilai: number | null;
  product_variants: ({ id: string; sku: string; harga_jual: number; stok: number; aktif: boolean; variant_costs: { harga_beli: number } | null } & Parameters<
    typeof variantLabel
  >[0])[];
};

function DetailDialog({ table, item, onClose }: { table: Table; item: Item | null; onClose: () => void }) {
  const noun = NOUN[table];
  const [rows, setRows] = useState<DetailRow[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function load(it: Item) {
    setRows(null);
    setErr(null);
    const { data, error } = await supabaseBrowser()
      .from("products")
      .select("id,nama,diskon_tipe,diskon_nilai,product_variants(id,sku,warna,ukuran,sph,cyl,harga_jual,stok,aktif,variant_costs(harga_beli))")
      .eq(FK[table], it.id)
      .order("nama");
    if (error) return setErr(errMsg(error));
    setRows((data ?? []) as unknown as DetailRow[]);
  }
  useEffect(() => {
    if (item) void load(item);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item]);

  const lines = (rows ?? []).flatMap((p) =>
    p.product_variants
      .filter((v) => v.aktif)
      .map((v) => ({ p, v })),
  );

  return (
    <Dialog open={!!item} onClose={onClose} title={`Detail ${noun}`} side>
      {item ? (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted">
            {noun}: <span className="font-medium text-heading">{item.nama}</span>
            {rows ? <span> · {angka(rows.length)} barang</span> : null}
          </p>
          {err ? (
            <ErrorState message={err} onRetry={() => load(item)} />
          ) : !rows ? (
            <LoadingRows rows={4} label="Memuat barang" />
          ) : !lines.length ? (
            <p className="rounded-[var(--radius-st-md)] border border-dashed border-line-strong px-4 py-8 text-center text-sm text-muted">
              Belum ada barang di {noun.toLowerCase()} ini.
            </p>
          ) : (
            <div className="min-w-0 overflow-x-auto rounded-[var(--radius-st-md)] border border-line">
              <table className="w-full min-w-[560px] border-separate border-spacing-0 text-sm">
                <thead>
                  <tr>
                    <th className={cx(stDataTh, "pl-4")}>Kode</th>
                    <th className={stDataTh}>Nama</th>
                    <th className={cx(stDataTh, "text-right")}>Harga Jual</th>
                    <th className={cx(stDataTh, "text-right")}>Harga Dasar</th>
                    <th className={cx(stDataTh, "text-right")}>Stok</th>
                    <th className={cx(stDataTh, "pr-4 text-right")}>Diskon</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map(({ p, v }) => {
                    const hb = Number(v.variant_costs?.harga_beli ?? 0);
                    const d = Number(p.diskon_nilai ?? 0);
                    return (
                      <tr key={v.id}>
                        <td className={cx(stDataTd, "num break-all pl-4 text-heading")}>{v.sku}</td>
                        <td className={cx(stDataTd, "min-w-[140px]")}>
                          <span className="font-medium text-heading">{p.nama}</span>
                          {variantLabel(v) ? <span className="block text-xs text-muted">{variantLabel(v)}</span> : null}
                        </td>
                        <td className={cx(stDataTd, "num whitespace-nowrap text-right text-heading")}>{rp(v.harga_jual)}</td>
                        <td className={cx(stDataTd, "num whitespace-nowrap text-right")}>{hb <= 1 ? <StPill tone="warn">Belum diisi</StPill> : rp(hb)}</td>
                        <td className={cx(stDataTd, "num text-right text-heading")}>{angka(v.stok)}</td>
                        <td className={cx(stDataTd, "num whitespace-nowrap pr-4 text-right")}>
                          {d > 0 ? (p.diskon_tipe === "persen" ? `${d}%` : rp(d)) : <span className="text-muted">-</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}
    </Dialog>
  );
}

export function MasterLists() {
  const [table, setTable] = useState<Table>("categories");
  return (
    <Shell>
      <PageHead title="Kategori" crumbs={["Database"]}>
        <Segmented
          label="Jenis data"
          value={table}
          onChange={setTable}
          options={[
            { value: "categories", label: "Kategori" },
            { value: "brands", label: "Brand" },
          ]}
        />
      </PageHead>
      <MasterTable key={table} table={table} />
    </Shell>
  );
}
