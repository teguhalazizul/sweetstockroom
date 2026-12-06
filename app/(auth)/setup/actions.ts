"use server";

import { supabaseAdmin } from "@/lib/supabase/server";

/**
 * Buat akun Owner pertama lewat server (email langsung terkonfirmasi, tidak ada email terkirim).
 * Hanya jalan bila belum ada user sama sekali. Tanpa service key, kembalikan null agar form memakai signUp biasa.
 */
export async function createFirstOwner(input: { nama: string; email: string; password: string }): Promise<{ ok: boolean; error?: string } | null> {
  const admin = supabaseAdmin();
  if (!admin) return null;
  const nama = input.nama.trim();
  const email = input.email.trim().toLowerCase();
  if (!nama) return { ok: false, error: "Nama wajib diisi." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Format email tidak valid." };
  if (input.password.length < 8) return { ok: false, error: "Kata sandi minimal 8 karakter." };

  const { count, error: e0 } = await admin.from("profiles").select("id", { count: "exact", head: true });
  if (e0) return { ok: false, error: e0.message };
  if ((count ?? 0) > 0) return { ok: false, error: "Akun Owner sudah ada. Masuk lewat halaman login." };

  const { error } = await admin.auth.admin.createUser({ email, password: input.password, email_confirm: true, user_metadata: { nama } });
  if (error) return { ok: false, error: /already|registered|exists/i.test(error.message) ? "Email ini sudah terdaftar." : error.message };
  return { ok: true };
}
