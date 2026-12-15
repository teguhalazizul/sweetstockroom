"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Trash2, Upload } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { uploadPhoto } from "@/lib/image";
import type { Brand, Category, Product, Variant } from "@/lib/types";
import {
  Button,
  Card,
  ErrorState,
  Field,
  IconButton,
  Input,
  LoadingRows,
  MoneyInput,
  Segmented,
  Select,
  Textarea,
  Toggle,
  cx,
  toast,
} from "@/components/ui";
import { PageHead, Shell } from "@/components/dash/page-head";
import { useCan } from "@/components/access";
import { pushWithProgress } from "@/components/nav-progress";

type Row = {
  key: string;
  id?: string;
  warna: string;
  ukuran: string;
  sku: string;
  barcode: string;
  kode_lama: string;
  sph: string;
  cyl: string;
  is_rx: boolean;
  harga_jual: number;
  harga_beli: number;
  stok_awal: number;
  stok: number;
  stok_min: number;
  aktif: boolean;
};

type Form = {
  nama: string;
  category_id: string;
  brand_id: string;
  material: string;
  bentuk: string;
  foto_url: string | null;
  tipe: "barang" | "jasa";
  lacak_stok: boolean;
  favorit: boolean;
  aktif: boolean;
  diskon_tipe: "" | "persen" | "rupiah";
  diskon_nilai: number;
  poin: number;
  letak_rak: string;
  keterangan: string;
  lensa_indeks: string;
  lensa_jenis: string;
};

const emptyForm: Form = {
  nama: "",
  category_id: "",
  brand_id: "",
  material: "",
  bentuk: "",
  foto_url: null,
  tipe: "barang",
  lacak_stok: true,
  favorit: false,
  aktif: true,
  diskon_tipe: "",
  diskon_nilai: 0,
  poin: 0,
  letak_rak: "",
  keterangan: "",
  lensa_indeks: "",
  lensa_jenis: "",
};

const newRow = (): Row => ({
  key: crypto.randomUUID(),
  warna: "",
  ukuran: "",
  sku: "",
  barcode: "",
  kode_lama: "",
  sph: "",
  cyl: "",
  is_rx: false,
  harga_jual: 0,
  harga_beli: 0,
  stok_awal: 0,
  stok: 0,
  stok_min: 0,
  aktif: true,
});

const powerOrNull = (s: string) => {
  const t = s.trim().replace(",", ".");
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : NaN;
};

/** Saran SKU dari nama + warna: "SS-RAYBAN-HTM-4821" */
function suggestSku(nama: string, warna: string) {
  const part = (s: string, n: number) => s.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, n);
  return ["SS", part(nama, 6), part(warna, 3), String(Math.floor(1000 + Math.random() * 9000))].filter(Boolean).join("-");
}

const cellInput = "min-h-10 text-sm";

