"use client";

import { useMemo, useState } from "react";
import { Archive, ArchiveRestore, Pencil, Plus, Trash2 } from "lucide-react";
import { Dialog, Segmented, cx, toast } from "@/components/ui";
import { PageHead, Shell } from "@/components/dash/page-head";
import { stBtnOutline, stBtnPrimary, stDataTd, stDataTh, stField, stRowBtn } from "@/components/dash/st";
import { hitungStok, rentangAcara, useBarang, useCabang, type Cabang, type JenisCabang } from "@/lib/cabang";
import { JenisPill, PratinjauNote, angka } from "../shared";

type Draft = { id?: string; nama: string; jenis: Exclude<JenisCabang, "utama">; alamat: string; mulai: string; selesai: string };
const KOSONG: Draft = { nama: "", jenis: "bazar", alamat: "", mulai: "", selesai: "" };

export function PengaturanCabang() {
  const { cabang, transfer, simpanCabang, setAktif, hapusCabang, resetPratinjau } = useCabang();
  const { barang } = useBarang();
  const stok = useMemo(() => hitungStok(barang, transfer), [barang, transfer]);
  const sisa = (id: string) => barang.reduce((s, b) => s + stok(id, b.id), 0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [hapus, setHapus] = useState<Cabang | null>(null);
  const [reset, setReset] = useState(false);

  const dipakai = (id: string) => transfer.some((t) => t.dari === id || t.ke === id);

  return (
    <Shell>
      <PageHead title="Pengaturan Cabang" crumbs={["Cabang"]}>
        <button type="button" onClick={() => setDraft(KOSONG)} className={stBtnPrimary}>
          <Plus className="size-4" aria-hidden="true" />
          Tambah Cabang
        </button>
      </PageHead>
      <PratinjauNote />

      <section aria-label="Daftar cabang" className="min-w-0 rounded-[var(--radius-st-md)] border border-line bg-panel">
        <div className="min-w-0 overflow-x-auto">
          <table className="w-full min-w-[760px] border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <th className={cx(stDataTh, "pl-4")}>Nama Cabang</th>
                <th className={stDataTh}>Jenis</th>
                <th className={stDataTh}>Alamat / Lokasi</th>
                <th className={stDataTh}>Tanggal Acara</th>
                <th className={cx(stDataTh, "text-right")}>Stok</th>
                <th className={cx(stDataTh, "pr-4 text-right")}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {cabang.map((c) => {
                const qty = sisa(c.id);
                return (
                  <tr key={c.id} className={c.aktif ? "" : "text-muted"}>
                    <td className={cx(stDataTd, "pl-4 font-medium text-heading")}>{c.nama}</td>
                    <td className={stDataTd}>
                      <JenisPill c={c} />
                    </td>
                    <td className={cx(stDataTd, "min-w-[200px]")}>{c.alamat || <span className="text-muted">-</span>}</td>
                    <td className={cx(stDataTd, "whitespace-nowrap")}>{rentangAcara(c) || <span className="text-muted">-</span>}</td>
                    <td className={cx(stDataTd, "num text-right text-heading")}>{angka(qty)}</td>
                    <td className={cx(stDataTd, "pr-4")}>
                      {c.jenis === "utama" ? (
                        <span className="block text-right text-xs text-muted">Tidak bisa diubah</span>
                      ) : (
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            className={stRowBtn}
                            onClick={() => setDraft({ id: c.id, nama: c.nama, jenis: c.jenis as Draft["jenis"], alamat: c.alamat, mulai: c.mulai ?? "", selesai: c.selesai ?? "" })}
                          >
                            <Pencil className="mr-1.5 size-3.5" aria-hidden="true" />
                            Ubah
                          </button>
                          <button
                            type="button"
                            className={stRowBtn}
                            disabled={c.aktif && qty > 0}
                            title={c.aktif && qty > 0 ? "Tarik dulu sisa stok ke cabang lain" : undefined}
                            onClick={() => {
                              setAktif(c.id, !c.aktif);
                              toast.ok(c.aktif ? `${c.nama} diarsipkan.` : `${c.nama} diaktifkan lagi.`);
                            }}
                          >
                            {c.aktif ? <Archive className="mr-1.5 size-3.5" aria-hidden="true" /> : <ArchiveRestore className="mr-1.5 size-3.5" aria-hidden="true" />}
                            {c.aktif ? "Arsipkan" : "Aktifkan"}
                          </button>
                          {!dipakai(c.id) ? (
                            <button type="button" onClick={() => setHapus(c)} className={cx(stRowBtn, "border-[#f2b8b5] text-[#b3261e] hover:bg-[#fff5f4]")}>
                              <Trash2 className="mr-1.5 size-3.5" aria-hidden="true" />
                              Hapus
                            </button>
                          ) : null}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="border-t border-line px-4 py-3 text-xs leading-5 text-muted">
          Cabang yang masih punya stok tidak bisa diarsipkan; transfer dulu sisanya. Cabang yang sudah punya riwayat transfer hanya bisa diarsipkan, tidak dihapus.
        </p>
      </section>

      {cabang.length > 1 || transfer.length ? (
        <div className="mt-4 flex justify-end">
          <button type="button" onClick={() => setReset(true)} className={cx(stBtnOutline, "text-[#b3261e]")}>
            Kosongkan data pratinjau
          </button>
        </div>
      ) : null}

      {draft ? (
        <FormCabang
          draft={draft}
          onClose={() => setDraft(null)}
          onSave={(d) => {
            simpanCabang({ id: d.id, nama: d.nama.trim(), jenis: d.jenis, alamat: d.alamat.trim(), mulai: d.jenis === "bazar" ? d.mulai || null : null, selesai: d.jenis === "bazar" ? d.selesai || d.mulai || null : null });
            toast.ok(d.id ? "Cabang diperbarui." : `${d.nama.trim()} ditambahkan.`);
            setDraft(null);
          }}
          namaLain={cabang.filter((c) => c.id !== draft.id).map((c) => c.nama.toLowerCase())}
        />
      ) : null}

      <Dialog
        open={!!hapus}
        onClose={() => setHapus(null)}
        title="Hapus cabang?"
        size="sm"
        footer={
          <>
            <button type="button" className={stBtnOutline} onClick={() => setHapus(null)}>
              Batal
            </button>
            <button
              type="button"
              className={cx(stBtnPrimary, "bg-[#b3261e] hover:bg-[#93000b]")}
              onClick={() => {
                if (hapus) hapusCabang(hapus.id);
                toast.ok(`${hapus?.nama} dihapus.`);
                setHapus(null);
              }}
            >
              Hapus
            </button>
          </>
        }
      >
        <p className="text-sm text-heading">
          <strong>{hapus?.nama}</strong> belum punya riwayat transfer, jadi aman dihapus.
        </p>
      </Dialog>

      <Dialog
        open={reset}
        onClose={() => setReset(false)}
        title="Kosongkan data pratinjau?"
        size="sm"
        footer={
          <>
            <button type="button" className={stBtnOutline} onClick={() => setReset(false)}>
              Batal
            </button>
            <button
              type="button"
              className={cx(stBtnPrimary, "bg-[#b3261e] hover:bg-[#93000b]")}
              onClick={() => {
                resetPratinjau();
                toast.ok("Data pratinjau dikosongkan.");
                setReset(false);
              }}
            >
              Kosongkan
            </button>
          </>
        }
      >
        <p className="text-sm text-heading">Semua cabang tambahan dan riwayat transfer di browser ini akan dihapus. Stok asli di database tidak terpengaruh.</p>
      </Dialog>
    </Shell>
  );
}

function FormCabang({ draft, onClose, onSave, namaLain }: { draft: Draft; onClose: () => void; onSave: (d: Draft) => void; namaLain: string[] }) {
  const [d, setD] = useState(draft);
  const [tried, setTried] = useState(false);
  const nama = d.nama.trim();
  const errNama = !nama ? "Nama cabang wajib diisi." : namaLain.includes(nama.toLowerCase()) ? "Nama ini sudah dipakai." : null;
  const errTanggal = d.jenis === "bazar" && !d.mulai ? "Isi tanggal mulai acara." : d.selesai && d.mulai && d.selesai < d.mulai ? "Tanggal selesai tidak boleh sebelum tanggal mulai." : null;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    if (!errNama && !errTanggal) onSave(d);
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={d.id ? "Ubah Cabang" : "Tambah Cabang"}
      footer={
        <>
          <button type="button" className={stBtnOutline} onClick={onClose}>
            Batal
          </button>
          <button type="submit" form="form-cabang" className={stBtnPrimary}>
            Simpan
          </button>
        </>
      }
    >
      <form id="form-cabang" onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <div>
          <p className="mb-1.5 text-sm font-medium text-heading">Jenis</p>
          <Segmented
            label="Jenis cabang"
            value={d.jenis}
            onChange={(v) => setD({ ...d, jenis: v })}
            options={[
              { value: "bazar", label: "Bazar / Event" },
              { value: "cabang", label: "Cabang Tetap" },
            ]}
          />
          <p className="mt-1.5 text-xs text-muted">{d.jenis === "bazar" ? "Lokasi sementara. Setelah acara selesai, tarik sisa stok lalu arsipkan." : "Toko lain yang buka terus."}</p>
        </div>
        <Input label="Nama Cabang" value={d.nama} onChange={(v) => setD({ ...d, nama: v })} placeholder={d.jenis === "bazar" ? "Contoh: Bazar Malang Town Square" : "Contoh: Cabang Batu"} error={tried ? errNama : null} />
        <Input label="Alamat / Lokasi" value={d.alamat} onChange={(v) => setD({ ...d, alamat: v })} placeholder="Opsional" />
        {d.jenis === "bazar" ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Tanggal Mulai" type="date" value={d.mulai} onChange={(v) => setD({ ...d, mulai: v })} error={tried && !d.mulai ? errTanggal : null} />
            <Input label="Tanggal Selesai" type="date" value={d.selesai} min={d.mulai || undefined} onChange={(v) => setD({ ...d, selesai: v })} error={tried && d.mulai ? errTanggal : null} />
          </div>
        ) : null}
      </form>
    </Dialog>
  );
}

function Input({ label, value, onChange, error, ...rest }: { label: string; value: string; onChange: (v: string) => void; error?: string | null } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  const id = `f-${label.replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-heading">
        {label}
      </label>
      <input id={id} value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={!!error || undefined} className={cx(stField, "px-3", error && "border-[#b3261e]")} {...rest} />
      {error ? (
        <p role="alert" className="mt-1 text-xs text-[#b3261e]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
