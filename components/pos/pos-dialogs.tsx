"use client";

import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { rp, power, fmtDate, fmtDateTime, normalizeWa, waDisplay, todayWIB, addDays } from "@/lib/format";
import { usePos, computeTotals, type CartLine } from "@/lib/pos-store";
import type { CatalogProduct, CatalogVariant } from "@/lib/search";
import type { Customer, Prescription, Voucher } from "@/lib/types";
import { SUMBER_RESEP } from "@/lib/types";
import {
  Button,
  Dialog,
  Field,
  Input,
  MoneyInput,
  Segmented,
  Select,
  Textarea,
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
      title={`${product.nama}: pilih varian`}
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

/* ===== Ubah baris keranjang (KSR-05, KSR-06) ===== */
export function LineDialog({ line, onClose }: { line: CartLine | null; onClose: () => void }) {
  const { update, setQty } = usePos();
  const [qty, setQ] = useState(1);
  const [mode, setMode] = useState<"rupiah" | "persen">("rupiah");
  const [val, setVal] = useState(0);
  const [catatan, setCatatan] = useState("");
  useEffect(() => {
    if (!line) return;
    setQ(line.qty);
    setMode("rupiah");
    setVal(line.manualDisc);
    setCatatan(line.catatan);
  }, [line]);
  if (!line) return null;
  const base = (line.harga - line.unitDisc) * qty;
  const disc = mode === "persen" ? Math.round((base * Math.min(val, 100)) / 100) : Math.min(val, base);
  const max = line.tracked ? line.stok : 999;

  return (
    <Dialog
      open
      onClose={onClose}
      title={line.nama}
      size="sm"
      footer={
        <Button
          variant="primary"
          onClick={() => {
            setQty(line.key, Math.min(qty, max));
            update(line.key, { manualDisc: disc, catatan: catatan.trim() });
            onClose();
          }}
        >
          Simpan
        </Button>
      }
    >
      <p className="mb-4 text-sm text-muted">{line.label || line.sku}</p>
      <div className="flex flex-col gap-4">
        <Field label="Qty" htmlFor="line-qty" hint={line.tracked ? `Stok tersedia ${line.stok}` : undefined}>
          <Input
            id="line-qty"
            type="number"
            min={1}
            max={max}
            value={qty}
            onChange={(e) => setQ(Math.max(1, Math.min(max, Number(e.target.value) || 1)))}
            className="num"
          />
        </Field>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Diskon item</span>
          <Segmented
            label="Jenis diskon item"
            value={mode}
            onChange={(m) => {
              setMode(m);
              setVal(0);
            }}
            options={[
              { value: "rupiah", label: "Rupiah" },
              { value: "persen", label: "Persen" },
            ]}
          />
          {mode === "rupiah" ? (
            <MoneyInput value={val} onChange={setVal} aria-label="Diskon item dalam rupiah" />
          ) : (
            <Input type="number" min={0} max={100} value={val || ""} onChange={(e) => setVal(Number(e.target.value) || 0)} aria-label="Diskon item dalam persen" className="num" />
          )}
          <p className="text-xs text-muted">
            Harga setelah diskon bawaan {rp(base)}, diskon item {rp(disc)}
          </p>
        </div>
        <Field label="Catatan item" htmlFor="line-note">
          <Textarea id="line-note" value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Contoh: lensa dipasang di frame pelanggan" />
        </Field>
      </div>
    </Dialog>
  );
}

/* ===== Pelanggan (KSR-07) ===== */
export function CustomerDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { setCustomer } = usePos();
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<(Customer & { sisa: number })[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nama, setNama] = useState("");
  const [wa, setWa] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveErr, setSaveErr] = useState<string | null>(null);

  async function search(term: string) {
    setLoading(true);
    setError(null);
    const sb = supabaseBrowser();
    let req = sb.from("customers").select("id,nama,whatsapp,catatan,transactions(sisa,status)").order("updated_at", { ascending: false }).limit(20);
    // Karakter pemisah filter PostgREST dibuang agar input tidak merusak query
    const t = term.trim().replace(/[,()*%\\]/g, " ").trim();
    if (t) {
      const digits = normalizeWa(t);
      req = digits.length >= 4 ? req.or(`nama.ilike.%${t}%,whatsapp.ilike.%${digits.replace(/^62/, "")}%`) : req.ilike("nama", `%${t}%`);
    }
    const { data, error } = await req;
    setLoading(false);
    if (error) return setError(errMsg(error));
    setRows(
      (data ?? []).map((c) => ({
        ...(c as Customer),
        sisa: ((c as { transactions: { sisa: number; status: string }[] }).transactions ?? [])
          .filter((t) => t.status === "selesai")
          .reduce((s, t) => s + Number(t.sisa), 0),
      })),
    );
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
      .insert({ nama: nama.trim(), whatsapp: waNorm || null })
      .select("id,nama,whatsapp")
      .single();
    setSaving(false);
    if (error) return setSaveErr(errMsg(error));
    setCustomer(data);
    setNama("");
    setWa("");
    toast.ok(`Pelanggan ${data.nama} ditambahkan`);
    onClose();
  }

  return (
    <Dialog open={open} onClose={onClose} title="Pilih Pelanggan" size="md">
      <Input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Cari nama atau nomor WhatsApp"
        aria-label="Cari pelanggan"
        autoFocus
      />
      <div className="mt-3">
        <DataState
          loading={loading && !rows.length}
          error={error}
          empty={!rows.length}
          onRetry={() => search(q)}
          emptyTitle={q ? "Pelanggan tidak ditemukan" : "Belum ada pelanggan"}
          emptyText="Tambahkan lewat formulir di bawah."
          rows={3}
        >
          <ul className="divide-y divide-line rounded-[var(--radius-ui)] border border-line">
            {rows.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => {
                    setCustomer({ id: c.id, nama: c.nama, whatsapp: c.whatsapp });
                    onClose();
                  }}
                  className="flex min-h-12 w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-cream"
                >
                  <span>
                    <span className="block text-sm font-medium">{c.nama}</span>
                    <span className="text-xs text-muted">{waDisplay(c.whatsapp)}</span>
                  </span>
                  {c.sisa > 0 ? <Tag tone="warn">Sisa tagihan {rp(c.sisa)}</Tag> : null}
                </button>
              </li>
            ))}
          </ul>
        </DataState>
      </div>
      <form onSubmit={addQuick} className="mt-5 border-t border-line pt-4">
        <h3 className="mb-3 text-sm font-semibold">Tambah pelanggan cepat</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nama" htmlFor="cust-nama">
            <Input id="cust-nama" value={nama} onChange={(e) => setNama(e.target.value)} />
          </Field>
          <Field label="Nomor WhatsApp" htmlFor="cust-wa">
            <Input id="cust-wa" inputMode="tel" value={wa} onChange={(e) => setWa(e.target.value)} placeholder="08xx" />
          </Field>
        </div>
        {saveErr ? (
          <p role="alert" className="mt-2 text-sm text-bad">
            {saveErr}
          </p>
        ) : null}
        <Button type="submit" variant="primary" loading={saving} className="mt-3">
          Simpan & pilih
        </Button>
      </form>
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
          label="Jenis diskon"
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
          <MoneyInput value={val} onChange={setVal} aria-label="Diskon transaksi rupiah" autoFocus />
        ) : (
          <>
            <Input type="number" min={0} max={100} value={val || ""} onChange={(e) => setVal(Number(e.target.value) || 0)} aria-label="Diskon transaksi persen" className="num" autoFocus />
            <div className="flex flex-wrap gap-2">
              {[5, 10, 15, 20].map((p) => (
                <Button key={p} onClick={() => setVal(p)} className="min-h-10">
                  {p}%
                </Button>
              ))}
            </div>
          </>
        )}
        {isKasir ? <p className="text-xs text-muted">Batas diskon kasir {batas}%. Di atasnya perlu PIN Admin saat bayar.</p> : null}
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
    <Dialog open={open} onClose={onClose} title="Pakai Voucher" size="sm">
      <DataState
        loading={loading}
        error={error}
        empty={!rows.length}
        onRetry={load}
        emptyTitle="Belum ada voucher aktif"
        emptyText="Admin bisa membuat voucher di Dashboard, menu Pengaturan."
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
                  {v.kuota !== null ? <Tag tone={habis ? "bad" : "neutral"}>{habis ? "Kuota habis" : `Sisa ${v.kuota - v.terpakai}`}</Tag> : null}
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
    const t = computeTotals(pos.lines, pos.trxDiscount, pos.voucher);
    const { error } = await supabaseBrowser()
      .from("held_carts")
      .insert({
        label: label.trim() || pos.customer?.nama || `Keranjang ${rp(t.total)}`,
        data: { lines: pos.lines, customer: pos.customer, trxDiscount: pos.trxDiscount, voucher: pos.voucher, order: pos.order, catatan: pos.catatan },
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
          <Field label="Nama penanda (opsional)" htmlFor="hold-label" className="flex-1">
            <Input id="hold-label" value={label} onChange={(e) => setLabel(e.target.value)} placeholder={pos.customer?.nama ?? "Contoh: Bapak baju biru"} />
          </Field>
          <Button variant="primary" onClick={hold} loading={busy}>
            Simpan keranjang ini
          </Button>
        </div>
      ) : null}
      <DataState loading={loading} error={error} empty={!rows.length} onRetry={load} emptyTitle="Tidak ada transaksi tersimpan" rows={3}>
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

