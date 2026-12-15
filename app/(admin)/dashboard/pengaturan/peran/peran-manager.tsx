"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { AKSI, ALWAYS, FULL_ONLY, MENU, isGroup, menuLeaves, type NavItem } from "@/lib/nav";
import { Button, Card, DataState, Dialog, Field, Input, Segmented, Tag, cx, toast } from "@/components/ui";
import { PageHead, Shell } from "@/components/dash/page-head";

export type AccessRole = { id: string; nama: string; dasar: "admin" | "kasir"; menus: string[]; aksi: string[] };

const selectable = (h: string) => !ALWAYS.has(h) && !FULL_ONLY.has(h);
const LEAVES = menuLeaves().filter((l) => selectable(l.href));
const DASAR = { admin: "Dashboard + kasir", kasir: "Kasir saja" } as const;
const KASIR_AKSI = AKSI.filter((a) => a.untuk === "kasir");

/** Peran bawaan: tidak bisa diubah. Admin dan Kasir bisa disalin jadi peran buatan lalu dikurangi aksesnya */
const BAWAAN = [
  { key: "owner", nama: "Owner", dasar: "Semua akses", menu: "Semua menu, termasuk Data Staff dan Peran", aksi: "Semua aksi" },
  { key: "admin", nama: "Admin", dasar: DASAR.admin, menu: `Semua menu (${LEAVES.length} menu), termasuk Data Staff dan Peran`, aksi: "Semua aksi" },
  { key: "kasir", nama: "Kasir", dasar: DASAR.kasir, menu: "Tidak bisa membuka dashboard", aksi: KASIR_AKSI.map((a) => a.label).join(", ") },
] as const;

