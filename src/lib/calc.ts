import type { DB, MedioPago, Producto, Turno, Venta } from "./types";
import { dayKey, diasHasta } from "./utils";

export function saldoCliente(db: DB, clienteId: string) {
  return db.movimientosCuenta
    .filter((m) => m.cliente_id === clienteId)
    .reduce((s, m) => s + (m.tipo === "CARGO" ? m.monto : -m.monto), 0);
}

export function turnoAbierto(db: DB): Turno | undefined {
  return db.turnos.find((t) => t.estado === "ABIERTO");
}

export function resumenTurno(db: DB, turnoId: string) {
  const t = db.turnos.find((x) => x.id === turnoId);
  const ventas = db.ventas.filter((v) => v.turno_id === turnoId && !v.anulada);
  const porMedio: Record<MedioPago, number> = { EFECTIVO: 0, TRANSFERENCIA: 0, TARJETA: 0, FIADO: 0 };
  for (const v of ventas) porMedio[v.medio_pago] += v.total;
  const movs = db.movimientosCaja.filter((m) => m.turno_id === turnoId);
  const ingresos = movs.filter((m) => m.tipo === "INGRESO").reduce((s, m) => s + m.monto, 0);
  const egresos = movs.filter((m) => m.tipo === "EGRESO").reduce((s, m) => s + m.monto, 0);
  const totalVentas = ventas.reduce((s, v) => s + v.total, 0);
  const esperado = (t?.monto_inicial ?? 0) + porMedio.EFECTIVO + ingresos - egresos;
  return { turno: t, ventas, porMedio, movs, ingresos, egresos, totalVentas, esperado, cantidad: ventas.length };
}

export function stockBajo(p: Producto) {
  return p.stock_actual <= p.stock_minimo;
}

export function vencimientoProximo(p: Producto, dias = 7) {
  const d = diasHasta(p.fecha_vencimiento);
  return d !== null && d <= dias;
}

export function ventasValidas(db: DB) {
  return db.ventas.filter((v) => !v.anulada);
}

export function kpis(ventas: Venta[]) {
  const total = ventas.reduce((s, v) => s + v.total, 0);
  const costo = ventas.reduce((s, v) => s + v.costo_total, 0);
  return { total, costo, ganancia: total - costo, cantidad: ventas.length, ticket: ventas.length ? total / ventas.length : 0 };
}

export function ventasDelDia(db: DB, d = new Date()) {
  const k = dayKey(d);
  return ventasValidas(db).filter((v) => dayKey(v.fecha) === k);
}

export function ventasDelMes(db: DB, d = new Date()) {
  return ventasValidas(db).filter((v) => {
    const x = new Date(v.fecha);
    return x.getMonth() === d.getMonth() && x.getFullYear() === d.getFullYear();
  });
}
