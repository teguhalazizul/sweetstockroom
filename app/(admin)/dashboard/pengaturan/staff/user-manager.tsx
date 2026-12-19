"use client";

import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import type { Profile, Role } from "@/lib/types";
import { KeyRound, Pencil, RectangleEllipsis, Trash2 } from "lucide-react";
import { Button, DataState, Dialog, Field, IconButton, Input, Select, Tag, toast, td, th, Table } from "@/components/ui";
import { PageHead, Shell } from "@/components/dash/page-head";
import { changeUserEmail, createUser, deleteUser, resetPassword } from "./actions";
import { JENIS, normalizeRole, type AccessRole } from "../peran/peran-manager";

type Peran = Pick<AccessRole, "id" | "nama" | "dasar" | "jenis">;

/** Satu daftar pilihan: Owner (semua akses) atau salah satu peran. Nilai peran = "p:<id>". */
function PeranSelect({ id, value, onChange, peran, disabled }: { id: string; value: string; onChange: (v: string) => void; peran: Peran[]; disabled?: boolean }) {
  return (
    <Select id={id} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
      <option value="owner">Owner (Semua Akses)</option>
      {peran.map((x) => (
        <option key={x.id} value={`p:${x.id}`}>
          {x.nama} ({JENIS[x.jenis].toLowerCase()})
        </option>
      ))}
      {value === "" ? <option value="">Belum Ada Peran</option> : null}
    </Select>
  );
}
const toPick = (p: { role: Role; access_role_id?: string | null }) => (p.role === "owner" ? "owner" : p.access_role_id ? `p:${p.access_role_id}` : "");
/** Peran bawaan untuk user baru: yang bernama Kasir, kalau tidak ada peran pertama */
const defaultPick = (peran: Peran[]) => {
  const k = peran.find((x) => x.nama.toLowerCase() === "kasir") ?? peran[0];
  return k ? `p:${k.id}` : "owner";
};

