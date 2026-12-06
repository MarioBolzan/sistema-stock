-- =====================================================================
--  Don Julio POS · Esquema Supabase (PostgreSQL)
--  Stock, Punto de Venta, Caja por Turnos y Cuenta Corriente
--  Ejecutar completo en: Supabase > SQL Editor > New query
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------- Tipos ----------
do $$ begin
  create type rol_usuario as enum ('admin', 'cajero');
  create type tipo_venta as enum ('UNIDAD', 'PESO');
  create type medio_pago as enum ('EFECTIVO', 'TRANSFERENCIA', 'TARJETA', 'FIADO');
  create type tipo_mov_stock as enum ('VENTA', 'COMPRA', 'MERMA', 'AJUSTE', 'ANULACION');
  create type tipo_mov_caja as enum ('INGRESO', 'EGRESO');
  create type tipo_mov_cuenta as enum ('CARGO', 'PAGO');
  create type estado_turno as enum ('ABIERTO', 'CERRADO');
exception when duplicate_object then null; end $$;

-- ---------- Tablas ----------
create table if not exists comercio (
  id smallint primary key default 1 check (id = 1),
  nombre text not null,
  direccion text,
  cuit text,
  telefono text
);

-- Perfil de cada usuario de Supabase Auth con su rol
create table if not exists perfiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nombre text not null,
  email text not null unique,
  rol rol_usuario not null default 'cajero',
  creado_en timestamptz not null default now()
);

create table if not exists categorias (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique
);

create table if not exists proveedores (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique,
  contacto text,
  telefono text,
  email text
);

create table if not exists productos (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique,                 -- EAN / SKU
  nombre text not null,
  categoria_id uuid references categorias(id) on delete restrict,
  proveedor_id uuid references proveedores(id) on delete restrict,
  tipo_venta tipo_venta not null default 'UNIDAD',
  precio_costo numeric(12,2) not null default 0 check (precio_costo >= 0),
  porcentaje_ganancia numeric(6,2) not null default 0,
  precio_venta numeric(12,2) not null default 0 check (precio_venta >= 0),
  stock_actual numeric(12,3) not null default 0,   -- kg con 3 decimales o unidades
  stock_minimo numeric(12,3) not null default 0,
  fecha_vencimiento date,
  activo boolean not null default true,
  actualizado_en timestamptz not null default now(),
  constraint stock_unidad_entero check (tipo_venta = 'PESO' or stock_actual = trunc(stock_actual))
);
create index if not exists productos_nombre_idx on productos using gin (to_tsvector('spanish', nombre));
create index if not exists productos_categoria_idx on productos(categoria_id);
create index if not exists productos_proveedor_idx on productos(proveedor_id);

create table if not exists clientes (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  apellido text not null,
  telefono text,
  limite_credito numeric(12,2) not null default 0,
  activo boolean not null default true
);

create table if not exists turnos_caja (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references perfiles(id),
  etiqueta text not null,
  apertura timestamptz not null default now(),
  cierre timestamptz,
  monto_inicial numeric(12,2) not null default 0,
  efectivo_declarado numeric(12,2),
  efectivo_esperado numeric(12,2),
  diferencia numeric(12,2),
  observaciones text default '',
  estado estado_turno not null default 'ABIERTO'
);
-- Caja única: solo un turno abierto a la vez
create unique index if not exists un_turno_abierto on turnos_caja (estado) where estado = 'ABIERTO';

create table if not exists movimientos_caja (
  id uuid primary key default gen_random_uuid(),
  turno_id uuid not null references turnos_caja(id) on delete cascade,
  fecha timestamptz not null default now(),
  tipo tipo_mov_caja not null,
  monto numeric(12,2) not null check (monto > 0),
  motivo text not null,
  usuario_id uuid not null references perfiles(id)
);

