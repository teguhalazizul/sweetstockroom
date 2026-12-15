"use client";
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { parse, serialize } from "cookie";
import { REMEMBER_COOKIE, sessionCookieOptions } from "@/lib/remember";

let client: SupabaseClient | null = null;

export function supabaseBrowser() {
  if (!client) {
    client = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      {
        cookies: {
          getAll: () => Object.entries(parse(document.cookie)).map(([name, value]) => ({ name, value: value ?? "" })),
          setAll: (list) => {
            const remember = parse(document.cookie)[REMEMBER_COOKIE];
            for (const { name, value, options } of list) {
              document.cookie = serialize(name, value, sessionCookieOptions(name, options, remember));
            }
          },
        },
      },
    );
  }
  return client;
}

/** Simpan pilihan "Ingat saya" sebelum login. Ingat = 1 tahun; tidak = hilang saat browser ditutup. */
export function setRemember(remember: boolean) {
  document.cookie = serialize(REMEMBER_COOKIE, remember ? "1" : "0", {
    path: "/",
    sameSite: "lax",
    ...(remember ? { maxAge: 365 * 24 * 60 * 60 } : {}),
  });
}
