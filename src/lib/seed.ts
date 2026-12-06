import type { DB, MedioPago, MovimientoStock, Producto, Turno, Venta, VentaItem, MovimientoCaja, MovimientoCuenta } from "./types";
import { calcPrecioVenta, round3 } from "./utils";

export const DB_VERSION = 1;

/** PRNG determinístico para que el seed sea siempre igual */
function mulberry32(a: number) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function at(daysAgo: number, h: number, m = 0) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
}

function dateOnly(daysFromNow: number) {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

type P = Omit<Producto, "precio_venta" | "activo">;

export function buildSeed(): DB {
  const rnd = mulberry32(20261206);
  const pick = <T,>(arr: T[]) => arr[Math.floor(rnd() * arr.length)];

  const usuarios = [
    { id: "u-julio", nombre: "Julio", email: "julio@donjulio.com", password: "julio123", rol: "admin" as const },
    { id: "u-sofia", nombre: "Sofía", email: "sofia@donjulio.com", password: "sofia123", rol: "cajero" as const },
  ];

  const categorias = [
    { id: "cat-almacen", nombre: "Almacén Seco" },
    { id: "cat-bebidas", nombre: "Bebidas" },
    { id: "cat-lacteos", nombre: "Lácteos y Fiambres" },
    { id: "cat-limpieza", nombre: "Limpieza" },
    { id: "cat-panaderia", nombre: "Panadería" },
  ];

  const proveedores = [
    { id: "prov-norte", nombre: "Distribuidora Norte", contacto: "Raúl Medina", telefono: "3815550101", email: "pedidos@distnorte.com.ar" },
    { id: "prov-valle", nombre: "Lácteos del Valle", contacto: "Carina Soto", telefono: "3815550202", email: "ventas@lacteosdelvalle.com.ar" },
    { id: "prov-sur", nombre: "Bebidas Sur", contacto: "Diego Ferreyra", telefono: "3815550303", email: "comercial@bebidassur.com.ar" },
  ];

  // stock_actual = stock final deseado (después de las ventas históricas)
  const base: P[] = [
    { id: "prd-01", codigo: "7790387000017", nombre: "Yerba Mate Suave 1 kg", categoria_id: "cat-almacen", proveedor_id: "prov-norte", tipo_venta: "UNIDAD", precio_costo: 3200, porcentaje_ganancia: 40, stock_actual: 24, stock_minimo: 6, fecha_vencimiento: null },
    { id: "prd-02", codigo: "7790070012340", nombre: "Arroz Largo Fino 1 kg", categoria_id: "cat-almacen", proveedor_id: "prov-norte", tipo_venta: "UNIDAD", precio_costo: 1100, porcentaje_ganancia: 45, stock_actual: 4, stock_minimo: 10, fecha_vencimiento: null },
    { id: "prd-03", codigo: "7790070318725", nombre: "Fideos Spaghetti 500 g", categoria_id: "cat-almacen", proveedor_id: "prov-norte", tipo_venta: "UNIDAD", precio_costo: 850, porcentaje_ganancia: 45, stock_actual: 30, stock_minimo: 8, fecha_vencimiento: null },
    { id: "prd-04", codigo: "7790272001005", nombre: "Aceite de Girasol 1,5 L", categoria_id: "cat-almacen", proveedor_id: "prov-norte", tipo_venta: "UNIDAD", precio_costo: 2900, porcentaje_ganancia: 35, stock_actual: 12, stock_minimo: 6, fecha_vencimiento: null },
    { id: "prd-05", codigo: "7790150100011", nombre: "Azúcar Común 1 kg", categoria_id: "cat-almacen", proveedor_id: "prov-norte", tipo_venta: "UNIDAD", precio_costo: 950, porcentaje_ganancia: 40, stock_actual: 3, stock_minimo: 10, fecha_vencimiento: null },
    { id: "prd-06", codigo: "7790895000997", nombre: "Gaseosa Cola 2,25 L", categoria_id: "cat-bebidas", proveedor_id: "prov-sur", tipo_venta: "UNIDAD", precio_costo: 2100, porcentaje_ganancia: 40, stock_actual: 36, stock_minimo: 12, fecha_vencimiento: null },
    { id: "prd-07", codigo: "7792799000400", nombre: "Agua Mineral sin Gas 1,5 L", categoria_id: "cat-bebidas", proveedor_id: "prov-sur", tipo_venta: "UNIDAD", precio_costo: 700, porcentaje_ganancia: 50, stock_actual: 48, stock_minimo: 12, fecha_vencimiento: null },
    { id: "prd-08", codigo: "7792798007387", nombre: "Cerveza Rubia Lata 473 ml", categoria_id: "cat-bebidas", proveedor_id: "prov-sur", tipo_venta: "UNIDAD", precio_costo: 1150, porcentaje_ganancia: 45, stock_actual: 5, stock_minimo: 24, fecha_vencimiento: null },
    { id: "prd-09", codigo: "7790742001234", nombre: "Leche Entera Sachet 1 L", categoria_id: "cat-lacteos", proveedor_id: "prov-valle", tipo_venta: "UNIDAD", precio_costo: 1050, porcentaje_ganancia: 30, stock_actual: 20, stock_minimo: 12, fecha_vencimiento: dateOnly(3) },
    { id: "prd-10", codigo: "2000010", nombre: "Queso Cremoso x kg", categoria_id: "cat-lacteos", proveedor_id: "prov-valle", tipo_venta: "PESO", precio_costo: 7800, porcentaje_ganancia: 45, stock_actual: 2.5, stock_minimo: 1.5, fecha_vencimiento: dateOnly(20) },
    { id: "prd-11", codigo: "2000011", nombre: "Jamón Cocido x kg", categoria_id: "cat-lacteos", proveedor_id: "prov-valle", tipo_venta: "PESO", precio_costo: 9500, porcentaje_ganancia: 50, stock_actual: 1.2, stock_minimo: 1.5, fecha_vencimiento: dateOnly(12) },
    { id: "prd-12", codigo: "2000012", nombre: "Salame Tipo Milán x kg", categoria_id: "cat-lacteos", proveedor_id: "prov-valle", tipo_venta: "PESO", precio_costo: 12000, porcentaje_ganancia: 45, stock_actual: 1.8, stock_minimo: 1, fecha_vencimiento: dateOnly(40) },
    { id: "prd-13", codigo: "7791290000123", nombre: "Lavandina 1 L", categoria_id: "cat-limpieza", proveedor_id: "prov-norte", tipo_venta: "UNIDAD", precio_costo: 650, porcentaje_ganancia: 50, stock_actual: 18, stock_minimo: 6, fecha_vencimiento: null },
    { id: "prd-14", codigo: "7791290007894", nombre: "Detergente Limón 750 ml", categoria_id: "cat-limpieza", proveedor_id: "prov-norte", tipo_venta: "UNIDAD", precio_costo: 1300, porcentaje_ganancia: 45, stock_actual: 10, stock_minimo: 5, fecha_vencimiento: null },
    { id: "prd-15", codigo: "2000015", nombre: "Pan Francés x kg", categoria_id: "cat-panaderia", proveedor_id: "prov-norte", tipo_venta: "PESO", precio_costo: 1800, porcentaje_ganancia: 60, stock_actual: 8, stock_minimo: 3, fecha_vencimiento: dateOnly(1) },
  ];

  const productos: Producto[] = base.map((p) => ({ ...p, precio_venta: calcPrecioVenta(p.precio_costo, p.porcentaje_ganancia, 10), activo: true }));
  const byId = new Map(productos.map((p) => [p.id, p]));

  const clientes = [
    { id: "cli-marta", nombre: "Marta", apellido: "Gómez", telefono: "3815123456", limite_credito: 50000, activo: true },
    { id: "cli-ramon", nombre: "Ramón", apellido: "Pereyra", telefono: "3815987654", limite_credito: 30000, activo: true },
    { id: "cli-lucia", nombre: "Lucía", apellido: "Fernández", telefono: "3815456789", limite_credito: 40000, activo: true },
  ];

  // --- Turnos: un cerrado por día los 6 días anteriores (ayer incluido) y uno abierto hoy ---
  const turnos: Turno[] = [];
  const turnoPorDia: Record<number, Turno> = {};
  for (let d = 6; d >= 1; d--) {
    const esTarde = d % 2 === 1;
    const t: Turno = {
      id: `tur-${d}`,
      usuario_id: d === 1 ? "u-sofia" : pick(["u-sofia", "u-julio"]),
      etiqueta: esTarde ? "Turno Tarde" : "Turno Mañana",
      apertura: at(d, esTarde ? 15 : 8),
      cierre: at(d, esTarde ? 21 : 14, 5),
      monto_inicial: 20000,
      efectivo_declarado: null, efectivo_esperado: null, diferencia: null,
      observaciones: "",
      estado: "CERRADO",
    };
    turnos.push(t); turnoPorDia[d] = t;
  }
  const hoy: Turno = {
    id: "tur-hoy", usuario_id: "u-sofia", etiqueta: "Turno Mañana", apertura: at(0, 8),
    cierre: null, monto_inicial: 25000, efectivo_declarado: null, efectivo_esperado: null, diferencia: null, observaciones: "", estado: "ABIERTO",
  };
  turnos.push(hoy); turnoPorDia[0] = hoy;

  // --- Ventas ---
  type Draft = { daysAgo: number; h: number; m: number; items: { id: string; cant: number }[]; medio: MedioPago; cliente?: string; descuento?: number };
  const drafts: Draft[] = [];
  const unitarios = productos.filter((p) => p.tipo_venta === "UNIDAD").map((p) => p.id);
  const pesables = productos.filter((p) => p.tipo_venta === "PESO").map((p) => p.id);
  const medios: MedioPago[] = ["EFECTIVO", "EFECTIVO", "EFECTIVO", "TRANSFERENCIA", "TARJETA", "TARJETA"];
  // Horario actual: si es temprano, las ventas de hoy se agrupan en el pasado inmediato
  const nowH = new Date().getHours();
  for (let d = 6; d >= 0; d--) {
    const n = d === 0 ? 6 : 9 + Math.floor(rnd() * 6);
    const t = turnoPorDia[d];
    const startH = new Date(t.apertura).getHours();
    for (let i = 0; i < n; i++) {
      const items: { id: string; cant: number }[] = [];
      const k = 1 + Math.floor(rnd() * 3);
      for (let j = 0; j < k; j++) {
        if (rnd() < 0.3) items.push({ id: pick(pesables), cant: round3([0.15, 0.2, 0.25, 0.3, 0.5][Math.floor(rnd() * 5)]) });
        else items.push({ id: pick(unitarios), cant: 1 + Math.floor(rnd() * 2) });
      }
      let h = startH + Math.floor((i / n) * 5.5);
      if (d === 0) h = Math.max(0, Math.min(h, nowH - 1 < startH ? startH : nowH - 1));
      drafts.push({ daysAgo: d, h, m: Math.floor(rnd() * 59), items, medio: pick(medios) });
    }
  }
  // Fiados explícitos para saldos de clientes
  drafts.push({ daysAgo: 5, h: 10, m: 15, items: [{ id: "prd-01", cant: 2 }, { id: "prd-09", cant: 3 }, { id: "prd-15", cant: 1 }], medio: "FIADO", cliente: "cli-marta" });
  drafts.push({ daysAgo: 2, h: 11, m: 40, items: [{ id: "prd-04", cant: 1 }, { id: "prd-10", cant: 0.5 }, { id: "prd-03", cant: 2 }], medio: "FIADO", cliente: "cli-marta" });
  drafts.push({ daysAgo: 4, h: 18, m: 20, items: [{ id: "prd-06", cant: 3 }, { id: "prd-08", cant: 4 }], medio: "FIADO", cliente: "cli-ramon" });
  drafts.push({ daysAgo: 1, h: 19, m: 5, items: [{ id: "prd-11", cant: 0.4 }, { id: "prd-12", cant: 0.25 }, { id: "prd-15", cant: 1.5 }], medio: "FIADO", cliente: "cli-ramon" });
  drafts.push({ daysAgo: 3, h: 9, m: 30, items: [{ id: "prd-13", cant: 2 }, { id: "prd-14", cant: 2 }, { id: "prd-02", cant: 2 }], medio: "FIADO", cliente: "cli-lucia" });

  drafts.sort((a, b) => (b.daysAgo - a.daysAgo) || (a.h - b.h) || (a.m - b.m));

  // Stock inicial = stock final + todo lo vendido (luego se descuenta en orden)
  const vendido = new Map<string, number>();
  for (const dr of drafts) for (const it of dr.items) vendido.set(it.id, round3((vendido.get(it.id) ?? 0) + it.cant));
  const stock = new Map<string, number>();
  const movimientosStock: MovimientoStock[] = [];
  for (const p of productos) {
    const inicial = round3(p.stock_actual + (vendido.get(p.id) ?? 0));
    stock.set(p.id, inicial);
    movimientosStock.push({
      id: `ms-ini-${p.id}`, fecha: at(7, 7, 30), producto_id: p.id, tipo: "AJUSTE", cantidad: inicial,
      stock_anterior: 0, stock_nuevo: inicial, usuario_id: "u-julio", motivo: "Inventario inicial", referencia: null,
    });
  }

  const ventas: Venta[] = [];
  const movimientosCuenta: MovimientoCuenta[] = [];
  let numero = 1;
  for (const dr of drafts) {
    const t = turnoPorDia[dr.daysAgo];
    const fecha = at(dr.daysAgo, dr.h, dr.m);
    const items: VentaItem[] = dr.items.map((it) => {
      const p = byId.get(it.id)!;
      return {
        producto_id: p.id, nombre: p.nombre, tipo_venta: p.tipo_venta, cantidad: it.cant,
        precio_unitario: p.precio_venta, costo_unitario: p.precio_costo, subtotal: Math.round(p.precio_venta * it.cant),
      };
    });
    const subtotal = items.reduce((s, i) => s + i.subtotal, 0);
    const total = subtotal;
    const id = `ven-${numero}`;
    const pagoCon = dr.medio === "EFECTIVO" ? Math.ceil(total / 1000) * 1000 + (rnd() < 0.4 ? 1000 : 0) : null;
    ventas.push({
      id, numero, fecha, turno_id: t.id, usuario_id: t.usuario_id, cliente_id: dr.cliente ?? null, items,
      subtotal, descuento: 0, total, costo_total: Math.round(items.reduce((s, i) => s + i.costo_unitario * i.cantidad, 0)),
      medio_pago: dr.medio, pago_con: pagoCon, vuelto: pagoCon !== null ? pagoCon - total : null, anulada: false,
    });
    for (const it of items) {
      const ant = stock.get(it.producto_id)!;
      const nuevo = round3(ant - it.cantidad);
      stock.set(it.producto_id, nuevo);
      movimientosStock.push({
        id: `ms-${id}-${it.producto_id}`, fecha, producto_id: it.producto_id, tipo: "VENTA", cantidad: -it.cantidad,
        stock_anterior: ant, stock_nuevo: nuevo, usuario_id: t.usuario_id, motivo: `Venta #${numero}`, referencia: id,
      });
    }
    if (dr.cliente) {
      movimientosCuenta.push({
        id: `mc-${id}`, cliente_id: dr.cliente, fecha, tipo: "CARGO", monto: total,
        descripcion: `Compra fiada - Venta #${numero}`, venta_id: id, medio_pago: null, usuario_id: t.usuario_id,
      });
    }
    numero++;
  }

  // Pagos de cuenta corriente: Lucía canceló todo, Marta entregó una parte
  const lucia = movimientosCuenta.filter((m) => m.cliente_id === "cli-lucia").reduce((s, m) => s + m.monto, 0);
  movimientosCuenta.push({ id: "mc-pago-lucia", cliente_id: "cli-lucia", fecha: at(1, 17, 10), tipo: "PAGO", monto: lucia, descripcion: "Pago total de cuenta", venta_id: null, medio_pago: "TRANSFERENCIA", usuario_id: "u-sofia" });
  movimientosCuenta.push({ id: "mc-pago-marta", cliente_id: "cli-marta", fecha: at(3, 12, 0), tipo: "PAGO", monto: 10000, descripcion: "Entrega parcial", venta_id: null, medio_pago: "EFECTIVO", usuario_id: "u-julio" });

  // Movimientos de caja
  const movimientosCaja: MovimientoCaja[] = [
    { id: "mcj-1", turno_id: "tur-3", fecha: at(3, 12, 0), tipo: "INGRESO", monto: 10000, motivo: "Cobro fiado - Marta Gómez", usuario_id: "u-julio" },
    { id: "mcj-2", turno_id: "tur-1", fecha: at(1, 16, 30), tipo: "EGRESO", monto: 6800, motivo: "Pago panadería (reparto)", usuario_id: "u-sofia" },
    { id: "mcj-3", turno_id: "tur-hoy", fecha: at(0, 8, 40), tipo: "EGRESO", monto: 4500, motivo: "Pago soda", usuario_id: "u-sofia" },
    { id: "mcj-4", turno_id: "tur-hoy", fecha: at(0, 8, 50), tipo: "INGRESO", monto: 5000, motivo: "Cambio en monedas (Julio)", usuario_id: "u-sofia" },
  ];
  // si el día actual empezó hace poco, los movimientos no pueden quedar en el futuro
  const nowIso = new Date().toISOString();
  for (const m of movimientosCaja) if (m.fecha > nowIso) m.fecha = nowIso;
  for (const v of ventas) if (v.fecha > nowIso) v.fecha = nowIso;
  for (const m of movimientosStock) if (m.fecha > nowIso) m.fecha = nowIso;
  if (hoy.apertura > nowIso) hoy.apertura = nowIso;

  // Arqueos de turnos cerrados
  const diffs = [0, 120, -350, 0, 50, -350];
  turnos.filter((t) => t.estado === "CERRADO").forEach((t, i) => {
    const efVentas = ventas.filter((v) => v.turno_id === t.id && v.medio_pago === "EFECTIVO").reduce((s, v) => s + v.total, 0);
    const ing = movimientosCaja.filter((m) => m.turno_id === t.id && m.tipo === "INGRESO").reduce((s, m) => s + m.monto, 0);
    const egr = movimientosCaja.filter((m) => m.turno_id === t.id && m.tipo === "EGRESO").reduce((s, m) => s + m.monto, 0);
    const esperado = t.monto_inicial + efVentas + ing - egr;
    const diff = diffs[i % diffs.length];
    t.efectivo_esperado = esperado;
    t.efectivo_declarado = esperado + diff;
    t.diferencia = diff;
    t.observaciones = diff < 0 ? "Faltante menor, posible error de vuelto" : diff > 0 ? "Sobrante menor" : "Caja cuadrada";
  });

  const compras = [
    {
      id: "cmp-1", fecha: at(7, 7, 0), proveedor_id: "prov-valle", usuario_id: "u-julio", comprobante: "FC-A 0003-00012457",
      items: [{ producto_id: "prd-10", cantidad: 3, costo_unitario: 7800 }, { producto_id: "prd-11", cantidad: 3, costo_unitario: 9500 }],
      total: 3 * 7800 + 3 * 9500,
    },
  ];

  for (const p of productos) p.stock_actual = round3(stock.get(p.id)!);

  return {
    version: DB_VERSION,
    comercio: { nombre: "Almacén & Despensa Don Julio", direccion: "Av. Belgrano 1450, San Miguel de Tucumán", cuit: "20-28456789-3", telefono: "381 555-0100" },
    usuarios, categorias, proveedores, productos, clientes, movimientosCuenta, turnos, movimientosCaja, ventas, movimientosStock, compras,
    nextVentaNumero: numero,
  };
}