create table if not exists ventas (
  id uuid primary key default gen_random_uuid(),
  numero bigint generated always as identity unique,
  fecha timestamptz not null default now(),
  turno_id uuid not null references turnos_caja(id),
  usuario_id uuid not null references perfiles(id),
  cliente_id uuid references clientes(id),
  subtotal numeric(12,2) not null,
  descuento numeric(12,2) not null default 0,
  total numeric(12,2) not null,
  costo_total numeric(12,2) not null,
  medio_pago medio_pago not null,
  pago_con numeric(12,2),
  vuelto numeric(12,2),
  anulada boolean not null default false,
  constraint fiado_requiere_cliente check (medio_pago <> 'FIADO' or cliente_id is not null)
);
create index if not exists ventas_fecha_idx on ventas(fecha);
create index if not exists ventas_turno_idx on ventas(turno_id);

create table if not exists venta_items (
  id uuid primary key default gen_random_uuid(),
  venta_id uuid not null references ventas(id) on delete cascade,
  producto_id uuid not null references productos(id),
  nombre text not null,
  tipo_venta tipo_venta not null,
  cantidad numeric(12,3) not null check (cantidad > 0),
  precio_unitario numeric(12,2) not null,
  costo_unitario numeric(12,2) not null,
  subtotal numeric(12,2) not null
);

create table if not exists movimientos_stock (
  id uuid primary key default gen_random_uuid(),
  fecha timestamptz not null default now(),
  producto_id uuid not null references productos(id),
  tipo tipo_mov_stock not null,
  cantidad numeric(12,3) not null,
  stock_anterior numeric(12,3) not null,
  stock_nuevo numeric(12,3) not null,
  usuario_id uuid references perfiles(id),
  motivo text not null,
  referencia uuid
);
create index if not exists mov_stock_producto_idx on movimientos_stock(producto_id, fecha desc);

create table if not exists compras (
  id uuid primary key default gen_random_uuid(),
  fecha timestamptz not null default now(),
  proveedor_id uuid not null references proveedores(id),
  usuario_id uuid not null references perfiles(id),
  comprobante text,
  total numeric(12,2) not null default 0
);

create table if not exists compra_items (
  id uuid primary key default gen_random_uuid(),
  compra_id uuid not null references compras(id) on delete cascade,
  producto_id uuid not null references productos(id),
  cantidad numeric(12,3) not null check (cantidad > 0),
  costo_unitario numeric(12,2) not null
);

create table if not exists movimientos_cuenta (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references clientes(id),
  fecha timestamptz not null default now(),
  tipo tipo_mov_cuenta not null,
  monto numeric(12,2) not null check (monto > 0),
  descripcion text,
  venta_id uuid references ventas(id),
  medio_pago medio_pago,
  usuario_id uuid references perfiles(id)
);

-- ---------- Vistas ----------
-- Vista pública de productos SIN costo ni margen (para cajeros)
create or replace view productos_publicos with (security_invoker = false) as
  select id, codigo, nombre, categoria_id, proveedor_id, tipo_venta, precio_venta,
         stock_actual, stock_minimo, fecha_vencimiento, activo
  from productos where activo;

create or replace view saldos_clientes with (security_invoker = true) as
  select c.id as cliente_id, c.nombre, c.apellido, c.limite_credito,
         coalesce(sum(case when m.tipo = 'CARGO' then m.monto else -m.monto end), 0) as saldo
  from clientes c left join movimientos_cuenta m on m.cliente_id = c.id
  group by c.id;

-- ---------- Funciones auxiliares ----------
create or replace function es_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfiles where id = auth.uid() and rol = 'admin');
$$;

create or replace function es_usuario() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from perfiles where id = auth.uid());
$$;

-- Precio de venta automático: costo * (1 + margen/100)
create or replace function calcular_precio_venta(costo numeric, margen numeric, multiplo numeric default 10)
returns numeric language sql immutable as $$
  select case when multiplo > 0 then round(costo * (1 + margen / 100) / multiplo) * multiplo
              else round(costo * (1 + margen / 100), 2) end;
$$;

