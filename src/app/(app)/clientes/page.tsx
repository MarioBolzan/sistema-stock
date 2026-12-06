"use client";
import * as React from "react";
import { Plus, Pencil, Trash2, MessageCircle, HandCoins, Search, Users, Wallet, AlertTriangle } from "lucide-react";
import { useStore } from "@/lib/store";
import { saldoCliente, turnoAbierto } from "@/lib/calc";
import { norm } from "@/lib/search";
import type { Cliente, MedioPago } from "@/lib/types";
import { MEDIO_LABEL } from "@/lib/types";
import { cn, fmtDate, fmtDateTime, fmtMoney, fmtNum, parseNum } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDialog, EmptyState, Field, PageHeader, StatCard, useAction } from "@/components/common";

export default function ClientesPage() {
  const { db, isAdmin, eliminarCliente } = useStore();
  const run = useAction();
  const [q, setQ] = React.useState("");
  const [soloDeuda, setSoloDeuda] = React.useState(false);
  const [sel, setSel] = React.useState<string | null>(null);
  const [edit, setEdit] = React.useState<Cliente | "new" | null>(null);
  const [borrar, setBorrar] = React.useState<Cliente | null>(null);

  const clientes = db.clientes.filter((c) => c.activo).map((c) => ({ c, saldo: saldoCliente(db, c.id) }));
  const t = norm(q);
  const list = clientes
    .filter(({ c }) => !t || norm(`${c.nombre} ${c.apellido} ${c.telefono}`).includes(t))
    .filter(({ saldo }) => !soloDeuda || saldo > 0)
    .sort((a, b) => b.saldo - a.saldo);
  const deudaTotal = clientes.reduce((s, x) => s + Math.max(0, x.saldo), 0);
  const conDeuda = clientes.filter((x) => x.saldo > 0).length;
  const selected = sel ? db.clientes.find((c) => c.id === sel) ?? null : null;

  return (
    <div>
      <PageHeader title="Clientes y cuenta corriente" description="Fiado, límites de crédito, pagos y recordatorios por WhatsApp.">
        {isAdmin && <Button onClick={() => setEdit("new")}><Plus /> Nuevo cliente</Button>}
      </PageHeader>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <StatCard label="Deuda total en cuenta corriente" value={fmtMoney(deudaTotal)} icon={Wallet} tone="warning" />
        <StatCard label="Clientes con saldo pendiente" value={conDeuda} icon={AlertTriangle} tone="danger" />
        <StatCard label="Clientes activos" value={clientes.length} icon={Users} className="col-span-2 lg:col-span-1" />
      </div>
      <Card className="py-3">
        <CardHeader className="flex-row flex-wrap items-center gap-3 px-4">
          <div className="relative min-w-60 flex-1">
            <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar cliente por nombre o teléfono…" className="h-10 pl-9" autoFocus />
          </div>
          <Button variant={soloDeuda ? "default" : "outline"} onClick={() => setSoloDeuda((s) => !s)}>Solo con deuda</Button>
        </CardHeader>
        <CardContent className="px-2">
          {list.length === 0 ? <EmptyState>Sin clientes.</EmptyState> : (
            <Table>
              <TableHeader><TableRow><TableHead>Cliente</TableHead><TableHead>Teléfono / WhatsApp</TableHead><TableHead className="text-right">Saldo adeudado</TableHead><TableHead className="w-48">Uso del crédito</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>
                {list.map(({ c, saldo }) => {
                  const uso = c.limite_credito > 0 ? Math.min(100, (saldo / c.limite_credito) * 100) : 0;
                  return (
                    <TableRow key={c.id} className="cursor-pointer" onClick={() => setSel(c.id)}>
                      <TableCell className="font-medium">{c.apellido}, {c.nombre}</TableCell>
                      <TableCell>{c.telefono || "—"}</TableCell>
                      <TableCell className="text-right">{saldo > 0 ? <span className="tabular text-destructive text-base font-bold">{fmtMoney(saldo)}</span> : <Badge variant="success">Al día</Badge>}</TableCell>
                      <TableCell>
                        <div className="bg-muted h-2 overflow-hidden rounded-full"><div className={cn("h-full", uso > 85 ? "bg-destructive" : uso > 50 ? "bg-warning" : "bg-primary")} style={{ width: `${uso}%` }} /></div>
                        <p className="text-muted-foreground mt-1 text-xs">{fmtNum(uso)}% de {fmtMoney(c.limite_credito)}</p>
                      </TableCell>
                      <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                        <Button size="sm" variant="outline" onClick={() => setSel(c.id)}><HandCoins /> Ver / cobrar</Button>
                        {isAdmin && <>
                          <Button variant="ghost" size="icon-sm" onClick={() => setEdit(c)} title="Editar"><Pencil /></Button>
                          <Button variant="ghost" size="icon-sm" onClick={() => setBorrar(c)} title="Eliminar"><Trash2 className="text-destructive" /></Button>
                        </>}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      <DetalleCliente cliente={selected} onClose={() => setSel(null)} />
      {isAdmin && <ClienteDialog value={edit} onClose={() => setEdit(null)} />}
      <ConfirmDialog open={!!borrar} onOpenChange={(o) => !o && setBorrar(null)} destructive confirmLabel="Eliminar"
        title={`¿Eliminar a ${borrar?.nombre} ${borrar?.apellido}?`} description="Solo se pueden eliminar clientes sin deuda. El historial se conserva."
        onConfirm={() => borrar && run(() => eliminarCliente(borrar.id), "Cliente eliminado")} />
    </div>
  );
}

function waLink(c: Cliente, saldo: number, comercio: string, detalle: string) {
  const tel = c.telefono.replace(/\D/g, "");
  const num = tel.startsWith("54") ? tel : `549${tel}`;
  const msg = `Hola ${c.nombre}! Te escribimos de ${comercio}. Te compartimos el resumen de tu cuenta corriente:\n\n${detalle}\n\n*Saldo pendiente: ${fmtMoney(saldo)}*\n\n¡Gracias por tu confianza!`;
  return `https://wa.me/${num}?text=${encodeURIComponent(msg)}`;
}

function DetalleCliente({ cliente, onClose }: { cliente: Cliente | null; onClose: () => void }) {
  return cliente ? <DetalleBody key={cliente.id} cliente={cliente} onClose={onClose} /> : null;
}

function DetalleBody({ cliente, onClose }: { cliente: Cliente; onClose: () => void }) {
  const { db, registrarPagoCliente } = useStore();
  const run = useAction();
  const [monto, setMonto] = React.useState("");
  const [medio, setMedio] = React.useState<Exclude<MedioPago, "FIADO">>("EFECTIVO");
  const [nota, setNota] = React.useState("");
  const saldo = saldoCliente(db, cliente.id);
  const movs = db.movimientosCuenta.filter((m) => m.cliente_id === cliente.id).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const conSaldo = movs
    .reduce<{ m: (typeof movs)[number]; acc: number }[]>((arr, m) => {
      const prev = arr.length ? arr[arr.length - 1].acc : 0;
      arr.push({ m, acc: prev + (m.tipo === "CARGO" ? m.monto : -m.monto) });
      return arr;
    }, [])
    .reverse();
  const turno = turnoAbierto(db);
  const cargosPend = movs.filter((m) => m.tipo === "CARGO").slice(-5).map((m) => `• ${fmtDate(m.fecha)} ${m.descripcion}: ${fmtMoney(m.monto)}`).join("\n");

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{cliente.nombre} {cliente.apellido}</DialogTitle>
          <DialogDescription>Tel. {cliente.telefono || "—"} · Límite de crédito {fmtMoney(cliente.limite_credito)} · Disponible {fmtMoney(Math.max(0, cliente.limite_credito - saldo))}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 md:grid-cols-[1fr_280px]">
          <div className="grid content-start gap-3">
            <div className={cn("flex items-center justify-between rounded-lg p-4", saldo > 0 ? "bg-destructive/10" : "bg-success/10")}>
              <span className="font-medium">Saldo adeudado</span>
              <span className={cn("tabular text-3xl font-extrabold", saldo > 0 ? "text-destructive" : "text-emerald-600")}>{fmtMoney(saldo)}</span>
            </div>
            <div className="max-h-80 overflow-y-auto rounded-md border">
              <Table>
                <TableHeader><TableRow><TableHead>Fecha</TableHead><TableHead>Detalle</TableHead><TableHead className="text-right">Debe</TableHead><TableHead className="text-right">Haber</TableHead><TableHead className="text-right">Saldo</TableHead></TableRow></TableHeader>
                <TableBody>
                  {conSaldo.map(({ m, acc }) => {
                    const venta = m.venta_id ? db.ventas.find((v) => v.id === m.venta_id) : null;
                    return (
                      <TableRow key={m.id}>
                        <TableCell className="text-xs">{fmtDateTime(m.fecha)}</TableCell>
                        <TableCell className="max-w-64 whitespace-normal text-xs">
                          <p className="font-medium">{m.descripcion}{m.medio_pago && ` (${MEDIO_LABEL[m.medio_pago]})`}</p>
                          {venta && m.tipo === "CARGO" && <p className="text-muted-foreground">{venta.items.map((i) => `${i.nombre}${i.tipo_venta === "PESO" ? ` ${fmtNum(i.cantidad, 3)}kg` : ` x${i.cantidad}`}`).join(", ")}</p>}
                        </TableCell>
                        <TableCell className="tabular text-destructive text-right">{m.tipo === "CARGO" ? fmtMoney(m.monto) : ""}</TableCell>
                        <TableCell className="tabular text-right text-emerald-600">{m.tipo === "PAGO" ? fmtMoney(m.monto) : ""}</TableCell>
                        <TableCell className="tabular text-right font-semibold">{fmtMoney(acc)}</TableCell>
                      </TableRow>
                    );
                  })}
                  {conSaldo.length === 0 && <TableRow><TableCell colSpan={5} className="text-muted-foreground text-center">Sin movimientos</TableCell></TableRow>}
                </TableBody>
              </Table>
            </div>
          </div>
          <div className="grid content-start gap-3">
            <Card className="gap-3 py-4">
              <CardHeader className="px-4"><CardTitle className="flex items-center gap-2 text-base"><HandCoins className="size-4" /> Registrar pago</CardTitle></CardHeader>
              <CardContent className="grid gap-3 px-4">
                <form className="grid gap-3" onSubmit={(e) => {
                  e.preventDefault();
                  if (run(() => { registrarPagoCliente({ cliente_id: cliente.id, monto: parseNum(monto), medio_pago: medio, descripcion: nota }); return true; }, "Pago registrado")) { setMonto(""); setNota(""); }
                }}>
                  <Field label="Monto"><Input value={monto} onChange={(e) => setMonto(e.target.value)} inputMode="decimal" className="tabular h-11 text-lg" placeholder="0" disabled={saldo <= 0} /></Field>
                  <div className="flex gap-1.5">
                    <Button type="button" size="sm" variant="secondary" onClick={() => setMonto(String(saldo))} disabled={saldo <= 0}>Total</Button>
                    <Button type="button" size="sm" variant="secondary" onClick={() => setMonto(String(Math.round(saldo / 2)))} disabled={saldo <= 0}>50%</Button>
                  </div>
                  <Field label="Medio de pago">
                    <NativeSelect value={medio} onChange={(e) => setMedio(e.target.value as typeof medio)}>
                      <option value="EFECTIVO">Efectivo (entra a caja)</option><option value="TRANSFERENCIA">Transferencia</option><option value="TARJETA">Débito / Crédito / QR</option>
                    </NativeSelect>
                  </Field>
                  {medio === "EFECTIVO" && !turno && <p className="text-xs text-amber-600">Abrí un turno de caja para cobrar en efectivo.</p>}
                  <Field label="Nota (opcional)"><Input value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Entrega parcial" /></Field>
                  <Button type="submit" disabled={saldo <= 0}>Registrar pago</Button>
                </form>
              </CardContent>
            </Card>
            <Button asChild variant="outline" className="border-emerald-600 text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950" disabled={!cliente.telefono}>
              <a href={waLink(cliente, saldo, db.comercio.nombre, cargosPend || "Sin compras registradas")} target="_blank" rel="noopener noreferrer"><MessageCircle /> Enviar resumen por WhatsApp</a>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ClienteDialog({ value, onClose }: { value: Cliente | "new" | null; onClose: () => void }) {
  return value ? <ClienteForm key={value === "new" ? "new" : value.id} value={value} onClose={onClose} /> : null;
}

function ClienteForm({ value, onClose }: { value: Cliente | "new"; onClose: () => void }) {
  const { guardarCliente } = useStore();
  const run = useAction();
  const [f, setF] = React.useState(() => {
    const c = value === "new" ? null : value;
    return { nombre: c?.nombre ?? "", apellido: c?.apellido ?? "", telefono: c?.telefono ?? "", limite: String(c?.limite_credito ?? 30000) };
  });
  return (
    <Dialog open={!!value} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{value === "new" ? "Nuevo cliente" : "Editar cliente"}</DialogTitle></DialogHeader>
        <form className="grid gap-3" onSubmit={(e) => {
          e.preventDefault();
          const ok = run(() => guardarCliente({ id: value === "new" ? undefined : value.id, nombre: f.nombre.trim(), apellido: f.apellido.trim(), telefono: f.telefono.trim(), limite_credito: parseNum(f.limite) || 0 }), "Cliente guardado");
          if (ok) onClose();
        }}>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Nombre"><Input value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} required autoFocus /></Field>
            <Field label="Apellido"><Input value={f.apellido} onChange={(e) => setF({ ...f, apellido: e.target.value })} required /></Field>
          </div>
          <Field label="Teléfono / WhatsApp" hint="Código de área sin 0 ni 15. Ej: 3815123456"><Input value={f.telefono} onChange={(e) => setF({ ...f, telefono: e.target.value })} inputMode="tel" /></Field>
          <Field label="Límite de crédito"><Input value={f.limite} onChange={(e) => setF({ ...f, limite: e.target.value })} inputMode="decimal" className="tabular" /></Field>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancelar</Button><Button type="submit">Guardar</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
