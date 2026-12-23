"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Upload } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { uploadPhoto } from "@/lib/image";
import { fmtDateTime, normalizeWa, rp, waDisplay } from "@/lib/format";
import type { PaymentMethod, Role, StoreSettings, Voucher } from "@/lib/types";
import { Button, Card, DataState, Dialog, ErrorState, Field, Input, LoadingRows, MoneyInput, Segmented, Select, Tag, Textarea, Toggle, cx, toast, td, tdR, th, thR, Table } from "@/components/ui";
import { useAccess } from "@/components/access";
import { PageHead, Shell } from "@/components/dash/page-head";
import { PrinterSettings } from "@/components/printer-settings";
import { changeMyEmail } from "./staff/actions";

/** Bagian pengaturan; setiap bagian punya submenu sendiri di sidebar (?tab=...) */
const SECTIONS = [
  { value: "profil", label: "Profil", crumbs: ["Pengaturan"] },
  { value: "toko", label: "Toko Fisik", crumbs: ["Pengaturan", "Toko"] },
  { value: "struk", label: "Struk", crumbs: ["Pengaturan", "Toko"] },
  { value: "printer", label: "Printer", crumbs: ["Pengaturan", "Toko"] },
  { value: "sistem", label: "Sistem", crumbs: ["Pengaturan", "Toko"] },
  { value: "poin", label: "Poin Pelanggan", crumbs: ["Pengaturan", "Toko"] },
  { value: "metode", label: "Metode Pembayaran", crumbs: ["Pengaturan", "Pembayaran"] },
  { value: "diskon", label: "Batas Diskon", crumbs: ["Pengaturan", "Pembayaran"] },
  { value: "pajak", label: "Pajak", crumbs: ["Pengaturan", "Pembayaran"] },
  { value: "pembulatan", label: "Pembulatan", crumbs: ["Pengaturan", "Pembayaran"] },
  // Voucher dibuka dari Database > Diskon
  { value: "voucher", label: "Diskon", crumbs: ["Database"] },
  { value: "shift", label: "Shift Kasir", crumbs: ["Pengaturan", "Manajemen User"] },
] as const;
type Tab = (typeof SECTIONS)[number]["value"];
/** Tautan lama: ?tab=kasir dulu berisi batas diskon, shift, dan PIN */
const ALIAS: Record<string, Tab> = { kasir: "diskon" };
const toTab = (v: string | null): Tab | null => (v ? (ALIAS[v] ?? SECTIONS.find((t) => t.value === v)?.value ?? null) : null);

export function Settings({ initialTab }: { initialTab: string }) {
  // Sidebar berpindah bagian lewat ?tab=, jadi bagian aktif selalu dibaca dari URL
  const tab = toTab(useSearchParams().get("tab")) ?? toTab(initialTab) ?? "toko";
  const sec = SECTIONS.find((t) => t.value === tab)!;
  const [s, setS] = useState<StoreSettings | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setError(null);
    const { data, error } = await supabaseBrowser().from("store_settings").select("*").eq("id", 1).single();
    if (error) return setError(errMsg(error));
    setS(data as StoreSettings);
  }
  useEffect(() => {
    void load();
  }, []);

  return (
    <Shell>
      <PageHead title={sec.label} crumbs={[...sec.crumbs]} />
      {tab === "profil" ? (
        <ProfileTab />
      ) : tab === "metode" ? (
        <MethodsTab />
      ) : tab === "voucher" ? (
        <VouchersTab />
      ) : tab === "pajak" ? (
        <TaxesTab />
      ) : tab === "printer" ? (
        <PrinterSettings />
      ) : tab === "sistem" ? (
        <SystemTab />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : !s ? (
        <LoadingRows rows={4} />
      ) : tab === "toko" ? (
        <StoreTab s={s} onSaved={setS} />
      ) : tab === "struk" ? (
        <ReceiptTab s={s} onSaved={setS} />
      ) : tab === "diskon" ? (
        <DiscountTab s={s} onSaved={setS} />
      ) : tab === "poin" ? (
        <PointsTab s={s} onSaved={setS} />
      ) : tab === "pembulatan" ? (
        <RoundingTab s={s} onSaved={setS} />
      ) : (
        <ShiftTab s={s} onSaved={setS} />
      )}
    </Shell>
  );
}

async function saveSettings(patch: Partial<StoreSettings>) {
  const { data, error } = await supabaseBrowser().from("store_settings").update(patch).eq("id", 1).select("*").single();
  if (error) throw error;
  return data as StoreSettings;
}

function UploadButton({ label, onFile, busy }: { label: string; onFile: (f: File) => void; busy: boolean }) {
  return (
    <label className={cx("inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-[var(--radius-ui)] border border-line-strong bg-panel px-4 text-sm font-medium hv", busy && "opacity-50")}>
      <Upload className="size-4" aria-hidden="true" />
      {busy ? "Mengunggah..." : label}
      <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
    </label>
  );
}