-- Registrar venta de forma atómica (valida turno, stock y límite de crédito; descuenta stock y genera Kardex)
-- p_id: id generado por el cliente (permite mostrar el ticket al instante y reconciliar)
-- p_items: [{"producto_id": "...", "cantidad": 0.25}, ...]
create or replace function registrar_venta(p_id uuid, p_items jsonb, p_descuento numeric, p_medio medio_pago, p_cliente uuid, p_pago_con numeric)
returns ventas language plpgsql security definer set search_path = public as $$
declare
  v_turno turnos_caja; v_venta ventas; v_item jsonb; v_prod productos;
  v_cant numeric; v_sub numeric := 0; v_costo numeric := 0; v_total numeric; v_saldo numeric; v_limite numeric;
begin
  if not es_usuario() then raise exception 'No autorizado'; end if;
  select * into v_turno from turnos_caja where estado = 'ABIERTO';
  if not found then raise exception 'No hay turno de caja abierto'; end if;

  for v_item in select * from jsonb_array_elements(p_items) loop
    select * into v_prod from productos where id = (v_item->>'producto_id')::uuid and activo for update;
    if not found then raise exception 'Producto inexistente'; end if;
    v_cant := (v_item->>'cantidad')::numeric;
    if v_prod.stock_actual < v_cant then raise exception 'Stock insuficiente de %', v_prod.nombre; end if;
    v_sub := v_sub + round(v_prod.precio_venta * v_cant);
    v_costo := v_costo + v_prod.precio_costo * v_cant;
  end loop;

  v_total := v_sub - least(greatest(coalesce(p_descuento, 0), 0), v_sub);

  if p_medio = 'FIADO' then
    select saldo, limite_credito into v_saldo, v_limite from saldos_clientes where cliente_id = p_cliente;
    if v_saldo + v_total > v_limite then raise exception 'Supera el límite de crédito del cliente'; end if;
  end if;

  insert into ventas (id, turno_id, usuario_id, cliente_id, subtotal, descuento, total, costo_total, medio_pago, pago_con, vuelto)
  values (coalesce(p_id, gen_random_uuid()), v_turno.id, auth.uid(), case when p_medio = 'FIADO' then p_cliente end, v_sub, v_sub - v_total, v_total, round(v_costo),
          p_medio, case when p_medio = 'EFECTIVO' then p_pago_con end,
          case when p_medio = 'EFECTIVO' and p_pago_con is not null then p_pago_con - v_total end)
  returning * into v_venta;

  for v_item in select * from jsonb_array_elements(p_items) loop
    select * into v_prod from productos where id = (v_item->>'producto_id')::uuid;
    v_cant := (v_item->>'cantidad')::numeric;
    insert into venta_items (venta_id, producto_id, nombre, tipo_venta, cantidad, precio_unitario, costo_unitario, subtotal)
    values (v_venta.id, v_prod.id, v_prod.nombre, v_prod.tipo_venta, v_cant, v_prod.precio_venta, v_prod.precio_costo, round(v_prod.precio_venta * v_cant));
    update productos set stock_actual = stock_actual - v_cant where id = v_prod.id;
    insert into movimientos_stock (producto_id, tipo, cantidad, stock_anterior, stock_nuevo, usuario_id, motivo, referencia)
    values (v_prod.id, 'VENTA', -v_cant, v_prod.stock_actual, v_prod.stock_actual - v_cant, auth.uid(), 'Venta #' || v_venta.numero, v_venta.id);
  end loop;

  if p_medio = 'FIADO' then
    insert into movimientos_cuenta (cliente_id, tipo, monto, descripcion, venta_id, usuario_id)
    values (p_cliente, 'CARGO', v_total, 'Compra fiada - Venta #' || v_venta.numero, v_venta.id, auth.uid());
  end if;
  return v_venta;
end $$;

-- Actualización masiva de precios (solo admin): aplica % al costo y mantiene el margen
create or replace function actualizar_precios_masivo(p_porcentaje numeric, p_categoria uuid default null, p_proveedor uuid default null, p_redondeo numeric default 10)
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not es_admin() then raise exception 'Solo el administrador puede actualizar precios'; end if;
  update productos set
    precio_costo = round(precio_costo * (1 + p_porcentaje / 100), 2),
    precio_venta = calcular_precio_venta(round(precio_costo * (1 + p_porcentaje / 100), 2), porcentaje_ganancia, p_redondeo),
    actualizado_en = now()
  where activo and (p_categoria is null or categoria_id = p_categoria) and (p_proveedor is null or proveedor_id = p_proveedor);
  get diagnostics n = row_count;
  return n;
