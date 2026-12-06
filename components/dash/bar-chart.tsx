"use client";

import { useState } from "react";
import { rp, fmtDate } from "@/lib/format";

/**
 * Grafik batang satu seri (DSB-03). Warna data #b0582c: turunan hue bata brand,
 * lolos validator dataviz (lightness band, chroma floor, kontras >= 3:1 di putih).
 */
const BAR = "#b0582c";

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

export function DailyBarChart({ data, label }: { data: { tanggal: string; nilai: number }[]; label: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 720;
  const H = 220;
  const padL = 52;
  const padB = 26;
  const padT = 10;
  const plotW = W - padL - 8;
  const plotH = H - padB - padT;
  const max = niceMax(Math.max(...data.map((d) => d.nilai), 0));
  const slot = plotW / Math.max(data.length, 1);
  const barW = Math.max(Math.min(slot - 2, 36), 2);
  const every = Math.ceil(data.length / 8);
  const ticks = [0, max / 2, max];

  return (
    <figure className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={label}>
        {ticks.map((t) => {
          const y = padT + plotH - (t / max) * plotH;
          return (
            <g key={t}>
              <line x1={padL} x2={W - 8} y1={y} y2={y} stroke="#e2ddd2" strokeWidth={1} />
              <text x={padL - 8} y={y + 4} textAnchor="end" fontSize={11} fill="#5b574f">
                {short(t)}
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
              <rect x={padL + i * slot} y={padT} width={slot} height={plotH} fill={hover === i ? "#f4f1ea" : "transparent"} />
              {h > 0 ? (
                <path
                  d={`M${x},${padT + plotH} V${y + r} Q${x},${y} ${x + r},${y} H${x + barW - r} Q${x + barW},${y} ${x + barW},${y + r} V${padT + plotH} Z`}
                  fill={BAR}
                  opacity={hover === null || hover === i ? 1 : 0.55}
                />
              ) : null}
              <rect x={padL + i * slot} y={padT} width={slot} height={plotH} fill="transparent" strokeWidth={2} />
              {i % every === 0 ? (
                <text x={padL + i * slot + slot / 2} y={H - 8} textAnchor="middle" fontSize={11} fill="#5b574f">
                  {d.tanggal.slice(8, 10)}/{d.tanggal.slice(5, 7)}
                </text>
              ) : null}
            </g>
          );
        })}
        <line x1={padL} x2={W - 8} y1={padT + plotH} y2={padT + plotH} stroke="#c9c2b4" strokeWidth={1} />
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
