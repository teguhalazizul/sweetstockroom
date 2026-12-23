"use client";

import { createFirstOwner } from "./actions";

import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { Button, Field, Input } from "@/components/ui";

export function SetupForm() {
  const [nama, setNama] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError("Kata sandi minimal 8 karakter.");
    setLoading(true);
    const viaServer = await createFirstOwner({ nama, email, password });
    if (viaServer) {
      if (!viaServer.ok) {
        setLoading(false);
        return setError(viaServer.error ?? "Gagal membuat akun.");
      }
      const { error: le } = await supabaseBrowser().auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
      setLoading(false);
      if (le) return setError(errMsg(le));
      return window.location.assign("/");
    }
    const { data, error } = await supabaseBrowser().auth.signUp({
      email: email.trim(),
      password,
      options: { data: { nama: nama.trim() } },
    });
    setLoading(false);
    if (error) return setError(errMsg(error));
    if (data.session) {
      window.location.assign("/");
    } else {
      setInfo("Akun dibuat. Buka email Anda dan klik tautan konfirmasi, lalu masuk.");
    }
  }

  if (info)
    return (
      <div className="flex flex-col gap-4">
        <p role="status" className="rounded-[var(--radius-ui)] bg-ok-bg px-3 py-2 text-sm text-ok">
          {info}
        </p>
        <a href="/login" className="text-sm font-medium underline underline-offset-2 hover:text-hover">
          Ke Halaman Masuk
        </a>
      </div>
    );

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
      <Field label="Nama" htmlFor="nama">
        <Input id="nama" required value={nama} onChange={(e) => setNama(e.target.value)} autoComplete="name" />
      </Field>
      <Field label="Email" htmlFor="email">
        <Input id="email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" />
      </Field>
      <Field label="Kata Sandi" htmlFor="password" hint="Minimal 8 karakter">
        <Input
          id="password"
          type="password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="new-password"
        />
      </Field>
      {error ? (
        <p role="alert" className="text-sm text-bad">
          {error}
        </p>
      ) : null}
      <Button type="submit" variant="primary" loading={loading} disabled={!nama || !email || !password}>
        Buat Akun Owner
      </Button>
    </form>
  );
}
