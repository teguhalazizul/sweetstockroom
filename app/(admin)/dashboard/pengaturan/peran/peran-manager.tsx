"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { AKSI, ALWAYS, FULL_ONLY, MENU, isGroup, menuLeaves, type NavItem } from "@/lib/nav";
import { Button, Card, DataState, Dialog, Field, Input, Segmented, Tag, cx, toast } from "@/components/ui";
import { PageHead, Shell } from "@/components/dash/page-head";

export type Jenis = "dashboard_kasir" | "kasir" | "custom";
export type AccessRole = { id: string; nama: string; dasar: "admin" | "kasir"; jenis: Jenis; layar_kasir: boolean; menus: string[]; aksi: string[] };

const selectable = (h: string) => !ALWAYS.has(h) && !FULL_ONLY.has(h);
const LEAVES = menuLeaves().filter((l) => selectable(l.href));
export const JENIS: Record<Jenis, string> = { dashboard_kasir: "Dashboard + Kasir", kasir: "Kasir", custom: "Custom" };
const JENIS_DESC: Record<Jenis, string> = {
  dashboard_kasir: "Bisa membuka dashboard (menu yang dicentang) dan layar kasir.",
  kasir: "Hanya layar kasir. Tidak bisa membuka dashboard.",
  custom: "Pilih sendiri menu dashboard, aksi, dan boleh tidaknya membuka layar kasir.",
};

/** Baris dari database; sebelum migrasi jenis/layar_kasir dihitung dari kolom dasar */
export function normalizeRole(r: Partial<AccessRole> & { id: string; nama: string; dasar: "admin" | "kasir" }): AccessRole {
  return {
    id: r.id,
    nama: r.nama,
    dasar: r.dasar,
    jenis: r.jenis ?? (r.dasar === "kasir" ? "kasir" : "dashboard_kasir"),
    layar_kasir: r.layar_kasir ?? true,
    menus: r.menus ?? [],
    aksi: r.aksi ?? [],
  };
}

/** Pengaturan > Manajemen User > Peran & Hak Akses: satu daftar peran, semuanya bisa diubah, disalin, dan dihapus */
export function PeranManager() {
  const [rows, setRows] = useState<AccessRole[]>([]);
  const [usage, setUsage] = useState<Record<string, number>>({});
  const [owners, setOwners] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<AccessRole | "baru" | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    const sb = supabaseBrowser();
    const [r, u] = await Promise.all([sb.from("access_roles").select("*").order("nama"), sb.from("profiles").select("role,access_role_id").eq("aktif", true)]);
    setLoading(false);
    if (r.error) return setError(errMsg(r.error));
    setRows((r.data ?? []).map((x) => normalizeRole(x as AccessRole)));
    const c: Record<string, number> = {};
    let o = 0;
    for (const p of u.data ?? []) {
      if (p.role === "owner") o++;
      else if (p.access_role_id) c[p.access_role_id as string] = (c[p.access_role_id as string] ?? 0) + 1;
    }
    setUsage(c);
    setOwners(o);
  }
  useEffect(() => {
    void load();
  }, []);

  async function hapus(r: AccessRole) {
    if (usage[r.id]) return toast.bad(`Peran ${r.nama} masih dipakai ${usage[r.id]} user. Ganti peran user tersebut dulu di Data Staff.`);
    if (!window.confirm(`Hapus peran ${r.nama}?`)) return;
    const { error } = await supabaseBrowser().from("access_roles").delete().eq("id", r.id);
    if (error) return toast.bad(errMsg(error));
    toast.ok(`Peran ${r.nama} dihapus.`);
    void load();
  }

  return (
    <Shell>
      <PageHead title="Peran & Hak Akses" crumbs={["Pengaturan", "Manajemen User"]} desc="Semua peran bisa diubah, disalin, dan dihapus. Pasang perannya ke user di Data Staff.">
        <Button variant="primary" onClick={() => setEdit("baru")}>
          <Plus className="size-4" aria-hidden="true" />
          Tambah Peran
        </Button>
      </PageHead>

      <p className="mb-4 rounded-[var(--radius-ui)] bg-cream px-4 py-3 text-sm text-muted">
        Owner ({loading ? "..." : `${owners} user aktif`}) selalu punya semua akses dan tidak memakai peran. Staf lain wajib memakai salah satu peran di bawah, dipasang lewat{" "}
        <Link href="/dashboard/pengaturan/staff" className="font-medium text-ink underline underline-offset-2 hover:decoration-2 hover:text-hover">
          Data Staff
        </Link>
        .
      </p>

      <DataState
        loading={loading}
        error={error}
        empty={!rows.length}
        onRetry={load}
        emptyTitle="Belum Ada Peran"
        emptyText="Contoh: Kasir (layar kasir saja), Leader (dashboard + kasir), atau Gudang (custom: stok dan pembelian saja)."
        emptyAction={
          <Button variant="primary" onClick={() => setEdit("baru")}>
            Tambah Peran
          </Button>
        }
      >
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((r) => {
            const aksi = AKSI.filter((a) => r.aksi.includes(a.key) && (r.jenis !== "kasir" || a.untuk === "kasir"));
            return (
              <Card
                key={r.id}
                title={r.nama}
                action={
                  <div className="flex gap-1">
                    <Button variant="ghost" className="min-h-10" onClick={() => setEdit(r)}>
                      Ubah
                    </Button>
                    <Button variant="ghost" className="min-h-10" onClick={() => setEdit({ ...r, id: "", nama: `${r.nama} (salinan)` })}>
                      Salin
                    </Button>
                    <Button variant="ghost" className="min-h-10 text-bad" onClick={() => hapus(r)}>
                      Hapus
                    </Button>
                  </div>
                }
              >
                <div className="flex flex-col gap-2 text-sm">
                  <p className="flex flex-wrap items-center gap-2">
                    <Tag tone={r.jenis === "custom" ? "accent" : "ink"}>{JENIS[r.jenis]}</Tag>
                    {r.jenis === "custom" ? <Tag tone="neutral">{r.layar_kasir ? "Dengan Layar Kasir" : "Tanpa Layar Kasir"}</Tag> : null}
                    <span className="text-muted">{usage[r.id] ? `${usage[r.id]} user aktif` : "Belum Dipakai"}</span>
                  </p>
                  <p>
                    <span className="text-muted">Menu: </span>
                    {r.jenis === "kasir"
                      ? "Tidak Bisa Membuka Dashboard"
                      : r.menus.length
                        ? `${r.menus.filter((m) => LEAVES.some((l) => l.href === m)).length} dari ${LEAVES.length} menu`
                        : "Hanya Beranda"}
                  </p>
                  <p>
                    <span className="text-muted">Aksi: </span>
                    {aksi.length ? aksi.map((a) => a.label).join(", ") : "Tidak Ada"}
                  </p>
                </div>
              </Card>
            );
          })}
        </div>
      </DataState>

      <RoleDialog role={edit} onClose={() => setEdit(null)} onSaved={load} />
    </Shell>
  );
}