/* ===== Pesanan kacamata resep (KSR-19) ===== */
const EMPTY_RX = {
  od_sph: "",
  od_cyl: "",
  od_axis: "",
  od_add: "",
  os_sph: "",
  os_cyl: "",
  os_axis: "",
  os_add: "",
  pd: "",
};

export function rxSummary(r: Partial<Prescription>) {
  const eye = (s?: number | null, c?: number | null, a?: number | null) =>
    [s !== null && s !== undefined ? power(s) : "", c ? `C${power(c)}` : "", a ? `x${a}` : ""].filter(Boolean).join(" ") || "-";
  return `OD ${eye(r.od_sph, r.od_cyl, r.od_axis)} · OS ${eye(r.os_sph, r.os_cyl, r.os_axis)}${r.pd ? ` · PD ${r.pd}` : ""}`;
}

export function OrderDialog({ open, onClose, onNeedCustomer }: { open: boolean; onClose: () => void; onNeedCustomer: () => void }) {
  const { customer, order, setOrder } = usePos();
  const [list, setList] = useState<Prescription[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rxId, setRxId] = useState<string | "baru" | "">("");
  const [rx, setRx] = useState(EMPTY_RX);
  const [tanggal, setTanggal] = useState(todayWIB());
  const [sumber, setSumber] = useState<Prescription["sumber"]>("toko");
  const [estimasi, setEstimasi] = useState(addDays(todayWIB(), 3));
  const [catatanLab, setCatatanLab] = useState("");
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);

  async function load() {
    if (!customer) return;
    setLoading(true);
    setError(null);
    const { data, error } = await supabaseBrowser()
      .from("prescriptions")
      .select("*")
      .eq("customer_id", customer.id)
      .order("tanggal", { ascending: false })
      .limit(10);
    setLoading(false);
    if (error) return setError(errMsg(error));
    setList((data ?? []) as Prescription[]);
    setRxId(order?.prescription_id ?? (data?.[0]?.id ?? "baru"));
  }

  useEffect(() => {
    if (!open) return;
    setFormErr(null);
    if (order) {
      setEstimasi(order.estimasi_ambil);
      setCatatanLab(order.catatan_lab);
    }
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, customer?.id]);

  if (!open) return null;
  if (!customer)
    return (
      <Dialog open onClose={onClose} title="Pesanan Kacamata Resep" size="sm" footer={<Button variant="primary" onClick={onNeedCustomer}>Pilih pelanggan</Button>}>
        <p className="text-sm">Pesanan kacamata resep wajib memilih pelanggan dulu, supaya resep dan sisa tagihan tercatat atas namanya.</p>
      </Dialog>
    );

  const num = (s: string) => (s.trim() === "" ? null : Number(s.replace(",", ".")));
  async function save() {
    setFormErr(null);
    let prescriptionId: string | null = rxId && rxId !== "baru" ? rxId : null;
    let ringkasan = prescriptionId ? rxSummary(list.find((r) => r.id === prescriptionId) ?? {}) : "";
    if (rxId === "baru") {
      const payload = {
        customer_id: customer!.id,
        tanggal,
        sumber,
        od_sph: num(rx.od_sph),
        od_cyl: num(rx.od_cyl),
        od_axis: num(rx.od_axis),
        od_add: num(rx.od_add),
        os_sph: num(rx.os_sph),
        os_cyl: num(rx.os_cyl),
        os_axis: num(rx.os_axis),
        os_add: num(rx.os_add),
        pd: num(rx.pd),
      };
      if (Object.values(payload).some((v) => typeof v === "number" && Number.isNaN(v))) return setFormErr("Isi resep dengan angka, contoh -2.25.");
      for (const a of [payload.od_axis, payload.os_axis]) if (a !== null && (a < 0 || a > 180)) return setFormErr("AXIS harus 0 sampai 180.");
      setBusy(true);
      const { data, error } = await supabaseBrowser().from("prescriptions").insert(payload).select("*").single();
      setBusy(false);
      if (error) return setFormErr(errMsg(error));
      prescriptionId = data.id;
      ringkasan = rxSummary(data as Prescription);
    }
    setOrder({ prescription_id: prescriptionId, estimasi_ambil: estimasi, catatan_lab: catatanLab.trim(), ringkasan });
    onClose();
  }

  const rxInput = (k: keyof typeof EMPTY_RX, label: string) => (
    <Input
      aria-label={label}
      inputMode="decimal"
      value={rx[k]}
      onChange={(e) => setRx({ ...rx, [k]: e.target.value })}
      className="num min-h-10 px-2 text-center"
    />
  );

  return (
    <Dialog
      open
      onClose={onClose}
      title="Pesanan Kacamata Resep"
      size="lg"
      footer={
        <Button variant="primary" onClick={save} loading={busy}>
          Simpan pesanan
        </Button>
      }
    >
      <p className="mb-3 text-sm">
        Pelanggan: <strong>{customer.nama}</strong> {customer.whatsapp ? <span className="text-muted">({waDisplay(customer.whatsapp)})</span> : null}
      </p>
      <DataState loading={loading} error={error} empty={false} onRetry={load} emptyTitle="" rows={2}>
        <Field label="Resep" htmlFor="rx-pick">
          <Select id="rx-pick" value={rxId} onChange={(e) => setRxId(e.target.value)}>
            {list.map((r) => (
              <option key={r.id} value={r.id}>
                {fmtDate(r.tanggal)}: {rxSummary(r)}
              </option>
            ))}
            <option value="baru">Isi resep baru</option>
          </Select>
        </Field>
      </DataState>

      {rxId === "baru" ? (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[420px] text-sm">
            <thead>
              <tr className="text-xs text-muted">
                <th className="py-1 text-left font-semibold">Mata</th>
                <th className="py-1 font-semibold">SPH</th>
                <th className="py-1 font-semibold">CYL</th>
                <th className="py-1 font-semibold">AXIS</th>
                <th className="py-1 font-semibold">ADD</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row" className="py-1 pr-2 text-left font-medium">OD (Kanan)</th>
                <td className="p-1">{rxInput("od_sph", "SPH kanan")}</td>
                <td className="p-1">{rxInput("od_cyl", "CYL kanan")}</td>
                <td className="p-1">{rxInput("od_axis", "AXIS kanan")}</td>
                <td className="p-1">{rxInput("od_add", "ADD kanan")}</td>
              </tr>
              <tr>
                <th scope="row" className="py-1 pr-2 text-left font-medium">OS (Kiri)</th>
                <td className="p-1">{rxInput("os_sph", "SPH kiri")}</td>
                <td className="p-1">{rxInput("os_cyl", "CYL kiri")}</td>
                <td className="p-1">{rxInput("os_axis", "AXIS kiri")}</td>
                <td className="p-1">{rxInput("os_add", "ADD kiri")}</td>
              </tr>
            </tbody>
          </table>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            <Field label="PD (mm)" htmlFor="rx-pd">
              <Input id="rx-pd" inputMode="decimal" value={rx.pd} onChange={(e) => setRx({ ...rx, pd: e.target.value })} />
            </Field>
            <Field label="Tanggal periksa" htmlFor="rx-tgl">
              <Input id="rx-tgl" type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
            </Field>
            <Field label="Sumber resep" htmlFor="rx-sumber">
              <Select id="rx-sumber" value={sumber} onChange={(e) => setSumber(e.target.value as Prescription["sumber"])}>
                {Object.entries(SUMBER_RESEP).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
        </div>
      ) : null}

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Field label="Estimasi tanggal ambil" htmlFor="rx-ambil">
          <Input id="rx-ambil" type="date" value={estimasi} min={todayWIB()} onChange={(e) => setEstimasi(e.target.value)} />
        </Field>
        <Field label="Catatan untuk lab" htmlFor="rx-lab">
          <Input id="rx-lab" value={catatanLab} onChange={(e) => setCatatanLab(e.target.value)} />
        </Field>
      </div>
      {formErr ? (
        <p role="alert" className="mt-3 text-sm text-bad">
          {formErr}
        </p>
      ) : null}
    </Dialog>
  );
}
