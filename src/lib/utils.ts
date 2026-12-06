import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const money = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0, minimumFractionDigits: 0 });
const money2 = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 2, minimumFractionDigits: 2 });

export function fmtMoney(n: number, decimals = false) {
  return (decimals ? money2 : money).format(Number.isFinite(n) ? n : 0);
}

export function fmtQty(n: number, tipo: "UNIDAD" | "PESO") {
  if (tipo === "PESO") return `${n.toLocaleString("es-AR", { minimumFractionDigits: 3, maximumFractionDigits: 3 })} kg`;
  return `${n.toLocaleString("es-AR", { maximumFractionDigits: 0 })} u.`;
}

export function fmtNum(n: number, d = 0) {
  return n.toLocaleString("es-AR", { minimumFractionDigits: d, maximumFractionDigits: d });
}

export function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export function fmtDateTime(iso: string) {
  return new Date(iso).toLocaleString("es-AR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

export function fmtTime(iso: string) {
  return new Date(iso).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
}

export function round3(n: number) {
  return Math.round(n * 1000) / 1000;
}

export function round2(n: number) {
  return Math.round(n * 100) / 100;
}

/** Fecha local YYYY-MM-DD */
export function dayKey(d: Date | string) {
  const x = typeof d === "string" ? new Date(d) : d;
  const m = String(x.getMonth() + 1).padStart(2, "0");
  const day = String(x.getDate()).padStart(2, "0");
  return `${x.getFullYear()}-${m}-${day}`;
}

/** Id único (UUID v4), compatible con las columnas uuid de Supabase */
export function uid(_prefix = "") {
  void _prefix;
  return crypto.randomUUID();
}

/** Parseo tolerante de números en formato es-AR ("1.250,5") o en ("1250.5"). */
export function parseNum(v: string): number {
  if (!v) return NaN;
  let s = v.trim().replace(/\$/g, "").replace(/\s/g, "");
  if (s.includes(",") && s.includes(".")) s = s.replace(/\./g, "").replace(",", ".");
  else if (s.includes(",")) s = s.replace(",", ".");
  return Number(s);
}

export function calcPrecioVenta(costo: number, margen: number, redondeo = 0) {
  const v = costo * (1 + margen / 100);
  return redondear(v, redondeo);
}

export function redondear(v: number, multiplo: number) {
  if (!multiplo) return round2(v);
  return Math.round(v / multiplo) * multiplo;
}

export function diasHasta(fecha: string | null | undefined) {
  if (!fecha) return null;
  const hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  const f = new Date(fecha + "T00:00:00");
  return Math.round((f.getTime() - hoy.getTime()) / 86400000);
}
