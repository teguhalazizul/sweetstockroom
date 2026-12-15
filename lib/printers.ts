"use client";

import { useSyncExternalStore } from "react";

/**
 * Printer disimpan per komputer (localStorage), karena tiap PC kasir punya printer sendiri.
 * Web mencetak lewat driver Windows (dialog cetak Chrome), jadi semua printer thermal
 * yang drivernya terpasang bisa dipakai. Pengaturan di sini menentukan lebar kertas,
 * ukuran huruf, jumlah salinan, dan printer mana yang dipakai untuk struk atau label.
 */

export type PrinterJenis = "struk" | "label" | "keduanya";
export type PrinterKoneksi = "usb" | "lan" | "bluetooth";
export type PrinterFont = "kecil" | "normal" | "besar";

export type PrinterProfile = {
  id: string;
  nama: string;
  model: string;
  jenis: PrinterJenis;
  koneksi: PrinterKoneksi;
  /** Alamat IP untuk printer LAN, hanya catatan untuk memasang driver */
  alamat: string;
  /** Lebar kertas dalam mm */
  lebar: number;
  font: PrinterFont;
  salinan: number;
};

export type PrinterConfig = { printers: PrinterProfile[]; struk: string | null; label: string | null };

export type PrinterPreset = Omit<PrinterProfile, "id" | "nama" | "alamat" | "font" | "salinan"> & { catatan: string };

export const PRESETS: PrinterPreset[] = [
  { model: "Eppos EP5858L", jenis: "struk", koneksi: "usb", lebar: 58, catatan: "Printer thermal struk 58 mm." },
  { model: "IWARE IW-8220", jenis: "struk", koneksi: "usb", lebar: 80, catatan: "Printer thermal struk 80 mm, USB dan LAN." },
  { model: "Xprinter XP-420B", jenis: "keduanya", koneksi: "usb", lebar: 100, catatan: "Printer label 4 inci (sampai 108 mm). Bisa untuk stiker label dan struk lebar." },
  { model: "Lainnya", jenis: "struk", koneksi: "usb", lebar: 80, catatan: "Printer lain. Sesuaikan lebar kertas." },
];

export const LEBAR = [58, 80, 100] as const;
export const KONEKSI: Record<PrinterKoneksi, string> = { usb: "USB", lan: "LAN / jaringan", bluetooth: "Bluetooth" };
export const JENIS: Record<PrinterJenis, string> = { struk: "Struk", label: "Label", keduanya: "Struk dan label" };
export const FONT: Record<PrinterFont, string> = { kecil: "Kecil", normal: "Normal", besar: "Besar" };
const FONT_PX: Record<PrinterFont, number> = { kecil: 11, normal: 12, besar: 14 };

/** Lebar area cetak: printer thermal tidak bisa mencetak sampai tepi kertas */
export function areaCetak(lebar: number) {
  if (lebar <= 58) return 48;
  if (lebar <= 80) return 72;
  return lebar - 4;
}
export const fontPx = (f: PrinterFont) => FONT_PX[f] ?? 12;
export const bisaStruk = (p: PrinterProfile) => p.jenis !== "label";
export const bisaLabel = (p: PrinterProfile) => p.jenis !== "struk";

const KEY = "sweetstockroom-printers";
const EMPTY: PrinterConfig = { printers: [], struk: null, label: null };
let cache: { raw: string | null; val: PrinterConfig } = { raw: null, val: EMPTY };
const listeners = new Set<() => void>();

function read(): PrinterConfig {
  if (typeof window === "undefined") return EMPTY;
  const raw = window.localStorage.getItem(KEY);
  if (raw === cache.raw) return cache.val;
  let val = EMPTY;
  try {
    const j = raw ? (JSON.parse(raw) as Partial<PrinterConfig>) : null;
    if (j && Array.isArray(j.printers)) val = { printers: j.printers, struk: j.struk ?? null, label: j.label ?? null };
  } catch {
    val = EMPTY;
  }
  cache = { raw, val };
  return val;
}

export function savePrinterConfig(next: PrinterConfig) {
  // Pilihan printer harus sesuai jenisnya; printer yang dihapus ikut dilepas
  const find = (id: string | null) => next.printers.find((p) => p.id === id);
  const s = find(next.struk);
  const l = find(next.label);
  const clean: PrinterConfig = {
    printers: next.printers,
    struk: s && bisaStruk(s) ? s.id : null,
    label: l && bisaLabel(l) ? l.id : null,
  };
  window.localStorage.setItem(KEY, JSON.stringify(clean));
  listeners.forEach((f) => f());
}

function subscribe(f: () => void) {
  listeners.add(f);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) f();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(f);
    window.removeEventListener("storage", onStorage);
  };
}

export function usePrinterConfig() {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

export function getPrinterConfig() {
  return read();
}

/** Printer struk aktif di PC ini; id bisa dipaksa untuk tes cetak */
export function strukPrinter(cfg: PrinterConfig, forceId?: string | null) {
  return cfg.printers.find((p) => p.id === (forceId || cfg.struk)) ?? null;
}
export function labelPrinter(cfg: PrinterConfig) {
  return cfg.printers.find((p) => p.id === cfg.label) ?? null;
}

export function newPrinterId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `p${Date.now()}`;
}
