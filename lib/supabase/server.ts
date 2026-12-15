import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { REMEMBER_COOKIE, sessionCookieOptions } from "@/lib/remember";

export async function supabaseServer() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (list) => {
          try {
            const remember = cookieStore.get(REMEMBER_COOKIE)?.value;
            list.forEach(({ name, value, options }) => cookieStore.set(name, value, sessionCookieOptions(name, options, remember)));
          } catch {
            // Dipanggil dari Server Component: cookie diperbarui oleh proxy.ts
          }
        },
      },
    },
  );
}

/** Client service role. Hanya untuk server action yang sudah memeriksa role pemanggil. */
export function supabaseAdmin() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) return null;
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