export function ProductForm({ id }: { id: string | null }) {
  const router = useRouter();
  const canKelola = useCan("produk.kelola");
  const [form, setForm] = useState<Form>(emptyForm);
  const [rows, setRows] = useState<Row[]>([newRow()]);
  const [cats, setCats] = useState<Category[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [newBrand, setNewBrand] = useState("");
  // id produk baru yang sudah tersimpan, supaya simpan ulang setelah error tidak membuat duplikat
  const createdId = useRef<string | null>(null);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const setRow = (key: string, patch: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  async function load() {
    setLoading(true);
    setLoadError(null);
    const sb = supabaseBrowser();
    const [c, b] = await Promise.all([sb.from("categories").select("*").order("nama"), sb.from("brands").select("*").order("nama")]);
    if (c.error || b.error) {
      setLoading(false);
      return setLoadError(errMsg(c.error ?? b.error));
    }
    setCats(c.data as Category[]);
    setBrands(b.data as Brand[]);
    if (id) {
      const { data, error } = await sb
        .from("products")
        .select("*,product_variants(*,variant_costs(harga_beli))")
        .eq("id", id)
        .maybeSingle();
      if (error || !data) {
        setLoading(false);
        return setLoadError(error ? errMsg(error) : "Produk tidak ditemukan.");
      }
      const p = data as Product;
      setForm({
        nama: p.nama,
        category_id: p.category_id ?? "",
        brand_id: p.brand_id ?? "",
        material: p.material ?? "",
        bentuk: p.bentuk ?? "",
        foto_url: p.foto_url,
        tipe: p.tipe,
        lacak_stok: p.lacak_stok,
        favorit: p.favorit,
        aktif: p.aktif,
        diskon_tipe: p.diskon_tipe ?? "",
        diskon_nilai: Number(p.diskon_nilai),
        poin: Number((p as Product & { poin?: number }).poin ?? 0),
        letak_rak: p.letak_rak ?? "",
        keterangan: p.keterangan ?? "",
        lensa_indeks: p.lensa_indeks ?? "",
        lensa_jenis: p.lensa_jenis ?? "",
      });
      const vs = [...(p.product_variants ?? [])].sort((a, b) => a.sku.localeCompare(b.sku));
      setRows(
        vs.map((v: Variant) => ({
          key: v.id,
          id: v.id,
          warna: v.warna ?? "",
          ukuran: v.ukuran ?? "",
          sku: v.sku,
          barcode: v.barcode ?? "",
          kode_lama: v.kode_lama ?? "",
          sph: v.sph === null ? "" : String(v.sph),
          cyl: v.cyl === null ? "" : String(v.cyl),
          is_rx: v.is_rx,
          harga_jual: Number(v.harga_jual),
          harga_beli: Number(v.variant_costs?.harga_beli ?? 0),
          stok_awal: 0,
          stok: v.stok,
          stok_min: v.stok_min,
          aktif: v.aktif,
        })),
      );
    }
    setLoading(false);
  }
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const isLens = useMemo(() => /lensa/i.test(cats.find((c) => c.id === form.category_id)?.nama ?? ""), [cats, form.category_id]);
  const tracked = form.tipe === "barang" && form.lacak_stok;

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    try {
      const url = await uploadPhoto(file, id ?? "baru");
      set("foto_url", url);
      toast.ok("Foto diunggah. Simpan produk untuk menerapkan.");
    } catch (e) {
      toast.bad(errMsg(e));
    } finally {
      setUploading(false);
    }
  }

  async function addBrand() {
    const nama = newBrand.trim();
    if (!nama) return;
    const { data, error } = await supabaseBrowser().from("brands").insert({ nama }).select().single();
    if (error) return toast.bad(errMsg(error));
    setBrands((b) => [...b, data as Brand].sort((a, z) => a.nama.localeCompare(z.nama)));
    set("brand_id", (data as Brand).id);
    setNewBrand("");
  }

  function validate() {
    const e: Record<string, string> = {};
    if (!form.nama.trim()) e.nama = "Nama produk wajib diisi.";
    if (form.diskon_tipe === "persen" && form.diskon_nilai > 100) e.diskon = "Diskon persen maksimal 100.";
    if (!rows.length) e.rows = "Minimal satu varian.";
    const skus = new Map<string, number>();
    rows.forEach((r) => {
      const s = r.sku.trim().toUpperCase();
      if (s) skus.set(s, (skus.get(s) ?? 0) + 1);
    });
    rows.forEach((r, i) => {
      if (!r.sku.trim()) e[`sku-${r.key}`] = `Varian ${i + 1}: SKU wajib diisi.`;
      else if ((skus.get(r.sku.trim().toUpperCase()) ?? 0) > 1) e[`sku-${r.key}`] = `Varian ${i + 1}: SKU kembar.`;
      if (isLens && Number.isNaN(powerOrNull(r.sph))) e[`sph-${r.key}`] = `Varian ${i + 1}: SPH bukan angka.`;
      if (isLens && Number.isNaN(powerOrNull(r.cyl))) e[`cyl-${r.key}`] = `Varian ${i + 1}: CYL bukan angka.`;
    });
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function save() {
    if (!validate()) return toast.bad("Periksa isian yang ditandai.");
    setSaving(true);
    const sb = supabaseBrowser();
    try {
      const payload = {
        nama: form.nama.trim(),
        category_id: form.category_id || null,
        brand_id: form.brand_id || null,
        material: form.material.trim() || null,
        bentuk: form.bentuk.trim() || null,
        foto_url: form.foto_url,
        tipe: form.tipe,
        lacak_stok: form.tipe === "barang" ? form.lacak_stok : false,
        favorit: form.favorit,
        aktif: form.aktif,
        diskon_tipe: form.diskon_tipe && form.diskon_nilai > 0 ? form.diskon_tipe : null,
        diskon_nilai: form.diskon_tipe ? form.diskon_nilai : 0,
        poin: Math.max(0, Math.round(form.poin || 0)),
        letak_rak: form.letak_rak.trim() || null,
        keterangan: form.keterangan.trim() || null,
        lensa_indeks: isLens ? form.lensa_indeks.trim() || null : null,
        lensa_jenis: isLens ? form.lensa_jenis.trim() || null : null,
      };
      let productId = id ?? createdId.current;
      if (productId) {
        const { error } = await sb.from("products").update(payload).eq("id", productId);
        if (error) throw error;
      } else {
        const { data, error } = await sb.from("products").insert(payload).select("id").single();
        if (error) throw error;
        productId = data.id as string;
        createdId.current = productId;
      }

      for (const r of rows) {
        const v = {
          product_id: productId,
          warna: r.warna.trim() || null,
          ukuran: r.ukuran.trim() || null,
          sku: r.sku.trim(),
          barcode: r.barcode.trim() || null,
          kode_lama: r.kode_lama.trim() || null,
          sph: isLens ? powerOrNull(r.sph) : null,
          cyl: isLens ? powerOrNull(r.cyl) : null,
          is_rx: isLens ? r.is_rx : false,
          harga_jual: r.harga_jual,
          stok_min: r.stok_min,
          aktif: r.aktif,
        };
        let vid = r.id;
        if (vid) {
          const { error } = await sb.from("product_variants").update(v).eq("id", vid);
          if (error) throw new Error(`SKU ${v.sku}: ${errMsg(error)}`);
        } else {
          const { data, error } = await sb.from("product_variants").insert(v).select("id").single();
          if (error) throw new Error(`SKU ${v.sku}: ${errMsg(error)}`);
          vid = data.id as string;
        }
        const { error: ce } = await sb.from("variant_costs").upsert({ variant_id: vid, harga_beli: r.harga_beli });
        if (ce) throw ce;
        if (!r.id && tracked && !v.is_rx && r.stok_awal > 0) {
          const { error: se } = await sb.rpc("set_initial_stock", { p_variant: vid, p_qty: r.stok_awal });
          if (se) throw se;
        }
        const savedId = vid;
        setRows((rs) => rs.map((x) => (x.key === r.key ? { ...x, id: savedId, stok: x.stok_awal } : x)));
      }
      toast.ok(id ? "Perubahan disimpan." : "Produk ditambahkan.");
      pushWithProgress(router, "/dashboard/produk");
      router.refresh();
    } catch (e) {
      toast.bad(errMsg(e));
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <Shell><LoadingRows rows={6} /></Shell>;
  if (loadError) return <Shell><ErrorState message={loadError} onRetry={load} /></Shell>;

  const errList = Object.values(errors);

  return (
    <Shell>
      <PageHead title={id ? `Ubah: ${form.nama || "produk"}` : "Tambah Produk"}>
        <Link href="/dashboard/produk" className="inline-flex min-h-11 items-center rounded-[var(--radius-ui)] px-4 text-sm font-medium hover:bg-line/60">
          Batal
        </Link>
        <Button variant="primary" onClick={save} loading={saving} disabled={!canKelola}>
          Simpan produk
        </Button>
      </PageHead>
      {!canKelola ? (
        <p role="status" className="mb-4 rounded-[var(--radius-ui)] bg-warn-bg px-4 py-3 text-sm text-warn">
          Peran Anda hanya bisa melihat data barang. Perubahan tidak bisa disimpan.
        </p>
      ) : null}

      {errList.length ? (
        <div role="alert" className="mb-4 rounded-[var(--radius-ui)] bg-bad-bg px-4 py-3 text-sm text-bad">
          <ul className="list-disc pl-4">
            {errList.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Info produk" className="lg:col-span-2">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nama produk" htmlFor="nama" error={errors.nama} className="sm:col-span-2">
              <Input id="nama" value={form.nama} onChange={(e) => set("nama", e.target.value)} aria-invalid={!!errors.nama} placeholder="Contoh: Frame Kotak Titanium TR-01" />
            </Field>
            <Field label="Kategori" htmlFor="kategori">
              <Select id="kategori" value={form.category_id} onChange={(e) => set("category_id", e.target.value)}>
                <option value="">Tanpa kategori</option>
                {cats.filter((c) => c.aktif || c.id === form.category_id).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nama}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Brand" htmlFor="brand" hint="Belum ada? Ketik di bawah lalu tambah.">
              <Select id="brand" value={form.brand_id} onChange={(e) => set("brand_id", e.target.value)}>
                <option value="">Tanpa brand</option>
                {brands.filter((b) => b.aktif || b.id === form.brand_id).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.nama}
                  </option>
                ))}
              </Select>
              <div className="flex gap-2">
                <Input value={newBrand} onChange={(e) => setNewBrand(e.target.value)} placeholder="Brand baru" aria-label="Nama brand baru" />
                <Button onClick={addBrand} disabled={!newBrand.trim()}>
                  Tambah
                </Button>
              </div>
            </Field>
            <Field label="Material" htmlFor="material">
              <Input id="material" value={form.material} onChange={(e) => set("material", e.target.value)} placeholder="Opsional" />
            </Field>
            <Field label="Bentuk frame" htmlFor="bentuk">
              <Input id="bentuk" value={form.bentuk} onChange={(e) => set("bentuk", e.target.value)} placeholder="Opsional, contoh: bulat, kotak" />
            </Field>
            {isLens ? (
              <>
                <Field label="Indeks lensa" htmlFor="indeks">
                  <Input id="indeks" value={form.lensa_indeks} onChange={(e) => set("lensa_indeks", e.target.value)} placeholder="1.56, 1.61, 1.67" />
                </Field>
                <Field label="Jenis lensa" htmlFor="jenis">
                  <Input id="jenis" value={form.lensa_jenis} onChange={(e) => set("lensa_jenis", e.target.value)} placeholder="Blueray, Photochromic, dll" />
                </Field>
              </>
            ) : null}
            <Field label="Letak rak" htmlFor="rak">
              <Input id="rak" value={form.letak_rak} onChange={(e) => set("letak_rak", e.target.value)} placeholder="Opsional, contoh: Etalase A2" />
            </Field>
            <Field label="Keterangan" htmlFor="ket" className="sm:col-span-2">
              <Textarea id="ket" value={form.keterangan} onChange={(e) => set("keterangan", e.target.value)} />
            </Field>
          </div>
        </Card>

        <div className="flex flex-col gap-4">
          <Card title="Foto">
            <div className="flex flex-col items-start gap-3">
              {form.foto_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={form.foto_url} alt={`Foto ${form.nama}`} className="aspect-square w-40 rounded-[var(--radius-ui)] border border-line object-cover" />
              ) : (
                <p className="text-sm text-muted">Belum ada foto. Opsional, produk tetap bisa dijual tanpa foto.</p>
              )}
              <div className="flex gap-2">
                <label className={cx("inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[var(--radius-ui)] border border-line-strong bg-panel px-4 text-sm font-medium hover:bg-cream", uploading && "opacity-50")}>
                  <Upload className="size-4" aria-hidden="true" />
                  {uploading ? "Mengunggah..." : form.foto_url ? "Ganti foto" : "Unggah foto"}
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={uploading} onChange={(e) => onPhoto(e.target.files?.[0])} />
                </label>
                {form.foto_url ? (
                  <Button variant="ghost" onClick={() => set("foto_url", null)}>
                    Hapus
                  </Button>
                ) : null}
              </div>
              <p className="text-xs text-muted">Otomatis diperkecil ke maksimal 200 KB.</p>
            </div>
          </Card>
          <Card title="Pengaturan jual">
            <div className="flex flex-col gap-3">
              <Segmented
                label="Tipe produk"
                value={form.tipe}
                onChange={(v) => set("tipe", v)}
                options={[
                  { value: "barang", label: "Barang" },
                  { value: "jasa", label: "Jasa" },
                ]}
              />
              {form.tipe === "barang" ? (
                <Toggle checked={form.lacak_stok} onChange={(v) => set("lacak_stok", v)} label="Lacak stok" description="Matikan untuk lensa yang dipesan ke lab." />
              ) : null}
              <Toggle checked={form.favorit} onChange={(v) => set("favorit", v)} label="Favorit" description="Tampil paling atas di layar kasir." />
              <Toggle checked={form.aktif} onChange={(v) => set("aktif", v)} label="Aktif" description="Produk nonaktif tidak muncul di kasir." />
              <Field label="Diskon default" htmlFor="diskon" error={errors.diskon}>
                <div className="flex gap-2">
                  <Select id="diskon" value={form.diskon_tipe} onChange={(e) => set("diskon_tipe", e.target.value as Form["diskon_tipe"])} className="w-32">
                    <option value="">Tidak ada</option>
                    <option value="persen">Persen</option>
                    <option value="rupiah">Rupiah</option>
                  </Select>
                  {form.diskon_tipe === "persen" ? (
                    <Input type="number" min={0} max={100} value={form.diskon_nilai || ""} onChange={(e) => set("diskon_nilai", Number(e.target.value))} aria-label="Nilai diskon persen" className="num" />
                  ) : form.diskon_tipe === "rupiah" ? (
                    <MoneyInput value={form.diskon_nilai} onChange={(n) => set("diskon_nilai", n)} aria-label="Nilai diskon rupiah" />
                  ) : null}
                </div>
              </Field>
              <Field label="Poin per unit" htmlFor="poin" hint="Barang berpoin: pelanggan terdaftar dapat poin tambahan setiap membeli 1 unit. Isi 0 bila tidak ada.">
                <Input id="poin" type="number" min={0} value={form.poin || ""} placeholder="0" onChange={(e) => set("poin", Number(e.target.value))} className="num w-32" />
              </Field>
            </div>
          </Card>
        </div>
      </div>

      <Card
        title={`Varian (${rows.length})`}
        className="mt-4"
        action={
          <Button onClick={() => setRows((rs) => [...rs, newRow()])}>
            <Plus className="size-4" aria-hidden="true" />
            Tambah varian
          </Button>
        }
      >
        <p className="mb-3 text-xs text-muted">
          Varian tidak bisa dihapus setelah tersimpan karena terhubung ke riwayat transaksi. Matikan &quot;Aktif&quot; untuk menyembunyikannya.
          {id ? " Stok varian lama diubah lewat menu Stok." : ""}
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1100px] text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                <th className="px-1 pb-2 font-semibold">Warna</th>
                <th className="px-1 pb-2 font-semibold">Ukuran</th>
                {isLens ? (
                  <>
                    <th className="px-1 pb-2 font-semibold">SPH</th>
                    <th className="px-1 pb-2 font-semibold">CYL</th>
                    <th className="px-1 pb-2 font-semibold">RX</th>
                  </>
                ) : null}
                <th className="px-1 pb-2 font-semibold">SKU</th>
                <th className="px-1 pb-2 font-semibold">Barcode</th>
                <th className="px-1 pb-2 font-semibold">Kode lama</th>
                <th className="px-1 pb-2 font-semibold">Harga beli</th>
                <th className="px-1 pb-2 font-semibold">Harga jual</th>
                {tracked ? <th className="px-1 pb-2 font-semibold">{id ? "Stok" : "Stok awal"}</th> : null}
                {tracked ? <th className="px-1 pb-2 font-semibold">Stok min</th> : null}
                <th className="px-1 pb-2 font-semibold">Aktif</th>
                <th className="px-1 pb-2">
                  <span className="sr-only">Hapus</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.key} className="border-t border-line align-top">
                  <td className="p-1">
                    <Input className={cellInput} value={r.warna} onChange={(e) => setRow(r.key, { warna: e.target.value })} aria-label={`Warna varian ${i + 1}`} />
                  </td>
                  <td className="p-1">
                    <Input className={cx(cellInput, "w-20")} value={r.ukuran} onChange={(e) => setRow(r.key, { ukuran: e.target.value })} aria-label={`Ukuran varian ${i + 1}`} />
                  </td>
                  {isLens ? (
                    <>
                      <td className="p-1">
                        <Input className={cx(cellInput, "num w-20")} inputMode="decimal" value={r.sph} onChange={(e) => setRow(r.key, { sph: e.target.value })} aria-label={`SPH varian ${i + 1}`} aria-invalid={!!errors[`sph-${r.key}`]} placeholder="-2.00" />
                      </td>
                      <td className="p-1">
                        <Input className={cx(cellInput, "num w-20")} inputMode="decimal" value={r.cyl} onChange={(e) => setRow(r.key, { cyl: e.target.value })} aria-label={`CYL varian ${i + 1}`} aria-invalid={!!errors[`cyl-${r.key}`]} placeholder="-0.50" />
                      </td>
                      <td className="p-1 pt-3">
                        <input type="checkbox" className="size-5 accent-ink" checked={r.is_rx} onChange={(e) => setRow(r.key, { is_rx: e.target.checked })} aria-label={`Varian ${i + 1} pesanan RX`} />
                      </td>
                    </>
                  ) : null}
                  <td className="p-1">
                    <div className="flex gap-1">
                      <Input className={cx(cellInput, "w-36 uppercase")} value={r.sku} onChange={(e) => setRow(r.key, { sku: e.target.value })} aria-label={`SKU varian ${i + 1}`} aria-invalid={!!errors[`sku-${r.key}`]} />
                      {!r.sku ? (
                        <Button className="min-h-10 px-2 text-xs" onClick={() => setRow(r.key, { sku: suggestSku(form.nama, r.warna) })} aria-label={`Buat SKU otomatis varian ${i + 1}`}>
                          Auto
                        </Button>
                      ) : null}
                    </div>
                  </td>
                  <td className="p-1">
                    <Input className={cx(cellInput, "w-32")} value={r.barcode} onChange={(e) => setRow(r.key, { barcode: e.target.value })} aria-label={`Barcode varian ${i + 1}`} />
                  </td>
                  <td className="p-1">
                    <Input className={cx(cellInput, "w-28")} value={r.kode_lama} onChange={(e) => setRow(r.key, { kode_lama: e.target.value })} aria-label={`Kode lama varian ${i + 1}`} />
                  </td>
                  <td className="w-36 p-1">
                    <MoneyInput value={r.harga_beli} onChange={(n) => setRow(r.key, { harga_beli: n })} aria-label={`Harga beli varian ${i + 1}`} />
                  </td>
                  <td className="w-36 p-1">
                    <MoneyInput value={r.harga_jual} onChange={(n) => setRow(r.key, { harga_jual: n })} aria-label={`Harga jual varian ${i + 1}`} />
                  </td>
                  {tracked ? (
                    <td className="p-1">
                      {r.id ? (
                        <span className="num inline-flex min-h-10 items-center px-2">{r.is_rx ? "-" : r.stok}</span>
                      ) : (
                        <Input className={cx(cellInput, "num w-20")} type="number" min={0} value={r.stok_awal || ""} disabled={r.is_rx} onChange={(e) => setRow(r.key, { stok_awal: Math.max(0, Math.floor(Number(e.target.value))) })} aria-label={`Stok awal varian ${i + 1}`} />
                      )}
                    </td>
                  ) : null}
                  {tracked ? (
                    <td className="p-1">
                      <Input className={cx(cellInput, "num w-20")} type="number" min={0} value={r.stok_min || ""} onChange={(e) => setRow(r.key, { stok_min: Math.max(0, Math.floor(Number(e.target.value))) })} aria-label={`Stok minimum varian ${i + 1}`} />
                    </td>
                  ) : null}
                  <td className="p-1 pt-3">
                    <input type="checkbox" className="size-5 accent-ink" checked={r.aktif} onChange={(e) => setRow(r.key, { aktif: e.target.checked })} aria-label={`Varian ${i + 1} aktif`} />
                  </td>
                  <td className="p-1">
                    {!r.id && rows.length > 1 ? (
                      <IconButton label={`Hapus varian ${i + 1}`} onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}>
                        <Trash2 className="size-4" aria-hidden="true" />
                      </IconButton>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.some((r) => r.harga_beli <= 1) && form.tipe === "barang" ? (
          <p className="mt-3 text-xs text-warn">Varian dengan harga beli 0 atau 1 dianggap belum diisi; laba kotornya tidak akurat.</p>
        ) : null}
      </Card>

      <div className="mt-4 flex justify-end gap-2">
        <Button variant="primary" onClick={save} loading={saving} disabled={!canKelola}>
          Simpan produk
        </Button>
      </div>
    </Shell>
  );
}