export function UserManager({ me, hasServiceKey }: { me: { id: string; role: Role }; hasServiceKey: boolean }) {
  const [rows, setRows] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<Profile | null>(null);
  const [create, setCreate] = useState(false);
  const [reset, setReset] = useState<Profile | null>(null);
  const [pinFor, setPinFor] = useState<Profile | null>(null);
  const [hapus, setHapus] = useState<Profile | null>(null);
  /** id staf yang sudah punya PIN penjual; null = fitur penjual belum ada di database */
  const [punyaPin, setPunyaPin] = useState<Set<string> | null>(null);
  const [peran, setPeran] = useState<Peran[]>([]);

  async function load() {
    setLoading(true);
    setError(null);
    const sb = supabaseBrowser();
    const [{ data, error }, r] = await Promise.all([
      sb.from("profiles").select("id,nama,email,role,aktif,access_role_id").order("aktif", { ascending: false }).order("nama"),
      sb.from("access_roles").select("*").order("nama"),
    ]);
    setPeran((r.data ?? []).map((x) => normalizeRole(x as AccessRole)));
    const pj = await sb.rpc("list_penjual");
    setPunyaPin(pj.error ? null : new Set(((pj.data ?? []) as { id: string; punya_pin: boolean }[]).filter((x) => x.punya_pin).map((x) => x.id)));
    setLoading(false);
    if (error) return setError(errMsg(error));
    setRows((data ?? []) as Profile[]);
  }
  useEffect(() => {
    void load();
  }, []);


  return (
    <Shell>
      <PageHead title="Data Staff" crumbs={["Pengaturan", "Manajemen User"]} desc="Owner mengelola akun staff. Setiap staff memakai satu peran dari Peran & Hak Akses.">
        <Button variant="primary" onClick={() => setCreate(true)} disabled={!hasServiceKey}>
          Tambah User
        </Button>
      </PageHead>
      {!hasServiceKey ? (
        <div role="status" className="mb-4 rounded-[var(--radius-ui)] bg-warn-bg px-4 py-3 text-sm text-warn">
          Tambah user, ganti email, reset password, dan hapus akun butuh <code className="font-semibold">SUPABASE_SERVICE_ROLE_KEY</code> di file <code>.env.local</code> server.
          Ubah nama, role, dan status akun yang sudah ada tetap bisa dilakukan tanpa key ini.
        </div>
      ) : null}

      <DataState loading={loading} error={error} empty={!rows.length} onRetry={load} emptyTitle="Belum Ada User">
        <Table>
          <thead>
            <tr>
              <th className={th}>Nama</th>
              <th className={th}>Email</th>
              <th className={th}>Peran</th>
              <th className={th}>Status</th>
              <th className={th}>
                <span className="sr-only">Aksi</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} className={p.aktif ? "" : "text-muted"}>
                <td className={td}>
                  {p.nama}
                  {p.id === me.id ? <span className="ml-1 text-xs text-muted">(Anda)</span> : null}
                </td>
                <td className={td}>{p.email ?? "-"}</td>
                <td className={td}>
                  {(() => {
                    if (p.role === "owner")
                      return (
                        <>
                          <Tag tone="ink">Owner</Tag>
                          <span className="ml-1.5 text-xs text-muted">semua akses</span>
                        </>
                      );
                    const pr = peran.find((x) => x.id === p.access_role_id);
                    return pr ? (
                      <>
                        <Tag tone="accent">{pr.nama}</Tag>
                        <span className="ml-1.5 text-xs text-muted">{JENIS[pr.jenis].toLowerCase()}</span>
                      </>
                    ) : (
                      <Tag tone="warn">Belum Ada Peran</Tag>
                    );
                  })()}
                </td>
                <td className={td}>{p.aktif ? <Tag tone="ok">Aktif</Tag> : <Tag tone="warn">Nonaktif</Tag>}</td>
                <td className={td}>
                  {/* Slot ikon tetap 4 kolom agar baris tanpa PIN/Hapus tetap sejajar */}
                  <div className="flex justify-end gap-1">
                    <IconButton label={`Ubah ${p.nama}`} onClick={() => setEdit(p)}>
                      <Pencil className="size-[18px]" aria-hidden="true" />
                    </IconButton>
                    <IconButton label={`Reset Password ${p.nama}`} onClick={() => setReset(p)} disabled={!hasServiceKey}>
                      <KeyRound className="size-[18px]" aria-hidden="true" />
                    </IconButton>
                    {punyaPin && p.aktif ? (
                      <IconButton
                        label={`${punyaPin.has(p.id) ? "Ubah" : "Atur"} PIN Penjual ${p.nama}`}
                        onClick={() => setPinFor(p)}
                        className={punyaPin.has(p.id) ? undefined : "text-muted"}
                      >
                        <RectangleEllipsis className="size-[18px]" aria-hidden="true" />
                      </IconButton>
                    ) : (
                      <span className="size-11" aria-hidden="true" />
                    )}
                    {p.id !== me.id ? (
                      <IconButton label={`Hapus ${p.nama}`} onClick={() => setHapus(p)} disabled={!hasServiceKey} className="text-bad hover:bg-bad-bg">
                        <Trash2 className="size-[18px]" aria-hidden="true" />
                      </IconButton>
                    ) : (
                      <span className="size-11" aria-hidden="true" />
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </DataState>

      <EditDialog p={edit} me={me} peran={peran} hasServiceKey={hasServiceKey} onClose={() => setEdit(null)} onSaved={load} />
      <DeleteDialog p={hapus} onClose={() => setHapus(null)} onDone={load} />
      <CreateDialog open={create} peran={peran} onClose={() => setCreate(false)} onSaved={load} />
      <ResetDialog p={reset} onClose={() => setReset(null)} />
      <PinPenjualDialog
        p={pinFor}
        onClose={() => setPinFor(null)}
        onSaved={(id) => setPunyaPin((s) => new Set([...(s ?? []), id]))}
      />
    </Shell>
  );
}

function EditDialog({
  p,
  me,
  peran,
  hasServiceKey,
  onClose,
  onSaved,
}: {
  p: Profile | null;
  me: { id: string };
  peran: Peran[];
  hasServiceKey: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [nama, setNama] = useState("");
  const [email, setEmail] = useState("");
  const [pick, setPick] = useState("kasir");
  const [aktif, setAktif] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (p) {
      setNama(p.nama);
      setEmail(p.email ?? "");
      setPick(toPick(p));
      setAktif(p.aktif);
      setErr(null);
    }
  }, [p]);
  const self = p?.id === me.id;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!p) return;
    const chosen = pick.startsWith("p:") ? peran.find((x) => `p:${x.id}` === pick) : undefined;
    if (!self && pick !== "owner" && !chosen) return setErr("Pilih peran untuk user ini.");
    const role: Role = chosen ? chosen.dasar : self ? p.role : "owner";
    const emailBaru = email.trim().toLowerCase();
    const gantiEmail = !self && emailBaru !== (p.email ?? "").toLowerCase();
    setBusy(true);
    if (gantiEmail) {
      const r = await changeUserEmail({ id: p.id, email: emailBaru });
      if (!r.ok) {
        setBusy(false);
        return setErr(r.error);
      }
    }
    const sb = supabaseBrowser();
    const { error } = await sb.rpc("update_user", { p_id: p.id, p_nama: nama, p_role: role, p_aktif: aktif });
    if (error) {
      setBusy(false);
      return setErr(errMsg(error));
    }
    const want = chosen?.id ?? null;
    // update_user mengosongkan peran bila role berubah, jadi bandingkan dengan nilai setelahnya
    const now = role === p.role ? (p.access_role_id ?? null) : null;
    if (!self && role !== "owner" && want !== now) {
      const r = await sb.rpc("set_user_access_role", { p_id: p.id, p_role_id: want });
      if (r.error) {
        setBusy(false);
        return setErr(errMsg(r.error));
      }
    }
    setBusy(false);
    toast.ok(gantiEmail ? `User disimpan. ${nama} sekarang masuk dengan ${emailBaru}.` : "User disimpan.");
    onClose();
    onSaved();
  }

  return (
    <Dialog open={!!p} onClose={onClose} title="Ubah User" size="sm">
      {p ? (
        <form onSubmit={save} className="flex flex-col gap-4">
          <Field label="Nama" htmlFor="u-nama">
            <Input id="u-nama" value={nama} onChange={(e) => setNama(e.target.value)} />
          </Field>
          <Field
            label="Email Login"
            htmlFor="u-email"
            hint={self ? "Ganti email akun sendiri di Pengaturan, Profil." : hasServiceKey ? "User langsung masuk dengan email baru. Password tidak berubah." : "Butuh SUPABASE_SERVICE_ROLE_KEY untuk mengganti email."}
          >
            <Input id="u-email" type="email" autoComplete="off" value={email} disabled={self || !hasServiceKey} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Peran" htmlFor="u-role" hint={self ? "Peran akun sendiri tidak bisa diubah." : "Peran diatur di Pengaturan, Peran & Hak Akses."}>
            <PeranSelect id="u-role" value={pick} disabled={self} onChange={setPick} peran={peran} />
          </Field>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" className="size-5 accent-ink" checked={aktif} disabled={self} onChange={(e) => setAktif(e.target.checked)} />
            Akun Aktif (Bisa Login)
          </label>
          {err ? <p role="alert" className="text-sm text-bad">{err}</p> : null}
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>Batal</Button>
            <Button type="submit" variant="primary" loading={busy}>Simpan</Button>
          </div>
        </form>
      ) : null}
    </Dialog>
  );
}

