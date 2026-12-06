export type Rol = "admin" | "cajero";
export type TipoVenta = "UNIDAD" | "PESO";
export type MedioPago = "EFECTIVO" | "TRANSFERENCIA" | "TARJETA" | "FIADO";
export type TipoMovStock = "VENTA" | "COMPRA" | "MERMA" | "AJUSTE" | "ANULACION";

export interface Comercio {
  nombre: string;
  direccion: string;
  cuit: string;
  telefono: string;
}

export interface Usuario {
  id: string;
  nombre: string;
  email: string;
  password: string;
  rol: Rol;
}

export interface Categoria { id: string; nombre: string }

export interface Proveedor {
  id: string;
  nombre: string;
  contacto: string;
  telefono: string;
  email: string;
}

export interface Producto {
  id: string;
  codigo: string;
  nombre: string;
  categoria_id: string;
  proveedor_id: string;
  tipo_venta: TipoVenta;
  precio_costo: number;
  porcentaje_ganancia: number;
  precio_venta: number;
  stock_actual: number;
  stock_minimo: number;
  fecha_vencimiento: string | null;
  activo: boolean;
}

export interface Cliente {
  id: string;
  nombre: string;
  apellido: string;
  telefono: string;
  limite_credito: number;
  activo: boolean;
}

export interface MovimientoCuenta {
  id: string;
  cliente_id: string;
  fecha: string;
  tipo: "CARGO" | "PAGO";
  monto: number;
  descripcion: string;
  venta_id: string | null;
  medio_pago: MedioPago | null;
  usuario_id: string;
}

export interface Turno {
  id: string;
  usuario_id: string;
  etiqueta: string;
  apertura: string;
  cierre: string | null;
  monto_inicial: number;
  efectivo_declarado: number | null;
  efectivo_esperado: number | null;
  diferencia: number | null;
  observaciones: string;
  estado: "ABIERTO" | "CERRADO";
}

export interface MovimientoCaja {
  id: string;
  turno_id: string;
  fecha: string;
  tipo: "INGRESO" | "EGRESO";
  monto: number;
  motivo: string;
  usuario_id: string;
}

export interface VentaItem {
  producto_id: string;
  nombre: string;
  tipo_venta: TipoVenta;
  cantidad: number;
  precio_unitario: number;
  costo_unitario: number;
  subtotal: number;
}

export interface Venta {
  id: string;
  numero: number;
  fecha: string;
  turno_id: string;
  usuario_id: string;
  cliente_id: string | null;
  items: VentaItem[];
  subtotal: number;
  descuento: number;
  total: number;
  costo_total: number;
  medio_pago: MedioPago;
  pago_con: number | null;
  vuelto: number | null;
  anulada: boolean;
}

export interface MovimientoStock {
  id: string;
  fecha: string;
  producto_id: string;
  tipo: TipoMovStock;
  cantidad: number;
  stock_anterior: number;
  stock_nuevo: number;
  usuario_id: string;
  motivo: string;
  referencia: string | null;
}

export interface CompraItem {
  producto_id: string;
  cantidad: number;
  costo_unitario: number;
}

export interface Compra {
  id: string;
  fecha: string;
  proveedor_id: string;
  usuario_id: string;
  comprobante: string;
  items: CompraItem[];
  total: number;
}

export interface DB {
  version: number;
  comercio: Comercio;
  usuarios: Usuario[];
  categorias: Categoria[];
  proveedores: Proveedor[];
  productos: Producto[];
  clientes: Cliente[];
  movimientosCuenta: MovimientoCuenta[];
  turnos: Turno[];
  movimientosCaja: MovimientoCaja[];
  ventas: Venta[];
  movimientosStock: MovimientoStock[];
  compras: Compra[];
  nextVentaNumero: number;
}

export const MEDIO_LABEL: Record<MedioPago, string> = {
  EFECTIVO: "Efectivo",
  TRANSFERENCIA: "Transferencia",
  TARJETA: "Débito / Crédito / QR",
  FIADO: "Cuenta Corriente / Fiado",
};

export const TIPO_MOV_LABEL: Record<TipoMovStock, string> = {
  VENTA: "Venta POS",
  COMPRA: "Compra a Proveedor",
  MERMA: "Merma / Vencimiento / Rotura",
  AJUSTE: "Ajuste de Inventario",
  ANULACION: "Anulación de Venta",
};
