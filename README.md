# Don Julio POS · Stock, Punto de Venta y Caja por Turnos

Sistema web para almacenes, despensas y comercios minoristas: punto de venta rápido para mostrador (teclado y lector de códigos), inventario con trazabilidad (Kardex), caja por turnos con arqueo, cuenta corriente de clientes (fiado) y dashboard de rentabilidad.

**Stack:** Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · componentes shadcn/UI (Radix) · Lucide · Recharts · Supabase (`@supabase/supabase-js` + `@supabase/ssr`).

## Cómo correrlo

```bash
npm install
npm run dev        # http://localhost:3100
# o en modo producción
npm run build && npm start
```

Sin claves de Supabase la app arranca en **modo demo**: los datos se guardan en el `localStorage` del navegador y vienen precargados con el seed de "Almacén & Despensa Don Julio". Desde el menú lateral (usuario admin) se puede **Restaurar datos demo**.

### Usuarios demo

| Rol | Usuario | Email | Contraseña |
|---|---|---|---|
| Dueño / Admin | Julio | julio@donjulio.com | julio123 |
| Cajera | Sofía | sofia@donjulio.com | sofia123 |

En el login también hay botones de acceso rápido por rol.

## Módulos

| Ruta | Módulo | Roles |
|---|---|---|
| `/pos` | Punto de venta: escaneo EAN/SKU, búsqueda, productos por peso (gramos, kilos o importe en $), descuento, vuelto, fiado con control de límite, ticket imprimible | Admin, Cajero |
| `/caja` | Turno activo con KPIs por medio de pago, ingresos/egresos, cierre con arqueo (sobrante/faltante), historial filtrable | Admin, Cajero (solo sus turnos) |
| `/productos` | ABMC, filtros por categoría/proveedor, bajo stock, por vencer, actualización masiva de precios con vista previa y redondeo | Admin (cajero: consulta sin costos) |
| `/inventario` | Ingreso de mercadería por proveedor, mermas, ajustes por conteo, Kardex y compras | Admin |
| `/clientes` | Cuenta corriente, pagos parciales (el efectivo entra a caja), resumen por WhatsApp | Admin (ABM), Cajero (consulta y cobro) |
| `/proveedores` | Proveedores y categorías | Admin |
| `/dashboard` | Ventas, ganancia neta, ticket promedio, stock crítico, deuda, gráfico 7 días, medios de pago, top 5, vencimientos | Admin |

### Atajos del POS

`F2` buscar · `Enter` agregar (con buscador vacío: cobrar) · `3*código` multiplica cantidad · `F3` efectivo · `F4` transferencia · `F6` débito/crédito/QR · `F7` fiado · `F8` descuento · `F9` vaciar · `F12` o `Ctrl+Enter` cobrar · `F10` ir al POS. En el modal de peso, `Tab` cambia entre gramos, kilos e importe.

## Supabase (datos en la nube, varios puestos)

La app elige el modo sola: **con claves reales en `.env.local` usa Supabase**; sin claves (o con los placeholders) corre en modo demo con `localStorage`. En el encabezado se ve el estado: "Modo demo", "Supabase" o "Guardando…".

1. Creá un proyecto en [Supabase](https://supabase.com) y ejecutá **todo** `supabase/schema.sql` en *SQL Editor* (tablas, RLS por rol, vista `productos_publicos` sin costos para cajeros, funciones `registrar_venta`, `cerrar_turno`, `actualizar_precios_masivo` y datos iniciales).
2. En *Authentication > Users > Add user* creá los dos usuarios demo (marcá "Auto confirm"). Después, en el SQL Editor, asignales nombre y rol:
   ```sql
   update perfiles set nombre = 'Julio', rol = 'admin'  where email = 'julio@donjulio.com';
   update perfiles set nombre = 'Sofía', rol = 'cajero' where email = 'sofia@donjulio.com';
   ```
   (El trigger `handle_new_user` crea el perfil automáticamente con rol `cajero`.)
3. Copiá `.env.example` como `.env.local` y completá `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` (*Project Settings > API*).
4. `npm run dev` (o `npm run build && npm start`; las variables `NEXT_PUBLIC_*` se toman al compilar).

### Cómo se sincroniza

- Al ingresar, `src/lib/supabase/sync.ts` (`loadAll`) trae todas las tablas según el rol (el cajero lee `productos_publicos`, sin costos ni Kardex).
- Cada acción se aplica al instante en pantalla y se guarda en cola: las ventas y el cierre de turno usan las funciones RPC atómicas (validan turno, stock y límite de crédito en el servidor); el resto se escribe con un diff de tablas (`persistDiff`). Si Supabase rechaza algo (por ejemplo por RLS), se muestra el error y se recargan los datos del servidor.
- La seguridad real la da RLS: aunque alguien manipule el navegador, un cajero no puede leer costos ni modificar productos, precios o stock.

## Estructura

```
src/app/login               Login con selector de rol
src/app/(app)/*             Módulos protegidos (AppShell valida sesión y rol)
src/lib/store.tsx           Store + acciones de negocio (modo demo y Supabase)
src/lib/supabase/           Cliente Supabase y sincronización (loadAll / persistDiff)
src/lib/seed.ts             Datos iniciales realistas (7 días de ventas, turnos, fiados)
src/lib/calc.ts             Cálculos: saldos, arqueo, KPIs
src/components/ui           Componentes estilo shadcn/UI
supabase/schema.sql         Esquema, RLS y seed para Supabase
```