function StoreTab({ s, onSaved }: { s: StoreSettings; onSaved: (s: StoreSettings) => void }) {
  const [f, setF] = useState({ nama_toko: s.nama_toko, alamat: s.alamat ?? "", whatsapp: s.whatsapp ? waDisplay(s.whatsapp) : "", instagram: s.instagram ?? "", logo_url: s.logo_url });
  const [busy, setBusy] = useState(false);
  const [up, setUp] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!f.nama_toko.trim()) return toast.bad("Nama toko wajib diisi.");
    setBusy(true);
    try {
      onSaved(
        await saveSettings({
          nama_toko: f.nama_toko.trim(),
          alamat: f.alamat.trim() || null,
          whatsapp: normalizeWa(f.whatsapp) || null,
          instagram: f.instagram.trim().replace(/^@/, "") || null,
          logo_url: f.logo_url,
        }),
      );
      toast.ok("Info toko disimpan.");
    } catch (err) {
      toast.bad(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  async function onLogo(file: File) {
    setUp(true);
    try {
      setF((x) => ({ ...x, logo_url: null }));
      const url = await uploadPhoto(file, "toko");
      setF((x) => ({ ...x, logo_url: url }));
    } catch (err) {
      toast.bad(errMsg(err));
    } finally {
      setUp(false);
    }
  }

  return (
    <Card className="max-w-2xl">
      <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
        <Field label="Nama Toko" htmlFor="t-nama" className="sm:col-span-2">
          <Input id="t-nama" value={f.nama_toko} onChange={(e) => setF({ ...f, nama_toko: e.target.value })} />
        </Field>
        <Field label="Alamat" htmlFor="t-alamat" className="sm:col-span-2">
          <Textarea id="t-alamat" value={f.alamat} onChange={(e) => setF({ ...f, alamat: e.target.value })} />
        </Field>
        <Field label="WhatsApp Toko" htmlFor="t-wa">
          <Input id="t-wa" inputMode="tel" value={f.whatsapp} onChange={(e) => setF({ ...f, whatsapp: e.target.value })} placeholder="0812-xxxx-xxxx" />
        </Field>
        <Field label="Instagram" htmlFor="t-ig">
          <Input id="t-ig" value={f.instagram} onChange={(e) => setF({ ...f, instagram: e.target.value })} placeholder="tanpa @" />
        </Field>
        <div className="flex flex-col gap-2 sm:col-span-2">
          <span className="text-sm font-medium">Logo Di Struk Dan Invoice</span>
          {f.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={f.logo_url} alt="Logo toko" className="h-14 w-auto self-start rounded border border-line object-contain p-1" />
          ) : (
            <p className="text-sm text-muted">Belum ada logo sendiri. Struk memakai simbol Sweet Stockroom, invoice memakai logo lengkap.</p>
          )}
          <div className="flex gap-2">
            <UploadButton label={f.logo_url ? "Ganti Logo" : "Unggah Logo"} onFile={onLogo} busy={up} />
            {f.logo_url ? <Button variant="ghost" onClick={() => setF({ ...f, logo_url: null })}>Hapus Logo</Button> : null}
          </div>
        </div>
        <div className="sm:col-span-2">
          <Button type="submit" variant="primary" loading={busy}>Simpan</Button>
        </div>
      </form>
    </Card>
  );
}

