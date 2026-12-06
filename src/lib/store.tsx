"use client";
/* eslint-disable react-hooks/refs -- los refs solo se leen dentro de las acciones (handlers), nunca durante el render */

import * as React from "react";
import type { Categoria, Cliente, DB, MedioPago, MovimientoStock, Producto, Proveedor, Turno, Usuario, Venta, VentaItem } from "./types";
import { buildSeed, DB_VERSION } from "./seed";
import { saldoCliente, turnoAbierto } from "./calc";
import { calcPrecioVenta, redondear, round3, uid } from "./utils";
import { toast } from "sonner";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient, isSupabaseConfigured } from "./supabase/client";
import { emptyDb, loadAll, persistDiff } from "./supabase/sync";

export type Modo = "demo" | "supabase";
export const MODO: Modo = isSupabaseConfigured ? "supabase" : "demo";

/** Usuarios demo (en Supabase tienen que existir en Authentication con estas claves) */
export const DEMO_CREDENCIALES: Record<string, { email: string; password: string }> = {
  "u-julio": { email: "julio@donjulio.com", password: "julio123" },
  "u-sofia": { email: "sofia@donjulio.com", password: "sofia123" },
};

type Remote = (sb: SupabaseClient) => Promise<{ reload?: boolean } | void>;

const DB_KEY = "dj-pos-db";
const SESSION_KEY = "dj-pos-session";

export interface NuevaVenta {
  items: { producto_id: string; cantidad: number }[];
  descuento: number;
  medio_pago: MedioPago;
  cliente_id: string | null;
  pago_con: number | null;
}

interface Ctx {
  db: DB;
  ready: boolean;
  modo: Modo;
  /** true mientras hay escrituras pendientes de confirmar en Supabase */
  syncing: boolean;
  user: Usuario | null;
  isAdmin: boolean;
  login: (email: string, password: string) => Promise<Usuario>;
  loginAs: (userId: string) => Promise<Usuario>;
  logout: () => Promise<void>;
  resetDemo: () => void;
  abrirTurno: (data: { etiqueta: string; monto_inicial: number }) => Turno;
  registrarMovCaja: (data: { tipo: "INGRESO" | "EGRESO"; monto: number; motivo: string }) => void;
  cerrarTurno: (data: { efectivo_declarado: number; observaciones: string }) => Turno;
  registrarVenta: (data: NuevaVenta) => Venta;
  anularVenta: (ventaId: string, motivo: string) => void;
  guardarProducto: (p: Omit<Producto, "id" | "activo"> & { id?: string }) => Producto;
  eliminarProducto: (id: string) => void;
  actualizarPreciosMasivo: (data: { ids: string[]; porcentaje: number; redondeo: number }) => number;
  registrarCompra: (data: { proveedor_id: string; comprobante: string; items: { producto_id: string; cantidad: number; costo_unitario: number }[]; actualizarCostos: boolean }) => void;
  ajustarStock: (data: { producto_id: string; tipo: "MERMA" | "AJUSTE"; cantidad: number; motivo: string }) => void;
  guardarCliente: (c: Omit<Cliente, "id" | "activo"> & { id?: string }) => Cliente;
  eliminarCliente: (id: string) => void;
  registrarPagoCliente: (data: { cliente_id: string; monto: number; medio_pago: Exclude<MedioPago, "FIADO">; descripcion: string }) => void;
  guardarProveedor: (p: Omit<Proveedor, "id"> & { id?: string }) => Proveedor;
  eliminarProveedor: (id: string) => void;
  guardarCategoria: (c: Omit<Categoria, "id"> & { id?: string }) => Categoria;
  eliminarCategoria: (id: string) => void;
}

const StoreContext = React.createContext<Ctx | null>(null);

