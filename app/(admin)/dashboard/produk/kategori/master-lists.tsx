"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { Button, Card, DataState, Input, Toggle, toast } from "@/components/ui";
import { PageHead, Shell } from "@/components/dash/page-head";

type Item = { id: string; nama: string; aktif: boolean };

function MasterList({ table, title, noun }: { table: "categories" | "brands"; title: string; noun: string }) {
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nama, setNama] = useState("");
  const [edit, setEdit] = useState<{ id: string; nama: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    const { data, error } = await supabaseBrowser().from(table).select("id,nama,aktif").order("nama");
    setLoading(false);
    if (error) return setError(errMsg(error));
    setItems(data as Item[]);
  }
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    if (!nama.trim()) return;
    setBusy(true);
    const { error } = await supabaseBrowser().from(table).insert({ nama: nama.trim() });
    setBusy(false);
    if (error) return toast.bad(errMsg(error));
    setNama("");
    toast.ok(`${noun} ditambahkan.`);
    void load();
  }

  async function update(id: string, fields: Partial<Item>) {
    const { error } = await supabaseBrowser().from(table).update(fields).eq("id", id);
    if (error) return toast.bad(errMsg(error));
    setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...fields } : x)));
    setEdit(null);
  }

  return (
    <Card title={title}>
      <form onSubmit={add} className="mb-4 flex gap-2">
        <Input value={nama} onChange={(e) => setNama(e.target.value)} placeholder={`Nama ${noun.toLowerCase()} baru`} aria-label={`Nama ${noun.toLowerCase()} baru`} />
        <Button type="submit" variant="primary" loading={busy} disabled={!nama.trim()}>
          Tambah
        </Button>
      </form>
      <DataState loading={loading} error={error} empty={!items.length} onRetry={load} emptyTitle={`Belum ada ${noun.toLowerCase()}`}>
        <ul className="divide-y divide-line">
          {items.map((it) => (
            <li key={it.id} className="flex items-center gap-2 py-1.5">
              {edit?.id === it.id ? (
                <form
                  className="flex flex-1 gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (edit.nama.trim()) void update(it.id, { nama: edit.nama.trim() });
                  }}
                >
                  <Input autoFocus value={edit.nama} onChange={(e) => setEdit({ id: it.id, nama: e.target.value })} aria-label={`Ubah nama ${it.nama}`} />
                  <Button type="submit" variant="primary">Simpan</Button>
                  <Button variant="ghost" onClick={() => setEdit(null)}>Batal</Button>
                </form>
              ) : (
                <>
                  <span className={`flex-1 text-sm ${it.aktif ? "" : "text-muted line-through"}`}>{it.nama}</span>
                  <Button variant="ghost" onClick={() => setEdit({ id: it.id, nama: it.nama })} aria-label={`Ubah nama ${it.nama}`}>
                    Ubah
                  </Button>
                  <Toggle checked={it.aktif} onChange={(v) => update(it.id, { aktif: v })} label={`Aktif`} id={`${table}-${it.id}`} />
                </>
              )}
            </li>
          ))}
        </ul>
      </DataState>
    </Card>
  );
}

export function MasterLists() {
  return (
    <Shell>
      <PageHead title="Kategori & brand" desc="Nonaktifkan bila tidak dipakai lagi. Data lama tetap tersimpan.">
        <Link href="/dashboard/produk" className="inline-flex min-h-11 items-center rounded-[var(--radius-ui)] border border-line-strong bg-panel px-4 text-sm font-medium hover:bg-cream">
          Kembali ke produk
        </Link>
      </PageHead>
      <div className="grid gap-4 md:grid-cols-2">
        <MasterList table="categories" title="Kategori" noun="Kategori" />
        <MasterList table="brands" title="Brand" noun="Brand" />
      </div>
    </Shell>
  );
}