function ReceiptTab({ s, onSaved }: { s: StoreSettings; onSaved: (s: StoreSettings) => void }) {
  const [ukuran, setUkuran] = useState<"58" | "80">(s.ukuran_kertas);
  const [footer, setFooter] = useState(s.footer_struk ?? "");
  const [rek, setRek] = useState({ rekening_no: s.rekening_no ?? "", rekening_nama: s.rekening_nama ?? "", rekening_bank: s.rekening_bank ?? "" });
  const [busy, setBusy] = useState(false);
  async function save() {
    setBusy(true);
    try {
      onSaved(await saveSettings({
          ukuran_kertas: ukuran,
          footer_struk: footer.trim() || null,
          rekening_no: rek.rekening_no.trim() || null,
          rekening_nama: rek.rekening_nama.trim() || null,
          rekening_bank: rek.rekening_bank.trim() || null,
        }),
      );
      toast.ok("Pengaturan struk disimpan.");
    } catch (err) {
      toast.bad(errMsg(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_auto]">
      <Card>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">Lebar kertas bawaan</span>
            <Segmented label="Lebar Kertas" value={ukuran} onChange={setUkuran} options={[{ value: "58", label: "58 mm" }, { value: "80", label: "80 mm" }]} />
            <p className="text-xs text-muted">
              Dipakai bila PC belum memilih printer. Atur printer per PC di{" "}
              <Link href="/dashboard/pengaturan?tab=printer" className="font-medium text-ink underline underline-offset-2 hover:decoration-2 hover:text-hover">
                Pengaturan Printer
              </Link>
              .
            </p>
          </div>
          <Field label="Teks Di Bawah Struk" htmlFor="s-footer" hint="Contoh: kebijakan garansi atau ucapan terima kasih.">
            <Textarea id="s-footer" value={footer} onChange={(e) => setFooter(e.target.value)} rows={4} />
          </Field>
          <fieldset className="grid gap-3 sm:grid-cols-2">
            <legend className="mb-1.5 text-sm font-medium">Info Pembayaran Di Invoice</legend>
            <Field label="Bank" htmlFor="s-rek-bank" className="sm:col-span-2">
              <Input id="s-rek-bank" value={rek.rekening_bank} onChange={(e) => setRek({ ...rek, rekening_bank: e.target.value })} placeholder="Contoh: Bank Central Asia (BCA)" />
            </Field>
            <Field label="No. Rekening" htmlFor="s-rek-no">
              <Input id="s-rek-no" inputMode="numeric" value={rek.rekening_no} onChange={(e) => setRek({ ...rek, rekening_no: e.target.value })} />
            </Field>
            <Field label="Nama Akun" htmlFor="s-rek-nama">
              <Input id="s-rek-nama" value={rek.rekening_nama} onChange={(e) => setRek({ ...rek, rekening_nama: e.target.value })} />
            </Field>
            <p className="text-xs text-muted sm:col-span-2">Tampil di bagian bawah invoice. Kosongkan bila tidak ingin ditampilkan.</p>
          </fieldset>
          <div>
            <Button variant="primary" onClick={save} loading={busy}>Simpan</Button>
          </div>
        </div>
      </Card>
      <div>
        <p className="mb-2 text-xs text-muted">Pratinjau tata letak (isi transaksi contoh)</p>
        <div className={cx("mx-auto border border-line bg-white px-3 py-4 font-mono text-[11px] leading-snug shadow-[0_2px_8px_rgb(0_0_0/0.08)]", ukuran === "58" ? "w-[220px]" : "w-[300px]")}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={s.logo_url ?? "/logo-simbol.svg"} alt="" className="mx-auto mb-2 h-9 w-auto object-contain" />
          {s.logo_url ? null : <p className="text-center lowercase">{s.nama_toko}</p>}
          {s.alamat ? <p className="text-center">{s.alamat}</p> : null}
          <div className="my-2 border-t border-dashed border-black" />
          <p>No. SS-20261206-4827</p>
          <div className="my-2 border-t border-dashed border-black" />
          <div className="flex justify-between"><span>Contoh produk x1</span><span>{rp(250000)}</span></div>
          <div className="my-2 border-t border-dashed border-black" />
          <div className="flex justify-between font-bold"><span>TOTAL</span><span>{rp(250000)}</span></div>
          {footer.trim() ? (
            <>
              <div className="my-2 border-t border-dashed border-black" />
              <p className="whitespace-pre-line text-center">{footer}</p>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function DiscountTab({ s, onSaved }: { s: StoreSettings; onSaved: (s: StoreSettings) => void }) {
  const [batas, setBatas] = useState(String(Number(s.batas_diskon)));
  const [busy, setBusy] = useState(false);

  async function saveBatas() {
    const n = Number(batas.replace(",", "."));
    if (!Number.isFinite(n) || n < 0 || n > 100) return toast.bad("Batas diskon 0 sampai 100 persen.");
    setBusy(true);
    try {
      onSaved(await saveSettings({ batas_diskon: n }));
      toast.ok("Batas diskon disimpan.");
    } catch (err) {
      toast.bad(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Batas Diskon Kasir" className="max-w-2xl">
      <div className="flex flex-col gap-4">
        <Field label="Batas Diskon (%)" htmlFor="k-batas" hint="Diskon di atas batas ini butuh PIN persetujuan Owner. PIN diatur di menu Profil.">
          <div className="flex gap-2">
            <Input id="k-batas" inputMode="decimal" className="num w-28" value={batas} onChange={(e) => setBatas(e.target.value)} />
            <Button onClick={saveBatas} loading={busy}>Simpan</Button>
          </div>
        </Field>
      </div>
    </Card>
  );
}

/** Pembulatan total di kasir (kolom store_settings.pembulatan dari migrasi 20261218000001) */
function RoundingTab({ s, onSaved }: { s: StoreSettings; onSaved: (s: StoreSettings) => void }) {
  const [step, setStep] = useState(String(s.pembulatan ?? 0));
  const [mode, setMode] = useState<NonNullable<StoreSettings["pembulatan_mode"]>>(s.pembulatan_mode ?? "bawah");
  const [busy, setBusy] = useState(false);
  const belumSiap = s.pembulatan === undefined;
  const n = Number(step);
  const contoh = 123_456;
  const hasil = n > 0 ? (mode === "atas" ? Math.ceil : mode === "terdekat" ? Math.round : Math.floor)(contoh / n) * n : contoh;

  async function save() {
    setBusy(true);
    try {
      onSaved(await saveSettings({ pembulatan: n, pembulatan_mode: mode }));
      toast.ok(n ? "Pembulatan disimpan." : "Pembulatan dimatikan.");
    } catch (err) {
      toast.bad(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Pembulatan Total Transaksi" className="max-w-2xl">
      {belumSiap ? (
        <p className="text-sm text-warn">Pembulatan aktif setelah pembaruan database (migrasi pembulatan) dijalankan.</p>
      ) : (
        <div className="flex flex-col gap-4">
          <Field label="Bulatkan Ke Kelipatan" htmlFor="r-step" hint="Kasir tetap bisa mematikan pembulatan per transaksi lewat centang Pembulatan di keranjang.">
            <Select id="r-step" value={step} onChange={(e) => setStep(e.target.value)} className="w-48">
              <option value="0">Tidak Dibulatkan</option>
              <option value="100">Rp100</option>
              <option value="500">Rp500</option>
              <option value="1000">Rp1.000</option>
            </Select>
          </Field>
          <Field label="Arah Pembulatan" htmlFor="r-mode" hint="Terdekat dengan kelipatan Rp100: Rp21.520 jadi Rp21.500, Rp21.490 jadi Rp21.500.">
            <Select id="r-mode" value={mode} onChange={(e) => setMode(e.target.value as typeof mode)} className="w-48" disabled={!n}>
              <option value="bawah">Ke Bawah</option>
              <option value="terdekat">Terdekat (Naik Atau Turun)</option>
              <option value="atas">Ke Atas</option>
            </Select>
          </Field>
          <p className="text-sm text-muted">
            Contoh: total {rp(contoh)} menjadi <span className="num font-medium text-ink">{rp(hasil)}</span>.
          </p>
          <div>
            <Button variant="primary" onClick={save} loading={busy}>Simpan</Button>
          </div>
        </div>
      )}
    </Card>
  );
}

function PointsTab({ s, onSaved }: { s: StoreSettings; onSaved: (s: StoreSettings) => void }) {
  const [aktif, setAktif] = useState(s.poin_aktif);
  const [per, setPer] = useState(Number(s.poin_per_belanja));
  const [nilai, setNilai] = useState(Number(s.poin_nilai));
  const [bulan, setBulan] = useState(String(s.poin_masa_berlaku ?? 0));
  const [busy, setBusy] = useState(false);

  async function save() {
    if (nilai <= 0) return toast.bad("Nilai 1 poin harus lebih dari Rp0.");
    setBusy(true);
    try {
      onSaved(await saveSettings({ poin_aktif: aktif, poin_per_belanja: Math.max(0, per), poin_nilai: nilai, poin_masa_berlaku: Number(bulan) }));
      toast.ok("Pengaturan poin disimpan.");
    } catch (err) {
      toast.bad(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Poin Pelanggan" className="max-w-2xl">
      <div className="flex flex-col gap-5">
        <Toggle
          checked={aktif}
          onChange={setAktif}
          label="Aktifkan Poin"
          description="Pelanggan terdaftar mengumpulkan poin dari belanja dan bisa menukarnya sebagai potongan di kasir."
        />
        <Field label="Poin Dari Nilai Belanja" htmlFor="p-per" hint={per > 0 ? `Tiap belanja ${rp(per)} dapat 1 poin. Belanja ${rp(per * 10)} dapat 10 poin.` : "Isi 0 bila poin hanya dari barang berpoin."}>
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted">Tiap belanja</span>
            <MoneyInput id="p-per" value={per} onChange={setPer} className="w-40" />
            <span className="text-muted">= 1 poin</span>
          </div>
        </Field>
        <Field label="Nilai Tukar Poin" htmlFor="p-nilai" hint={`100 poin = potongan ${rp(nilai * 100)}.`}>
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted">1 poin =</span>
            <MoneyInput id="p-nilai" value={nilai} onChange={setNilai} className="w-40" />
          </div>
        </Field>
        <Field
          label="Masa Berlaku Poin"
          htmlFor="p-masa"
          hint={
            Number(bulan) > 0
              ? `Poin hangus bila pelanggan tidak mendapat poin baru selama ${bulan} bulan. Pengecekan berjalan otomatis setiap hari.`
              : "Poin tidak pernah hangus."
          }
        >
          <Select id="p-masa" value={bulan} onChange={(e) => setBulan(e.target.value)} className="w-56">
            <option value="0">Tidak Hangus</option>
            {[3, 6, 12, 18, 24].map((n) => (
              <option key={n} value={n}>
                {n} Bulan
              </option>
            ))}
          </Select>
        </Field>
        {Number(bulan) > 0 && Number(bulan) !== Number(s.poin_masa_berlaku ?? 0) ? (
          <p role="note" className="rounded-[var(--radius-st-md)] border border-info bg-info-bg px-3 py-2 text-sm text-ink">
            Setelah disimpan, poin pelanggan yang sudah lewat {bulan} bulan tanpa poin baru akan hangus saat pengecekan berikutnya. Cek dulu daftarnya di{" "}
            <Link href="/dashboard/laporan/poin/kedaluwarsa" className="font-medium underline underline-offset-2 hover:text-hover">
              Laporan Poin Kedaluwarsa
            </Link>
            .
          </p>
        ) : null}
        <p className="text-sm text-muted">
          Barang tertentu bisa diberi poin tambahan per unit lewat kolom <strong className="font-medium text-heading">Point Yang Didapatkan</strong> di form barang. Poin dihitung dari total setelah diskon.
        </p>
        <div>
          <Button variant="primary" onClick={save} loading={busy}>
            Simpan
          </Button>
        </div>
      </div>
    </Card>
  );
}

function ShiftTab({ s, onSaved }: { s: StoreSettings; onSaved: (s: StoreSettings) => void }) {
  async function toggleShift(v: boolean) {
    try {
      onSaved(await saveSettings({ shift_aktif: v }));
      toast.ok(v ? "Kasir wajib buka shift sebelum transaksi." : "Shift dimatikan.");
    } catch (err) {
      toast.bad(errMsg(err));
    }
  }
  return (
    <Card title="Shift Kasir" className="max-w-2xl">
      <div className="flex flex-col gap-4">
        <Toggle checked={s.shift_aktif} onChange={toggleShift} label="Wajib Buka Shift" description="Kasir mengisi kas awal sebelum transaksi dan menutup shift dengan hitung uang laci." />
        <p className="text-sm text-muted">
          Rekap setiap shift ada di{" "}
          <Link href="/dashboard/laporan?tab=shift" className="font-medium text-ink underline underline-offset-2 hover:decoration-2 hover:text-hover">
            Laporan &gt; Shift Kasir
          </Link>
          .
        </p>
      </div>
    </Card>
  );
}

/** Owner atau nama peran user; "Staf" hanya cadangan bila peran belum terpasang */
const ROLE_LABEL: Record<Role, string> = { owner: "Owner", admin: "Staf", kasir: "Kasir" };

/** Akun yang sedang masuk: nama, password, dan PIN persetujuan */
function ProfileTab() {
  const access = useAccess();
  const [me, setMe] = useState<{ id: string; nama: string; email: string; role: Role } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nama, setNama] = useState("");
  const [namaBusy, setNamaBusy] = useState(false);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [pinBusy, setPinBusy] = useState(false);
  const [hasPin, setHasPin] = useState(false);
  const [emailBaru, setEmailBaru] = useState("");
  const [emailPw, setEmailPw] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);

  async function load() {
    setError(null);
    const sb = supabaseBrowser();
    const { data } = await sb.auth.getUser();
    if (!data.user) return setError("Sesi berakhir. Silakan masuk lagi.");
    const { data: p, error } = await sb.from("profiles").select("id,nama,email,role,pin_hash").eq("id", data.user.id).single();
    if (error) return setError(errMsg(error));
    setMe({ id: p.id, nama: p.nama, email: p.email ?? data.user.email ?? "", role: p.role as Role });
    setNama(p.nama);
    setHasPin(!!p.pin_hash);
  }
  useEffect(() => {
    void load();
  }, []);

  async function saveNama(e: React.FormEvent) {
    e.preventDefault();
    if (!me) return;
    if (!nama.trim()) return toast.bad("Nama wajib diisi.");
    setNamaBusy(true);
    const { error } = await supabaseBrowser().rpc("update_user", { p_id: me.id, p_nama: nama.trim(), p_role: me.role, p_aktif: true });
    setNamaBusy(false);
    if (error) return toast.bad(errMsg(error));
    setMe({ ...me, nama: nama.trim() });
    toast.ok("Nama disimpan. Muat ulang halaman untuk melihatnya di sidebar.");
  }

  async function savePassword(e: React.FormEvent) {
    e.preventDefault();
    if (pw.length < 8) return toast.bad("Password minimal 8 karakter.");
    if (pw !== pw2) return toast.bad("Konfirmasi password tidak sama.");
    setPwBusy(true);
    const { error } = await supabaseBrowser().auth.updateUser({ password: pw });
    setPwBusy(false);
    if (error) return toast.bad(errMsg(error));
    setPw("");
    setPw2("");
    toast.ok("Password diganti.");
  }

  async function saveEmail(e: React.FormEvent) {
    e.preventDefault();
    if (!me) return;
    setEmailBusy(true);
    const r = await changeMyEmail({ email: emailBaru, password: emailPw });
    if (r.ok) await supabaseBrowser().auth.refreshSession();
    setEmailBusy(false);
    if (!r.ok) return toast.bad(r.error);
    const baru = emailBaru.trim().toLowerCase();
    setMe({ ...me, email: baru });
    setEmailBaru("");
    setEmailPw("");
    toast.ok(`Email diganti. Mulai sekarang masuk dengan ${baru}.`);
  }

  async function savePin(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{6}$/.test(pin)) return toast.bad("PIN harus 6 digit angka.");
    if (pin !== pin2) return toast.bad("Konfirmasi PIN tidak sama.");
    setPinBusy(true);
    const { error } = await supabaseBrowser().rpc("set_my_pin", { p_pin: pin });
    setPinBusy(false);
    if (error) return toast.bad(errMsg(error));
    setPin("");
    setPin2("");
    setHasPin(true);
    toast.ok("PIN persetujuan disimpan.");
  }

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!me) return <LoadingRows rows={4} />;

  return (
    <div className="grid max-w-4xl gap-4 md:grid-cols-2">
      <Card title="Data Akun" className="md:col-span-2">
        <form onSubmit={saveNama} className="grid gap-4 sm:grid-cols-2">
          <Field label="Nama" htmlFor="p-nama">
            <Input id="p-nama" value={nama} onChange={(e) => setNama(e.target.value)} autoComplete="name" />
          </Field>
          <Field
            label="Email"
            htmlFor="p-email"
            hint={me.role === "owner" ? "Email dipakai untuk masuk. Ganti lewat kartu Ganti email." : "Email dipakai untuk masuk. Minta Owner bila perlu diganti."}
          >
            <Input id="p-email" value={me.email} readOnly className="bg-cream text-muted" />
          </Field>
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
            <span className="text-sm text-muted">Role:</span>
            <Tag tone={me.role === "owner" ? "ink" : "neutral"}>{me.role === "owner" ? "Owner" : (access.peran ?? ROLE_LABEL[me.role])}</Tag>
            <Button type="submit" variant="primary" loading={namaBusy} className="ml-auto">
              Simpan Nama
            </Button>
          </div>
        </form>
      </Card>
      <Card title="Ganti Password">
        <form onSubmit={savePassword} className="flex flex-col gap-4">
          <Field label="Password Baru" htmlFor="p-pw" hint="Minimal 8 karakter.">
            <Input id="p-pw" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
          </Field>
          <Field label="Ulangi Password" htmlFor="p-pw2">
            <Input id="p-pw2" type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />
          </Field>
          <div>
            <Button type="submit" variant="primary" loading={pwBusy}>Simpan Password</Button>
          </div>
        </form>
      </Card>
      {me.role === "owner" ? (
        <Card title="Ganti Email">
          <form onSubmit={saveEmail} className="flex flex-col gap-4">
            <Field label="Email Baru" htmlFor="p-email-baru">
              <Input id="p-email-baru" type="email" autoComplete="email" value={emailBaru} onChange={(e) => setEmailBaru(e.target.value)} />
            </Field>
            <Field label="Password Saat Ini" htmlFor="p-email-pw" hint="Untuk memastikan ini memang Anda.">
              <Input id="p-email-pw" type="password" autoComplete="current-password" value={emailPw} onChange={(e) => setEmailPw(e.target.value)} />
            </Field>
            <div>
              <Button type="submit" variant="primary" loading={emailBusy}>Simpan Email</Button>
            </div>
          </form>
        </Card>
      ) : null}
      {me.role === "owner" ? (
      <Card title="PIN Persetujuan">
        <form onSubmit={savePin} className="flex flex-col gap-4">
          <p className="text-sm text-muted">
            Dipakai saat kasir memberi diskon melebihi batas. {hasPin ? "PIN Anda sudah diatur; isi untuk menggantinya." : "Anda belum punya PIN."}
          </p>
          <Field label="PIN Baru (6 Digit)" htmlFor="k-pin">
            <Input id="k-pin" type="password" inputMode="numeric" maxLength={6} autoComplete="new-password" className="num" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
          </Field>
          <Field label="Ulangi PIN" htmlFor="k-pin2">
            <Input id="k-pin2" type="password" inputMode="numeric" maxLength={6} autoComplete="new-password" className="num" value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, ""))} />
          </Field>
          <div>
            <Button type="submit" variant="primary" loading={pinBusy}>Simpan PIN</Button>
          </div>
        </form>
      </Card>
      ) : null}
    </div>
  );
}

const TIPE_METODE: Record<PaymentMethod["tipe"], string> = { tunai: "Tunai", qris: "QRIS", transfer: "Transfer", edc: "EDC (kartu)" };

function MethodsTab() {
  const [rows, setRows] = useState<PaymentMethod[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<Partial<PaymentMethod> | null>(null);
  const [busy, setBusy] = useState(false);
  const [up, setUp] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    const { data, error } = await supabaseBrowser().from("payment_methods").select("*").order("urutan");
    setLoading(false);
    if (error) return setError(errMsg(error));
    setRows(data as PaymentMethod[]);
  }
  useEffect(() => {
    void load();
  }, []);

  async function toggle(m: PaymentMethod, aktif: boolean) {
    const { error } = await supabaseBrowser().from("payment_methods").update({ aktif }).eq("id", m.id);
    if (error) return toast.bad(errMsg(error));
    setRows((r) => r.map((x) => (x.id === m.id ? { ...x, aktif } : x)));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!edit?.nama?.trim()) return toast.bad("Nama metode wajib diisi.");
    setBusy(true);
    const payload = { nama: edit.nama.trim(), tipe: edit.tipe ?? "transfer", info: edit.info?.trim() || null, gambar_url: edit.gambar_url ?? null, urutan: Number(edit.urutan ?? rows.length + 1), aktif: edit.aktif ?? true };
    const sb = supabaseBrowser();
    const { error } = edit.id ? await sb.from("payment_methods").update(payload).eq("id", edit.id) : await sb.from("payment_methods").insert(payload);
    setBusy(false);
    if (error) return toast.bad(errMsg(error));
    toast.ok("Metode pembayaran disimpan.");
    setEdit(null);
    void load();
  }

  async function onImage(file: File) {
    setUp(true);
    try {
      const url = await uploadPhoto(file, "metode");
      setEdit((x) => ({ ...x, gambar_url: url }));
    } catch (err) {
      toast.bad(errMsg(err));
    } finally {
      setUp(false);
    }
  }

  return (
    <>
      <div className="mb-3 flex justify-end">
        <Button variant="primary" onClick={() => setEdit({ tipe: "transfer", aktif: true, urutan: rows.length + 1 })}>Tambah Metode</Button>
      </div>
      <DataState loading={loading} error={error} empty={!rows.length} onRetry={load} emptyTitle="Belum Ada Metode Pembayaran">
        <Table>
          <thead>
            <tr>
              <th className={thR}>Urutan</th>
              <th className={th}>Nama</th>
              <th className={th}>Jenis</th>
              <th className={th}>Info Untuk Kasir</th>
              <th className={th}>Aktif</th>
              <th className={th}><span className="sr-only">Aksi</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.id} className={m.aktif ? "" : "text-muted"}>
                <td className={tdR}>{m.urutan}</td>
                <td className={td}>{m.nama}</td>
                <td className={td}>{TIPE_METODE[m.tipe]}</td>
                <td className={td}>
                  {m.info ?? "-"} {m.gambar_url ? <Tag>Ada Gambar QR</Tag> : m.tipe === "qris" ? <Tag tone="warn">Gambar QRIS Belum Diunggah</Tag> : null}
                </td>
                <td className={td}>
                  <Toggle checked={m.aktif} onChange={(v) => toggle(m, v)} label={`Aktif`} id={`m-${m.id}`} />
                </td>
                <td className={td}>
                  <Button variant="ghost" className="min-h-10" onClick={() => setEdit(m)}>Ubah</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </DataState>

      <Dialog open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "Ubah Metode" : "Tambah Metode"} size="sm">
        {edit ? (
          <form onSubmit={save} className="flex flex-col gap-4">
            <Field label="Nama" htmlFor="m-nama">
              <Input id="m-nama" value={edit.nama ?? ""} onChange={(e) => setEdit({ ...edit, nama: e.target.value })} placeholder="Contoh: Transfer BCA" />
            </Field>
            <Field label="Jenis" htmlFor="m-tipe" hint="Jenis Tunai menghitung kembalian dan masuk kas laci shift.">
              <Select id="m-tipe" value={edit.tipe} onChange={(e) => setEdit({ ...edit, tipe: e.target.value as PaymentMethod["tipe"] })}>
                {Object.entries(TIPE_METODE).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </Select>
            </Field>
            <Field label="Info Untuk Kasir" htmlFor="m-info" hint="Contoh: BCA 1234567890 a.n. Sweet Stockroom">
              <Input id="m-info" value={edit.info ?? ""} onChange={(e) => setEdit({ ...edit, info: e.target.value })} />
            </Field>
            {edit.tipe === "qris" || edit.tipe === "transfer" ? (
              <div className="flex flex-col gap-2">
                <span className="text-sm font-medium">Gambar QR (ditampilkan ke pelanggan saat bayar)</span>
                {edit.gambar_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={edit.gambar_url} alt="Gambar QR" className="size-32 self-start rounded border border-line object-contain" />
                ) : null}
                <div className="flex gap-2">
                  <UploadButton label={edit.gambar_url ? "Ganti Gambar" : "Unggah Gambar"} onFile={onImage} busy={up} />
                  {edit.gambar_url ? <Button variant="ghost" onClick={() => setEdit({ ...edit, gambar_url: null })}>Hapus</Button> : null}
                </div>
              </div>
            ) : null}
            <Field label="Urutan Tampil" htmlFor="m-urut">
              <Input id="m-urut" type="number" min={0} className="num w-24" value={edit.urutan ?? 0} onChange={(e) => setEdit({ ...edit, urutan: Number(e.target.value) })} />
            </Field>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setEdit(null)}>Batal</Button>
              <Button type="submit" variant="primary" loading={busy}>Simpan</Button>
            </div>
          </form>
        ) : null}
      </Dialog>
    </>
  );
}

function VouchersTab() {
  const [rows, setRows] = useState<Voucher[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<Partial<Voucher> | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    const { data, error } = await supabaseBrowser().from("vouchers").select("*").order("aktif", { ascending: false }).order("kode");
    setLoading(false);
    if (error) return setError(errMsg(error));
    setRows(data as Voucher[]);
  }
  useEffect(() => {
    void load();
  }, []);

  async function toggle(v: Voucher, aktif: boolean) {
    const { error } = await supabaseBrowser().from("vouchers").update({ aktif }).eq("id", v.id);
    if (error) return toast.bad(errMsg(error));
    setRows((r) => r.map((x) => (x.id === v.id ? { ...x, aktif } : x)));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!edit) return;
    const kode = (edit.kode ?? "").trim().toUpperCase().replace(/\s+/g, "");
    if (!kode) return toast.bad("Kode voucher wajib diisi.");
    if (!edit.nama?.trim()) return toast.bad("Nama voucher wajib diisi.");
    if (!edit.nilai || edit.nilai <= 0) return toast.bad("Nilai voucher harus lebih dari 0.");
    if (edit.tipe === "persen" && edit.nilai > 100) return toast.bad("Voucher persen maksimal 100.");
    setBusy(true);
    const payload = { kode, nama: edit.nama.trim(), tipe: edit.tipe ?? "persen", nilai: edit.nilai, kuota: edit.kuota ?? null, aktif: edit.aktif ?? true };
    const sb = supabaseBrowser();
    const { error } = edit.id ? await sb.from("vouchers").update(payload).eq("id", edit.id) : await sb.from("vouchers").insert(payload);
    setBusy(false);
    if (error) return toast.bad(error.code === "23505" ? "Kode voucher sudah dipakai." : errMsg(error));
    toast.ok("Voucher disimpan.");
    setEdit(null);
    void load();
  }

  return (
    <>
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-sm text-muted">Kode potongan harga untuk pelanggan. Kasir memasukkan kode voucher saat transaksi.</p>
        <Button variant="primary" onClick={() => setEdit({ tipe: "persen", aktif: true })}>Tambah Voucher</Button>
      </div>
      <DataState loading={loading} error={error} empty={!rows.length} onRetry={load} emptyTitle="Belum Ada Voucher" emptyText="Contoh: kode COUPON20 untuk potongan 20%.">
        <Table>
          <thead>
            <tr>
              <th className={th}>Kode</th>
              <th className={th}>Nama</th>
              <th className={thR}>Nilai</th>
              <th className={thR}>Terpakai / Kuota</th>
              <th className={th}>Aktif</th>
              <th className={th}><span className="sr-only">Aksi</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((v) => (
              <tr key={v.id} className={v.aktif ? "" : "text-muted"}>
                <td className={td}><span className="num font-medium">{v.kode}</span></td>
                <td className={td}>{v.nama}</td>
                <td className={tdR}>{v.tipe === "persen" ? `${Number(v.nilai)}%` : rp(v.nilai)}</td>
                <td className={tdR}>{v.terpakai} / {v.kuota ?? "tanpa batas"}</td>
                <td className={td}><Toggle checked={v.aktif} onChange={(a) => toggle(v, a)} label="Aktif" id={`v-${v.id}`} /></td>
                <td className={td}><Button variant="ghost" className="min-h-10" onClick={() => setEdit(v)}>Ubah</Button></td>
              </tr>
            ))}
          </tbody>
        </Table>
      </DataState>

      <Dialog open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "Ubah Voucher" : "Tambah Voucher"} size="sm">
        {edit ? (
          <form onSubmit={save} className="flex flex-col gap-4">
            <Field label="Kode" htmlFor="v-kode">
              <Input id="v-kode" className="uppercase" value={edit.kode ?? ""} onChange={(e) => setEdit({ ...edit, kode: e.target.value })} placeholder="COUPON20" />
            </Field>
            <Field label="Nama" htmlFor="v-nama">
              <Input id="v-nama" value={edit.nama ?? ""} onChange={(e) => setEdit({ ...edit, nama: e.target.value })} placeholder="Potongan 20%" />
            </Field>
            <Field label="Potongan" htmlFor="v-nilai">
              <div className="flex gap-2">
                <Select aria-label="Jenis Potongan" value={edit.tipe} onChange={(e) => setEdit({ ...edit, tipe: e.target.value as Voucher["tipe"] })} className="w-32">
                  <option value="persen">Persen</option>
                  <option value="rupiah">Rupiah</option>
                </Select>
                {edit.tipe === "rupiah" ? (
                  <MoneyInput id="v-nilai" value={Number(edit.nilai ?? 0)} onChange={(n) => setEdit({ ...edit, nilai: n })} />
                ) : (
                  <Input id="v-nilai" type="number" min={1} max={100} className="num" value={edit.nilai ?? ""} onChange={(e) => setEdit({ ...edit, nilai: Number(e.target.value) })} />
                )}
              </div>
            </Field>
            <Field label="Kuota Pemakaian" htmlFor="v-kuota" hint="Kosongkan bila tanpa batas.">
              <Input id="v-kuota" type="number" min={0} className="num w-32" value={edit.kuota ?? ""} onChange={(e) => setEdit({ ...edit, kuota: e.target.value === "" ? null : Math.max(0, Math.floor(Number(e.target.value))) })} />
            </Field>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setEdit(null)}>Batal</Button>
              <Button type="submit" variant="primary" loading={busy}>Simpan</Button>
            </div>
          </form>
        ) : null}
      </Dialog>
    </>
  );
}

