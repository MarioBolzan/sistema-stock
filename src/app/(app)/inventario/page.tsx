"use client";
import * as React from "react";
import { PackagePlus, PackageMinus, History, Trash2, Truck, CheckCircle2 } from "lucide-react";
import { useStore } from "@/lib/store";
import type { Producto, TipoMovStock } from "@/lib/types";
import { TIPO_MOV_LABEL } from "@/lib/types";
import { cn, dayKey, fmtDateTime, fmtMoney, fmtNum, fmtQty, parseNum } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { NativeSelect } from "@/components/ui/native-select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, Field, PageHeader, useAction } from "@/components/common";
import { ProductPicker } from "@/components/product-picker";

export default function InventarioPage() {
  return (
    <div>
      <PageHeader title="Compras y movimientos de stock" description="Ingreso de mercadería, mermas, ajustes de inventario y Kardex auditado." />
      <Tabs defaultValue="compra">
        <TabsList>
          <TabsTrigger value="compra"><PackagePlus /> Ingreso de mercadería</TabsTrigger>
          <TabsTrigger value="ajuste"><PackageMinus /> Ajuste / Merma</TabsTrigger>
          <TabsTrigger value="kardex"><History /> Kardex</TabsTrigger>
          <TabsTrigger value="compras"><Truck /> Compras</TabsTrigger>
        </TabsList>
        <TabsContent value="compra"><Compra /></TabsContent>
        <TabsContent value="ajuste"><Ajuste /></TabsContent>
        <TabsContent value="kardex"><Kardex /></TabsContent>
        <TabsContent value="compras"><HistorialCompras /></TabsContent>
      </Tabs>
    </div>
  );
}

interface LineaCompra { producto_id: string; cantidad: string; costo: string }

