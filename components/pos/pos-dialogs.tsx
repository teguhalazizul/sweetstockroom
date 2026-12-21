"use client";

import { useEffect, useState } from "react";
import { UserPlus } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { rp, power, fmtDateTime, normalizeWa, waDisplay } from "@/lib/format";
import { usePos, computeTotals, type CartLine } from "@/lib/pos-store";
import type { CatalogProduct, CatalogVariant } from "@/lib/search";
import type { Customer, Voucher } from "@/lib/types";
import {
  Button,
  Dialog,
  Field,
  Input,
  MoneyInput,
  Segmented,
  DataState,
  Tag,
  cx,
  toast,
} from "@/components/ui";
import { PriceView, StockTag, isTracked } from "./catalog";

/* ===== Pilih varian (KSR-04) ===== */
export function VariantDialog({
  product,
  variants,
  onClose,
  onAdd,
}: {
  product: CatalogProduct | null;
  variants: CatalogVariant[];
  onClose: () => void;
  onAdd: (p: CatalogProduct, v: CatalogVariant, qty: number) => void;
}) {
  const [sel, setSel] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  useEffect(() => {
    setQty(1);
    setSel(variants.find((v) => !isTracked(product!, v) || v.stok > 0)?.id ?? null);
  }, [product, variants]);
  if (!product) return null;
  const v = variants.find((x) => x.id === sel) ?? null;
  const max = v && isTracked(product, v) ? v.stok : 999;

  return (
    <Dialog
      open
      onClose={onClose}
      title={`${product.nama}: Pilih Varian`}
      size="lg"
      footer={
        <>
          <div className="mr-auto flex items-center gap-2">
            <label htmlFor="variant-qty" className="text-sm">
              Qty
            </label>
            <Input
              id="variant-qty"
              type="number"
              min={1}
              max={max}
              value={qty}
              onChange={(e) => setQty(Math.max(1, Math.min(max, Number(e.target.value) || 1)))}
              className="num w-20 text-center"
            />
          </div>
          <Button
            variant="primary"
            disabled={!v || qty > max}
            onClick={() => {
              if (v) onAdd(product, v, qty);
            }}
          >
            Tambah ke keranjang
          </Button>
        </>
      }
    >
      <p className="mb-3 text-sm text-muted">
        {[product.kategori, product.brand].filter(Boolean).join(" · ")}
      </p>
      <div role="radiogroup" aria-label="Varian" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {variants.map((x) => {
          const out = isTracked(product, x) && x.stok <= 0;
          const label = [x.warna, x.ukuran, x.sph !== null ? `SPH ${power(x.sph)}` : "", x.cyl ? `CYL ${power(x.cyl)}` : ""]
            .filter(Boolean)
            .join(" / ");
          return (
            <button
              key={x.id}
              type="button"
              role="radio"
              aria-checked={sel === x.id}
              disabled={out}
              onClick={() => setSel(x.id)}
              className={cx(
                "flex min-h-14 flex-col items-start gap-1 rounded-[var(--radius-ui)] border p-3 text-left",
                sel === x.id ? "border-ink bg-cream shadow-[inset_0_0_0_1px_var(--color-ink)]" : "border-line-strong hover:bg-cream",
                out && "opacity-50",
              )}
            >
              <span className="font-medium">{label || x.sku}</span>
              <span className="text-xs text-muted">{x.sku}</span>
              <span className="flex w-full flex-wrap items-center justify-between gap-2">
                <PriceView product={product} harga={x.harga_jual} />
                <StockTag product={product} variant={x} />
              </span>
            </button>
          );
        })}
      </div>
    </Dialog>
  );
}