function loadDb(): DB {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DB;
      if (parsed.version === DB_VERSION) return parsed;
    }
  } catch { /* ignore */ }
  const seed = buildSeed();
  localStorage.setItem(DB_KEY, JSON.stringify(seed));
  return seed;
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [db, setDb] = React.useState<DB | null>(null);
  const [userId, setUserId] = React.useState<string | null>(null);
  const [syncing, setSyncing] = React.useState(0);
  const dbRef = React.useRef<DB | null>(null);
  const userRef = React.useRef<string | null>(null);
  const sbRef = React.useRef<SupabaseClient | null>(null);
  const queueRef = React.useRef<Promise<unknown>>(Promise.resolve());

  const setAll = React.useCallback((d: DB, uid: string | null) => {
    dbRef.current = d; userRef.current = uid;
    setDb(d); setUserId(uid);
  }, []);

  /** Modo Supabase: lee el perfil del usuario logueado y trae todas las tablas */
  const reload = React.useCallback(async () => {
    const sb = sbRef.current!;
    const { data: { user } } = await sb.auth.getUser();
    if (!user) { setAll(emptyDb(), null); return; }
    const { data: perfil, error } = await sb.from("perfiles").select("id, rol").eq("id", user.id).single();
    if (error || !perfil) throw new Error("Tu usuario no tiene perfil en la tabla perfiles.");
    const d = await loadAll(sb, perfil.rol);
    setAll(d, user.id);
  }, [setAll]);

  React.useEffect(() => {
    if (MODO === "supabase") {
      sbRef.current = createClient();
      reload().catch((e) => { toast.error(e instanceof Error ? e.message : String(e)); setAll(emptyDb(), null); });
      return;
    }
    const d = loadDb();
    const s = localStorage.getItem(SESSION_KEY);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hidratación desde localStorage (sistema externo)
    setAll(d, s && d.usuarios.some((u) => u.id === s) ? s : null);
    const onStorage = (e: StorageEvent) => {
      if (e.key === DB_KEY && e.newValue) {
        const nd = JSON.parse(e.newValue) as DB;
        dbRef.current = nd; setDb(nd);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [reload, setAll]);

  /**
   * Aplica el nuevo estado al instante (UI optimista) y lo persiste:
   * - demo: localStorage
   * - supabase: escritura en cola (diff de tablas o RPC); si falla, se avisa y se recarga desde el servidor
   */
  const commit = React.useCallback((next: DB, remote?: Remote) => {
    const prev = dbRef.current!;
    dbRef.current = next;
    setDb(next);
    if (MODO === "demo") { localStorage.setItem(DB_KEY, JSON.stringify(next)); return; }
    const sb = sbRef.current!;
    setSyncing((n) => n + 1);
    queueRef.current = queueRef.current
      .then(async () => {
        const r = remote ? await remote(sb) : await persistDiff(sb, prev, next);
        if (r && r.reload) await reload();
      })
      .catch(async (e) => {
        toast.error(`No se pudo guardar en Supabase: ${e instanceof Error ? e.message : String(e)}`);
        await reload().catch(() => undefined);
      })
      .finally(() => setSyncing((n) => n - 1));
  }, [reload]);

  const value = React.useMemo<Ctx | null>(() => {
    if (!db) return null;
    const cur = () => structuredClone(dbRef.current!) as DB;
    const me = () => {
      const u = dbRef.current!.usuarios.find((x) => x.id === userRef.current);
      if (!u) throw new Error("Sesión expirada. Volvé a ingresar.");
      return u;
    };
    const requireAdmin = () => {
      const u = me();
      if (u.rol !== "admin") throw new Error("Acción reservada al Dueño / Administrador.");
      return u;
    };
    const now = () => new Date().toISOString();
    const pushStock = (d: DB, p: Producto, tipo: MovimientoStock["tipo"], nuevo: number, usuario_id: string, motivo: string, referencia: string | null) => {
      const ant = p.stock_actual;
      p.stock_actual = round3(nuevo);
      d.movimientosStock.push({ id: uid("ms-"), fecha: now(), producto_id: p.id, tipo, cantidad: round3(p.stock_actual - ant), stock_anterior: ant, stock_nuevo: p.stock_actual, usuario_id, motivo, referencia });
    };
    const setSession = (id: string | null) => {
      userRef.current = id;
      if (id) localStorage.setItem(SESSION_KEY, id); else localStorage.removeItem(SESSION_KEY);
      setUserId(id);
    };
    const user = db.usuarios.find((u) => u.id === userId) ?? null;
    const loginSupabase = async (email: string, password: string) => {
      const sb = sbRef.current!;
      const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw new Error(error.message === "Invalid login credentials" ? "Email o contraseña incorrectos." : error.message);
      await reload();
      const u = dbRef.current!.usuarios.find((x) => x.id === userRef.current);
      if (!u) throw new Error("No se pudo cargar el perfil del usuario.");
      return u;
    };

    return {
      db, ready: true, modo: MODO, syncing: syncing > 0, user, isAdmin: user?.rol === "admin",

      async login(email, password) {
        if (MODO === "supabase") return loginSupabase(email, password);
        const u = dbRef.current!.usuarios.find((x) => x.email.toLowerCase() === email.trim().toLowerCase() && x.password === password);
        if (!u) throw new Error("Email o contraseña incorrectos.");
        setSession(u.id);
        return u;
      },
      async loginAs(id) {
        if (MODO === "supabase") {
          const c = DEMO_CREDENCIALES[id];
          if (!c) throw new Error("Usuario demo inexistente");
          return loginSupabase(c.email, c.password);
        }
        const u = dbRef.current!.usuarios.find((x) => x.id === id);
        if (!u) throw new Error("Usuario inexistente");
        setSession(u.id);
        return u;
      },
      async logout() {
        if (MODO === "supabase") {
          await sbRef.current!.auth.signOut();
          setAll(emptyDb(), null);
          return;
        }
        setSession(null);
      },
      resetDemo() {
        if (MODO === "supabase") throw new Error("Con Supabase conectado los datos no se pueden restaurar desde acá.");
        const seed = buildSeed();
        commit(seed);
      },

      abrirTurno({ etiqueta, monto_inicial }) {
        const u = me();
        const d = cur();
        if (turnoAbierto(d)) throw new Error("Ya hay un turno de caja abierto.");
        if (!(monto_inicial >= 0)) throw new Error("Monto inicial inválido.");
        const t: Turno = { id: uid("tur-"), usuario_id: u.id, etiqueta: etiqueta.trim() || "Turno", apertura: now(), cierre: null, monto_inicial, efectivo_declarado: null, efectivo_esperado: null, diferencia: null, observaciones: "", estado: "ABIERTO" };
        d.turnos.push(t);
        commit(d);
        return t;
      },
      registrarMovCaja({ tipo, monto, motivo }) {
        const u = me();
        const d = cur();
        const t = turnoAbierto(d);
        if (!t) throw new Error("No hay turno de caja abierto.");
        if (!(monto > 0)) throw new Error("El monto debe ser mayor a cero.");
        if (!motivo.trim()) throw new Error("Indicá el motivo del movimiento.");
        d.movimientosCaja.push({ id: uid("mcj-"), turno_id: t.id, fecha: now(), tipo, monto, motivo: motivo.trim(), usuario_id: u.id });
        commit(d);
      },
      cerrarTurno({ efectivo_declarado, observaciones }) {
        me();
        const d = cur();
        const t = turnoAbierto(d);
        if (!t) throw new Error("No hay turno abierto.");
        if (!(efectivo_declarado >= 0)) throw new Error("Declarar el efectivo contado.");
        const ef = d.ventas.filter((v) => v.turno_id === t.id && !v.anulada && v.medio_pago === "EFECTIVO").reduce((s, v) => s + v.total, 0);
        const movs = d.movimientosCaja.filter((m) => m.turno_id === t.id);
        const esperado = t.monto_inicial + ef + movs.filter((m) => m.tipo === "INGRESO").reduce((s, m) => s + m.monto, 0) - movs.filter((m) => m.tipo === "EGRESO").reduce((s, m) => s + m.monto, 0);
        t.estado = "CERRADO";
        t.cierre = now();
        t.efectivo_esperado = esperado;
        t.efectivo_declarado = efectivo_declarado;
        t.diferencia = efectivo_declarado - esperado;
        t.observaciones = observaciones.trim();
        commit(d, async (sb) => {
          const { error } = await sb.rpc("cerrar_turno", { p_efectivo_declarado: efectivo_declarado, p_observaciones: t.observaciones });
          if (error) throw new Error(error.message);
          return { reload: true };
        });
        return t;
      },

      registrarVenta({ items, descuento, medio_pago, cliente_id, pago_con }) {
        const u = me();
        const d = cur();
        const t = turnoAbierto(d);
        if (!t) throw new Error("Abrí un turno de caja antes de vender.");
        if (!items.length) throw new Error("El carrito está vacío.");
        const vItems: VentaItem[] = items.map((it) => {
          const p = d.productos.find((x) => x.id === it.producto_id && x.activo);
          if (!p) throw new Error("Producto inexistente.");
          const cant = p.tipo_venta === "UNIDAD" ? Math.round(it.cantidad) : round3(it.cantidad);
          if (!(cant > 0)) throw new Error(`Cantidad inválida para ${p.nombre}.`);
          return { producto_id: p.id, nombre: p.nombre, tipo_venta: p.tipo_venta, cantidad: cant, precio_unitario: p.precio_venta, costo_unitario: p.precio_costo, subtotal: Math.round(p.precio_venta * cant) };
        });
        const subtotal = vItems.reduce((s, i) => s + i.subtotal, 0);
        const desc = Math.max(0, Math.min(Math.round(descuento || 0), subtotal));
        const total = subtotal - desc;
        let vuelto: number | null = null;
        if (medio_pago === "EFECTIVO" && pago_con !== null && pago_con > 0) {
          if (pago_con < total) throw new Error("El monto recibido es menor al total.");
          vuelto = pago_con - total;
        }
        if (medio_pago === "FIADO") {
          const c = d.clientes.find((x) => x.id === cliente_id && x.activo);
          if (!c) throw new Error("Seleccioná un cliente para la cuenta corriente.");
          const saldo = saldoCliente(d, c.id);
          if (saldo + total > c.limite_credito) throw new Error(`Supera el límite de crédito de ${c.nombre} ${c.apellido}. Disponible: $${Math.max(0, c.limite_credito - saldo).toLocaleString("es-AR")}`);
        }
        const venta: Venta = {
          id: uid("ven-"), numero: d.nextVentaNumero++, fecha: now(), turno_id: t.id, usuario_id: u.id,
          cliente_id: medio_pago === "FIADO" ? cliente_id : null, items: vItems, subtotal, descuento: desc, total,
          costo_total: Math.round(vItems.reduce((s, i) => s + i.costo_unitario * i.cantidad, 0)),
          medio_pago, pago_con: medio_pago === "EFECTIVO" ? pago_con : null, vuelto, anulada: false,
        };
        d.ventas.push(venta);
        for (const it of vItems) {
          const p = d.productos.find((x) => x.id === it.producto_id)!;
          pushStock(d, p, "VENTA", p.stock_actual - it.cantidad, u.id, `Venta #${venta.numero}`, venta.id);
        }
        if (medio_pago === "FIADO" && cliente_id) {
          d.movimientosCuenta.push({ id: uid("mc-"), cliente_id, fecha: venta.fecha, tipo: "CARGO", monto: total, descripcion: `Compra fiada - Venta #${venta.numero}`, venta_id: venta.id, medio_pago: null, usuario_id: u.id });
        }
        commit(d, async (sb) => {
          const { error } = await sb.rpc("registrar_venta", {
            p_id: venta.id,
            p_items: vItems.map((i) => ({ producto_id: i.producto_id, cantidad: i.cantidad })),
            p_descuento: desc, p_medio: medio_pago, p_cliente: venta.cliente_id, p_pago_con: venta.pago_con,
          });
          if (error) throw new Error(error.message);
          return { reload: true };
        });
        return venta;
      },
      anularVenta(ventaId, motivo) {
        const u = requireAdmin();
        const d = cur();
        const v = d.ventas.find((x) => x.id === ventaId);
        if (!v || v.anulada) throw new Error("Venta no encontrada o ya anulada.");
        const t = d.turnos.find((x) => x.id === v.turno_id);
        if (t?.estado !== "ABIERTO") throw new Error("Solo se pueden anular ventas del turno abierto.");
        v.anulada = true;
        for (const it of v.items) {
          const p = d.productos.find((x) => x.id === it.producto_id);
          if (p) pushStock(d, p, "ANULACION", p.stock_actual + it.cantidad, u.id, `Anulación venta #${v.numero}${motivo ? ` - ${motivo}` : ""}`, v.id);
        }
        if (v.medio_pago === "FIADO" && v.cliente_id) {
          d.movimientosCuenta.push({ id: uid("mc-"), cliente_id: v.cliente_id, fecha: now(), tipo: "PAGO", monto: v.total, descripcion: `Anulación venta #${v.numero}`, venta_id: v.id, medio_pago: null, usuario_id: u.id });
        }
        commit(d);
      },

      guardarProducto(input) {
        const u = requireAdmin();
        const d = cur();
        if (!input.nombre.trim()) throw new Error("El nombre es obligatorio.");
        if (!input.codigo.trim()) throw new Error("El código / SKU es obligatorio.");
        if (d.productos.some((p) => p.activo && p.codigo === input.codigo.trim() && p.id !== input.id)) throw new Error("Ya existe un producto con ese código.");
        const clean = {
          ...input, codigo: input.codigo.trim(), nombre: input.nombre.trim(),
          stock_actual: input.tipo_venta === "UNIDAD" ? Math.round(input.stock_actual) : round3(input.stock_actual),
          stock_minimo: input.tipo_venta === "UNIDAD" ? Math.round(input.stock_minimo) : round3(input.stock_minimo),
          fecha_vencimiento: input.fecha_vencimiento || null,
        };
        let p: Producto;
        if (input.id) {
          const ex = d.productos.find((x) => x.id === input.id);
          if (!ex) throw new Error("Producto no encontrado.");
          const stockNuevo = clean.stock_actual;
          Object.assign(ex, { ...clean, stock_actual: ex.stock_actual, id: ex.id });
          if (stockNuevo !== ex.stock_actual) pushStock(d, ex, "AJUSTE", stockNuevo, u.id, "Edición de ficha de producto", null);
          p = ex;
        } else {
          p = { ...clean, id: uid("prd-"), activo: true, stock_actual: 0 } as Producto;
          d.productos.push(p);
          if (clean.stock_actual > 0) pushStock(d, p, "AJUSTE", clean.stock_actual, u.id, "Alta de producto (stock inicial)", null);
        }
        commit(d);
        return p;
      },
      eliminarProducto(id) {
        requireAdmin();
        const d = cur();
        const p = d.productos.find((x) => x.id === id);
        if (p) p.activo = false;
        commit(d);
      },
      actualizarPreciosMasivo({ ids, porcentaje, redondeo }) {
        requireAdmin();
        const d = cur();
        let n = 0;
        for (const p of d.productos) {
          if (!ids.includes(p.id)) continue;
          p.precio_costo = Math.round(p.precio_costo * (1 + porcentaje / 100) * 100) / 100;
          p.precio_venta = calcPrecioVenta(p.precio_costo, p.porcentaje_ganancia, redondeo);
          n++;
        }
        commit(d);
        return n;
      },
      registrarCompra({ proveedor_id, comprobante, items, actualizarCostos }) {
        const u = requireAdmin();
        const d = cur();
        if (!d.proveedores.some((p) => p.id === proveedor_id)) throw new Error("Seleccioná un proveedor.");
        if (!items.length) throw new Error("Agregá al menos un producto.");
        const id = uid("cmp-");
        for (const it of items) {
          const p = d.productos.find((x) => x.id === it.producto_id);
          if (!p) throw new Error("Producto inexistente.");
          if (!(it.cantidad > 0)) throw new Error(`Cantidad inválida en ${p.nombre}.`);
          if (actualizarCostos && it.costo_unitario > 0 && it.costo_unitario !== p.precio_costo) {
            p.precio_costo = it.costo_unitario;
            p.precio_venta = calcPrecioVenta(p.precio_costo, p.porcentaje_ganancia, 10);
          }
          pushStock(d, p, "COMPRA", p.stock_actual + it.cantidad, u.id, `Compra ${comprobante || ""}`.trim(), id);
        }
        d.compras.push({ id, fecha: now(), proveedor_id, usuario_id: u.id, comprobante, items, total: Math.round(items.reduce((s, i) => s + i.cantidad * i.costo_unitario, 0)) });
        commit(d);
      },
      ajustarStock({ producto_id, tipo, cantidad, motivo }) {
        const u = requireAdmin();
        const d = cur();
        const p = d.productos.find((x) => x.id === producto_id);
        if (!p) throw new Error("Seleccioná un producto.");
        if (!motivo.trim()) throw new Error("El motivo es obligatorio.");
        if (!(cantidad >= 0) || (tipo === "MERMA" && cantidad <= 0)) throw new Error("Cantidad inválida.");
        const nuevo = tipo === "MERMA" ? p.stock_actual - cantidad : cantidad;
        if (nuevo < 0) throw new Error("La baja supera el stock disponible.");
        pushStock(d, p, tipo, nuevo, u.id, motivo.trim(), null);
        commit(d);
      },

      guardarCliente(input) {
        requireAdmin();
        const d = cur();
        if (!input.nombre.trim() || !input.apellido.trim()) throw new Error("Nombre y apellido son obligatorios.");
        let c: Cliente;
        if (input.id) {
          const ex = d.clientes.find((x) => x.id === input.id);
          if (!ex) throw new Error("Cliente no encontrado.");
          Object.assign(ex, input);
          c = ex;
        } else {
          c = { ...input, id: uid("cli-"), activo: true };
          d.clientes.push(c);
        }
        commit(d);
        return c;
      },
      eliminarCliente(id) {
        requireAdmin();
        const d = cur();
        if (saldoCliente(d, id) > 0) throw new Error("No se puede eliminar un cliente con deuda pendiente.");
        const c = d.clientes.find((x) => x.id === id);
        if (c) c.activo = false;
        commit(d);
      },
      registrarPagoCliente({ cliente_id, monto, medio_pago, descripcion }) {
        const u = me();
        const d = cur();
        const c = d.clientes.find((x) => x.id === cliente_id);
        if (!c) throw new Error("Cliente no encontrado.");
        if (!(monto > 0)) throw new Error("El monto debe ser mayor a cero.");
        const saldo = saldoCliente(d, cliente_id);
        if (monto > saldo + 0.5) throw new Error("El pago supera la deuda actual.");
        const t = turnoAbierto(d);
        if (medio_pago === "EFECTIVO" && !t) throw new Error("Para cobrar en efectivo tiene que haber un turno de caja abierto.");
        d.movimientosCuenta.push({ id: uid("mc-"), cliente_id, fecha: now(), tipo: "PAGO", monto, descripcion: descripcion.trim() || (monto >= saldo ? "Pago total" : "Entrega parcial"), venta_id: null, medio_pago, usuario_id: u.id });
        if (medio_pago === "EFECTIVO" && t) {
          d.movimientosCaja.push({ id: uid("mcj-"), turno_id: t.id, fecha: now(), tipo: "INGRESO", monto, motivo: `Cobro fiado - ${c.nombre} ${c.apellido}`, usuario_id: u.id });
        }
        commit(d);
      },

      guardarProveedor(input) {
        requireAdmin();
        const d = cur();
        if (!input.nombre.trim()) throw new Error("El nombre es obligatorio.");
        let p: Proveedor;
        if (input.id) {
          const ex = d.proveedores.find((x) => x.id === input.id)!;
          Object.assign(ex, input); p = ex;
        } else {
          p = { ...input, id: uid("prov-") }; d.proveedores.push(p);
        }
        commit(d);
        return p;
      },
      eliminarProveedor(id) {
        requireAdmin();
        const d = cur();
        if (d.productos.some((p) => p.activo && p.proveedor_id === id)) throw new Error("El proveedor tiene productos asociados.");
        d.proveedores = d.proveedores.filter((p) => p.id !== id);
        commit(d);
      },
      guardarCategoria(input) {
        requireAdmin();
        const d = cur();
        if (!input.nombre.trim()) throw new Error("El nombre es obligatorio.");
        let c: Categoria;
        if (input.id) {
          const ex = d.categorias.find((x) => x.id === input.id)!;
          ex.nombre = input.nombre.trim(); c = ex;
        } else {
          c = { id: uid("cat-"), nombre: input.nombre.trim() }; d.categorias.push(c);
        }
        commit(d);
        return c;
      },
      eliminarCategoria(id) {
        requireAdmin();
        const d = cur();
        if (d.productos.some((p) => p.activo && p.categoria_id === id)) throw new Error("La categoría tiene productos asociados.");
        d.categorias = d.categorias.filter((c) => c.id !== id);
        commit(d);
      },
    };
  }, [db, userId, syncing, commit, reload, setAll]);

  if (!value) {
    return (
      <div className="flex min-h-screen items-center justify-center text-muted-foreground">Cargando…</div>
    );
  }
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = React.useContext(StoreContext);
  if (!ctx) throw new Error("useStore fuera de StoreProvider");
  return ctx;
}

export { redondear };
