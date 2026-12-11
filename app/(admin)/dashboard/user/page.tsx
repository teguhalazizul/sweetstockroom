import { redirect } from "next/navigation";

/** Menu User pindah ke Pengaturan > Manajemen Staff > Data Staff */
export default function UserPage() {
  redirect("/dashboard/pengaturan/staff");
}
