"use client";

import { useEffect, useRef, useState } from "react";
import { rp, fmtDate } from "@/lib/format";

/**
 * Grafik batang satu seri (DSB-03). Warna data #b0582c: turunan hue bata brand,
 * lolos validator dataviz (lightness band, chroma floor, kontras >= 3:1 di putih).
 */
const BAR = "#b0582c";

/** Varian Stitch: batang konteks abu (#8f95a1, 3:1 di putih), batang terakhir disorot rose. */
const THEMES = {
  default: { bar: BAR, hi: BAR, grid: "#e2ddd2", axis: "#c9c2b4", text: "#5b574f", textHi: "#5b574f", hover: "#f4f1ea" },
  stitch: { bar: "#8f95a1", hi: "#e11d74", grid: "#e5e7eb", axis: "#e5e7eb", text: "#6b7280", textHi: "#111827", hover: "#f8f9fb" },
} as const;

const HARI = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
function weekday(ymd: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  return HARI[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
}

function short(n: number) {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1).replace(".", ",")} M`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(".", ",")} jt`;
  if (n >= 1_000) return `${Math.round(n / 1_000)} rb`;
  return String(n);
}

function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const m = v / p;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p;
}

export function DailyBarChart({
  data,
  label,
  theme = "stitch",
}: {
  data: { tanggal: string; nilai: number }[];
  label: string;
  theme?: keyof typeof THEMES;
}) {
  const [hover, setHover] = useState<number | null>(null);
  // Lebar SVG mengikuti wadah agar teks sumbu tetap 11px di layar HP (tidak ikut diperkecil)
  const box = useRef<HTMLElement>(null);
  const [boxW, setBoxW] = useState(720);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setBoxW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const t = THEMES[theme];
  const stitch = theme === "stitch";
  const last = data.length - 1;
  const narrow = boxW < 480;
  const W = Math.max(boxW, 260);
  const H = narrow ? 190 : 220;
  const padL = narrow ? 44 : 52;
  const padB = 26;
  const padT = 10;
  const plotW = W - padL - 8;
  const plotH = H - padB - padT;
  const max = niceMax(Math.max(...data.map((d) => d.nilai), 0));
  const slot = plotW / Math.max(data.length, 1);
  const barW = Math.max(Math.min(slot - 2, 36), 2);
  const every = Math.ceil(data.length / Math.max(Math.floor(plotW / 44), 1));
  const ticks = [0, max / 2, max];

  return (
    <figure ref={box} className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={label}>
        {ticks.map((tick) => {
          const y = padT + plotH - (tick / max) * plotH;
          return (
            <g key={tick}>
              <line x1={padL} x2={W - 8} y1={y} y2={y} stroke={t.grid} strokeWidth={1} />
              <text x={padL - 8} y={y + 4} textAnchor="end" fontSize={11} fill={t.text}>
                {short(tick)}
              </text>
            </g>
          );
        })}
        {data.map((d, i) => {
          const h = (d.nilai / max) * plotH;
          const x = padL + i * slot + (slot - barW) / 2;
          const y = padT + plotH - h;
          const r = Math.min(4, barW / 2, h);
          return (
            <g
              key={d.tanggal}
              tabIndex={0}
              role="img"
              aria-label={`${fmtDate(d.tanggal)}: ${rp(d.nilai)}`}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              className="outline-none focus-visible:[&>rect:last-child]:stroke-ink"
            >
              {/* area hover lebih besar dari batang */}
              <rect x={padL + i * slot} y={padT} width={slot} height={plotH} fill={hover === i ? t.hover : "transparent"} />
              {h > 0 ? (
                <path
                  d={`M${x},${padT + plotH} V${y + r} Q${x},${y} ${x + r},${y} H${x + barW - r} Q${x + barW},${y} ${x + barW},${y + r} V${padT + plotH} Z`}
                  fill={stitch && i === last ? t.hi : t.bar}
                  opacity={hover === null || hover === i ? 1 : 0.55}
                />
              ) : null}
              <rect x={padL + i * slot} y={padT} width={slot} height={plotH} fill="transparent" strokeWidth={2} />
              {/* label terakhir selalu tampil (varian Stitch); label biasa yang terlalu dekat dengannya disembunyikan */}
              {(i % every === 0 && !(stitch && i !== last && last - i < every)) || (stitch && i === last) ? (
                <text
                  x={i === last && padL + i * slot + slot / 2 > W - 22 ? W - 2 : padL + i * slot + slot / 2}
                  y={H - 8}
                  textAnchor={i === last && padL + i * slot + slot / 2 > W - 22 ? "end" : "middle"}
                  fontSize={11}
                  fontWeight={stitch && i === last ? 600 : 400}
                  fill={stitch && i === last ? t.textHi : t.text}
                >
                  {stitch && data.length <= 7 ? weekday(d.tanggal) : `${d.tanggal.slice(8, 10)}/${d.tanggal.slice(5, 7)}`}
                </text>
              ) : null}
            </g>
          );
        })}
        <line x1={padL} x2={W - 8} y1={padT + plotH} y2={padT + plotH} stroke={t.axis} strokeWidth={1} />
      </svg>
      {hover !== null && data[hover] ? (
        <div
          className="pointer-events-none absolute top-0 -translate-x-1/2 rounded-[var(--radius-ui)] bg-ink px-2.5 py-1.5 text-xs text-white shadow-[0_4px_12px_rgb(0_0_0/0.2)]"
          style={{ left: `${((padL + hover * slot + slot / 2) / W) * 100}%` }}
        >
          <span className="block text-white/75">{fmtDate(data[hover].tanggal)}</span>
          <span className="num font-semibold">{rp(data[hover].nilai)}</span>
        </div>
      ) : null}
      <details className="mt-2 text-sm">
        <summary className="inline-flex min-h-11 items-center text-muted underline underline-offset-2">Lihat sebagai tabel</summary>
        <table className="mt-2 w-full max-w-sm text-sm">
          <thead>
            <tr className="text-left text-xs text-muted">
              <th className="py-1 font-semibold">Tanggal</th>
              <th className="py-1 text-right font-semibold">Penjualan bersih</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.tanggal} className="border-t border-line">
                <td className="py-1">{fmtDate(d.tanggal)}</td>
                <td className="num py-1 text-right">{rp(d.nilai)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
