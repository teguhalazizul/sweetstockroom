import "server-only";
import { redirect } from "next/navigation";
import { supabaseServer } from "./supabase/server";
import type { Access, Profile, Role } from "./types";
import { AKSI } from "./nav";

/** Profil user yang login dan aktif, atau null */
export async function getProfile(): Promise<Profile | null> {
  const supabase = await supabaseServer();
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub;
  if (!uid) return null;
  const { data } = await supabase.from("profiles").select("id,nama,email,role,aktif,access_role_id").eq("id", uid).maybeSingle();
  return (data as Profile | null) ?? null;
}

/** Aksi staf yang belum dipasangi peran: semua kecuali ubah harga & diskon (sama dengan database) */
const STAF_TANPA_PERAN = AKSI.map((a) => a.key).filter((k) => k !== "kasir.ubah_harga");

/** Hak akses menu & aksi user dari perannya. Owner: semua. */
export async function getAccess(profile: Profile): Promise<Access> {
  if (profile.role === "owner") return { peran: null, menus: null, aksi: null, kasir: true };
  const fallback: Access = { peran: null, menus: profile.role === "kasir" ? [] : null, aksi: STAF_TANPA_PERAN, kasir: true };
  if (!profile.access_role_id) return fallback;
  const supabase = await supabaseServer();
  const { data } = await supabase.from("access_roles").select("*").eq("id", profile.access_role_id).maybeSingle();
  if (!data) return fallback;
  return {
    peran: data.nama as string,
    menus: (data.menus as string[]) ?? [],
    aksi: (data.aksi as string[]) ?? [],
    kasir: data.layar_kasir !== false,
  };
}

export function homeFor(role: Role) {
  return role === "kasir" ? "/kasir" : "/dashboard";
}

/** Dipakai di layout: arahkan ke login bila tidak berhak */
export async function requireRole(roles: Role[]) {
  const profile = await getProfile();
  if (!profile) redirect("/login");
  if (!profile.aktif) redirect("/login?nonaktif=1");
  if (!roles.includes(profile.role)) redirect(homeFor(profile.role));
  return profile;
}
