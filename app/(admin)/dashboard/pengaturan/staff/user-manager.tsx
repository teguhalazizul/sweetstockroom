"use client";

import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import type { Profile, Role } from "@/lib/types";
import { Button, DataState, Dialog, Field, Input, Select, Tag, toast, td, th, Table } from "@/components/ui";
import { PageHead, Shell } from "@/components/dash/page-head";
import { createUser, resetPassword } from "./actions";
import type { AccessRole } from "../peran/peran-manager";

type Peran = Pick<AccessRole, "id" | "nama" | "dasar">;

const ROLE: Record<Role, string> = { owner: "Owner", admin: "Admin", kasir: "Kasir" };
const DASAR_LABEL = { admin: "dashboard + kasir", kasir: "kasir saja" } as const;

/** Satu pilihan gabungan: role bawaan (owner/admin/kasir) atau peran buatan sendiri ("p:<id>") */
function PeranSelect({ id, value, onChange, roleOptions, peran, disabled }: { id: string; value: string; onChange: (v: string) => void; roleOptions: Role[]; peran: Peran[]; disabled?: boolean }) {
  return (
    <Select id={id} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
      <optgroup label="Bawaan">
        {roleOptions.map((r) => (
          <option key={r} value={r}>
            {ROLE[r]}
            {r === "owner" ? " (semua akses)" : r === "admin" ? " (akses penuh dashboard + kasir)" : " (akses penuh kasir)"}
          </option>
        ))}
      </optgroup>
      {peran.length ? (
        <optgroup label="Peran buatan">
          {peran.map((x) => (
            <option key={x.id} value={`p:${x.id}`}>
              {x.nama} ({DASAR_LABEL[x.dasar]})
            </option>
          ))}
        </optgroup>
      ) : null}
    </Select>
  );
}
const toPick = (p: { role: Role; access_role_id?: string | null }) => (p.role !== "owner" && p.access_role_id ? `p:${p.access_role_id}` : p.role);

export function UserManager({ me, hasServiceKey }: { me: { id: string; role: Role }; hasServiceKey: boolean }) {
  const [rows, setRows] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<Profile | null>(null);
  const [create, setCreate] = useState(false);
  const [reset, setReset] = useState<Profile | null>(null);
  const [peran, setPeran] = useState<Peran[]>([]);

  async function load() {
    setLoading(true);
    setError(null);
    const sb = supabaseBrowser();
    const [{ data, error }, r] = await Promise.all([
      sb.from("profiles").select("id,nama,email,role,aktif,access_role_id").order("aktif", { ascending: false }).order("nama"),
      sb.from("access_roles").select("id,nama,dasar").order("nama"),
    ]);
    setPeran((r.data ?? []) as Peran[]);
    setLoading(false);
    if (error) return setError(errMsg(error));
    setRows((data ?? []) as Profile[]);
  }
  useEffect(() => {
    void load();
  }, []);

  const canTouch = (p: Profile) => !(me.role === "admin" && p.role === "owner");
  const roleOptions: Role[] = me.role === "owner" ? ["owner", "admin", "kasir"] : ["admin", "kasir"];

  return (
    <Shell>
      <PageHead title="Data Staff" crumbs={["Pengaturan", "Manajemen User"]} desc="Owner dan Admin mengelola akun staff. Admin tidak bisa mengubah akun Owner.">
        <Button variant="primary" onClick={() => setCreate(true)} disabled={!hasServiceKey}>
          Tambah user
        </Button>
      </PageHead>
      {!hasServiceKey ? (
        <div role="status" className="mb-4 rounded-[var(--radius-ui)] bg-warn-bg px-4 py-3 text-sm text-warn">
          Tambah user dan reset password butuh <code className="font-semibold">SUPABASE_SERVICE_ROLE_KEY</code> di file <code>.env.local</code> server.
          Ubah nama, role, dan status akun yang sudah ada tetap bisa dilakukan tanpa key ini.
        </div>
      ) : null}

      <DataState loading={loading} error={error} empty={!rows.length} onRetry={load} emptyTitle="Belum ada user">
        <Table>
          <thead>
            <tr>
              <th className={th}>Nama</th>
              <th className={th}>Email</th>
              <th className={th}>Role</th>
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
                    const pr = p.role !== "owner" ? peran.find((x) => x.id === p.access_role_id) : undefined;
                    return pr ? (
                      <>
                        <Tag tone="accent">{pr.nama}</Tag>
                        <span className="ml-1.5 text-xs text-muted">dasar {ROLE[p.role]}</span>
                      </>
                    ) : (
                      <>
                        <Tag tone={p.role === "owner" ? "ink" : "neutral"}>{ROLE[p.role]}</Tag>
                        <span className="ml-1.5 text-xs text-muted">{p.role === "owner" ? "semua akses" : "akses penuh"}</span>
                      </>
                    );
                  })()}
                </td>
                <td className={td}>{p.aktif ? <Tag tone="ok">Aktif</Tag> : <Tag tone="warn">Nonaktif</Tag>}</td>
                <td className={td}>
                  {canTouch(p) ? (
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" className="min-h-10" onClick={() => setEdit(p)}>
                        Ubah
                      </Button>
                      <Button variant="ghost" className="min-h-10" onClick={() => setReset(p)} disabled={!hasServiceKey}>
                        Reset password
                      </Button>
                    </div>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </DataState>

      <EditDialog p={edit} me={me} roleOptions={roleOptions} peran={peran} onClose={() => setEdit(null)} onSaved={load} />
      <CreateDialog open={create} roleOptions={roleOptions} peran={peran} onClose={() => setCreate(false)} onSaved={load} />
      <ResetDialog p={reset} onClose={() => setReset(null)} />
    </Shell>
  );
}

