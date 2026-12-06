import type { SupabaseClient } from "@supabase/supabase-js";
import type { Compra, DB, Producto, Rol, Usuario, Venta } from "../types";
import { DB_VERSION } from "../seed";

/**
 * Capa de sincronización con Supabase.
 * - loadAll: trae todas las tablas y arma el mismo objeto DB que usa el modo demo.
 * - persistDiff: compara el estado anterior con el nuevo y escribe solo lo que cambió
 *   (insert / update / delete), respetando el orden de las claves foráneas.
 * Las ventas y el cierre de turno se escriben con funciones RPC atómicas (ver store.tsx).
 */

type Row = Record<string, unknown>;

const iso = (v: unknown) => (typeof v === "string" ? new Date(v).toISOString() : (v as string | null));
const num = (v: unknown) => (v === null || v === undefined ? (v as null) : Number(v));

function numify<T extends Row>(row: T, fields: string[], dates: string[] = []): T {
  const r: Row = { ...row };
  for (const f of fields) if (f in r) r[f] = num(r[f]);
  for (const f of dates) if (f in r) r[f] = iso(r[f]);
  return r as T;
}

async function fetchAll(sb: SupabaseClient, table: string, select = "*", order = "id"): Promise<Row[]> {
  const out: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from(table).select(select).order(order).range(from, from + 999);
    if (error) throw new Error(`${table}: ${error.message}`);
    out.push(...((data ?? []) as unknown as Row[]));
    if (!data || data.length < 1000) break;
  }
  return out;
}

/** Tablas que el cajero no puede leer por RLS: devuelven vacío en vez de fallar */
async function optional(p: Promise<Row[]>) {
  try { return await p; } catch { return []; }
}

export function emptyDb(): DB {
  return {
    version: DB_VERSION,
    comercio: { nombre: "Almacén & Despensa Don Julio", direccion: "", cuit: "", telefono: "" },
    usuarios: [], categorias: [], proveedores: [], productos: [], clientes: [], movimientosCuenta: [], turnos: [],
    movimientosCaja: [], ventas: [], movimientosStock: [], compras: [], nextVentaNumero: 1,
  };
}

export async function loadAll(sb: SupabaseClient, rol: Rol): Promise<DB> {
  const isAdmin = rol === "admin";
  const [comercio, perfiles, categorias, proveedores, productos, clientes, turnos, movCaja, ventas, movStock, compras, movCuenta] = await Promise.all([
    optional(fetchAll(sb, "comercio")),
    fetchAll(sb, "perfiles", "id, nombre, email, rol"),
    fetchAll(sb, "categorias"),
    fetchAll(sb, "proveedores"),
    isAdmin ? fetchAll(sb, "productos") : fetchAll(sb, "productos_publicos"),
    fetchAll(sb, "clientes"),
    fetchAll(sb, "turnos_caja"),
    fetchAll(sb, "movimientos_caja"),
    fetchAll(sb, "ventas", "*, venta_items(*)", "numero"),
    isAdmin ? fetchAll(sb, "movimientos_stock") : Promise.resolve([]),
    isAdmin ? optional(fetchAll(sb, "compras", "*, compra_items(*)")) : Promise.resolve([]),
    fetchAll(sb, "movimientos_cuenta"),
  ]);

  const ventasMap: Venta[] = ventas.map((v) => {
    const { venta_items, ...rest } = v as Row & { venta_items: Row[] };
    const base = numify(rest, ["numero", "subtotal", "descuento", "total", "costo_total", "pago_con", "vuelto"], ["fecha"]) as unknown as Venta;
    return {
      ...base,
      items: (venta_items ?? []).map((i) => {
        const x = numify(i, ["cantidad", "precio_unitario", "costo_unitario", "subtotal"]);
        return { producto_id: x.producto_id, nombre: x.nombre, tipo_venta: x.tipo_venta, cantidad: x.cantidad, precio_unitario: x.precio_unitario, costo_unitario: x.costo_unitario, subtotal: x.subtotal } as Venta["items"][number];
      }),
    };
  });

  const c = comercio[0] as Row | undefined;
  return {
    version: DB_VERSION,
    comercio: c ? { nombre: String(c.nombre), direccion: String(c.direccion ?? ""), cuit: String(c.cuit ?? ""), telefono: String(c.telefono ?? "") } : emptyDb().comercio,
    usuarios: perfiles.map((p) => ({ id: p.id, nombre: p.nombre, email: p.email, rol: p.rol, password: "" }) as Usuario),
    categorias: categorias as unknown as DB["categorias"],
    proveedores: proveedores.map((p) => ({ contacto: "", telefono: "", email: "", ...p })) as unknown as DB["proveedores"],
    productos: productos.map((p) => {
      const { actualizado_en: _a, ...rest } = numify(p, ["precio_costo", "porcentaje_ganancia", "precio_venta", "stock_actual", "stock_minimo"]);
      void _a;
      return { precio_costo: 0, porcentaje_ganancia: 0, ...rest } as unknown as Producto;
    }),
    clientes: clientes.map((x) => numify(x, ["limite_credito"])) as unknown as DB["clientes"],
    turnos: turnos.map((x) => numify(x, ["monto_inicial", "efectivo_declarado", "efectivo_esperado", "diferencia"], ["apertura", "cierre"])) as unknown as DB["turnos"],
    movimientosCaja: movCaja.map((x) => numify(x, ["monto"], ["fecha"])) as unknown as DB["movimientosCaja"],
    ventas: ventasMap,
    movimientosStock: movStock.map((x) => numify(x, ["cantidad", "stock_anterior", "stock_nuevo"], ["fecha"])) as unknown as DB["movimientosStock"],
    compras: compras.map((x) => {
      const { compra_items, ...rest } = x as Row & { compra_items: Row[] };
      return { ...numify(rest, ["total"], ["fecha"]), items: (compra_items ?? []).map((i) => { const y = numify(i, ["cantidad", "costo_unitario"]); return { producto_id: y.producto_id, cantidad: y.cantidad, costo_unitario: y.costo_unitario }; }) } as unknown as Compra;
    }),
    movimientosCuenta: movCuenta.map((x) => numify(x, ["monto"], ["fecha"])) as unknown as DB["movimientosCuenta"],
    nextVentaNumero: ventasMap.reduce((m, v) => Math.max(m, v.numero), 0) + 1,
  };
}