/* ===== Transaksi tambahan: barang/jasa di luar database (Ctrl+T) ===== */
export function ExtraItemDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { addManual } = usePos();
  const [nama, setNama] = useState("");
  const [sku, setSku] = useState("");
  const [harga, setHarga] = useState(0);
  const [beli, setBeli] = useState(0);
  const [qty, setQty] = useState(1);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    setNama("");
    setSku("");
    setHarga(0);
    setBeli(0);
    setQty(1);
    setErr(null);
  }, [open]);

  function save(e?: React.FormEvent) {
    e?.preventDefault();
    if (!nama.trim()) return setErr("Nama barang wajib diisi.");
    if (harga <= 0) return setErr("Harga jual wajib diisi.");
    addManual({ nama: nama.trim(), sku: sku.trim(), harga, hargaBeli: beli, qty });
    toast.ok(`${nama.trim()} masuk keranjang`);
    onClose();
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Transaksi Tambahan"
      size="sm"
      footer={
        <Button variant="primary" onClick={() => save()}>
          Tambah Ke Keranjang
        </Button>
      }
    >
      <form onSubmit={save} className="flex flex-col gap-4">
        <p className="text-sm text-muted">Untuk barang atau jasa yang tidak ada di database, misalnya servis atau ongkos pasang. Stok tidak berubah.</p>
        <Field label="Nama Barang / Jasa" htmlFor="extra-nama">
          <Input id="extra-nama" value={nama} onChange={(e) => setNama(e.target.value)} autoFocus />
        </Field>
        <Field label="Kode (Opsional)" htmlFor="extra-sku">
          <Input id="extra-sku" value={sku} onChange={(e) => setSku(e.target.value)} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Harga Jual" htmlFor="extra-harga">
            <MoneyInput id="extra-harga" value={harga} onChange={setHarga} />
          </Field>
          <Field label="Harga Dasar" htmlFor="extra-beli" hint="Untuk hitung laba">
            <MoneyInput id="extra-beli" value={beli} onChange={setBeli} />
          </Field>
        </div>
        <Field label="Qty" htmlFor="extra-qty">
          <Input id="extra-qty" type="number" min={1} value={qty} onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))} className="num" />
        </Field>
        {err ? (
          <p role="alert" className="text-sm text-bad">
            {err}
          </p>
        ) : null}
        <button type="submit" className="hidden" />
      </form>
    </Dialog>
  );
}

/* ===== Pelanggan (KSR-07) ===== */
/** Jumlah pelanggan yang dimuat per pencarian */
const LIMIT = 20;