function EditDialog({
  p,
  me,
  roleOptions,
  peran,
  onClose,
  onSaved,
}: {
  p: Profile | null;
  me: { id: string };
  roleOptions: Role[];
  peran: Peran[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [nama, setNama] = useState("");
  const [pick, setPick] = useState("kasir");
  const [aktif, setAktif] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (p) {
      setNama(p.nama);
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
    const role: Role = chosen ? chosen.dasar : (pick as Role);
    setBusy(true);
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
    toast.ok("User disimpan.");
    onClose();
    onSaved();
  }

  return (
    <Dialog open={!!p} onClose={onClose} title="Ubah user" size="sm">
      {p ? (
        <form onSubmit={save} className="flex flex-col gap-4">
          <Field label="Nama" htmlFor="u-nama">
            <Input id="u-nama" value={nama} onChange={(e) => setNama(e.target.value)} />
          </Field>
          <Field label="Role / peran" htmlFor="u-role" hint={self ? "Role akun sendiri tidak bisa diubah." : "Peran buatan diatur di Pengaturan, Peran & Hak Akses."}>
            <PeranSelect
              id="u-role"
              value={pick}
              disabled={self}
              onChange={setPick}
              roleOptions={[...new Set([...roleOptions, p.role])]}
              peran={peran}
            />
          </Field>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" className="size-5 accent-ink" checked={aktif} disabled={self} onChange={(e) => setAktif(e.target.checked)} />
            Akun aktif (bisa login)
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

function CreateDialog({ open, roleOptions, peran, onClose, onSaved }: { open: boolean; roleOptions: Role[]; peran: Peran[]; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ nama: "", email: "", password: "", role: "kasir" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (open) {
      setF({ nama: "", email: "", password: "", role: "kasir" });
      setErr(null);
    }
  }, [open]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const chosen = f.role.startsWith("p:") ? peran.find((x) => `p:${x.id}` === f.role) : undefined;
    const r = await createUser({ ...f, role: chosen ? chosen.dasar : (f.role as Role), accessRoleId: chosen?.id ?? null });
    setBusy(false);
    if (!r.ok) return setErr(r.error);
    toast.ok(`Akun ${f.nama} dibuat. Berikan email dan password ke yang bersangkutan.`);
    onClose();
    onSaved();
  }

  return (
    <Dialog open={open} onClose={onClose} title="Tambah user" size="sm">
      <form onSubmit={save} className="flex flex-col gap-4">
        <Field label="Nama" htmlFor="n-nama">
          <Input id="n-nama" value={f.nama} onChange={(e) => setF({ ...f, nama: e.target.value })} />
        </Field>
        <Field label="Email" htmlFor="n-email">
          <Input id="n-email" type="email" autoComplete="off" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        </Field>
        <Field label="Password awal" htmlFor="n-pw" hint="Minimal 8 karakter.">
          <Input id="n-pw" type="password" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        </Field>
        <Field label="Role / peran" htmlFor="n-role" hint="Peran buatan diatur di Pengaturan, Peran & Hak Akses.">
          <PeranSelect id="n-role" value={f.role} onChange={(v) => setF({ ...f, role: v })} roleOptions={roleOptions} peran={peran} />
        </Field>
        {err ? <p role="alert" className="text-sm text-bad">{err}</p> : null}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Batal</Button>
          <Button type="submit" variant="primary" loading={busy}>Buat akun</Button>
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
    <Dialog open={!!p} onClose={onClose} title={`Reset password ${p?.nama ?? ""}`} size="sm">
      <form onSubmit={save} className="flex flex-col gap-4">
        <Field label="Password baru" htmlFor="r-pw" hint="Minimal 8 karakter.">
          <Input id="r-pw" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} />
        </Field>
        {err ? <p role="alert" className="text-sm text-bad">{err}</p> : null}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Batal</Button>
          <Button type="submit" variant="primary" loading={busy}>Simpan password</Button>
        </div>
      </form>
    </Dialog>
  );
}