end $$;

-- Cierre de turno con arqueo
create or replace function cerrar_turno(p_efectivo_declarado numeric, p_observaciones text default '')
returns turnos_caja language plpgsql security definer set search_path = public as $$
declare t turnos_caja; v_esperado numeric;
begin
  if not es_usuario() then raise exception 'No autorizado'; end if;
  select * into t from turnos_caja where estado = 'ABIERTO' for update;
  if not found then raise exception 'No hay turno abierto'; end if;
  select t.monto_inicial
       + coalesce((select sum(total) from ventas where turno_id = t.id and not anulada and medio_pago = 'EFECTIVO'), 0)
       + coalesce((select sum(monto) from movimientos_caja where turno_id = t.id and tipo = 'INGRESO'), 0)
       - coalesce((select sum(monto) from movimientos_caja where turno_id = t.id and tipo = 'EGRESO'), 0)
    into v_esperado;
  update turnos_caja set estado = 'CERRADO', cierre = now(), efectivo_declarado = p_efectivo_declarado,
         efectivo_esperado = v_esperado, diferencia = p_efectivo_declarado - v_esperado, observaciones = p_observaciones
   where id = t.id returning * into t;
  return t;
end $$;

-- Crear perfil automáticamente al registrarse un usuario (rol cajero por defecto)
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into perfiles (id, nombre, email, rol)
  values (new.id, coalesce(new.raw_user_meta_data->>'nombre', split_part(new.email, '@', 1)), new.email,
          coalesce((new.raw_user_meta_data->>'rol')::rol_usuario, 'cajero'));
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

-- ---------- Row Level Security ----------
alter table comercio enable row level security;
alter table perfiles enable row level security;
alter table categorias enable row level security;
alter table proveedores enable row level security;
alter table productos enable row level security;
alter table clientes enable row level security;
alter table turnos_caja enable row level security;
alter table movimientos_caja enable row level security;
alter table ventas enable row level security;
alter table venta_items enable row level security;
alter table movimientos_stock enable row level security;
alter table compras enable row level security;
alter table compra_items enable row level security;
alter table movimientos_cuenta enable row level security;

-- Lectura general para usuarios autenticados
create policy "comercio lectura" on comercio for select using (es_usuario());
create policy "perfiles lectura" on perfiles for select using (es_usuario());
create policy "categorias lectura" on categorias for select using (es_usuario());
create policy "proveedores lectura" on proveedores for select using (es_usuario());
create policy "clientes lectura" on clientes for select using (es_usuario());
create policy "turnos lectura" on turnos_caja for select using (es_admin() or usuario_id = auth.uid() or estado = 'ABIERTO');
create policy "mov caja lectura" on movimientos_caja for select using (es_usuario());
create policy "ventas lectura" on ventas for select using (es_usuario());
create policy "venta items lectura" on venta_items for select using (es_usuario());
create policy "mov cuenta lectura" on movimientos_cuenta for select using (es_usuario());

-- Productos: la tabla completa (con costo y margen) solo la ve el admin.
-- El cajero consulta precios/stock con la vista productos_publicos.
create policy "productos admin lectura" on productos for select using (es_admin());
create policy "productos admin escritura" on productos for all using (es_admin()) with check (es_admin());
grant select on productos_publicos to authenticated;

