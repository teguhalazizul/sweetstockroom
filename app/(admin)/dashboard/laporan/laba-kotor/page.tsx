import { redirect } from "next/navigation";

/** Laba Kotor digabung ke Laporan Laba Rugi */
export default function LabaKotorPage() {
  redirect("/dashboard/laporan/laba-rugi");
}
