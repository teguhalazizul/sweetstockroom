"use server";

import { getProfile } from "@/lib/auth";
import { supabaseServer } from "@/lib/supabase/server";

type Result = { ok: true } | { ok: false; error: string };

/**
 * Ganti akun di layar kasir tanpa keluar dulu. Email akun tujuan dibaca di server
 * (tidak pernah dikirim ke browser); akun Owner ditolak oleh database.
 */
export async function switchAccount(input: { id: string; password: string }): Promise<Result> {
  const me = await getProfile();
  if (!me || !me.aktif) return { ok: false, error: "Sesi sudah berakhir. Masuk lagi." };
  if (!input.id || !input.password) return { ok: false, error: "Pilih akun dan isi kata sandinya." };

  const sb = await supabaseServer();
  const { data: email, error } = await sb.rpc("switch_account_email", { p_id: input.id });
  if (error || !email) return { ok: false, error: "Akun ini tidak bisa dipakai di layar kasir." };

  const { error: e2 } = await sb.auth.signInWithPassword({ email: email as string, password: input.password });
  if (e2) {
    const salah = /invalid login credentials/i.test(e2.message);
    return { ok: false, error: salah ? "Kata sandi salah." : "Gagal masuk. Coba lagi." };
  }
  return { ok: true };
}
