import { redirect } from "next/navigation";

/** Menu Transaksi dihapus: daftar nota ada di Laporan > Penjualan > Data Transaksi */
export default function TransaksiPage() {
  redirect("/dashboard/laporan?tab=transaksi");
}
