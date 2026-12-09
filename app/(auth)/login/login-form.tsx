"use client";

import { useState } from "react";
import { AlertCircle, ArrowRight, Eye, EyeOff } from "lucide-react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errMsg } from "@/lib/errors";
import { Spinner, cx } from "@/components/ui";

const inputCls =
  "min-h-11 w-full rounded-[var(--radius-st)] border bg-white px-3.5 py-2.5 text-sm leading-5 text-heading placeholder:text-subtle transition-colors focus:outline-none focus:ring-2";

export function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showForgot, setShowForgot] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const { error } = await supabaseBrowser().auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setError(errMsg(error));
      setLoading(false);
      return;
    }
    // Server menentukan tujuan sesuai role (/kasir atau /dashboard)
    window.location.assign("/");
  }

  const invalid = Boolean(error);

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="email" className="text-xs font-medium leading-4 tracking-[0.1px]">
          Email
        </label>
        <input
          id="email"
          type="email"
          autoComplete="username"
          required
          placeholder="nama@sweetstockroom.id"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={invalid || undefined}
          className={cx(
            inputCls,
            invalid ? "border-danger focus:ring-danger/25" : "border-hairline focus:border-brand focus:ring-rose/30",
          )}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor="password" className="text-xs font-medium leading-4 tracking-[0.1px]">
          Kata sandi
        </label>
        <div className="relative flex items-center">
          <input
            id="password"
            type={show ? "text" : "password"}
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={invalid || undefined}
            aria-describedby={invalid ? "login-error" : undefined}
            className={cx(
              inputCls,
              "pr-12",
              invalid ? "border-danger focus:ring-danger/25" : "border-hairline focus:border-brand focus:ring-rose/30",
            )}
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            aria-label={show ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
            aria-pressed={show}
            className="absolute right-0 inline-flex size-11 items-center justify-center rounded-[var(--radius-st)] text-subtle hover:text-heading focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose"
          >
            {show ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
          </button>
        </div>
        {error ? (
          <p id="login-error" role="alert" className="mt-1 flex items-center gap-1.5 text-xs leading-4 text-danger">
            <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </p>
        ) : null}
      </div>

      <div className="-my-1 flex flex-col items-end">
        <button
          type="button"
          onClick={() => setShowForgot((s) => !s)}
          aria-expanded={showForgot}
          aria-controls="forgot-help"
          className="inline-flex min-h-11 items-center rounded-[var(--radius-st)] px-1 text-xs font-medium leading-4 text-rose hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose"
        >
          Lupa kata sandi?
        </button>
        {showForgot ? (
          <p
            id="forgot-help"
            className="w-full rounded-[var(--radius-st)] bg-canvas px-3.5 py-2.5 text-xs leading-5 text-subtle"
          >
            Kata sandi tidak bisa direset dari halaman ini. Minta Owner atau Admin mereset kata sandi Anda di menu User.
          </p>
        ) : null}
      </div>

      <button
        type="submit"
        disabled={loading || !email || !password}
        aria-busy={loading || undefined}
        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-[var(--radius-st)] bg-brand px-4 text-sm font-semibold leading-5 text-white transition-colors duration-[120ms] ease-out hover:bg-brand-hover active:bg-heading focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose focus-visible:ring-offset-2 disabled:bg-brand/45"
      >
        {loading ? (
          <>
            <Spinner />
            <span>Memeriksa akun…</span>
          </>
        ) : (
          <>
            <span>Masuk</span>
            <ArrowRight className="size-4" aria-hidden="true" />
          </>
        )}
      </button>
    </form>
  );
}
