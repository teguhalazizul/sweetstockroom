"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";

/**
 * Garis tipis di atas layar saat pindah menu. Mulai ketika link internal diklik
 * (atau startNavProgress() dipanggil sebelum router.push), selesai ketika URL berubah.
 * Tujuannya: klik menu langsung terasa direspons walau server masih menyiapkan halaman.
 */
const EVENT = "ss:nav-start";

export function startNavProgress() {
  window.dispatchEvent(new Event(EVENT));
}

function isInternalNav(e: MouseEvent): string | null {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return null;
  const a = (e.target as Element | null)?.closest?.("a");
  if (!a || !a.href || a.target === "_blank" || a.hasAttribute("download")) return null;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin) return null;
  const now = location.pathname + location.search;
  const next = url.pathname + url.search;
  return next === now ? null : next;
}

function Bar() {
  const path = usePathname();
  const query = useSearchParams().toString();
  const [state, setState] = useState<"idle" | "run" | "done">("idle");
  const timers = useRef<number[]>([]);

  const clear = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };

  useEffect(() => {
    const start = () => {
      clear();
      setState("run");
      // jaga-jaga bila navigasi dibatalkan: jangan biarkan garis menggantung
      timers.current.push(window.setTimeout(() => setState("idle"), 10000));
    };
    const onClick = (e: MouseEvent) => {
      if (isInternalNav(e)) start();
    };
    document.addEventListener("click", onClick, true);
    window.addEventListener(EVENT, start);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener(EVENT, start);
      clear();
    };
  }, []);

  // URL berubah = halaman baru sudah tampil
  useEffect(() => {
    setState((s) => {
      if (s !== "run") return s;
      clear();
      timers.current.push(window.setTimeout(() => setState("idle"), 300));
      return "done";
    });
  }, [path, query]);

  if (state === "idle") return null;
  return (
    <div
      role="progressbar"
      aria-label="Memuat Halaman"
      aria-busy={state === "run"}
      className="no-print pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px] overflow-hidden"
    >
      <div
        className={
          state === "run"
            ? "nav-progress-run h-full origin-left bg-accent"
            : "h-full origin-left scale-x-100 bg-accent opacity-0 transition-[opacity,transform] duration-300"
        }
      />
    </div>
  );
}

export function NavProgress() {
  return (
    <Suspense fallback={null}>
      <Bar />
    </Suspense>
  );
}

/** router.push dengan garis loading */
export function pushWithProgress(router: { push: (href: string) => void }, href: string) {
  startNavProgress();
  router.push(href);
}
