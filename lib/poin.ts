import { fmtDate, rp } from "@/lib/format";

/** Data toko untuk pesan pengingat poin */
export type TokoPoin = { nama_toko: string; poin_nilai: number; poin_masa_berlaku: number };

const angka = (n: number) => new Intl.NumberFormat("id-ID").format(Math.round(n));

/** Pesan pengingat WhatsApp: saldo poin, nilainya, dan tanggal hangus bila ada */
export function pesanPengingat(r: { nama: string; poin: number; kedaluwarsa: string | null }, toko: TokoPoin) {
  return [
    `Halo Kak ${r.nama},`,
    `poin belanja Kakak di ${toko.nama_toko} saat ini ${angka(r.poin)} poin (senilai ${rp(r.poin * Number(toko.poin_nilai))}).`,
    r.kedaluwarsa ? `Poin ini akan hangus pada ${fmtDate(r.kedaluwarsa)}.` : "",
    "Yuk pakai poinnya sebagai potongan belanja berikutnya. Terima kasih!",
  ]
    .filter(Boolean)
    .join(" ");
}

export function waPengingatUrl(r: { nama: string; whatsapp: string | null; poin: number; kedaluwarsa: string | null }, toko: TokoPoin) {
  return `https://wa.me/${r.whatsapp ?? ""}?text=${encodeURIComponent(pesanPengingat(r, toko))}`;
}
