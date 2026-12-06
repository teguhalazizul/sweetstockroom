import "server-only";
import { redirect } from "next/navigation";
import { supabaseServer } from "./supabase/server";
import type { Profile, Role } from "./types";

/** Profil user yang login dan aktif, atau null */
export async function getProfile(): Promise<Profile | null> {
  const supabase = await supabaseServer();
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub;
  if (!uid) return null;
  const { data } = await supabase.from("profiles").select("id,nama,email,role,aktif").eq("id", uid).maybeSingle();
  return (data as Profile | null) ?? null;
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