export function CustomerDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { setCustomer, setCustomerName, customerName } = usePos();
  const [q, setQ] = useState("");
  const [tempName, setTempName] = useState("");
  const [mode, setMode] = useState<"cari" | "baru" | "nama">("cari");
  useEffect(() => {
    if (open) {
      setTempName(customerName);
      setMode("cari");
    }
  }, [open, customerName]);
  const [rows, setRows] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nama, setNama] = useState("");
  const [wa, setWa] = useState("");
  const [alamat, setAlamat] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveErr, setSaveErr] = useState<string | null>(null);

  async function search(term: string) {
    setLoading(true);
    setError(null);
    const sb = supabaseBrowser();
    let req = sb.from("customers").select("id,nama,whatsapp,catatan,poin").order("updated_at", { ascending: false }).limit(LIMIT);
    // Karakter pemisah filter PostgREST dibuang agar input tidak merusak query
    const t = term.trim().replace(/[,()*%\\]/g, " ").trim();
    if (t) {
      const digits = normalizeWa(t);
      req = digits.length >= 4 ? req.or(`nama.ilike.%${t}%,whatsapp.ilike.%${digits.replace(/^62/, "")}%`) : req.ilike("nama", `%${t}%`);
    }
    const { data, error } = await req;
    setLoading(false);
    if (error) return setError(errMsg(error));
    setRows((data ?? []) as Customer[]);
  }

  useEffect(() => {
    if (!open) return;
    const id = setTimeout(() => void search(q), 250);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, open]);

  async function addQuick(e: React.FormEvent) {
    e.preventDefault();
    setSaveErr(null);
    const waNorm = normalizeWa(wa);
    if (!nama.trim()) return setSaveErr("Nama wajib diisi.");
    if (waNorm && waNorm.length < 10) return setSaveErr("Nomor WhatsApp terlalu pendek.");
    setSaving(true);
    const { data, error } = await supabaseBrowser()
      .from("customers")
      .insert({ nama: nama.trim(), whatsapp: waNorm || null, ...(alamat.trim() ? { alamat: alamat.trim() } : {}) })
      .select("id,nama,whatsapp,poin")
      .single();
    setSaving(false);
    if (error) return setSaveErr(errMsg(error));
    setCustomer(data);
    setNama("");
    setWa("");
    setAlamat("");
    toast.ok(`Pelanggan ${data.nama} ditambahkan`);
    onClose();
  }

  /** Buka form tambah, isian awal diambil dari kata yang sedang dicari */
  function bukaTambah() {
    const t = q.trim();
    const digits = normalizeWa(t);
    if (t && digits.length >= 4 && digits.length === t.replace(/[\s+\-]/g, "").length) {
      setWa(t);
      setNama("");
    } else {
      setNama(t);
      setWa("");
    }
    setSaveErr(null);
    setMode("baru");
  }

  return (
    <Dialog open={open} onClose={onClose} title="Pilih Pelanggan" size="md">
      <Segmented
        label="Cara Memilih Pelanggan"
        value={mode}
        onChange={setMode}
        options={[
          { value: "cari", label: "Cari" },
          { value: "baru", label: "Pelanggan Baru" },
          { value: "nama", label: "Nama Saja" },
        ]}
      />

      {mode === "cari" ? (
        <div className="mt-3">
          <div className="flex gap-2">
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari nama atau nomor WhatsApp"
              aria-label="Cari Pelanggan"
              autoFocus
            />
            <Button variant="primary" onClick={bukaTambah} className="shrink-0">
              <UserPlus className="size-4" aria-hidden="true" />
              Tambah
            </Button>
          </div>
          <div className="mt-3">
            <DataState
              loading={loading && !rows.length}
              error={error}
              empty={!rows.length}
              onRetry={() => search(q)}
              emptyTitle={q ? "Pelanggan Tidak Ditemukan" : "Belum Ada Pelanggan"}
              emptyText="Klik Tambah untuk menyimpan pelanggan baru."
              rows={3}
            >
              {/* Tinggi daftar dibatasi supaya tombol Tambah dan kolom cari tetap terlihat */}
              <ul className="max-h-[min(18rem,45dvh)] divide-y divide-line overflow-y-auto rounded-[var(--radius-ui)] border border-line">
                {rows.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setCustomer({ id: c.id, nama: c.nama, whatsapp: c.whatsapp, poin: c.poin ?? 0 });
                        onClose();
                      }}
                      className="flex min-h-11 w-full items-center gap-3 px-3 py-1.5 text-left hover:bg-cream"
                    >
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{c.nama}</span>
                      <span className="num shrink-0 text-xs text-muted">
                        {waDisplay(c.whatsapp)}
                        {c.poin ? ` · ${c.poin} poin` : ""}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </DataState>
            {rows.length >= LIMIT ? <p className="mt-2 text-xs text-muted">Menampilkan {LIMIT} pelanggan terakhir. Ketik nama atau nomor untuk mencari yang lain.</p> : null}
          </div>
        </div>
      ) : mode === "baru" ? (
        <form onSubmit={addQuick} className="mt-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nama" htmlFor="cust-nama">
              <Input id="cust-nama" value={nama} onChange={(e) => setNama(e.target.value)} autoFocus />
            </Field>
            <Field label="Nomor WhatsApp" htmlFor="cust-wa">
              <Input id="cust-wa" inputMode="tel" value={wa} onChange={(e) => setWa(e.target.value)} placeholder="08xx" />
            </Field>
            <Field label="Alamat" htmlFor="cust-alamat" className="sm:col-span-2">
              <Input id="cust-alamat" value={alamat} onChange={(e) => setAlamat(e.target.value)} placeholder="Opsional" />
            </Field>
          </div>
          {saveErr ? (
            <p role="alert" className="mt-2 text-sm text-bad">
              {saveErr}
            </p>
          ) : null}
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setMode("cari")}>
              Kembali
            </Button>
            <Button type="submit" variant="primary" loading={saving}>
              Simpan & Pilih
            </Button>
          </div>
        </form>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!tempName.trim()) return;
            setCustomerName(tempName.trim());
            onClose();
          }}
          className="mt-4"
        >
          <p className="mb-3 text-sm text-muted">Nama tampil di struk, tapi tidak masuk ke data pelanggan.</p>
          <div className="flex gap-2">
            <Input value={tempName} onChange={(e) => setTempName(e.target.value)} aria-label="Nama Pelanggan Tanpa Disimpan" placeholder="Contoh: Bu Rina" autoFocus />
            <Button type="submit" variant="primary" disabled={!tempName.trim()}>
              Pakai
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