function Compra() {
  const { db, registrarCompra } = useStore();
  const run = useAction();
  const [prov, setProv] = React.useState(db.proveedores[0]?.id ?? "");
  const [comp, setComp] = React.useState("");
  const [act, setAct] = React.useState(true);
  const [soloProv, setSoloProv] = React.useState(true);
  const [lineas, setLineas] = React.useState<LineaCompra[]>([]);
  const pm = new Map(db.productos.map((p) => [p.id, p]));

  const add = (p: Producto) => setLineas((l) => l.some((x) => x.producto_id === p.id) ? l : [...l, { producto_id: p.id, cantidad: "", costo: String(p.precio_costo) }]);
  const upd = (i: number, k: keyof LineaCompra, v: string) => setLineas((l) => l.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  const total = lineas.reduce((s, l) => s + (parseNum(l.cantidad) || 0) * (parseNum(l.costo) || 0), 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle>Ingreso de mercadería (compra a proveedor)</CardTitle>
        <CardDescription>Suma stock en lote, registra la compra y opcionalmente actualiza el costo y el precio de venta (mantiene el margen).</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Proveedor">
            <NativeSelect value={prov} onChange={(e) => setProv(e.target.value)}>{db.proveedores.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}</NativeSelect>
          </Field>
          <Field label="N° de factura / remito"><Input value={comp} onChange={(e) => setComp(e.target.value)} placeholder="FC-A 0001-00001234" /></Field>
          <div className="flex flex-col justify-end gap-2 text-sm">
            <label className="flex items-center gap-2"><Switch checked={act} onCheckedChange={setAct} /> Actualizar costo si cambió</label>
            <label className="flex items-center gap-2"><Switch checked={soloProv} onCheckedChange={setSoloProv} /> Solo productos de este proveedor</label>
          </div>
        </div>
        <ProductPicker onPick={add} filter={(p) => p.activo && (!soloProv || p.proveedor_id === prov)} placeholder="Agregar producto a la compra (nombre o código)…" />
        {lineas.length === 0 ? <EmptyState>Agregá los productos que llegaron.</EmptyState> : (
          <Table>
            <TableHeader><TableRow><TableHead>Producto</TableHead><TableHead className="text-right">Stock actual</TableHead><TableHead className="w-32">Cantidad</TableHead><TableHead className="w-36">Costo unitario</TableHead><TableHead className="text-right">Costo anterior</TableHead><TableHead className="text-right">Subtotal</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {lineas.map((l, i) => {
                const p = pm.get(l.producto_id)!;
                const c = parseNum(l.costo);
                return (
                  <TableRow key={l.producto_id}>
                    <TableCell className="font-medium">{p.nombre}</TableCell>
                    <TableCell className="tabular text-right">{fmtQty(p.stock_actual, p.tipo_venta)}</TableCell>
                    <TableCell><Input value={l.cantidad} onChange={(e) => upd(i, "cantidad", e.target.value)} inputMode="decimal" className="tabular h-8" placeholder={p.tipo_venta === "PESO" ? "kg" : "u."} autoFocus={i === lineas.length - 1} /></TableCell>
                    <TableCell><Input value={l.costo} onChange={(e) => upd(i, "costo", e.target.value)} inputMode="decimal" className={cn("tabular h-8", c !== p.precio_costo && "border-amber-500")} /></TableCell>
                    <TableCell className="tabular text-muted-foreground text-right">{fmtMoney(p.precio_costo)}{c > p.precio_costo && <Badge variant="warning" className="ml-1">+{fmtNum(((c - p.precio_costo) / p.precio_costo) * 100, 1)}%</Badge>}</TableCell>
                    <TableCell className="tabular text-right font-semibold">{fmtMoney((parseNum(l.cantidad) || 0) * (c || 0))}</TableCell>
                    <TableCell><Button variant="ghost" size="icon-sm" onClick={() => setLineas((x) => x.filter((_, j) => j !== i))}><Trash2 className="text-destructive" /></Button></TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
            <TableFooter><TableRow><TableCell colSpan={5} className="text-right">Total compra</TableCell><TableCell className="tabular text-right text-lg font-bold">{fmtMoney(total)}</TableCell><TableCell /></TableRow></TableFooter>
          </Table>
        )}
        <div className="flex justify-end">
          <Button size="lg" disabled={!lineas.length} onClick={() => {
            const ok = run(() => { registrarCompra({ proveedor_id: prov, comprobante: comp, actualizarCostos: act, items: lineas.map((l) => ({ producto_id: l.producto_id, cantidad: parseNum(l.cantidad), costo_unitario: parseNum(l.costo) || 0 })) }); return true; }, "Compra registrada y stock actualizado");
            if (ok) { setLineas([]); setComp(""); }
          }}><CheckCircle2 /> Confirmar ingreso</Button>
        </div>
      </CardContent>
    </Card>
  );
}

function Ajuste() {
  const { db, ajustarStock } = useStore();
  const run = useAction();
  const [prod, setProd] = React.useState<Producto | null>(null);
  const [tipo, setTipo] = React.useState<"MERMA" | "AJUSTE">("MERMA");
  const [cant, setCant] = React.useState("");
  const [motivo, setMotivo] = React.useState("");
  const p = prod ? db.productos.find((x) => x.id === prod.id)! : null;
  const n = parseNum(cant);
  const nuevo = p && Number.isFinite(n) ? (tipo === "MERMA" ? p.stock_actual - n : n) : null;
  const motivos = tipo === "MERMA" ? ["Producto vencido", "Rotura", "Mal estado", "Robo / faltante"] : ["Conteo físico", "Error de carga", "Inventario mensual"];

  return (
    <Card className="max-w-3xl">
      <CardHeader><CardTitle>Ajuste de stock / Merma</CardTitle><CardDescription>Dar de baja mercadería vencida o rota, o corregir el stock según conteo físico. El motivo es obligatorio y queda en el Kardex.</CardDescription></CardHeader>
      <CardContent>
        <form className="grid gap-4" onSubmit={(e) => {
          e.preventDefault();
          if (!p) return;
          const ok = run(() => { ajustarStock({ producto_id: p.id, tipo, cantidad: n, motivo }); return true; }, "Stock actualizado");
          if (ok) { setCant(""); setMotivo(""); setProd(null); }
        }}>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant={tipo === "MERMA" ? "default" : "outline"} onClick={() => setTipo("MERMA")}>Merma / Vencimiento / Rotura</Button>
            <Button type="button" variant={tipo === "AJUSTE" ? "default" : "outline"} onClick={() => setTipo("AJUSTE")}>Ajuste por conteo físico</Button>
          </div>
          {p ? (
            <div className="bg-muted flex items-center justify-between rounded-md p-3">
              <div><p className="font-semibold">{p.nombre}</p><p className="text-muted-foreground text-sm">Stock actual: {fmtQty(p.stock_actual, p.tipo_venta)}</p></div>
              <Button type="button" variant="ghost" size="sm" onClick={() => setProd(null)}>Cambiar</Button>
            </div>
          ) : <ProductPicker onPick={setProd} filter={(x) => x.activo} />}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={tipo === "MERMA" ? `Cantidad a dar de baja${p?.tipo_venta === "PESO" ? " (kg)" : ""}` : `Stock contado${p?.tipo_venta === "PESO" ? " (kg)" : ""}`}>
              <Input value={cant} onChange={(e) => setCant(e.target.value)} inputMode="decimal" className="tabular h-11 text-lg" required disabled={!p} />
            </Field>
            <div className="bg-muted rounded-md p-3 text-sm">
              <p className="text-muted-foreground">Stock resultante</p>
              <p className={cn("tabular text-2xl font-bold", nuevo !== null && nuevo < 0 && "text-destructive")}>{p && nuevo !== null && cant ? fmtQty(nuevo, p.tipo_venta) : "—"}</p>
            </div>
          </div>
          <Field label="Motivo (obligatorio)">
            <Input value={motivo} onChange={(e) => setMotivo(e.target.value)} required placeholder="Ej: 3 sachets de leche vencidos" />
            <div className="flex flex-wrap gap-1.5">{motivos.map((m) => <Button key={m} type="button" size="sm" variant="secondary" onClick={() => setMotivo(m)}>{m}</Button>)}</div>
          </Field>
          <div className="flex justify-end"><Button type="submit" size="lg" disabled={!p}>Registrar {tipo === "MERMA" ? "merma" : "ajuste"}</Button></div>
        </form>
      </CardContent>
    </Card>
  );
}

function Kardex() {
  const { db } = useStore();
  const [prod, setProd] = React.useState("");
  const [tipo, setTipo] = React.useState<TipoMovStock | "">("");
  const [desde, setDesde] = React.useState("");
  const [hasta, setHasta] = React.useState("");
  const [lim, setLim] = React.useState(100);
  const pm = new Map(db.productos.map((p) => [p.id, p]));
  const list = db.movimientosStock
    .filter((m) => (!prod || m.producto_id === prod) && (!tipo || m.tipo === tipo) && (!desde || dayKey(m.fecha) >= desde) && (!hasta || dayKey(m.fecha) <= hasta))
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
  const variant: Record<TipoMovStock, "secondary" | "success" | "destructive" | "warning" | "outline"> = { VENTA: "secondary", COMPRA: "success", MERMA: "destructive", AJUSTE: "warning", ANULACION: "outline" };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Producto" className="min-w-56">
            <NativeSelect value={prod} onChange={(e) => setProd(e.target.value)}>
              <option value="">Todos</option>
              {db.productos.filter((p) => p.activo).sort((a, b) => a.nombre.localeCompare(b.nombre)).map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
            </NativeSelect>
          </Field>
          <Field label="Tipo" className="min-w-48">
            <NativeSelect value={tipo} onChange={(e) => setTipo(e.target.value as TipoMovStock | "")}>
              <option value="">Todos</option>
              {(Object.keys(TIPO_MOV_LABEL) as TipoMovStock[]).map((t) => <option key={t} value={t}>{TIPO_MOV_LABEL[t]}</option>)}
            </NativeSelect>
          </Field>
          <Field label="Desde"><Input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} /></Field>
          <Field label="Hasta"><Input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} /></Field>
          <p className="text-muted-foreground ml-auto text-sm">{list.length} movimientos</p>
        </div>
      </CardHeader>
      <CardContent className="px-2">
        {list.length === 0 ? <EmptyState>Sin movimientos.</EmptyState> : (
          <Table>
            <TableHeader><TableRow><TableHead>Fecha</TableHead><TableHead>Producto</TableHead><TableHead>Tipo</TableHead><TableHead className="text-right">Cantidad</TableHead><TableHead className="text-right">Anterior</TableHead><TableHead className="text-right">Nuevo</TableHead><TableHead>Usuario</TableHead><TableHead>Motivo</TableHead></TableRow></TableHeader>
            <TableBody>
              {list.slice(0, lim).map((m) => {
                const p = pm.get(m.producto_id);
                const t = p?.tipo_venta ?? "UNIDAD";
                return (
                  <TableRow key={m.id}>
                    <TableCell>{fmtDateTime(m.fecha)}</TableCell>
                    <TableCell className="font-medium">{p?.nombre ?? "—"}</TableCell>
                    <TableCell><Badge variant={variant[m.tipo]}>{TIPO_MOV_LABEL[m.tipo]}</Badge></TableCell>
                    <TableCell className={cn("tabular text-right font-semibold", m.cantidad >= 0 ? "text-emerald-600" : "text-destructive")}>{m.cantidad >= 0 ? "+" : ""}{t === "PESO" ? fmtNum(m.cantidad, 3) : fmtNum(m.cantidad)}</TableCell>
                    <TableCell className="tabular text-muted-foreground text-right">{fmtQty(m.stock_anterior, t)}</TableCell>
                    <TableCell className="tabular text-right">{fmtQty(m.stock_nuevo, t)}</TableCell>
                    <TableCell>{db.usuarios.find((u) => u.id === m.usuario_id)?.nombre}</TableCell>
                    <TableCell className="text-muted-foreground max-w-64 truncate">{m.motivo}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
        {list.length > lim && <div className="mt-2 flex justify-center"><Button variant="outline" onClick={() => setLim((l) => l + 100)}>Ver más</Button></div>}
      </CardContent>
    </Card>
  );
}

function HistorialCompras() {
  const { db } = useStore();
  const pm = new Map(db.productos.map((p) => [p.id, p]));
  const list = [...db.compras].sort((a, b) => b.fecha.localeCompare(a.fecha));
  return (
    <Card>
      <CardHeader><CardTitle>Compras registradas</CardTitle></CardHeader>
      <CardContent className="px-2">
        {list.length === 0 ? <EmptyState>Sin compras.</EmptyState> : (
          <Table>
            <TableHeader><TableRow><TableHead>Fecha</TableHead><TableHead>Proveedor</TableHead><TableHead>Comprobante</TableHead><TableHead>Detalle</TableHead><TableHead className="text-right">Total</TableHead></TableRow></TableHeader>
            <TableBody>
              {list.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>{fmtDateTime(c.fecha)}</TableCell>
                  <TableCell>{db.proveedores.find((p) => p.id === c.proveedor_id)?.nombre}</TableCell>
                  <TableCell className="font-mono text-xs">{c.comprobante || "—"}</TableCell>
                  <TableCell className="text-muted-foreground max-w-96 truncate text-xs">{c.items.map((i) => `${pm.get(i.producto_id)?.nombre} x${i.cantidad}`).join(", ")}</TableCell>
                  <TableCell className="tabular text-right font-semibold">{fmtMoney(c.total)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
