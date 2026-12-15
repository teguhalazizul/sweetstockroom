"use client";

import { useEffect, useState } from "react";
import { Plus, Printer } from "lucide-react";
import { printTest } from "@/lib/print";
import {
  FONT,
  JENIS,
  KONEKSI,
  LEBAR,
  PRESETS,
  areaCetak,
  bisaLabel,
  bisaStruk,
  newPrinterId,
  savePrinterConfig,
  usePrinterConfig,
  type PrinterFont,
  type PrinterJenis,
  type PrinterKoneksi,
  type PrinterProfile,
} from "@/lib/printers";
import { Button, Card, Dialog, Field, Input, Select, Tag, cx, toast } from "@/components/ui";

/**
 * Daftar printer di PC ini. Dipakai di Pengaturan > Printer dan di layar kasir.
 * Printer bisa ditambah sesuka hati, lalu dipilih mana untuk struk dan mana untuk label.
 */
export function PrinterSettings({ compact = false }: { compact?: boolean }) {
  const cfg = usePrinterConfig();
  const [edit, setEdit] = useState<PrinterProfile | "baru" | null>(null);
  const strukList = cfg.printers.filter(bisaStruk);
  const labelList = cfg.printers.filter(bisaLabel);

  function pilih(kind: "struk" | "label", id: string) {
    savePrinterConfig({ ...cfg, [kind]: id || null });
    toast.ok(id ? "Printer dipilih untuk PC ini." : "Pilihan printer dilepas.");
  }

  function hapus(p: PrinterProfile) {
    if (!window.confirm(`Hapus printer ${p.nama} dari PC ini?`)) return;
    savePrinterConfig({ ...cfg, printers: cfg.printers.filter((x) => x.id !== p.id) });
    toast.ok(`Printer ${p.nama} dihapus.`);
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="rounded-[var(--radius-ui)] bg-cream px-4 py-3 text-sm text-muted">
        Pengaturan printer tersimpan di komputer dan browser ini saja. Setiap PC kasir mengatur printernya sendiri.
      </p>

      <div className={cx("grid gap-4", compact ? "" : "md:grid-cols-2")}>
        <Field label="Printer struk di PC ini" htmlFor="pr-struk" hint={strukList.length ? undefined : "Tambah printer struk dulu."}>
          <Select id="pr-struk" value={cfg.struk ?? ""} onChange={(e) => pilih("struk", e.target.value)}>
            <option value="">Belum dipilih (pakai lebar dari Pengaturan Struk)</option>
            {strukList.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nama} ({p.lebar} mm)
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Printer label di PC ini" htmlFor="pr-label" hint={labelList.length ? undefined : "Tambah printer label, misalnya Xprinter XP-420B."}>
          <Select id="pr-label" value={cfg.label ?? ""} onChange={(e) => pilih("label", e.target.value)}>
            <option value="">Belum dipilih (cetak di kertas biasa)</option>
            {labelList.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nama} ({p.lebar} mm)
              </option>
            ))}
          </Select>
        </Field>
      </div>

      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-heading">Daftar printer ({cfg.printers.length})</h2>
        <Button variant="primary" onClick={() => setEdit("baru")}>
          <Plus className="size-4" aria-hidden="true" />
          Tambah printer
        </Button>
      </div>

      {cfg.printers.length ? (
        <ul className={cx("grid gap-3", compact ? "" : "md:grid-cols-2")}>
          {cfg.printers.map((p) => (
            <li key={p.id} className="rounded-[var(--radius-ui)] border border-line bg-panel p-4">
              <div className="flex items-start gap-3">
                <Printer className="mt-0.5 size-5 shrink-0 text-muted" aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-heading">{p.nama}</p>
                  <p className="text-xs text-muted">
                    {p.model} · {KONEKSI[p.koneksi]}
                    {p.koneksi === "lan" && p.alamat ? ` ${p.alamat}` : ""}
                  </p>
                  <p className="mt-2 flex flex-wrap gap-1.5">
                    <Tag>{p.lebar} mm</Tag>
                    <Tag>{JENIS[p.jenis]}</Tag>
                    {p.salinan > 1 ? <Tag>{p.salinan} salinan</Tag> : null}
                    {cfg.struk === p.id ? <Tag tone="ok">Struk</Tag> : null}
                    {cfg.label === p.id ? <Tag tone="ok">Label</Tag> : null}
                  </p>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1">
                {bisaStruk(p) ? (
                  <Button variant="ghost" className="min-h-10" onClick={() => printTest(p.id)}>
                    Tes cetak
                  </Button>
                ) : null}
                <Button variant="ghost" className="min-h-10" onClick={() => setEdit(p)}>
                  Ubah
                </Button>
                <Button variant="ghost" className="min-h-10 text-bad" onClick={() => hapus(p)}>
                  Hapus
                </Button>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <Card>
          <p className="text-sm text-muted">Belum ada printer. Klik Tambah printer lalu pilih modelnya, misalnya Eppos EP5858L, IWARE IW-8220, atau Xprinter XP-420B.</p>
        </Card>
      )}

      {compact ? null : <Panduan />}

      <PrinterDialog printer={edit} onClose={() => setEdit(null)} />
    </div>
  );
}

function PrinterDialog({ printer, onClose }: { printer: PrinterProfile | "baru" | null; onClose: () => void }) {
  const cfg = usePrinterConfig();
  const [preset, setPreset] = useState(PRESETS[0].model);
  const [f, setF] = useState<Omit<PrinterProfile, "id">>(fromPreset(PRESETS[0]));
  const [err, setErr] = useState<string | null>(null);
  const baru = printer === "baru";

  useEffect(() => {
    if (!printer) return;
    setErr(null);
    if (printer === "baru") {
      setPreset(PRESETS[0].model);
      setF(fromPreset(PRESETS[0]));
    } else {
      setPreset(PRESETS.some((x) => x.model === printer.model) ? printer.model : "Lainnya");
      const { id: _id, ...rest } = printer;
      void _id;
      setF(rest);
    }
  }, [printer]);

  function gantiPreset(model: string) {
    setPreset(model);
    const p = PRESETS.find((x) => x.model === model) ?? PRESETS[PRESETS.length - 1];
    setF((o) => ({ ...fromPreset(p), nama: o.nama && !PRESETS.some((x) => x.model === o.nama) ? o.nama : p.model === "Lainnya" ? "" : p.model }));
  }

  function save() {
    if (!f.nama.trim()) return setErr("Nama printer wajib diisi.");
    if (!(f.lebar >= 40 && f.lebar <= 120)) return setErr("Lebar kertas antara 40 dan 120 mm.");
    const item: PrinterProfile = { ...f, nama: f.nama.trim(), alamat: f.alamat.trim(), id: baru || !printer ? newPrinterId() : printer.id };
    const printers = baru ? [...cfg.printers, item] : cfg.printers.map((p) => (p.id === item.id ? item : p));
    // Printer pertama langsung dipakai agar tidak perlu memilih lagi
    savePrinterConfig({
      printers,
      struk: cfg.struk ?? (bisaStruk(item) ? item.id : null),
      label: cfg.label ?? (bisaLabel(item) ? item.id : null),
    });
    toast.ok(`Printer ${item.nama} disimpan.`);
    onClose();
  }

  const info = PRESETS.find((x) => x.model === preset);

  return (
    <Dialog
      open={!!printer}
      onClose={onClose}
      title={baru ? "Tambah printer" : "Ubah printer"}
      size="sm"
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button variant="primary" onClick={save}>
            Simpan printer
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Model printer" htmlFor="pd-model" hint={info?.catatan}>
          <Select id="pd-model" value={preset} onChange={(e) => gantiPreset(e.target.value)}>
            {PRESETS.map((p) => (
              <option key={p.model} value={p.model}>
                {p.model}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Nama printer" htmlFor="pd-nama" hint="Nama bebas, misalnya Printer Kasir Depan.">
          <Input id="pd-nama" value={f.nama} onChange={(e) => setF({ ...f, nama: e.target.value })} />
        </Field>
        {preset === "Lainnya" ? (
          <Field label="Nama model" htmlFor="pd-model-l">
            <Input id="pd-model-l" value={f.model === "Lainnya" ? "" : f.model} onChange={(e) => setF({ ...f, model: e.target.value || "Lainnya" })} />
          </Field>
        ) : null}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Dipakai untuk" htmlFor="pd-jenis">
            <Select id="pd-jenis" value={f.jenis} onChange={(e) => setF({ ...f, jenis: e.target.value as PrinterJenis })}>
              {Object.entries(JENIS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Koneksi" htmlFor="pd-kon">
            <Select id="pd-kon" value={f.koneksi} onChange={(e) => setF({ ...f, koneksi: e.target.value as PrinterKoneksi })}>
              {Object.entries(KONEKSI).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        {f.koneksi === "lan" ? (
          <Field label="Alamat IP printer" htmlFor="pd-ip" hint="Catatan saja. Printer LAN tetap dipasang lewat Add Printer di Windows dengan alamat IP ini.">
            <Input id="pd-ip" value={f.alamat} onChange={(e) => setF({ ...f, alamat: e.target.value })} placeholder="Contoh: 192.168.1.87" inputMode="decimal" />
          </Field>
        ) : null}
        <div className="grid grid-cols-3 gap-3">
          <Field label="Lebar kertas" htmlFor="pd-lebar" hint={`Area cetak ${areaCetak(f.lebar)} mm`}>
            <Select id="pd-lebar" value={String(f.lebar)} onChange={(e) => setF({ ...f, lebar: Number(e.target.value) })}>
              {[...new Set([...LEBAR, f.lebar])].map((w) => (
                <option key={w} value={w}>
                  {w} mm
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Huruf" htmlFor="pd-font">
            <Select id="pd-font" value={f.font} onChange={(e) => setF({ ...f, font: e.target.value as PrinterFont })}>
              {Object.entries(FONT).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Salinan" htmlFor="pd-salin">
            <Select id="pd-salin" value={String(f.salinan)} onChange={(e) => setF({ ...f, salinan: Number(e.target.value) })}>
              {[1, 2, 3].map((n) => (
                <option key={n} value={n}>
                  {n}x
                </option>
              ))}
            </Select>
          </Field>
        </div>
        {err ? (
          <p role="alert" className="text-sm text-bad">
            {err}
          </p>
        ) : null}
      </div>
    </Dialog>
  );
}

function fromPreset(p: (typeof PRESETS)[number]): Omit<PrinterProfile, "id"> {
  return { nama: p.model === "Lainnya" ? "" : p.model, model: p.model, jenis: p.jenis, koneksi: p.koneksi, alamat: "", lebar: p.lebar, font: "normal", salinan: 1 };
}

function Panduan() {
  return (
    <Card title="Cara menghubungkan printer">
      <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm">
        <li>
          Pasang driver printer di Windows (dari CD atau situs resmi pabrik). Untuk <b>IWARE IW-8220 via LAN</b>, buka Windows Settings, Printers, Add printer, lalu pilih alamat IP
          printer (TCP/IP port 9100).
        </li>
        <li>
          Di driver, atur ukuran kertas sesuai printer: <b>58 mm</b> untuk Eppos EP5858L, <b>80 mm</b> untuk IWARE IW-8220, dan ukuran stiker label untuk Xprinter XP-420B.
        </li>
        <li>Tambah printer di halaman ini, pilih untuk struk atau label, lalu klik Tes cetak. Di dialog cetak Chrome, pilih printernya dan set Margins ke None.</li>
        <li>
          Agar struk langsung tercetak tanpa dialog, jalankan Chrome kasir dengan tambahan <code className="rounded bg-cream px-1">--kiosk-printing</code> di shortcut Chrome. Chrome akan
          mencetak ke printer default, jadi jadikan printer struk sebagai printer default Windows di PC kasir.
        </li>
      </ol>
    </Card>
  );
}