/* ===== Diskon transaksi (KSR-06) ===== */
export function DiscountDialog({ open, onClose, batas, isKasir }: { open: boolean; onClose: () => void; batas: number; isKasir: boolean }) {
  const { trxDiscount, setTrxDiscount, lines, voucher } = usePos();
  const [mode, setMode] = useState(trxDiscount.mode);
  const [val, setVal] = useState(trxDiscount.value);
  useEffect(() => {
    if (open) {
      setMode(trxDiscount.mode);
      setVal(trxDiscount.value);
    }
  }, [open, trxDiscount]);
  const preview = computeTotals(lines, { mode, value: val }, voucher);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Diskon Transaksi"
      size="sm"
      footer={
        <>
          <Button
            onClick={() => {
              setTrxDiscount({ mode: "rupiah", value: 0 });
              onClose();
            }}
          >
            Hapus diskon
          </Button>
          <Button
            variant="primary"
            onClick={() => {
              setTrxDiscount({ mode, value: val });
              onClose();
            }}
          >
            Terapkan
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Segmented
          label="Jenis Diskon"
          value={mode}
          onChange={(m) => {
            setMode(m);
            setVal(0);
          }}
          options={[
            { value: "rupiah", label: "Rupiah (Rp)" },
            { value: "persen", label: "Persen (%)" },
          ]}
        />
        {mode === "rupiah" ? (
          <MoneyInput value={val} onChange={setVal} aria-label="Diskon Transaksi Rupiah" autoFocus />
        ) : (
          <>
            <Input type="number" min={0} max={100} value={val || ""} onChange={(e) => setVal(Number(e.target.value) || 0)} aria-label="Diskon Transaksi Persen" className="num" autoFocus />
            <div className="flex flex-wrap gap-2">
              {[5, 10, 15, 20].map((p) => (
                <Button key={p} onClick={() => setVal(p)} className="min-h-10">
                  {p}%
                </Button>
              ))}
            </div>
          </>
        )}
        {isKasir ? <p className="text-xs text-muted">Batas diskon kasir {batas}%. Di atasnya perlu PIN Owner saat bayar.</p> : null}
        <p className="text-sm">
          Total setelah diskon: <span className="num font-semibold">{rp(preview.total)}</span>
        </p>
      </div>
    </Dialog>
  );
}

/* ===== Voucher (KSR-26) ===== */
export function VoucherDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { setVoucher } = usePos();
  const [rows, setRows] = useState<Voucher[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  async function load() {
    setLoading(true);
    setError(null);
    const { data, error } = await supabaseBrowser().from("vouchers").select("*").eq("aktif", true).order("kode");
    setLoading(false);
    if (error) return setError(errMsg(error));
    setRows((data ?? []) as Voucher[]);
  }
  useEffect(() => {
    if (open) void load();
  }, [open]);
  return (
    <Dialog open={open} onClose={onClose} title="Voucher" size="sm">
      <DataState
        loading={loading}
        error={error}
        empty={!rows.length}
        onRetry={load}
        emptyTitle="Belum Ada Voucher Aktif"
        emptyText="Owner bisa membuat voucher di Dashboard, menu Pengaturan."
        rows={3}
      >
        <ul className="flex flex-col gap-2">
          {rows.map((v) => {
            const habis = v.kuota !== null && v.terpakai >= v.kuota;
            return (
              <li key={v.id}>
                <button
                  type="button"
                  disabled={habis}
                  onClick={() => {
                    setVoucher({ id: v.id, kode: v.kode, nama: v.nama, tipe: v.tipe, nilai: Number(v.nilai) });
                    onClose();
                  }}
                  className="flex min-h-12 w-full items-center justify-between gap-2 rounded-[var(--radius-ui)] border border-line-strong px-3 py-2 text-left hover:bg-cream disabled:opacity-50"
                >
                  <span>
                    <span className="block text-sm font-medium">{v.nama}</span>
                    <span className="text-xs text-muted">
                      {v.kode} · {v.tipe === "persen" ? `${Number(v.nilai)}%` : rp(v.nilai)}
                    </span>
                  </span>
                  {v.kuota !== null ? <Tag tone={habis ? "bad" : "neutral"}>{habis ? "Kuota Habis" : `Sisa ${v.kuota - v.terpakai}`}</Tag> : null}
                </button>
              </li>
            );
          })}
        </ul>
      </DataState>
    </Dialog>
  );
}