/** Pengaturan > Manajemen User > Peran & Hak Akses: atur menu dan aksi per peran, lalu pasang peran ke user di Data Staff */
export function PeranManager() {
  const [rows, setRows] = useState<AccessRole[]>([]);
  const [usage, setUsage] = useState<Record<string, number>>({});
  const [bawaan, setBawaan] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<AccessRole | "baru" | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    const sb = supabaseBrowser();
    const [r, u] = await Promise.all([sb.from("access_roles").select("id,nama,dasar,menus,aksi").order("nama"), sb.from("profiles").select("role,access_role_id").eq("aktif", true)]);
    setLoading(false);
    if (r.error) return setError(errMsg(r.error));
    setRows((r.data ?? []) as AccessRole[]);
    const c: Record<string, number> = {};
    const b: Record<string, number> = {};
    for (const p of u.data ?? []) {
      if (p.access_role_id && p.role !== "owner") c[p.access_role_id as string] = (c[p.access_role_id as string] ?? 0) + 1;
      else b[p.role as string] = (b[p.role as string] ?? 0) + 1;
    }
    setUsage(c);
    setBawaan(b);
  }
  useEffect(() => {
    void load();
  }, []);

  function salin(dasar: "admin" | "kasir") {
    setEdit({ id: "", nama: "", dasar, menus: dasar === "admin" ? LEAVES.map((l) => l.href) : [], aksi: AKSI.map((a) => a.key) });
  }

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
      <PageHead title="Peran & Hak Akses" crumbs={["Pengaturan", "Manajemen User"]} desc="Buat peran, centang menu dan aksi yang boleh dipakai, lalu pasang perannya ke user di Data Staff.">
        <Button variant="primary" onClick={() => setEdit("baru")}>
          <Plus className="size-4" aria-hidden="true" />
          Tambah peran
        </Button>
      </PageHead>

      <p className="mb-4 rounded-[var(--radius-ui)] bg-cream px-4 py-3 text-sm text-muted">
        Pasang peran ke user lewat pilihan Role / peran di{" "}
        <Link href="/dashboard/pengaturan/staff" className="font-medium text-rose underline-offset-2 hover:underline">
          Data Staff
        </Link>
        .
      </p>

      <h2 className="mb-3 text-sm font-semibold text-heading">Peran bawaan</h2>
      <div className="mb-6 grid gap-4 md:grid-cols-3">
        {BAWAAN.map((r) => (
          <Card
            key={r.key}
            title={r.nama}
            action={
              r.key !== "owner" ? (
                <Button variant="ghost" className="min-h-10" onClick={() => salin(r.key)}>
                  Salin
                </Button>
              ) : null
            }
          >
            <div className="flex flex-col gap-2 text-sm">
              <p className="flex flex-wrap items-center gap-2">
                <Tag tone={r.key === "owner" ? "ink" : "neutral"}>{r.dasar}</Tag>
                <span className="text-muted">{loading ? "" : bawaan[r.key] ? `${bawaan[r.key]} user aktif` : "Belum dipakai"}</span>
              </p>
              <p>
                <span className="text-muted">Menu: </span>
                {r.menu}
              </p>
              <p>
                <span className="text-muted">Aksi: </span>
                {r.aksi}
              </p>
            </div>
          </Card>
        ))}
      </div>
      <p className="-mt-3 mb-6 text-xs text-muted">Peran bawaan tidak bisa diubah. Klik Salin untuk membuat peran baru dari Admin atau Kasir, lalu kurangi menu dan aksinya.</p>

      <h2 className="mb-3 text-sm font-semibold text-heading">Peran buatan</h2>
      <DataState
        loading={loading}
        error={error}
        empty={!rows.length}
        onRetry={load}
        emptyTitle="Belum ada peran"
        emptyText="Contoh: Admin Gudang (hanya stok dan pembelian) atau Kasir Junior (tanpa ubah harga)."
        emptyAction={
          <Button variant="primary" onClick={() => setEdit("baru")}>
            Tambah peran
          </Button>
        }
      >
        <div className="grid gap-4 md:grid-cols-2">
          {rows.map((r) => {
            const aksi = AKSI.filter((a) => r.aksi.includes(a.key) && (r.dasar === "admin" || a.untuk === "kasir"));
            return (
              <Card
                key={r.id}
                title={r.nama}
                action={
                  <div className="flex gap-1">
                    <Button variant="ghost" className="min-h-10" onClick={() => setEdit(r)}>
                      Ubah
                    </Button>
                    <Button variant="ghost" className="min-h-10 text-bad" onClick={() => hapus(r)}>
                      Hapus
                    </Button>
                  </div>
                }
              >
                <div className="flex flex-col gap-2 text-sm">
                  <p className="flex flex-wrap items-center gap-2">
                    <Tag tone="ink">{DASAR[r.dasar]}</Tag>
                    <span className="text-muted">{usage[r.id] ? `${usage[r.id]} user` : "Belum dipakai"}</span>
                  </p>
                  {r.dasar === "admin" ? (
                    <p>
                      <span className="text-muted">Menu: </span>
                      {r.menus.length ? `${r.menus.filter((m) => LEAVES.some((l) => l.href === m)).length} dari ${LEAVES.length} menu` : "Hanya Beranda"}
                    </p>
                  ) : null}
                  <p>
                    <span className="text-muted">Aksi: </span>
                    {aksi.length ? aksi.map((a) => a.label).join(", ") : "Tidak ada"}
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
  const [dasar, setDasar] = useState<"admin" | "kasir">("admin");
  const [menus, setMenus] = useState<Set<string>>(new Set());
  const [aksi, setAksi] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!role) return;
    setErr(null);
    if (role === "baru" || role.id === "") {
      if (role !== "baru") {
        setNama("");
        setDasar(role.dasar);
        setMenus(new Set(role.menus));
        setAksi(new Set(role.aksi));
        return;
      }
      setNama("");
      setDasar("admin");
      setMenus(new Set());
      setAksi(new Set(AKSI.map((a) => a.key)));
    } else {
      setNama(role.nama);
      setDasar(role.dasar);
      setMenus(new Set(role.menus));
      setAksi(new Set(role.aksi));
    }
  }, [role]);

  const aksiList = useMemo(() => AKSI.filter((a) => dasar === "admin" || a.untuk === "kasir"), [dasar]);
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
    setBusy(true);
    setErr(null);
    const payload = {
      nama: nama.trim(),
      dasar,
      menus: dasar === "admin" ? LEAVES.map((l) => l.href).filter((h) => menus.has(h)) : [],
      aksi: aksiList.map((a) => a.key).filter((k) => aksi.has(k)),
    };
    const sb = supabaseBrowser();
    const { error } = role === "baru" || !role || role.id === "" ? await sb.from("access_roles").insert(payload) : await sb.from("access_roles").update(payload).eq("id", role.id);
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
      title={role === "baru" || role?.id === "" ? "Tambah peran" : "Ubah peran"}
      size="lg"
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button variant="primary" onClick={save} loading={busy}>
            Simpan peran
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <Field label="Nama peran" htmlFor="peran-nama">
          <Input id="peran-nama" value={nama} onChange={(e) => setNama(e.target.value)} placeholder="Contoh: Admin Gudang" />
        </Field>
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Jenis akses</span>
          <Segmented
            label="Jenis akses"
            value={dasar}
            onChange={setDasar}
            options={[
              { value: "admin", label: DASAR.admin },
              { value: "kasir", label: DASAR.kasir },
            ]}
          />
          <p className="text-xs text-muted">{dasar === "admin" ? "Bisa membuka dashboard (menu yang dicentang) dan layar kasir." : "Hanya layar kasir. Tidak bisa membuka dashboard."}</p>
        </div>

        {dasar === "admin" ? (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 flex w-full items-center justify-between text-sm font-medium">
              <span>Menu yang boleh dibuka</span>
              <span className="flex gap-3 text-xs font-normal">
                <button type="button" className="text-rose underline-offset-2 hover:underline" onClick={() => setMenus(new Set(LEAVES.map((l) => l.href)))}>
                  Pilih semua
                </button>
                <button type="button" className="text-rose underline-offset-2 hover:underline" onClick={() => setMenus(new Set())}>
                  Kosongkan
                </button>
              </span>
            </legend>
            <p className="text-xs text-muted">Beranda dan Profil selalu bisa dibuka. Data Staff dan Peran hanya untuk Owner dan Admin berakses penuh.</p>
            <div className="grid gap-3 sm:grid-cols-2">
              {MENU.filter(isGroup).map((g) => (
                <MenuGroup key={g.label} item={g} menus={menus} onToggle={(keys, on) => toggle(menus, setMenus, keys, on)} />
              ))}
            </div>
          </fieldset>
        ) : null}

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-medium">Aksi yang boleh dilakukan</legend>
          <ul className="grid gap-2 sm:grid-cols-2">
            {aksiList.map((a) => (
              <li key={a.key}>
                <label className="flex min-h-11 cursor-pointer items-start gap-2.5 rounded-[var(--radius-ui)] border border-line p-3 text-sm hover:bg-cream">
                  <input type="checkbox" className="mt-0.5 size-4 shrink-0 accent-[#e11d74]" checked={aksi.has(a.key)} onChange={(e) => toggle(aksi, setAksi, [a.key], e.target.checked)} />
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
          className="size-4 accent-[#e11d74]"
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
              <input type="checkbox" className="size-4 accent-[#e11d74]" checked={menus.has(l.href)} onChange={(e) => onToggle([l.href], e.target.checked)} />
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
