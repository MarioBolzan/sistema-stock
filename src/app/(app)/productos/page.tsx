"use client";
import * as React from "react";
import { Plus, Pencil, Trash2, Percent, AlertTriangle, CalendarClock, Scale, Search, PackageSearch } from "lucide-react";
import { toast } from "sonner";
import { useStore } from "@/lib/store";
import { stockBajo, vencimientoProximo } from "@/lib/calc";
import { norm } from "@/lib/search";
import type { Producto, TipoVenta } from "@/lib/types";
import { calcPrecioVenta, cn, diasHasta, fmtDate, fmtMoney, fmtNum, fmtQty, parseNum, redondear } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDialog, EmptyState, Field, PageHeader, useAction } from "@/components/common";

export default function ProductosPage() {
  const { db, isAdmin, eliminarProducto } = useStore();
  const run = useAction();
  const [q, setQ] = React.useState("");
  const [cat, setCat] = React.useState("");
  const [prov, setProv] = React.useState("");
  const [bajo, setBajo] = React.useState(false);
  const [venc, setVenc] = React.useState(false);
  const [edit, setEdit] = React.useState<Producto | "new" | null>(null);
  const [masivo, setMasivo] = React.useState(false);
  const [borrar, setBorrar] = React.useState<Producto | null>(null);

  const catName = (id: string) => db.categorias.find((c) => c.id === id)?.nombre ?? "-";
  const provName = (id: string) => db.proveedores.find((c) => c.id === id)?.nombre ?? "-";
  const activos = db.productos.filter((p) => p.activo);
  const t = norm(q.trim());
  const list = activos
    .filter((p) => !t || p.codigo.includes(t) || t.split(/\s+/).every((w) => norm(p.nombre).includes(w)))
    .filter((p) => !cat || p.categoria_id === cat)
    .filter((p) => !prov || p.proveedor_id === prov)
    .filter((p) => !bajo || stockBajo(p))
    .filter((p) => !venc || vencimientoProximo(p))
    .sort((a, b) => a.nombre.localeCompare(b.nombre));
  const nBajo = activos.filter(stockBajo).length;
  const nVenc = activos.filter((p) => vencimientoProximo(p)).length;

  return (
    <div>
      <PageHeader title={isAdmin ? "Inventario y productos" : "Consulta de precios y stock"} description={`${activos.length} productos activos`}>
        {isAdmin && (
          <>
            <Button variant="outline" onClick={() => setMasivo(true)}><Percent /> Actualización masiva</Button>
            <Button onClick={() => setEdit("new")}><Plus /> Nuevo producto</Button>
          </>
        )}
      </PageHeader>

      <Card className="mb-4 py-4">
        <CardContent className="flex flex-wrap items-end gap-3 px-4">
          <div className="relative min-w-60 flex-1">
            <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre o código…" className="h-10 pl-9" />
          </div>
          <NativeSelect value={cat} onChange={(e) => setCat(e.target.value)} className="w-48" aria-label="Categoría">
            <option value="">Todas las categorías</option>
            {db.categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </NativeSelect>
          <NativeSelect value={prov} onChange={(e) => setProv(e.target.value)} className="w-48" aria-label="Proveedor">
            <option value="">Todos los proveedores</option>
            {db.proveedores.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </NativeSelect>
          <Button variant={bajo ? "destructive" : "outline"} onClick={() => setBajo((b) => !b)}><AlertTriangle /> Bajo stock <Badge variant={bajo ? "secondary" : "destructive"}>{nBajo}</Badge></Button>
          <Button variant={venc ? "default" : "outline"} onClick={() => setVenc((b) => !b)}><CalendarClock /> Por vencer <Badge variant="warning">{nVenc}</Badge></Button>
        </CardContent>
      </Card>

      <Card className="py-2">
        <CardContent className="px-2">
          {list.length === 0 ? <EmptyState><PackageSearch className="mx-auto mb-2 size-8 opacity-40" />No hay productos con esos filtros.</EmptyState> : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Código</TableHead><TableHead>Producto</TableHead><TableHead>Categoría</TableHead><TableHead>Proveedor</TableHead>
                  {isAdmin && <><TableHead className="text-right">Costo</TableHead><TableHead className="text-right">Margen</TableHead></>}
                  <TableHead className="text-right">Precio venta</TableHead><TableHead className="text-right">Stock</TableHead><TableHead className="text-right">Mín.</TableHead><TableHead>Vence</TableHead>
                  {isAdmin && <TableHead />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.map((p) => {
                  const dv = diasHasta(p.fecha_vencimiento);
                  return (
                    <TableRow key={p.id} className={cn(stockBajo(p) && "bg-destructive/5")}>
                      <TableCell className="text-muted-foreground font-mono text-xs">{p.codigo}</TableCell>
                      <TableCell className="font-medium">
                        <span className="flex items-center gap-1.5">{p.tipo_venta === "PESO" && <Scale className="text-primary size-3.5" />}{p.nombre}</span>
                      </TableCell>
                      <TableCell>{catName(p.categoria_id)}</TableCell>
                      <TableCell className="text-muted-foreground">{provName(p.proveedor_id)}</TableCell>
                      {isAdmin && <><TableCell className="tabular text-right">{fmtMoney(p.precio_costo)}</TableCell><TableCell className="tabular text-right">{fmtNum(p.porcentaje_ganancia, 0)}%</TableCell></>}
                      <TableCell className="tabular text-right text-base font-bold">{fmtMoney(p.precio_venta)}{p.tipo_venta === "PESO" && <span className="text-muted-foreground text-xs font-normal">/kg</span>}</TableCell>
                      <TableCell className="text-right">
                        <span className={cn("tabular inline-flex items-center gap-1 font-semibold", stockBajo(p) && "text-destructive")}>
                          {stockBajo(p) && <AlertTriangle className="size-3.5" />}{fmtQty(p.stock_actual, p.tipo_venta)}
                        </span>
                      </TableCell>
                      <TableCell className="tabular text-muted-foreground text-right">{fmtQty(p.stock_minimo, p.tipo_venta)}</TableCell>
                      <TableCell>
                        {p.fecha_vencimiento ? (
                          <Badge variant={dv !== null && dv < 0 ? "destructive" : dv !== null && dv <= 7 ? "warning" : "outline"}>
                            {fmtDate(p.fecha_vencimiento)}{dv !== null && dv <= 7 ? ` · ${dv < 0 ? "vencido" : dv === 0 ? "hoy" : `${dv} d`}` : ""}
                          </Badge>
                        ) : <span className="text-muted-foreground">—</span>}
                      </TableCell>
                      {isAdmin && (
                        <TableCell className="text-right">
                          <Button variant="ghost" size="icon-sm" onClick={() => setEdit(p)} title="Editar"><Pencil /></Button>
                          <Button variant="ghost" size="icon-sm" onClick={() => setBorrar(p)} title="Eliminar"><Trash2 className="text-destructive" /></Button>
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {isAdmin && <ProductoDialog value={edit} onClose={() => setEdit(null)} />}
      {isAdmin && <MasivoDialog open={masivo} onClose={() => setMasivo(false)} />}
      <ConfirmDialog
        open={!!borrar} onOpenChange={(o) => !o && setBorrar(null)} destructive confirmLabel="Eliminar"
        title={`¿Eliminar "${borrar?.nombre}"?`} description="El producto deja de aparecer en el POS. Su historial de ventas y movimientos se conserva."
        onConfirm={() => borrar && run(() => eliminarProducto(borrar.id), "Producto eliminado")}
      />
    </div>
  );
}

type Form = { codigo: string; nombre: string; categoria_id: string; proveedor_id: string; tipo_venta: TipoVenta; precio_costo: string; porcentaje_ganancia: string; precio_venta: string; stock_actual: string; stock_minimo: string; fecha_vencimiento: string };

function ProductoDialog({ value, onClose }: { value: Producto | "new" | null; onClose: () => void }) {
  return value ? <ProductoForm key={value === "new" ? "new" : value.id} value={value} onClose={onClose} /> : null;
}

function ProductoForm({ value, onClose }: { value: Producto | "new"; onClose: () => void }) {
  const { db, guardarProducto } = useStore();
  const run = useAction();
  const [manual, setManual] = React.useState(false);
  const [f, setF] = React.useState<Form | null>(() => {
    const p = value === "new" ? null : value;
    return {
      codigo: p?.codigo ?? "", nombre: p?.nombre ?? "", categoria_id: p?.categoria_id ?? db.categorias[0]?.id ?? "", proveedor_id: p?.proveedor_id ?? db.proveedores[0]?.id ?? "",
      tipo_venta: p?.tipo_venta ?? "UNIDAD", precio_costo: String(p?.precio_costo ?? ""), porcentaje_ganancia: String(p?.porcentaje_ganancia ?? 40),
      precio_venta: String(p?.precio_venta ?? ""), stock_actual: String(p?.stock_actual ?? 0), stock_minimo: String(p?.stock_minimo ?? 5), fecha_vencimiento: p?.fecha_vencimiento ?? "",
    };
  });

  if (!f) return null;
  const set = (k: keyof Form, v: string) => setF((x) => {
    if (!x) return x;
    const n = { ...x, [k]: v };
    if (!manual && (k === "precio_costo" || k === "porcentaje_ganancia")) {
      const c = parseNum(n.precio_costo), m = parseNum(n.porcentaje_ganancia);
      if (c >= 0 && Number.isFinite(m)) n.precio_venta = String(calcPrecioVenta(c, m, 10));
    }
    return n;
  });
  const costo = parseNum(f.precio_costo);
  const pv = parseNum(f.precio_venta);
  const margenReal = costo > 0 ? ((pv - costo) / costo) * 100 : 0;

  return (
    <Dialog open={!!value} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader><DialogTitle>{value === "new" ? "Nuevo producto" : `Editar: ${value.nombre}`}</DialogTitle><DialogDescription>El precio de venta se calcula como costo × (1 + margen/100), redondeado a $10. Podés editarlo a mano.</DialogDescription></DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            const ok = run(() => guardarProducto({
              id: value === "new" ? undefined : value.id,
              codigo: f.codigo, nombre: f.nombre, categoria_id: f.categoria_id, proveedor_id: f.proveedor_id, tipo_venta: f.tipo_venta,
              precio_costo: parseNum(f.precio_costo) || 0, porcentaje_ganancia: parseNum(f.porcentaje_ganancia) || 0, precio_venta: parseNum(f.precio_venta) || 0,
              stock_actual: parseNum(f.stock_actual) || 0, stock_minimo: parseNum(f.stock_minimo) || 0, fecha_vencimiento: f.fecha_vencimiento || null,
            }), value === "new" ? "Producto creado" : "Producto actualizado");
            if (ok) onClose();
          }}
        >
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Código de barras / SKU"><Input value={f.codigo} onChange={(e) => set("codigo", e.target.value)} required autoFocus /></Field>
            <Field label="Nombre" className="sm:col-span-2"><Input value={f.nombre} onChange={(e) => set("nombre", e.target.value)} required /></Field>
            <Field label="Categoría">
              <NativeSelect value={f.categoria_id} onChange={(e) => set("categoria_id", e.target.value)}>{db.categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</NativeSelect>
            </Field>
            <Field label="Proveedor">
              <NativeSelect value={f.proveedor_id} onChange={(e) => set("proveedor_id", e.target.value)}>{db.proveedores.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}</NativeSelect>
            </Field>
            <Field label="Tipo de venta">
              <NativeSelect value={f.tipo_venta} onChange={(e) => set("tipo_venta", e.target.value)}>
                <option value="UNIDAD">Por unidad</option><option value="PESO">Por peso (kg)</option>
              </NativeSelect>
            </Field>
            <Field label={`Precio de costo${f.tipo_venta === "PESO" ? " (por kg)" : ""}`}><Input value={f.precio_costo} onChange={(e) => set("precio_costo", e.target.value)} inputMode="decimal" className="tabular" required /></Field>
            <Field label="% Margen de ganancia"><Input value={f.porcentaje_ganancia} onChange={(e) => set("porcentaje_ganancia", e.target.value)} inputMode="decimal" className="tabular" required /></Field>
            <Field label="Precio de venta" hint={<span className="flex items-center justify-between gap-2">Margen real {fmtNum(margenReal, 1)}%<span className="flex items-center gap-1"><Switch id="manual" checked={manual} onCheckedChange={setManual} /><Label htmlFor="manual" className="text-xs font-normal">manual</Label></span></span>}>
              <Input value={f.precio_venta} onChange={(e) => { setManual(true); set("precio_venta", e.target.value); }} inputMode="decimal" className="tabular font-bold" required />
            </Field>
            <Field label={`Stock actual${f.tipo_venta === "PESO" ? " (kg)" : ""}`} hint={value !== "new" ? "Si lo cambiás se registra un ajuste en el Kardex" : undefined}><Input value={f.stock_actual} onChange={(e) => set("stock_actual", e.target.value)} inputMode="decimal" className="tabular" /></Field>
            <Field label={`Stock mínimo${f.tipo_venta === "PESO" ? " (kg)" : ""}`}><Input value={f.stock_minimo} onChange={(e) => set("stock_minimo", e.target.value)} inputMode="decimal" className="tabular" /></Field>
            <Field label="Fecha de vencimiento (opcional)"><Input type="date" value={f.fecha_vencimiento} onChange={(e) => set("fecha_vencimiento", e.target.value)} /></Field>
          </div>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancelar</Button><Button type="submit">Guardar producto</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function MasivoDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return open ? <MasivoForm open onClose={onClose} /> : null;
}

function MasivoForm({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { db, actualizarPreciosMasivo } = useStore();
  const run = useAction();
  const [filtro, setFiltro] = React.useState<"categoria" | "proveedor" | "todos">("categoria");
  const [id, setId] = React.useState(() => db.categorias[0]?.id ?? "");
  const [pct, setPct] = React.useState("10");
  const [red, setRed] = React.useState("10");

  const p = parseNum(pct);
  const r = Number(red);
  const afectados = db.productos.filter((x) => x.activo && (filtro === "todos" || (filtro === "categoria" ? x.categoria_id === id : x.proveedor_id === id)));
  const preview = afectados.map((x) => {
    const costo = Math.round(x.precio_costo * (1 + (Number.isFinite(p) ? p : 0) / 100) * 100) / 100;
    return { x, costo, venta: redondear(costo * (1 + x.porcentaje_ganancia / 100), r) };
  });

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Actualización masiva de precios</DialogTitle>
          <DialogDescription>Aplica un % al costo y recalcula el precio de venta manteniendo el margen de cada producto. Usá un valor negativo para descuentos.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-4">
          <Field label="Aplicar a">
            <NativeSelect value={filtro} onChange={(e) => { const v = e.target.value as typeof filtro; setFiltro(v); setId(v === "categoria" ? db.categorias[0]?.id ?? "" : v === "proveedor" ? db.proveedores[0]?.id ?? "" : ""); }}>
              <option value="categoria">Categoría</option><option value="proveedor">Proveedor</option><option value="todos">Todos los productos</option>
            </NativeSelect>
          </Field>
          <Field label={filtro === "proveedor" ? "Proveedor" : "Categoría"}>
            <NativeSelect value={id} onChange={(e) => setId(e.target.value)} disabled={filtro === "todos"}>
              {(filtro === "proveedor" ? db.proveedores : db.categorias).map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
            </NativeSelect>
          </Field>
          <Field label="Variación % sobre costo"><Input value={pct} onChange={(e) => setPct(e.target.value)} inputMode="decimal" className="tabular text-lg font-bold" /></Field>
          <Field label="Redondeo precio venta">
            <NativeSelect value={red} onChange={(e) => setRed(e.target.value)}>
              <option value="0">Sin redondeo</option><option value="10">Múltiplos de $10</option><option value="50">Múltiplos de $50</option><option value="100">Múltiplos de $100</option>
            </NativeSelect>
          </Field>
        </div>
        <div className="max-h-80 overflow-y-auto rounded-md border">
          <Table>
            <TableHeader><TableRow><TableHead>Producto</TableHead><TableHead className="text-right">Costo actual</TableHead><TableHead className="text-right">Costo nuevo</TableHead><TableHead className="text-right">Margen</TableHead><TableHead className="text-right">Venta actual</TableHead><TableHead className="text-right">Venta nueva</TableHead></TableRow></TableHeader>
            <TableBody>
              {preview.map(({ x, costo, venta }) => (
                <TableRow key={x.id}>
                  <TableCell className="font-medium">{x.nombre}</TableCell>
                  <TableCell className="tabular text-muted-foreground text-right">{fmtMoney(x.precio_costo, true)}</TableCell>
                  <TableCell className="tabular text-right">{fmtMoney(costo, true)}</TableCell>
                  <TableCell className="tabular text-right">{x.porcentaje_ganancia}%</TableCell>
                  <TableCell className="tabular text-muted-foreground text-right line-through">{fmtMoney(x.precio_venta)}</TableCell>
                  <TableCell className={cn("tabular text-right font-bold", venta > x.precio_venta ? "text-emerald-600" : venta < x.precio_venta ? "text-destructive" : "")}>{fmtMoney(venta)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {preview.length === 0 && <p className="text-muted-foreground p-4 text-center text-sm">No hay productos para ese filtro.</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button disabled={!preview.length || !Number.isFinite(p) || p === 0}
            onClick={() => { const n = run(() => actualizarPreciosMasivo({ ids: afectados.map((a) => a.id), porcentaje: p, redondeo: r })); if (n) { toast.success(`${n} precios actualizados`); onClose(); } }}>
            Confirmar {preview.length} productos ({p > 0 ? "+" : ""}{Number.isFinite(p) ? p : 0}%)
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
