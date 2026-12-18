"use client";

import { fileStamp } from "@/lib/format";

import { useEffect, useMemo, useState } from "react";
import { Download, Plus, Search } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { Button, DataState, Dialog, Switch, cx, toast } from "@/components/ui";
import { PageHead, Shell } from "@/components/dash/page-head";
import { StPagination, StSortTh, stBtnOutline, stBtnPrimary, stDataTd, stDataTh, stField, stRowBtn, type SortState } from "@/components/dash/st";
import { useCan } from "@/components/access";

type Supplier = {
  id: string;
  nama: string;
  kontak: string | null;
  telepon: string | null;
  email: string | null;
  alamat: string | null;
  catatan: string | null;
  aktif: boolean;
};
type FormValue = Omit<Supplier, "id"> & { id?: string };
type SortKey = "nama" | "telepon" | "aktif";

const EMPTY: FormValue = { nama: "", kontak: "", telepon: "", email: "", alamat: "", catatan: "", aktif: true };
const rowBtnDanger =
  "inline-flex min-h-11 items-center justify-center rounded-[var(--radius-st)] border border-[#f3b8b1] bg-panel px-4 text-sm font-medium text-[#b3261e] hover:bg-[#ffedea] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose lg:min-h-9";
const dash = <span className="text-muted">-</span>;

