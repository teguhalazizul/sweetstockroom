/**
 * "Ingat saya" di halaman login.
 * Cookie ss_remember=0 berarti sesi hanya bertahan sampai browser ditutup: cookie sesi Supabase
 * (sb-*) ditulis tanpa maxAge/expires. Tanpa cookie ini (atau =1) sesi bertahan seperti biasa.
 * Dipakai bersama oleh client browser, server, dan proxy.ts.
 */
export const REMEMBER_COOKIE = "ss_remember";

type Opts = { maxAge?: number; expires?: Date | string | number; [k: string]: unknown };

/** Buang masa berlaku cookie sesi Supabase bila user tidak mencentang "Ingat saya". Penghapusan (maxAge 0) tetap jalan. */
export function sessionCookieOptions<T extends Opts>(name: string, options: T, remember: string | undefined): T {
  if (remember !== "0" || !name.startsWith("sb-")) return options;
  if (options.maxAge !== undefined && options.maxAge <= 0) return options;
  const { maxAge: _m, expires: _e, ...rest } = options;
  void _m;
  void _e;
  return rest as T;
}
