"use server";

import { getProfile } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/server";
import type { Role } from "@/lib/types";

type Result = { ok: true } | { ok: false; error: string };

const NO_KEY =
  "SUPABASE_SERVICE_ROLE_KEY belum diisi di file .env.local server. Isi dari Supabase Dashboard > Project Settings > API Keys, lalu jalankan ulang server.";

async function guard() {
  const me = await getProfile();
  if (!me || !me.aktif || (me.role !== "owner" && me.role !== "admin")) return { me: null, error: "Hanya Owner atau Admin yang boleh mengelola user." };
  if (me.role !== "owner" && me.access_role_id) return { me: null, error: "Hanya Owner atau Admin dengan akses penuh yang boleh mengelola user." };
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
  if (!["owner", "admin", "kasir"].includes(input.role)) return { ok: false, error: "Role tidak dikenal." };
  if (me.role === "admin" && input.role === "owner") return { ok: false, error: "Admin tidak bisa membuat akun Owner." };

  const admin = supabaseAdmin();
  if (!admin) return { ok: false, error: NO_KEY };
  let role = input.role;
  let accessRoleId: string | null = null;
  if (input.accessRoleId) {
    if (role === "owner") return { ok: false, error: "Owner tidak memakai peran buatan." };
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
  if (me.role === "admin" && target.role === "owner") return { ok: false, error: "Admin tidak bisa mengubah akun Owner." };
  const { error: e } = await admin.auth.admin.updateUserById(input.id, { password: input.password });
  if (e) return { ok: false, error: e.message };
  return { ok: true };
}
