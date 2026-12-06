import { createClient } from "@supabase/supabase-js";

// Dipanggil Vercel Cron (lihat vercel.json) agar project Supabase tidak dijeda karena sepi.
// Bila CRON_SECRET diisi, Vercel mengirim header "Authorization: Bearer <CRON_SECRET>"
// dan permintaan tanpa header itu ditolak.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret && request.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ ok: false, error: "Tidak diizinkan" }, { status: 401 });
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const sumber = request.headers.get("user-agent")?.includes("vercel-cron") ? "vercel-cron" : "web";
  const { data, error } = await supabase.rpc("keepalive", { p_sumber: sumber });
  if (error) {
    return Response.json({ ok: false, error: error.message }, { status: 502 });
  }
  return Response.json(data, { headers: { "cache-control": "no-store" } });
}