export function SupplierList() {
  const [items, setItems] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<SortState<SortKey>>({ key: "nama", dir: 1 });
  const [page, setPage] = useState(1);
  const [size, setSize] = useState(10);
  const [form, setForm] = useState<FormValue | null>(null);
  const [hapus, setHapus] = useState<Supplier | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    const { data, error } = await supabaseBrowser().from("suppliers").select("id,nama,kontak,telepon,email,alamat,catatan,aktif").order("nama");
    setLoading(false);
    if (error) return setError(errMsg(error));
    setItems((data ?? []) as Supplier[]);
  }
  useEffect(() => {
    void load();
  }, []);

  const filtered = useMemo(() => {
    const n = q.trim().toLowerCase();
    const list = items.filter(
      (s) => !n || [s.nama, s.kontak, s.telepon, s.email, s.alamat].some((v) => (v ?? "").toLowerCase().includes(n)),
    );
    const val = (s: Supplier): string | number =>
      sort.key === "nama" ? s.nama.toLowerCase() : sort.key === "telepon" ? s.telepon ?? "" : s.aktif ? 1 : 0;
    return [...list].sort((a, b) => {
      const x = val(a);
      const y = val(b);
      return (x < y ? -1 : x > y ? 1 : 0) * sort.dir;
    });
  }, [items, q, sort]);

  useEffect(() => setPage(1), [q, size]);
  const pages = Math.max(1, Math.ceil(filtered.length / size));
  const current = Math.min(page, pages);
  const shown = filtered.slice((current - 1) * size, current * size);

  async function setAktif(s: Supplier, aktif: boolean) {
    const { error } = await supabaseBrowser().from("suppliers").update({ aktif }).eq("id", s.id);
    if (error) return toast.bad(errMsg(error));
    setItems((xs) => xs.map((x) => (x.id === s.id ? { ...x, aktif } : x)));
  }

  const canExport = useCan("data.ekspor");
  async function exportData() {
    if (!canExport) return;
    const XLSX = await import("xlsx");
    const head = ["Nama", "Kontak (PIC)", "Telepon", "Email", "Alamat", "Catatan", "Aktif"];
    const body = filtered.map((s) => [s.nama, s.kontak ?? "", s.telepon ?? "", s.email ?? "", s.alamat ?? "", s.catatan ?? "", s.aktif ? "Ya" : "Tidak"]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([head, ...body]), "SUPPLIER");
    XLSX.writeFile(wb, `supplier-${fileStamp()}.xlsx`);
  }

  return (
    <Shell>
      <PageHead title="Supplier" crumbs={["Database", "Pelanggan & Supplier"]} desc={`${items.length} supplier`} />

      <section aria-label="Aksi" className="mb-4 rounded-[var(--radius-st-md)] border border-line bg-panel p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setForm({ ...EMPTY })} className={stBtnPrimary}>
              <Plus className="size-4" aria-hidden="true" />
              Tambah Supplier
            </button>
            <button type="button" hidden={!canExport} onClick={exportData} disabled={!filtered.length} className={stBtnOutline}>
              <Download className="size-4" aria-hidden="true" />
              Export Excel
            </button>
          </div>
          <label className="relative block w-full sm:w-80">
            <span className="sr-only">Cari supplier</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden="true" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari nama, kontak, telepon, email"
              className={cx(stField, "pl-9 pr-3 placeholder:text-muted")}
            />
          </label>
        </div>
      </section>

      <DataState
        loading={loading}
        error={error}
        empty={!filtered.length}
        onRetry={load}
        emptyTitle={items.length ? "Tidak ada supplier yang cocok" : "Belum ada supplier"}
        emptyText={items.length ? "Ubah kata kunci pencarian." : "Klik Tambah Supplier untuk mencatat lab lensa atau distributor frame."}
      >
        <section aria-label="Daftar supplier" className="min-w-0 rounded-[var(--radius-st-md)] border border-line bg-panel">
          <div className="min-w-0 overflow-x-auto">
            <table className="w-full min-w-[820px] border-separate border-spacing-0 text-sm">
              <thead>
                <tr>
                  <StSortTh k="nama" label="Nama Supplier" sort={sort} onSort={setSort} className="pl-4" />
                  <StSortTh k="telepon" label="Telepon" sort={sort} onSort={setSort} />
                  <th className={stDataTh}>Email</th>
                  <th className={stDataTh}>Alamat</th>
                  <StSortTh k="aktif" label="Aktif" sort={sort} onSort={setSort} className="w-36" />
                  <th className={cx(stDataTh, "w-px pr-4 text-right")}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((s) => (
                  <tr key={s.id}>
                    <td className={cx(stDataTd, "min-w-[180px] pl-4")}>
                      <span className={cx("font-medium", s.aktif ? "text-heading" : "text-muted")}>{s.nama}</span>
                      {s.kontak ? <span className="block text-xs text-muted">PIC: {s.kontak}</span> : null}
                    </td>
                    <td className={cx(stDataTd, "num whitespace-nowrap text-heading")}>{s.telepon || dash}</td>
                    <td className={cx(stDataTd, "break-all text-heading")}>{s.email || dash}</td>
                    <td className={cx(stDataTd, "min-w-[200px] max-w-[320px] text-heading")}>{s.alamat || dash}</td>
                    <td className={stDataTd}>
                      <span className="inline-flex items-center gap-3">
                        <Switch checked={s.aktif} onChange={(v) => setAktif(s, v)} label={`Aktif: ${s.nama}`} />
                        <span className={cx("w-16 text-xs font-medium leading-6", s.aktif ? "text-[#005320]" : "text-muted")} aria-hidden="true">
                          {s.aktif ? "Aktif" : "Nonaktif"}
                        </span>
                      </span>
                    </td>
                    <td className={cx(stDataTd, "pr-4")}>
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setForm({ ...s, kontak: s.kontak ?? "", telepon: s.telepon ?? "", email: s.email ?? "", alamat: s.alamat ?? "", catatan: s.catatan ?? "" })}
                          className={stRowBtn}
                          aria-label={`Edit ${s.nama}`}
                        >
                          Edit
                        </button>
                        <button type="button" onClick={() => setHapus(s)} className={rowBtnDanger} aria-label={`Hapus ${s.nama}`}>
                          Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <StPagination page={current} pages={pages} total={filtered.length} size={size} noun="supplier" onPage={setPage} onSize={setSize} />
        </section>
      </DataState>

      <FormDialog value={form} onClose={() => setForm(null)} onDone={load} />
      <HapusDialog item={hapus} onClose={() => setHapus(null)} onDone={load} />
    </Shell>
  );
}