-- Escritura solo admin
create policy "categorias admin" on categorias for all using (es_admin()) with check (es_admin());
create policy "proveedores admin" on proveedores for all using (es_admin()) with check (es_admin());
create policy "clientes admin" on clientes for all using (es_admin()) with check (es_admin());
create policy "compras admin" on compras for all using (es_admin()) with check (es_admin());
create policy "compra items admin" on compra_items for all using (es_admin()) with check (es_admin());
create policy "kardex admin lectura" on movimientos_stock for select using (es_admin());
create policy "ajustes admin" on movimientos_stock for insert with check (es_admin() and tipo in ('COMPRA', 'MERMA', 'AJUSTE', 'ANULACION'));
create policy "perfiles admin" on perfiles for all using (es_admin()) with check (es_admin());

-- Operación de mostrador (admin y cajero)
create policy "abrir turno" on turnos_caja for insert with check (es_usuario() and usuario_id = auth.uid());
create policy "mov caja alta" on movimientos_caja for insert with check (es_usuario() and usuario_id = auth.uid());
create policy "cobro fiado" on movimientos_cuenta for insert with check (es_usuario() and tipo = 'PAGO');
create policy "anular venta admin" on ventas for update using (es_admin());
-- Las ventas se insertan solo vía la función registrar_venta (security definer).

-- =====================================================================
--  SEED: Almacén & Despensa Don Julio
-- =====================================================================
insert into comercio (id, nombre, direccion, cuit, telefono)
values (1, 'Almacén & Despensa Don Julio', 'Av. Belgrano 1450, San Miguel de Tucumán', '20-28456789-3', '381 555-0100')
on conflict (id) do nothing;

insert into categorias (id, nombre) values
  ('10000000-0000-0000-0000-000000000001', 'Almacén Seco'),
  ('10000000-0000-0000-0000-000000000002', 'Bebidas'),
  ('10000000-0000-0000-0000-000000000003', 'Lácteos y Fiambres'),
  ('10000000-0000-0000-0000-000000000004', 'Limpieza'),
  ('10000000-0000-0000-0000-000000000005', 'Panadería')
on conflict do nothing;

insert into proveedores (id, nombre, contacto, telefono, email) values
  ('20000000-0000-0000-0000-000000000001', 'Distribuidora Norte', 'Raúl Medina', '3815550101', 'pedidos@distnorte.com.ar'),
  ('20000000-0000-0000-0000-000000000002', 'Lácteos del Valle', 'Carina Soto', '3815550202', 'ventas@lacteosdelvalle.com.ar'),
  ('20000000-0000-0000-0000-000000000003', 'Bebidas Sur', 'Diego Ferreyra', '3815550303', 'comercial@bebidassur.com.ar')
on conflict do nothing;