type TaxRow = { id: string; nama: string; persen: number; otomatis: boolean; aktif: boolean };

/** Daftar pajak (tabel taxes). Kasir memilih pajak per transaksi; pajak "otomatis" langsung terpilih. */
function TaxesTab() {
  const [rows, setRows] = useState<TaxRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<Partial<TaxRow> | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    const { data, error } = await supabaseBrowser().from("taxes").select("id,nama,persen,otomatis,aktif").order("aktif", { ascending: false }).order("created_at");
    setLoading(false);
    if (error) return setError(errMsg(error));
    setRows((data ?? []).map((x) => ({ ...x, persen: Number(x.persen) })) as TaxRow[]);
  }
  useEffect(() => {
    void load();
  }, []);

  async function patch(t: TaxRow, p: Partial<TaxRow>) {
    const { error } = await supabaseBrowser().from("taxes").update(p).eq("id", t.id);
    if (error) return toast.bad(errMsg(error));
    setRows((r) => r.map((x) => (x.id === t.id ? { ...x, ...p } : x)));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!edit) return;
    const nama = (edit.nama ?? "").trim();
    const persen = Number(edit.persen ?? 0);
    if (!nama) return toast.bad("Nama pajak wajib diisi.");
    if (!(persen > 0 && persen <= 100)) return toast.bad("Persen pajak harus lebih dari 0 dan paling besar 100.");
    setBusy(true);
    const payload = { nama, persen, otomatis: edit.otomatis ?? true, aktif: edit.aktif ?? true };
    const sb = supabaseBrowser();
    const { error } = edit.id ? await sb.from("taxes").update(payload).eq("id", edit.id) : await sb.from("taxes").insert(payload);
    setBusy(false);
    if (error) return toast.bad(errMsg(error));
    toast.ok("Pajak disimpan.");
    setEdit(null);
    void load();
  }

  return (
    <>
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-sm text-muted">Pajak dihitung dari total belanja setelah semua diskon, lalu ditambahkan ke tagihan dan dicetak di struk.</p>
        <Button variant="primary" onClick={() => setEdit({ otomatis: true, aktif: true })}>
          Tambah Pajak
        </Button>
      </div>
      <DataState loading={loading} error={error} empty={!rows.length} onRetry={load} emptyTitle="Belum Ada Pajak" emptyText="Contoh: PPN 11% atau PB1 10%.">
        <Table>
          <thead>
            <tr>
              <th className={th}>Nama</th>
              <th className={thR}>Persen</th>
              <th className={th}>Otomatis Di Kasir</th>
              <th className={th}>Aktif</th>
              <th className={th}>
                <span className="sr-only">Aksi</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.id} className={t.aktif ? "" : "text-muted"}>
                <td className={td}>{t.nama}</td>
                <td className={tdR}>{t.persen}%</td>
                <td className={td}>
                  <Toggle checked={t.otomatis} onChange={(v) => patch(t, { otomatis: v })} label="Otomatis" id={`tx-o-${t.id}`} />
                </td>
                <td className={td}>
                  <Toggle checked={t.aktif} onChange={(v) => patch(t, { aktif: v })} label="Aktif" id={`tx-a-${t.id}`} />
                </td>
                <td className={td}>
                  <Button variant="ghost" className="min-h-10" onClick={() => setEdit(t)}>
                    Ubah
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </DataState>

      <Dialog open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? "Ubah Pajak" : "Tambah Pajak"} size="sm">
        {edit ? (
          <form onSubmit={save} className="flex flex-col gap-4">
            <Field label="Nama Pajak" htmlFor="tx-nama">
              <Input id="tx-nama" value={edit.nama ?? ""} onChange={(e) => setEdit({ ...edit, nama: e.target.value })} placeholder="PPN" />
            </Field>
            <Field label="Persen" htmlFor="tx-persen" hint="Boleh desimal, contoh 11 atau 2.5.">
              <Input
                id="tx-persen"
                type="number"
                min={0.01}
                max={100}
                step="0.01"
                className="num w-32"
                value={edit.persen ?? ""}
                onChange={(e) => setEdit({ ...edit, persen: e.target.value === "" ? undefined : Number(e.target.value) })}
              />
            </Field>
            <Toggle
              checked={edit.otomatis ?? true}
              onChange={(v) => setEdit({ ...edit, otomatis: v })}
              label="Otomatis Di Kasir"
              description="Langsung terpilih di setiap transaksi. Kasir tetap bisa mematikannya lewat tombol Pajak."
              id="tx-otomatis"
            />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setEdit(null)}>
                Batal
              </Button>
              <Button type="submit" variant="primary" loading={busy}>
                Simpan
              </Button>
            </div>
          </form>
        ) : null}
      </Dialog>
    </>
  );
}