function DeleteDialog({ p, onClose, onDone }: { p: Profile | null; onClose: () => void; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => setErr(null), [p]);
  async function hapus() {
    if (!p) return;
    setBusy(true);
    const r = await deleteUser({ id: p.id });
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    toast.ok(`Akun ${p.nama} dihapus.`);
    onClose();
    onDone();
  }
  return (
    <Dialog
      open={!!p}
      onClose={onClose}
      title="Hapus Akun"
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Batal</Button>
          <Button variant="danger" onClick={hapus} loading={busy}>Hapus Akun</Button>
        </>
      }
    >
      {p ? (
        <div className="flex flex-col gap-3 text-sm text-heading">
          <p>
            Hapus akun <strong>{p.nama}</strong> ({p.email ?? "tanpa email"})? Akun tidak bisa login lagi dan tindakan ini tidak bisa dibatalkan.
          </p>
          <p className="text-muted">Akun yang sudah punya transaksi atau shift tidak bisa dihapus. Untuk akun seperti itu, nonaktifkan saja lewat tombol Ubah.</p>
          {err ? <p role="alert" className="text-bad">{err}</p> : null}
        </div>
      ) : null}
    </Dialog>
  );
}

function CreateDialog({ open, peran, onClose, onSaved }: { open: boolean; peran: Peran[]; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ nama: "", email: "", password: "", role: "kasir" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setF({ nama: "", email: "", password: "", role: defaultPick(peran) });
      setErr(null);
    }
  }, [open, peran]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const chosen = f.role.startsWith("p:") ? peran.find((x) => `p:${x.id}` === f.role) : undefined;
    const r = await createUser({ ...f, role: chosen ? chosen.dasar : "owner", accessRoleId: chosen?.id ?? null });
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    toast.ok(`Akun ${f.nama} dibuat. Berikan email dan password ke yang bersangkutan.`);
    onClose();
    onSaved();
  }

  return (
    <Dialog open={open} onClose={onClose} title="Tambah User" size="sm">
      <form onSubmit={save} className="flex flex-col gap-4">
        <Field label="Nama" htmlFor="n-nama">
          <Input id="n-nama" value={f.nama} onChange={(e) => setF({ ...f, nama: e.target.value })} />
        </Field>
        <Field label="Email" htmlFor="n-email">
          <Input id="n-email" type="email" autoComplete="off" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        </Field>
        <Field label="Password Awal" htmlFor="n-pw" hint="Minimal 8 karakter.">
          <Input id="n-pw" type="password" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        </Field>
        <Field label="Peran" htmlFor="n-role" hint="Peran diatur di Pengaturan, Peran & Hak Akses.">
          <PeranSelect id="n-role" value={f.role} onChange={(v) => setF({ ...f, role: v })} peran={peran} />
        </Field>
        {err ? <p role="alert" className="text-sm text-bad">{err}</p> : null}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Batal</Button>
          <Button type="submit" variant="primary" loading={busy}>Buat Akun</Button>
        </div>
      </form>
    </Dialog>
  );
}