insert into productos (codigo, nombre, categoria_id, proveedor_id, tipo_venta, precio_costo, porcentaje_ganancia, precio_venta, stock_actual, stock_minimo, fecha_vencimiento) values
  ('7790387000017', 'Yerba Mate Suave 1 kg',        '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'UNIDAD', 3200, 40, 4480, 24, 6, null),
  ('7790070012340', 'Arroz Largo Fino 1 kg',        '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'UNIDAD', 1100, 45, 1600, 4, 10, null),
  ('7790070318725', 'Fideos Spaghetti 500 g',       '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'UNIDAD', 850, 45, 1230, 30, 8, null),
  ('7790272001005', 'Aceite de Girasol 1,5 L',      '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'UNIDAD', 2900, 35, 3920, 12, 6, null),
  ('7790150100011', 'Azúcar Común 1 kg',            '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'UNIDAD', 950, 40, 1330, 3, 10, null),
  ('7790895000997', 'Gaseosa Cola 2,25 L',          '10000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000003', 'UNIDAD', 2100, 40, 2940, 36, 12, null),
  ('7792799000400', 'Agua Mineral sin Gas 1,5 L',   '10000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000003', 'UNIDAD', 700, 50, 1050, 48, 12, null),
  ('7792798007387', 'Cerveza Rubia Lata 473 ml',    '10000000-0000-0000-0000-000000000002', '20000000-0000-0000-0000-000000000003', 'UNIDAD', 1150, 45, 1670, 5, 24, null),
  ('7790742001234', 'Leche Entera Sachet 1 L',      '10000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000002', 'UNIDAD', 1050, 30, 1370, 20, 12, current_date + 3),
  ('2000010',       'Queso Cremoso x kg',           '10000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000002', 'PESO', 7800, 45, 11310, 2.500, 1.500, current_date + 20),
  ('2000011',       'Jamón Cocido x kg',            '10000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000002', 'PESO', 9500, 50, 14250, 1.200, 1.500, current_date + 12),
  ('2000012',       'Salame Tipo Milán x kg',       '10000000-0000-0000-0000-000000000003', '20000000-0000-0000-0000-000000000002', 'PESO', 12000, 45, 17400, 1.800, 1.000, current_date + 40),
  ('7791290000123', 'Lavandina 1 L',                '10000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000001', 'UNIDAD', 650, 50, 980, 18, 6, null),
  ('7791290007894', 'Detergente Limón 750 ml',      '10000000-0000-0000-0000-000000000004', '20000000-0000-0000-0000-000000000001', 'UNIDAD', 1300, 45, 1890, 10, 5, null),
  ('2000015',       'Pan Francés x kg',             '10000000-0000-0000-0000-000000000005', '20000000-0000-0000-0000-000000000001', 'PESO', 1800, 60, 2880, 8.000, 3.000, current_date + 1)
on conflict (codigo) do nothing;

insert into clientes (id, nombre, apellido, telefono, limite_credito) values
  ('30000000-0000-0000-0000-000000000001', 'Marta', 'Gómez', '3815123456', 50000),
  ('30000000-0000-0000-0000-000000000002', 'Ramón', 'Pereyra', '3815987654', 30000),
  ('30000000-0000-0000-0000-000000000003', 'Lucía', 'Fernández', '3815456789', 40000)
on conflict do nothing;

-- Saldos iniciales de cuenta corriente (Marta y Ramón deben, Lucía al día)
insert into movimientos_cuenta (cliente_id, fecha, tipo, monto, descripcion) values
  ('30000000-0000-0000-0000-000000000001', now() - interval '5 days', 'CARGO', 15950, 'Saldo inicial - compras fiadas'),
  ('30000000-0000-0000-0000-000000000001', now() - interval '3 days', 'PAGO', 10000, 'Entrega parcial'),
  ('30000000-0000-0000-0000-000000000001', now() - interval '2 days', 'CARGO', 12035, 'Saldo inicial - compras fiadas'),
  ('30000000-0000-0000-0000-000000000002', now() - interval '4 days', 'CARGO', 15500, 'Saldo inicial - compras fiadas'),
  ('30000000-0000-0000-0000-000000000002', now() - interval '1 day',  'CARGO', 14370, 'Saldo inicial - compras fiadas'),
  ('30000000-0000-0000-0000-000000000003', now() - interval '3 days', 'CARGO', 8940, 'Saldo inicial - compras fiadas'),
  ('30000000-0000-0000-0000-000000000003', now() - interval '1 day',  'PAGO', 8940, 'Pago total de cuenta');

-- Usuarios demo: crealos en Supabase > Authentication > Users ("Add user") con:
--   julio@donjulio.com / julio123  · metadata {"nombre":"Julio","rol":"admin"}
--   sofia@donjulio.com / sofia123  · metadata {"nombre":"Sofía","rol":"cajero"}
-- El trigger handle_new_user crea el perfil con el rol indicado.
-- Luego, para tener un turno cerrado de ayer y uno abierto hoy:
--
-- insert into turnos_caja (usuario_id, etiqueta, apertura, cierre, monto_inicial, efectivo_declarado, efectivo_esperado, diferencia, observaciones, estado)
-- select id, 'Turno Tarde', now() - interval '1 day' - interval '6 hours', now() - interval '1 day', 20000, 84650, 85000, -350, 'Faltante menor', 'CERRADO'
--   from perfiles where email = 'sofia@donjulio.com';
-- insert into turnos_caja (usuario_id, etiqueta, apertura, monto_inicial)
-- select id, 'Turno Mañana', date_trunc('day', now()) + interval '8 hours', 25000 from perfiles where email = 'sofia@donjulio.com';
