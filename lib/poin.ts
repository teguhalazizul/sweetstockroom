import { rp } from "@/lib/format";

/** Data toko untuk pesan pengingat poin */
export type TokoPoin = { nama_toko: string; poin_nilai: number; poin_masa_berlaku: number };

const angka = (n: number) => new Intl.NumberFormat("id-ID").format(Math.round(n));

/** Tahun menurut WIB */
const tahunWIB = (d: string | Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric" }).format(new Date(d));

/**
 * Pesan pengingat WhatsApp. Saldo hangus sekaligus (lihat hanguskan_poin), jadi poin yang akan hangus = seluruh saldo.
 * Tanpa tanggal hangus, pesannya hanya info saldo.
 */
export function pesanPengingat(r: { nama: string; poin: number; kedaluwarsa: string | null }, toko: TokoPoin) {
  const nilai = rp(r.poin * Number(toko.poin_nilai));
  if (!r.kedaluwarsa) {
    return [
      `Halo Kak ${r.nama}, point reward Kakak di ${toko.nama_toko} saat ini ${angka(r.poin)} point, setara dengan ${nilai} loh.`,
      "Yuk segera tukarkan point rewards kamu di store terdekat.",
    ].join("\n\n");
  }
  const tahun = tahunWIB(r.kedaluwarsa);
  const kapan = tahun === tahunWIB(new Date()) ? "di tahun ini" : `di tahun ${tahun}`;
  return [
    `Halo Kak ${r.nama}, point reward ${angka(r.poin)} dari ${angka(r.poin)} akan hangus ${kapan}.\nPoint rewards Kakak yang bakal hangus setara dengan ${nilai} loh.`,
    "Yuk segera tukarkan point rewards kamu di store terdekat sebelum hangus.",
  ].join("\n\n");
}

export function waPengingatUrl(r: { nama: string; whatsapp: string | null; poin: number; kedaluwarsa: string | null }, toko: TokoPoin) {
  return `https://wa.me/${r.whatsapp ?? ""}?text=${encodeURIComponent(pesanPengingat(r, toko))}`;
}