/* ===== Hold / transaksi tersimpan (KSR-08) ===== */
type Held = { id: string; label: string | null; data: Record<string, unknown>; created_at: string };

export function HoldDialog({ open, onClose, onChanged }: { open: boolean; onClose: () => void; onChanged: (n: number) => void }) {
  const pos = usePos();
  const [rows, setRows] = useState<Held[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    const sb = supabaseBrowser();
    const { data: u } = await sb.auth.getUser();
    const { data, error } = await sb.from("held_carts").select("*").eq("kasir_id", u.user?.id ?? "").order("created_at", { ascending: false });
    setLoading(false);
    if (error) return setError(errMsg(error));
    setRows((data ?? []) as Held[]);
    onChanged(data?.length ?? 0);
  }
  useEffect(() => {
    if (open) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function hold() {
    if (!pos.lines.length) return;
    setBusy(true);
    const t = computeTotals(pos.lines, pos.trxDiscount, pos.voucher, pos.poin);
    const { error } = await supabaseBrowser()
      .from("held_carts")
      .insert({
        label: label.trim() || pos.customer?.nama || `Keranjang ${rp(t.total)}`,
        data: { lines: pos.lines, customer: pos.customer, customerName: pos.customerName, trxDiscount: pos.trxDiscount, voucher: pos.voucher, poin: pos.poin, order: pos.order, catatan: pos.catatan },
      });
    setBusy(false);
    if (error) return toast.bad(errMsg(error));
    pos.clear();
    setLabel("");
    toast.ok("Transaksi disimpan. Keranjang siap untuk pelanggan berikutnya.");
    await load();
  }

  async function resume(h: Held) {
    if (pos.lines.length && !window.confirm("Keranjang sekarang akan diganti. Lanjutkan?")) return;
    const { error } = await supabaseBrowser().from("held_carts").delete().eq("id", h.id);
    if (error) return toast.bad(errMsg(error));
    pos.load(h.data as Parameters<typeof pos.load>[0]);
    onChanged(rows.length - 1);
    toast.ok("Transaksi tersimpan dibuka kembali. Cek ulang stok dan harga sebelum bayar.");
    onClose();
  }

  async function drop(h: Held) {
    if (!window.confirm("Hapus transaksi tersimpan ini?")) return;
    const { error } = await supabaseBrowser().from("held_carts").delete().eq("id", h.id);
    if (error) return toast.bad(errMsg(error));
    await load();
  }

  return (
    <Dialog open={open} onClose={onClose} title="Transaksi Tersimpan (Hold)" size="md">
      {pos.lines.length ? (
        <div className="mb-4 flex flex-col gap-2 rounded-[var(--radius-ui)] bg-cream p-3 sm:flex-row sm:items-end">
          <Field label="Nama Penanda (Opsional)" htmlFor="hold-label" className="flex-1">
            <Input id="hold-label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder={pos.customer?.nama ?? "Contoh: Bapak baju biru"} />
          </Field>
          <Button variant="primary" onClick={hold} loading={busy}>
            Simpan Keranjang Ini
          </Button>
        </div>
      ) : null}
      <DataState loading={loading} error={error} empty={!rows.length} onRetry={load} emptyTitle="Tidak Ada Transaksi Tersimpan" rows={3}>
        <ul className="divide-y divide-line rounded-[var(--radius-ui)] border border-line">
          {rows.map((h) => {
            const lines = (h.data.lines as CartLine[]) ?? [];
            return (
              <li key={h.id} className="flex items-center gap-2 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{h.label}</p>
                  <p className="text-xs text-muted">
                    {lines.length} produk · {fmtDateTime(h.created_at)}
                  </p>
                </div>
                <Button variant="ghost" onClick={() => drop(h)} className="min-h-10 text-xs text-bad">
                  Hapus
                </Button>
                <Button variant="primary" onClick={() => resume(h)} className="min-h-10">
                  Lanjutkan
                </Button>
              </li>
            );
          })}
        </ul>
      </DataState>
    </Dialog>
  );
}
