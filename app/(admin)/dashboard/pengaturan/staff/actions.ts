"use server";

import { getProfile } from "@/lib/auth";
import { createClient } from "@supabase/supabase-js";
import { supabaseAdmin } from "@/lib/supabase/server";
import type { Role } from "@/lib/types";

type Result = { ok: true } | { ok: false; error: string };

const NO_KEY =
  "SUPABASE_SERVICE_ROLE_KEY belum diisi di file .env.local server. Isi dari Supabase Dashboard > Project Settings > API Keys, lalu jalankan ulang server.";

async function guard() {
  const me = await getProfile();
  if (!me || !me.aktif || me.role !== "owner") return { me: null, error: "Hanya Owner yang boleh mengelola user." };
  return { me, error: null };
}

export async function createUser(input: { nama: string; email: string; password: string; role: Role; accessRoleId?: string | null }): Promise<Result> {
  const { me, error } = await guard();
  if (!me) return { ok: false, error: error! };
  const nama = input.nama.trim();
  const email = input.email.trim().toLowerCase();
  if (!nama) return { ok: false, error: "Nama wajib diisi." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Format email tidak valid." };
  if (input.password.length < 8) return { ok: false, error: "Password minimal 8 karakter." };
  if (input.role !== "owner" && !input.accessRoleId) return { ok: false, error: "Pilih peran untuk user ini." };

  const admin = supabaseAdmin();
  if (!admin) return { ok: false, error: NO_KEY };
  let role: Role = "owner";
  let accessRoleId: string | null = null;
  if (input.accessRoleId) {
    if (input.role === "owner") return { ok: false, error: "Owner tidak memakai peran buatan." };
    const { data: peran } = await admin.from("access_roles").select("id,dasar").eq("id", input.accessRoleId).maybeSingle();
    if (!peran) return { ok: false, error: "Peran tidak ditemukan. Muat ulang halaman." };
    role = peran.dasar as Role;
    accessRoleId = peran.id as string;
  }
  const { data, error: e1 } = await admin.auth.admin.createUser({
    email,
    password: input.password,
    email_confirm: true,
    user_metadata: { nama },
  });
  if (e1 || !data.user) {
    const msg = e1?.message ?? "Gagal membuat user.";
    return { ok: false, error: /already|registered|exists/i.test(msg) ? "Email ini sudah terdaftar." : msg };
  }
  // trigger handle_new_user membuat profil kasir nonaktif; set role & aktifkan
  const { error: e2 } = await admin.from("profiles").update({ nama, role, aktif: true, access_role_id: accessRoleId }).eq("id", data.user.id);
  if (e2) return { ok: false, error: e2.message };
  return { ok: true };
}

export async function resetPassword(input: { id: string; password: string }): Promise<Result> {
  const { me, error } = await guard();
  if (!me) return { ok: false, error: error! };
  if (input.password.length < 8) return { ok: false, error: "Password minimal 8 karakter." };
  const admin = supabaseAdmin();
  if (!admin) return { ok: false, error: NO_KEY };
  const { data: target } = await admin.from("profiles").select("role").eq("id", input.id).maybeSingle();
  if (!target) return { ok: false, error: "User tidak ditemukan." };
  const { error: e } = await admin.auth.admin.updateUserById(input.id, { password: input.password });
  if (e) return { ok: false, error: e.message };
  return { ok: true };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Ganti email login di Supabase Auth dan salinannya di profiles (dipakai daftar staff & ganti akun kasir) */
async function setEmail(admin: NonNullable<ReturnType<typeof supabaseAdmin>>, id: string, email: string): Promise<Result> {
  const { error: e1 } = await admin.auth.admin.updateUserById(id, { email, email_confirm: true });
  if (e1) {
    return { ok: false, error: /already|registered|exists/i.test(e1.message) ? "Email ini sudah dipakai akun lain." : e1.message };
  }
  const { error: e2 } = await admin.from("profiles").update({ email }).eq("id", id);
  if (e2) return { ok: false, error: e2.message };
  return { ok: true };
}

export async function changeUserEmail(input: { id: string; email: string }): Promise<Result> {
  const { me, error } = await guard();
  if (!me) return { ok: false, error: error! };
  const email = input.email.trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return { ok: false, error: "Format email tidak valid." };
  const admin = supabaseAdmin();
  if (!admin) return { ok: false, error: NO_KEY };
  const { data: target } = await admin.from("profiles").select("email").eq("id", input.id).maybeSingle();
  if (!target) return { ok: false, error: "User tidak ditemukan." };
  if (target.email === email) return { ok: true };
  return setEmail(admin, input.id, email);
}

/** Owner mengganti email akunnya sendiri dari menu Profil. Wajib password saat ini. */
export async function changeMyEmail(input: { email: string; password: string }): Promise<Result> {
  const { me, error } = await guard();
  if (!me) return { ok: false, error: error! };
  const email = input.email.trim().toLowerCase();
  if (!EMAIL_RE.test(email)) return { ok: false, error: "Format email tidak valid." };
  if (!input.password) return { ok: false, error: "Masukkan password saat ini." };
  const admin = supabaseAdmin();
  if (!admin) return { ok: false, error: NO_KEY };
  const { data: au } = await admin.auth.admin.getUserById(me.id);
  const current = au.user?.email ?? me.email;
  if (!current) return { ok: false, error: "Email akun saat ini tidak ditemukan." };
  if (current.toLowerCase() === email) return { ok: false, error: "Email baru sama dengan email saat ini." };
  // Cek password tanpa menyentuh sesi yang sedang login
  const check = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { error: e } = await check.auth.signInWithPassword({ email: current, password: input.password });
  if (e) return { ok: false, error: "Password saat ini salah." };
  await check.auth.signOut({ scope: "local" });
  return setEmail(admin, me.id, email);
}

/** Hapus akun permanen. Akun yang sudah tercatat di transaksi/shift ditolak database agar riwayat utuh. */
export async function deleteUser(input: { id: string }): Promise<Result> {
  const { me, error } = await guard();
  if (!me) return { ok: false, error: error! };
  if (input.id === me.id) return { ok: false, error: "Akun sendiri tidak bisa dihapus." };
  const admin = supabaseAdmin();
  if (!admin) return { ok: false, error: NO_KEY };
  const { data: target } = await admin.from("profiles").select("id").eq("id", input.id).maybeSingle();
  if (!target) return { ok: false, error: "User tidak ditemukan." };
  const { error: e } = await admin.auth.admin.deleteUser(input.id);
  if (e) {
    return {
      ok: false,
      error: /database error|foreign key|violates/i.test(e.message)
        ? "Akun ini sudah tercatat di transaksi, shift, atau riwayat lain, jadi tidak bisa dihapus agar laporan tetap utuh. Nonaktifkan akunnya lewat tombol Ubah."
        : e.message,
    };
  }
  return { ok: true };
}
