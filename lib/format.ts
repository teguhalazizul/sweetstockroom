const rupiahFmt = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });

/** Rp1.250.000 (PRD 4.2) */
export function rp(value: number | string | null | undefined) {
  const n = Math.round(Number(value ?? 0));
  return `${n < 0 ? "-" : ""}Rp${rupiahFmt.format(Math.abs(n))}`;
}

export function num(value: number | string | null | undefined) {
  return rupiahFmt.format(Number(value ?? 0));
}

/** Mengubah teks input "1.250.000" atau "1250000" menjadi angka */
export function parseRp(text: string) {
  const digits = text.replace(/[^\d]/g, "");
  return digits ? Number(digits) : 0;
}

const TZ = "Asia/Jakarta";

export function fmtDate(iso: string | Date | null | undefined) {
  if (!iso) return "-";
  return new Intl.DateTimeFormat("id-ID", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" }).format(
    new Date(iso),
  );
}

export function fmtDateTime(iso: string | Date | null | undefined) {
  if (!iso) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: TZ,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

/** Cap waktu WIB untuk nama file unduhan: 2026-12-18_14-05-09 */
export function fileStamp(d: Date = new Date()) {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })
      .formatToParts(d)
      .map((x) => [x.type, x.value]),
  );
  return `${p.year}-${p.month}-${p.day}_${p.hour}-${p.minute}-${p.second}`;
}

/** Tanggal dan jam lengkap sampai detik, contoh 18 Des 2026 14.05.09 */
export function fmtDateTimeSec(iso: string | Date | null | undefined) {
  if (!iso) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: TZ,
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(iso));
}

export function fmtTime(iso: string | Date | null | undefined) {
  if (!iso) return "-";
  return new Intl.DateTimeFormat("id-ID", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

/** Tanggal hari ini di WIB, format YYYY-MM-DD */
export function todayWIB() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
}

export function addDays(ymd: string, days: number) {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Batas periode [from, to) dalam WIB untuk RPC laporan */
export function wibRange(fromYmd: string, toYmdInclusive: string) {
  return {
    from: `${fromYmd}T00:00:00+07:00`,
    to: `${addDays(toYmdInclusive, 1)}T00:00:00+07:00`,
  };
}

export type PeriodKey = "hari_ini" | "kemarin" | "7_hari" | "30_hari" | "bulan_ini" | "6_bulan" | "tahun_ini" | "semua" | "custom";

/** Pilihan periode bawaan (laporan, Beranda) */
export const PERIOD_KEYS: PeriodKey[] = ["hari_ini", "kemarin", "7_hari", "30_hari", "bulan_ini", "custom"];

export const PERIOD_LABEL: Record<PeriodKey, string> = {
  hari_ini: "Hari Ini",
  kemarin: "Kemarin",
  "7_hari": "7 Hari",
  "30_hari": "30 Hari",
  bulan_ini: "Bulan Ini",
  "6_bulan": "6 Bulan",
  tahun_ini: "Tahun Ini",
  semua: "Semua Waktu",
  custom: "Pilih Tanggal",
};

export function periodDates(key: PeriodKey, custom?: { from: string; to: string }) {
  const today = todayWIB();
  switch (key) {
    case "hari_ini":
      return { from: today, to: today };
    case "kemarin": {
      const y = addDays(today, -1);
      return { from: y, to: y };
    }
    case "7_hari":
      return { from: addDays(today, -6), to: today };
    case "30_hari":
      return { from: addDays(today, -29), to: today };
    case "bulan_ini":
      return { from: `${today.slice(0, 8)}01`, to: today };
    case "6_bulan": {
      // 6 bulan terakhir termasuk bulan ini
      const [y, m] = today.split("-").map(Number);
      const d = new Date(Date.UTC(y, m - 1 - 5, 1));
      return { from: d.toISOString().slice(0, 10), to: today };
    }
    case "tahun_ini":
      return { from: `${today.slice(0, 4)}-01-01`, to: today };
    case "semua":
      return { from: "2000-01-01", to: today };
    case "custom":
      return custom ?? { from: today, to: today };
  }
}

/** -8 -> "-8.00", 0 -> "0.00" */
export function power(v: number | string | null | undefined) {
  if (v === null || v === undefined || v === "") return "";
  const n = Number(v);
  const s = Math.abs(n).toFixed(2);
  return n > 0 ? `+${s}` : n < 0 ? `-${s}` : s;
}

export function variantLabel(v: {
  warna?: string | null;
  ukuran?: string | null;
  sph?: number | string | null;
  cyl?: number | string | null;
}) {
  const parts: string[] = [];
  if (v.warna) parts.push(v.warna);
  if (v.ukuran) parts.push(v.ukuran);
  if (v.sph !== null && v.sph !== undefined) parts.push(`SPH ${power(v.sph)}`);
  if (v.cyl !== null && v.cyl !== undefined && Number(v.cyl) !== 0) parts.push(`CYL ${power(v.cyl)}`);
  return parts.join(" / ");
}

/** Normalisasi nomor WhatsApp Indonesia: 0812... / +62812... -> 62812... */
export function normalizeWa(input: string) {
  let d = input.replace(/[^\d]/g, "");
  if (!d) return "";
  if (d.startsWith("0")) d = `62${d.slice(1)}`;
  else if (d.startsWith("8")) d = `62${d}`;
  return d;
}

export function waDisplay(wa: string | null | undefined) {
  if (!wa) return "-";
  const local = wa.startsWith("62") ? `0${wa.slice(2)}` : wa;
  return local.replace(/(\d{4})(\d{4})(\d+)/, "$1-$2-$3");
}