function RoleDialog({ role, onClose, onSaved }: { role: AccessRole | "baru" | null; onClose: () => void; onSaved: () => void }) {
  const [nama, setNama] = useState("");
  const [jenis, setJenis] = useState<Jenis>("kasir");
  const [layarKasir, setLayarKasir] = useState(true);
  const [menus, setMenus] = useState<Set<string>>(new Set());
  const [aksi, setAksi] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const isNew = role === "baru" || role?.id === "";

  useEffect(() => {
    if (!role) return;
    setErr(null);
    if (role === "baru") {
      setNama("");
      setJenis("kasir");
      setLayarKasir(true);
      setMenus(new Set());
      // peran kasir baru: default tanpa ubah harga & diskon
      setAksi(new Set(AKSI.filter((a) => a.untuk === "kasir" && a.key !== "kasir.ubah_harga").map((a) => a.key)));
      return;
    }
    setNama(role.nama);
    setJenis(role.jenis);
    setLayarKasir(role.layar_kasir);
    setMenus(new Set(role.menus));
    setAksi(new Set(role.aksi));
  }, [role]);

  const pakaiDashboard = jenis !== "kasir";
  const pakaiKasir = jenis !== "custom" || layarKasir;
  const aksiList = useMemo(
    () => AKSI.filter((a) => (a.untuk === "kasir" ? pakaiKasir : pakaiDashboard)),
    [pakaiDashboard, pakaiKasir],
  );
  const toggle = (set: Set<string>, fn: (s: Set<string>) => void, keys: string[], on: boolean) => {
    const n = new Set(set);
    for (const k of keys) {
      if (on) n.add(k);
      else n.delete(k);
    }
    fn(n);
  };

  async function save() {
    if (!nama.trim()) return setErr("Nama peran wajib diisi.");
    if (jenis === "custom" && !layarKasir && !menus.size) return setErr("Peran tanpa layar kasir harus punya minimal satu menu dashboard.");
    setBusy(true);
    setErr(null);
    const payload = {
      nama: nama.trim(),
      jenis,
      dasar: jenis === "kasir" ? "kasir" : "admin",
      layar_kasir: jenis === "custom" ? layarKasir : true,
      menus: pakaiDashboard ? LEAVES.map((l) => l.href).filter((h) => menus.has(h)) : [],
      aksi: aksiList.map((a) => a.key).filter((k) => aksi.has(k)),
    };
    const sb = supabaseBrowser();
    const { error } = isNew || !role || typeof role === "string" ? await sb.from("access_roles").insert(payload) : await sb.from("access_roles").update(payload).eq("id", role.id);
    setBusy(false);
    if (error) return setErr(/duplicate|unique/i.test(error.message) ? "Nama peran sudah dipakai." : errMsg(error));
    toast.ok(`Peran ${payload.nama} disimpan. User dengan peran ini perlu memuat ulang halaman.`);
    onClose();
    onSaved();
  }

  return (
    <Dialog
      open={!!role}
      onClose={onClose}
      title={isNew ? "Tambah Peran" : "Ubah Peran"}
      size="lg"
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button variant="primary" onClick={save} loading={busy}>
            Simpan Peran
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <Field label="Nama Peran" htmlFor="peran-nama">
          <Input id="peran-nama" value={nama} onChange={(e) => setNama(e.target.value)} placeholder="Contoh: Leader, Kasir Senior, Gudang" />
        </Field>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Jenis akses</span>
          <Segmented
            label="Jenis Akses"
            value={jenis}
            onChange={setJenis}
            options={(Object.keys(JENIS) as Jenis[]).map((k) => ({ value: k, label: JENIS[k] }))}
          />
          <p className="text-xs text-muted">{JENIS_DESC[jenis]}</p>
        </div>

        {jenis === "custom" ? (
          <label className="flex min-h-11 cursor-pointer items-start gap-2.5 rounded-[var(--radius-ui)] border border-line p-3 text-sm hv">
            <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-ink" checked={layarKasir} onChange={(e) => setLayarKasir(e.target.checked)} />
            <span>
              <span className="block font-medium text-heading">Boleh membuka layar kasir</span>
              <span className="block text-xs text-muted">Matikan untuk peran yang hanya mengurus dashboard, misalnya gudang atau pembukuan.</span>
            </span>
          </label>
        ) : null}

        {pakaiDashboard ? (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 flex w-full items-center justify-between text-sm font-medium">
              <span>Menu yang boleh dibuka</span>
              <span className="flex gap-3 text-xs font-normal">
                <button type="button" className="text-ink underline underline-offset-2 hover:decoration-2 hover:text-hover" onClick={() => setMenus(new Set(LEAVES.map((l) => l.href)))}>
                  Pilih Semua
                </button>
                <button type="button" className="text-ink underline underline-offset-2 hover:decoration-2 hover:text-hover" onClick={() => setMenus(new Set())}>
                  Kosongkan
                </button>
              </span>
            </legend>
            <p className="text-xs text-muted">Beranda dan Profil selalu bisa dibuka. Data Staff dan Peran hanya untuk Owner.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {MENU.filter(isGroup).map((g) => (
                <MenuGroup key={g.label} item={g} menus={menus} onToggle={(keys, on) => toggle(menus, setMenus, keys, on)} />
              ))}
            </div>
          </fieldset>
        ) : null}

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">Aksi Yang Boleh Dilakukan</legend>
          <ul className="grid gap-2 sm:grid-cols-2">
            {aksiList.map((a) => (
              <li key={a.key}>
                <label className="flex min-h-11 cursor-pointer items-start gap-2.5 rounded-[var(--radius-ui)] border border-line p-3 text-sm hv">
                  <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-ink" checked={aksi.has(a.key)} onChange={(e) => toggle(aksi, setAksi, [a.key], e.target.checked)} />
                  <span>
                    <span className="block font-medium text-heading">
                      {a.label} {a.untuk === "kasir" ? <span className="text-xs font-normal text-muted">(kasir)</span> : null}
                    </span>
                    <span className="block text-xs text-muted">{a.desc}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
        {err ? (
          <p role="alert" className="text-sm text-bad">
            {err}
          </p>
        ) : null}
      </div>
    </Dialog>
  );
}

function MenuGroup({ item, menus, onToggle }: { item: NavItem; menus: Set<string>; onToggle: (keys: string[], on: boolean) => void }) {
  const leaves = menuLeaves([item]).filter((l) => selectable(l.href));
  if (!leaves.length) return null;
  const on = leaves.filter((l) => menus.has(l.href)).length;
  return (
    <div className="rounded-[var(--radius-ui)] border border-line p-3">
      <label className="mb-2 flex min-h-9 cursor-pointer items-center gap-2 text-sm font-semibold text-heading">
        <input
          type="checkbox"
          className="size-4 accent-ink"
          checked={on === leaves.length}
          ref={(el) => {
            if (el) el.indeterminate = on > 0 && on < leaves.length;
          }}
          onChange={(e) => onToggle(leaves.map((l) => l.href), e.target.checked)}
        />
        {item.label}
        <span className="ml-auto text-xs font-normal text-muted">
          {on}/{leaves.length}
        </span>
      </label>
      <ul className="flex flex-col">
        {leaves.map((l) => (
          <li key={l.href}>
            <label className={cx("flex min-h-9 cursor-pointer items-center gap-2 text-sm", l.trail.length > 1 ? "pl-6" : "pl-0")}>
              <input type="checkbox" className="size-4 accent-ink" checked={menus.has(l.href)} onChange={(e) => onToggle([l.href], e.target.checked)} />
              <span>
                {l.trail.length > 1 ? <span className="text-muted">{l.trail.slice(1).join(" › ")} › </span> : null}
                {l.label}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