function FormDialog({ value, onClose, onDone }: { value: FormValue | null; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState<FormValue>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (value) {
      setF(value);
      setErr(null);
    }
  }, [value]);

  const set = (k: keyof FormValue) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const nama = f.nama.trim();
    const email = (f.email ?? "").trim();
    if (!nama) return setErr("Isi nama supplier.");
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setErr("Format email belum benar.");
    const row = {
      nama,
      kontak: (f.kontak ?? "").trim() || null,
      telepon: (f.telepon ?? "").trim() || null,
      email: email || null,
      alamat: (f.alamat ?? "").trim() || null,
      catatan: (f.catatan ?? "").trim() || null,
      aktif: f.aktif,
    };
    setBusy(true);
    const sb = supabaseBrowser();
    const { error } = f.id ? await sb.from("suppliers").update(row).eq("id", f.id) : await sb.from("suppliers").insert(row);
    setBusy(false);
    if (error) return setErr(error.code === "23505" ? `Supplier "${nama}" sudah ada.` : errMsg(error));
    toast.ok(f.id ? "Supplier disimpan." : "Supplier ditambahkan.");
    onClose();
    onDone();
  }

  const label = "text-sm font-medium text-heading";
  return (
    <Dialog
      open={!!value}
      onClose={onClose}
      title={value?.id ? "Edit Supplier" : "Tambah Supplier"}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Batal
          </Button>
          <Button type="submit" form="form-supplier" variant="primary" loading={busy}>
            Simpan
          </Button>
        </>
      }
    >
      <form id="form-supplier" noValidate onSubmit={submit} className="flex flex-col gap-4">
        {/* Di atas agar terlihat tanpa scroll */}
        {err ? (
          <p role="alert" className="rounded-[var(--radius-st)] bg-[#ffedea] px-3 py-2 text-sm text-[#93000b]">
            {err}
          </p>
        ) : null}
        <div className="flex flex-col gap-1.5">
          <label htmlFor="sup-nama" className={label}>
            Nama Supplier <span className="text-bad">*</span>
          </label>
          <input id="sup-nama" autoFocus value={f.nama} onChange={set("nama")} placeholder="Contoh: Lab Lensa Malang" className={cx(stField, "px-3")} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="sup-kontak" className={label}>
            Kontak (PIC)
          </label>
          <input id="sup-kontak" value={f.kontak ?? ""} onChange={set("kontak")} placeholder="Nama sales atau penanggung jawab" className={cx(stField, "px-3")} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="sup-telp" className={label}>
              Telepon / WhatsApp
            </label>
            <input id="sup-telp" inputMode="tel" value={f.telepon ?? ""} onChange={set("telepon")} className={cx(stField, "px-3")} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="sup-email" className={label}>
              Email
            </label>
            <input id="sup-email" type="email" inputMode="email" value={f.email ?? ""} onChange={set("email")} className={cx(stField, "px-3")} />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="sup-alamat" className={label}>
            Alamat
          </label>
          <textarea id="sup-alamat" rows={2} value={f.alamat ?? ""} onChange={set("alamat")} className={cx(stField, "px-3 py-2")} />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="sup-catatan" className={label}>
            Catatan
          </label>
          <textarea
            id="sup-catatan"
            rows={2}
            value={f.catatan ?? ""}
            onChange={set("catatan")}
            placeholder="Contoh: tempo 30 hari, rekening BCA"
            className={cx(stField, "px-3 py-2 placeholder:text-muted")}
          />
        </div>
        <div className="flex min-h-11 items-center justify-between gap-4 rounded-[var(--radius-st)] border border-line px-3">
          <label htmlFor="sup-aktif" className={label}>
            Aktif
            <span className="block text-xs font-normal text-muted">Yang nonaktif tidak muncul di pilihan form pembelian.</span>
          </label>
          <Switch id="sup-aktif" checked={f.aktif} onChange={(v) => setF({ ...f, aktif: v })} />
        </div>
      </form>
    </Dialog>
  );
}

function HapusDialog({ item, onClose, onDone }: { item: Supplier | null; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => setErr(null), [item]);

  async function hapus() {
    if (!item) return;
    setBusy(true);
    const { error } = await supabaseBrowser().from("suppliers").delete().eq("id", item.id);
    setBusy(false);
    if (error) return setErr(errMsg(error));
    toast.ok(`Supplier ${item.nama} dihapus.`);
    onClose();
    onDone();
  }

  return (
    <Dialog
      open={!!item}
      onClose={onClose}
      title="Hapus Supplier"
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
            Hapus supplier <strong>{item.nama}</strong>? Tindakan ini tidak bisa dibatalkan.
          </p>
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