type Heartbeat = { last_ping: string | null; sumber: string | null; jumlah: number };

const SUMBER_LABEL: Record<string, string> = {
  "vercel-cron": "Vercel Cron",
  "github-actions": "GitHub Actions",
  manual: "Tombol Di Halaman Ini",
  web: "Buka /api/keepalive",
};

function SystemTab() {
  const [hb, setHb] = useState<Heartbeat | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    setError(null);
    const { data, error } = await supabaseBrowser().from("app_heartbeat").select("last_ping,sumber,jumlah").eq("id", 1).single();
    if (error) return setError(errMsg(error));
    setHb(data as Heartbeat);
  }
  useEffect(() => {
    void load();
  }, []);

  async function pingNow() {
    setBusy(true);
    const { data, error } = await supabaseBrowser().rpc("keepalive", { p_sumber: "manual" });
    setBusy(false);
    if (error) return toast.bad(errMsg(error));
    const next = data as Heartbeat;
    const counted = next.jumlah > (hb?.jumlah ?? 0);
    setHb(next);
    toast.ok(counted ? "Ping terkirim ke database." : "Database aktif. Ping baru dicatat lagi setelah 1 menit.");
  }

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!hb) return <LoadingRows rows={3} />;

  // Supabase gratis dijeda setelah 7 hari tanpa aktivitas
  const days = hb.last_ping ? (Date.now() - new Date(hb.last_ping).getTime()) / 86_400_000 : null;
  const tone = days === null ? "neutral" : days < 3 ? "ok" : days < 6 ? "warn" : "bad";
  const status =
    days === null ? "Belum Pernah Ping" : days < 1 ? "Aktif Hari Ini" : `${Math.floor(days)} hari sejak ping terakhir`;

  return (
    <div className="grid max-w-3xl gap-4">
      <Card title="Ping Otomatis Supabase" action={<Tag tone={tone}>{status}</Tag>}>
        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted">
            Project Supabase gratis dijeda bila 7 hari tidak ada aktivitas. Penjadwal memanggil database tiap hari (Vercel Cron) dan
            tiap 2 hari (GitHub Actions) supaya tetap menyala.
          </p>
          <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
            <div>
              <dt className="text-muted">Ping Terakhir</dt>
              <dd className="num font-medium">{hb.last_ping ? fmtDateTime(hb.last_ping) : "-"}</dd>
            </div>
            <div>
              <dt className="text-muted">Dari</dt>
              <dd className="font-medium">{hb.sumber ? (SUMBER_LABEL[hb.sumber] ?? hb.sumber) : "-"}</dd>
            </div>
            <div>
              <dt className="text-muted">Jumlah Ping</dt>
              <dd className="num font-medium">{hb.jumlah.toLocaleString("id-ID")}</dd>
            </div>
          </dl>
          <div>
            <Button onClick={pingNow} loading={busy}>
              Ping Sekarang
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