function ResetDialog({ p, onClose }: { p: Profile | null; onClose: () => void }) {
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    setPw("");
    setErr(null);
  }, [p]);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!p) return;
    setBusy(true);
    const r = await resetPassword({ id: p.id, password: pw });
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    toast.ok(`Password ${p.nama} diganti.`);
    onClose();
  }
  return (
    <Dialog open={!!p} onClose={onClose} title={`Reset Password ${p?.nama ?? ""}`} size="sm">
      <form onSubmit={save} className="flex flex-col gap-4">
        <Field label="Password Baru" htmlFor="r-pw" hint="Minimal 8 karakter.">
          <Input id="r-pw" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        </Field>
        {err ? <p role="alert" className="text-sm text-bad">{err}</p> : null}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Batal</Button>
          <Button type="submit" variant="primary" loading={busy}>Simpan Password</Button>
        </div>
      </form>
    </Dialog>
  );
}

/** PIN penjual 4 angka: dipakai untuk memilih nama penjual di layar kasir */
function PinPenjualDialog({ p, onClose, onSaved }: { p: Profile | null; onClose: () => void; onSaved: (id: string) => void }) {
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    setPin("");
    setErr(null);
  }, [p]);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!p) return;
    if (!/^\d{4}$/.test(pin)) return setErr("PIN penjual harus 4 angka.");
    setBusy(true);
    const { error } = await supabaseBrowser().rpc("set_pin_penjual", { p_id: p.id, p_pin: pin });
    setBusy(false);
    if (error) return setErr(errMsg(error));
    toast.ok(`PIN penjual ${p.nama} disimpan.`);
    onSaved(p.id);
    onClose();
  }
  return (
    <Dialog open={!!p} onClose={onClose} title={`PIN Penjual ${p?.nama ?? ""}`} size="sm">
      <form onSubmit={save} className="flex flex-col gap-4">
        <p className="text-sm text-muted">
          Dipakai saat {p?.nama ?? "staf ini"} memilih namanya sebagai penjual di layar kasir, supaya penjualan tidak bisa dicatat atas nama orang lain. Berikan PIN ini hanya kepada yang bersangkutan.
        </p>
        <Field label="PIN Baru (4 Angka)" htmlFor="pin-jual">
          <Input
            id="pin-jual"
            type="password"
            inputMode="numeric"
            autoComplete="new-password"
            maxLength={4}
            value={pin}
            onChange={(e) => {
              setPin(e.target.value.replace(/\D/g, "").slice(0, 4));
              setErr(null);
            }}
            className="num tracking-[0.4em]"
          />
        </Field>
        {err ? <p role="alert" className="text-sm text-bad">{err}</p> : null}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Batal</Button>
          <Button type="submit" variant="primary" loading={busy}>Simpan PIN</Button>
        </div>
      </form>
    </Dialog>
  );
}