/** Orden de escritura respetando FKs. `toRow` adapta el objeto local a columnas de la tabla. */
const TABLES: { key: keyof DB; table: string; toRow?: (r: Row) => Row; insert?: boolean; update?: boolean; del?: boolean }[] = [
  { key: "categorias", table: "categorias", del: true },
  { key: "proveedores", table: "proveedores", del: true },
  { key: "productos", table: "productos" },
  { key: "clientes", table: "clientes" },
  { key: "turnos", table: "turnos_caja" },
  { key: "movimientosCaja", table: "movimientos_caja" },
  // las ventas se insertan vía RPC registrar_venta; acá solo se actualiza (anulación)
  { key: "ventas", table: "ventas", insert: false, toRow: (r) => ({ anulada: r.anulada }) },
  { key: "compras", table: "compras", update: false, toRow: ({ items: _i, ...r }) => { void _i; return r; } },
  { key: "movimientosStock", table: "movimientos_stock" },
  { key: "movimientosCuenta", table: "movimientos_cuenta" },
];

export async function persistDiff(sb: SupabaseClient, prev: DB, next: DB) {
  const deletes: { table: string; ids: string[] }[] = [];
  for (const t of TABLES) {
    const a = prev[t.key] as unknown as Row[];
    const b = next[t.key] as unknown as Row[];
    if (a === b) continue;
    const before = new Map(a.map((r) => [r.id as string, r]));
    const ins: Row[] = [];
    const upd: Row[] = [];
    for (const r of b) {
      const old = before.get(r.id as string);
      if (!old) ins.push(r);
      else if (JSON.stringify(old) !== JSON.stringify(r)) upd.push(r);
      before.delete(r.id as string);
    }
    const map = t.toRow ?? ((r: Row) => r);
    if (ins.length && t.insert !== false) {
      const { error } = await sb.from(t.table).insert(ins.map((r) => ({ ...map(r), id: r.id })));
      if (error) throw new Error(`${t.table}: ${error.message}`);
      if (t.key === "compras") {
        const items = (ins as unknown as Compra[]).flatMap((c) => c.items.map((i) => ({ compra_id: c.id, ...i })));
        if (items.length) {
          const { error: e2 } = await sb.from("compra_items").insert(items);
          if (e2) throw new Error(`compra_items: ${e2.message}`);
        }
      }
    }
    if (t.update !== false) {
      for (const r of upd) {
        const { id: _id, ...payload } = map(r);
        void _id;
        const { error } = await sb.from(t.table).update(payload).eq("id", r.id as string);
        if (error) throw new Error(`${t.table}: ${error.message}`);
      }
    }
    if (before.size && t.del) deletes.push({ table: t.table, ids: [...before.keys()] });
  }
  for (const d of deletes.reverse()) {
    const { error } = await sb.from(d.table).delete().in("id", d.ids);
    if (error) throw new Error(`${d.table}: ${error.message}`);
  }
}
