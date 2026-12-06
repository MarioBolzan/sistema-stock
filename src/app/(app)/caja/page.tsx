"use client";
import * as React from "react";
import { Banknote, ArrowRightLeft, CreditCard, BookUser, ArrowDownCircle, ArrowUpCircle, Lock, Receipt, Ban, Wallet, TrendingUp, Calculator } from "lucide-react";
import { useStore } from "@/lib/store";
import { resumenTurno, turnoAbierto } from "@/lib/calc";
import type { Turno, Venta } from "@/lib/types";
import { MEDIO_LABEL } from "@/lib/types";
import { cn, dayKey, fmtDateTime, fmtMoney, fmtTime, parseNum } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState, Field, PageHeader, StatCard, useAction } from "@/components/common";
import { AbrirTurnoCard } from "@/components/abrir-turno";
import { TicketDialog } from "@/components/ticket";

export default function CajaPage() {
  const { db, isAdmin } = useStore();
  const turno = turnoAbierto(db);
  const [cerrado, setCerrado] = React.useState<Turno | null>(null);
  return (
    <div>
      <ResultadoCierreDialog turno={cerrado} onClose={() => setCerrado(null)} />
      <PageHeader title="Caja por turnos" description="Estado del turno activo, movimientos de efectivo, arqueo e historial." />
      <Tabs defaultValue="actual">
        <TabsList>
          <TabsTrigger value="actual"><Wallet /> Turno actual</TabsTrigger>
          <TabsTrigger value="historial"><Receipt /> {isAdmin ? "Historial de turnos" : "Mis turnos"}</TabsTrigger>
        </TabsList>
        <TabsContent value="actual">{turno ? <TurnoActivo turno={turno} onCerrado={setCerrado} /> : <div className="max-w-3xl"><AbrirTurnoCard /></div>}</TabsContent>
        <TabsContent value="historial"><Historial /></TabsContent>
      </Tabs>
    </div>
  );
}

function TurnoActivo({ turno, onCerrado }: { turno: Turno; onCerrado: (t: Turno) => void }) {
  const { db, isAdmin, user, anularVenta } = useStore();
  const run = useAction();
  const r = resumenTurno(db, turno.id);
  const cajero = db.usuarios.find((u) => u.id === turno.usuario_id);
  const [mov, setMov] = React.useState<"INGRESO" | "EGRESO" | null>(null);
  const [cerrar, setCerrar] = React.useState(false);
  const [ticket, setTicket] = React.useState<Venta | null>(null);
  const [anular, setAnular] = React.useState<Venta | null>(null);
  const [motivoAnul, setMotivoAnul] = React.useState("");
  const ventasTodas = db.ventas.filter((v) => v.turno_id === turno.id).sort((a, b) => b.fecha.localeCompare(a.fecha));

  return (
    <div className="grid gap-4">
      <Card className="py-4">
        <CardContent className="flex flex-wrap items-center gap-4 px-4">
          <div className="flex items-center gap-3">
            <span className="relative flex size-3"><span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-75" /><span className="relative inline-flex size-3 rounded-full bg-emerald-500" /></span>
            <div>
              <p className="text-lg font-bold">{turno.etiqueta}</p>
              <p className="text-muted-foreground text-sm">Cajero/a: {cajero?.nombre} · Apertura {fmtDateTime(turno.apertura)} · Cambio inicial {fmtMoney(turno.monto_inicial)}</p>
            </div>
          </div>
          <div className="ml-auto flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setMov("INGRESO")}><ArrowDownCircle className="text-emerald-600" /> Registrar ingreso</Button>
            <Button variant="outline" onClick={() => setMov("EGRESO")}><ArrowUpCircle className="text-destructive" /> Registrar egreso</Button>
            <Button onClick={() => setCerrar(true)}><Lock /> Cerrar turno / Arqueo</Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <StatCard className="col-span-2" label="Total vendido en el turno" value={fmtMoney(r.totalVentas)} hint={`${r.cantidad} ventas`} icon={TrendingUp} />
        <StatCard label="Efectivo" value={fmtMoney(r.porMedio.EFECTIVO)} icon={Banknote} tone="success" />
        <StatCard label="Transferencia" value={fmtMoney(r.porMedio.TRANSFERENCIA)} icon={ArrowRightLeft} />
        <StatCard label="Débito/Créd./QR" value={fmtMoney(r.porMedio.TARJETA)} icon={CreditCard} />
        <StatCard label="Fiado" value={fmtMoney(r.porMedio.FIADO)} icon={BookUser} tone="warning" />
      </div>

      <Card className="py-4">
        <CardContent className="grid gap-3 px-4 sm:grid-cols-5">
          {[["Cambio inicial", turno.monto_inicial, ""], ["+ Ventas efectivo", r.porMedio.EFECTIVO, "text-emerald-600"], ["+ Ingresos", r.ingresos, "text-emerald-600"], ["− Egresos", r.egresos, "text-destructive"]].map(([l, v, c]) => (
            <div key={l as string}><p className="text-muted-foreground text-xs">{l}</p><p className={cn("tabular text-xl font-semibold", c as string)}>{fmtMoney(v as number)}</p></div>
          ))}
          <div className="bg-primary/10 rounded-lg p-2"><p className="text-muted-foreground flex items-center gap-1 text-xs"><Calculator className="size-3" /> Efectivo esperado en cajón</p><p className="tabular text-2xl font-bold">{fmtMoney(r.esperado)}</p></div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Ventas del turno</CardTitle><CardDescription>{isAdmin ? "Podés ver el ticket o anular una venta (devuelve el stock)." : "Clic en una venta para ver el ticket."}</CardDescription></CardHeader>
          <CardContent className="max-h-96 overflow-y-auto px-2">
            {ventasTodas.length === 0 ? <EmptyState>Todavía no hay ventas en este turno.</EmptyState> : (
              <Table>
                <TableHeader><TableRow><TableHead>#</TableHead><TableHead>Hora</TableHead><TableHead>Medio</TableHead><TableHead className="text-right">Total</TableHead><TableHead /></TableRow></TableHeader>
                <TableBody>
                  {ventasTodas.map((v) => (
                    <TableRow key={v.id} className={cn(v.anulada && "opacity-50 line-through")}>
                      <TableCell className="font-medium">{v.numero}</TableCell>
                      <TableCell>{fmtTime(v.fecha)}</TableCell>
                      <TableCell><Badge variant={v.medio_pago === "FIADO" ? "warning" : "secondary"}>{MEDIO_LABEL[v.medio_pago]}</Badge></TableCell>
                      <TableCell className="tabular text-right font-semibold">{fmtMoney(v.total)}</TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="icon-sm" onClick={() => setTicket(v)} title="Ver ticket"><Receipt /></Button>
                        {isAdmin && !v.anulada && <Button variant="ghost" size="icon-sm" onClick={() => { setMotivoAnul(""); setAnular(v); }} title="Anular venta"><Ban className="text-destructive" /></Button>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Movimientos de caja</CardTitle><CardDescription>Retiros para proveedores, gastos menores e ingresos de cambio.</CardDescription></CardHeader>
          <CardContent className="max-h-96 overflow-y-auto px-2">
            {r.movs.length === 0 ? <EmptyState>Sin movimientos manuales.</EmptyState> : (
              <Table>
                <TableHeader><TableRow><TableHead>Hora</TableHead><TableHead>Motivo</TableHead><TableHead>Usuario</TableHead><TableHead className="text-right">Monto</TableHead></TableRow></TableHeader>
                <TableBody>
                  {[...r.movs].reverse().map((m) => (
                    <TableRow key={m.id}>
                      <TableCell>{fmtTime(m.fecha)}</TableCell>
                      <TableCell className="whitespace-normal">{m.motivo}</TableCell>
                      <TableCell>{db.usuarios.find((u) => u.id === m.usuario_id)?.nombre}</TableCell>
                      <TableCell className={cn("tabular text-right font-semibold", m.tipo === "INGRESO" ? "text-emerald-600" : "text-destructive")}>{m.tipo === "INGRESO" ? "+" : "−"}{fmtMoney(m.monto)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      <MovimientoDialog tipo={mov} onClose={() => setMov(null)} />
      <CerrarTurnoDialog open={cerrar} onClose={() => setCerrar(false)} esperado={r.esperado} esOtro={turno.usuario_id !== user?.id} onDone={onCerrado} />
      <TicketDialog venta={ticket} onClose={() => setTicket(null)} />
      <Dialog open={!!anular} onOpenChange={(o) => !o && setAnular(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Anular venta #{anular?.numero}</DialogTitle>
            <DialogDescription>Se devuelve el stock de {anular?.items.length} producto(s) y se descuenta {fmtMoney(anular?.total ?? 0)} del turno.</DialogDescription>
          </DialogHeader>
          <Field label="Motivo"><Input value={motivoAnul} onChange={(e) => setMotivoAnul(e.target.value)} placeholder="Ej: error de carga, cliente desistió" autoFocus /></Field>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAnular(null)}>Cancelar</Button>
            <Button variant="destructive" onClick={() => { if (anular && run(() => { anularVenta(anular.id, motivoAnul); return true; }, `Venta #${anular.numero} anulada`)) setAnular(null); }}>Anular venta</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MovimientoDialog({ tipo, onClose }: { tipo: "INGRESO" | "EGRESO" | null; onClose: () => void }) {
  return tipo ? <MovimientoForm key={tipo} tipo={tipo} onClose={onClose} /> : null;
}

function MovimientoForm({ tipo, onClose }: { tipo: "INGRESO" | "EGRESO"; onClose: () => void }) {
  const { registrarMovCaja } = useStore();
  const run = useAction();
  const [monto, setMonto] = React.useState("");
  const [motivo, setMotivo] = React.useState("");
  const sugeridos = tipo === "EGRESO" ? ["Pago soda", "Pago proveedor pan", "Compra artículos limpieza", "Retiro del dueño"] : ["Ingreso de cambio", "Monedas para cambio", "Reposición de caja"];
  return (
    <Dialog open={!!tipo} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{tipo === "EGRESO" ? "Registrar egreso de caja" : "Registrar ingreso de caja"}</DialogTitle>
          <DialogDescription>{tipo === "EGRESO" ? "Salida de efectivo del cajón (pagos a proveedores, gastos menores)." : "Entrada de efectivo que no es venta (cambio, reposición)."}</DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); if (run(() => { registrarMovCaja({ tipo, monto: parseNum(monto), motivo }); return true; }, "Movimiento registrado")) onClose(); }}>
          <Field label="Monto"><Input autoFocus value={monto} onChange={(e) => setMonto(e.target.value)} inputMode="decimal" className="tabular h-12 text-xl" placeholder="0" required /></Field>
          <Field label="Motivo">
            <Input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ej: Pago soda" required />
            <div className="flex flex-wrap gap-1.5">{sugeridos.map((s) => <Button key={s} type="button" size="sm" variant="secondary" onClick={() => setMotivo(s)}>{s}</Button>)}</div>
          </Field>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancelar</Button><Button type="submit" variant={tipo === "EGRESO" ? "destructive" : "default"}>Registrar {tipo === "EGRESO" ? "egreso" : "ingreso"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ResultadoCierreDialog({ turno, onClose }: { turno: Turno | null; onClose: () => void }) {
  return (
    <Dialog open={!!turno} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        {turno && (
          <>
            <DialogHeader><DialogTitle>Turno cerrado</DialogTitle><DialogDescription>{turno.etiqueta} · arqueo guardado en el historial.</DialogDescription></DialogHeader>
            <ArqueoResumen t={turno} />
            <DialogFooter><Button onClick={onClose}>Listo</Button></DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function CerrarTurnoDialog(props: { open: boolean; onClose: () => void; esperado: number; esOtro: boolean; onDone: (t: Turno) => void }) {
  return props.open ? <CerrarTurnoForm {...props} /> : null;
}

function CerrarTurnoForm({ onClose, esperado, esOtro, onDone }: { open: boolean; onClose: () => void; esperado: number; esOtro: boolean; onDone: (t: Turno) => void }) {
  const { cerrarTurno } = useStore();
  const run = useAction();
  const [declarado, setDeclarado] = React.useState("");
  const [obs, setObs] = React.useState("");
  const n = parseNum(declarado);
  const diff = n >= 0 ? n - esperado : null;

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        {(
          <>
            <DialogHeader>
              <DialogTitle>Cerrar turno · Arqueo de caja</DialogTitle>
              <DialogDescription>Contá el efectivo del cajón (incluido el cambio inicial) e ingresá el total.</DialogDescription>
            </DialogHeader>
            {esOtro && <p className="rounded-md bg-amber-100 p-2 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">Estás cerrando un turno abierto por otro usuario.</p>}
            <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); const t = run(() => cerrarTurno({ efectivo_declarado: n, observaciones: obs })); if (t) { onClose(); onDone(t); } }}>
              <Field label="Efectivo contado en el cajón"><Input autoFocus value={declarado} onChange={(e) => setDeclarado(e.target.value)} inputMode="decimal" className="tabular h-14 text-2xl font-bold" required /></Field>
              {diff !== null && Number.isFinite(diff) && declarado && (
                <div className="bg-muted grid grid-cols-2 gap-2 rounded-lg p-3 text-sm">
                  <span className="text-muted-foreground">Esperado</span><span className="tabular text-right font-semibold">{fmtMoney(esperado)}</span>
                  <span className="text-muted-foreground">Diferencia</span>
                  <span className={cn("tabular text-right font-bold", diff < 0 ? "text-destructive" : diff > 0 ? "text-amber-600" : "text-emerald-600")}>
                    {diff === 0 ? "Caja cuadrada" : `${diff > 0 ? "Sobrante" : "Faltante"} ${fmtMoney(Math.abs(diff))}`}
                  </span>
                </div>
              )}
              <Field label="Observaciones (opcional)"><Textarea value={obs} onChange={(e) => setObs(e.target.value)} placeholder="Ej: se entregó la recaudación a Julio" /></Field>
              <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancelar</Button><Button type="submit"><Lock /> Confirmar cierre</Button></DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ArqueoResumen({ t }: { t: Turno }) {
  const d = t.diferencia ?? 0;
  return (
    <div className="grid grid-cols-2 gap-2 rounded-lg border p-3 text-sm">
      <span className="text-muted-foreground">Efectivo esperado</span><span className="tabular text-right">{fmtMoney(t.efectivo_esperado ?? 0)}</span>
      <span className="text-muted-foreground">Efectivo declarado</span><span className="tabular text-right">{fmtMoney(t.efectivo_declarado ?? 0)}</span>
      <span className="font-semibold">Resultado</span>
      <span className={cn("tabular text-right font-bold", d < 0 ? "text-destructive" : d > 0 ? "text-amber-600" : "text-emerald-600")}>{d === 0 ? "Cuadrada" : `${d > 0 ? "Sobrante" : "Faltante"} ${fmtMoney(Math.abs(d))}`}</span>
    </div>
  );
}

function Historial() {
  const { db, isAdmin, user } = useStore();
  const [desde, setDesde] = React.useState("");
  const [hasta, setHasta] = React.useState("");
  const [cajero, setCajero] = React.useState("");
  const [detalle, setDetalle] = React.useState<Turno | null>(null);
  const turnos = db.turnos
    .filter((t) => t.estado === "CERRADO")
    .filter((t) => isAdmin || t.usuario_id === user?.id)
    .filter((t) => !cajero || t.usuario_id === cajero)
    .filter((t) => !desde || dayKey(t.apertura) >= desde)
    .filter((t) => !hasta || dayKey(t.apertura) <= hasta)
    .sort((a, b) => b.apertura.localeCompare(a.apertura));
  const totalDif = turnos.reduce((s, t) => s + (t.diferencia ?? 0), 0);
  const r = detalle ? resumenTurno(db, detalle.id) : null;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Desde"><Input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} /></Field>
          <Field label="Hasta"><Input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} /></Field>
          {isAdmin && (
            <Field label="Cajero" className="min-w-40">
              <NativeSelect value={cajero} onChange={(e) => setCajero(e.target.value)}>
                <option value="">Todos</option>
                {db.usuarios.map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
              </NativeSelect>
            </Field>
          )}
          <div className="ml-auto text-right text-sm">
            <p className="text-muted-foreground">Diferencia acumulada</p>
            <p className={cn("tabular text-lg font-bold", totalDif < 0 ? "text-destructive" : totalDif > 0 ? "text-amber-600" : "text-emerald-600")}>{fmtMoney(totalDif)}</p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="px-2">
        {turnos.length === 0 ? <EmptyState>No hay turnos cerrados con esos filtros.</EmptyState> : (
          <Table>
            <TableHeader><TableRow>
              <TableHead>Apertura</TableHead><TableHead>Cierre</TableHead><TableHead>Turno</TableHead><TableHead>Cajero</TableHead>
              <TableHead className="text-right">Ventas</TableHead><TableHead className="text-right">Esperado</TableHead><TableHead className="text-right">Declarado</TableHead><TableHead className="text-right">Diferencia</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {turnos.map((t) => {
                const tot = resumenTurno(db, t.id).totalVentas;
                const d = t.diferencia ?? 0;
                return (
                  <TableRow key={t.id} className="cursor-pointer" onClick={() => setDetalle(t)}>
                    <TableCell>{fmtDateTime(t.apertura)}</TableCell>
                    <TableCell>{t.cierre ? fmtTime(t.cierre) : "-"}</TableCell>
                    <TableCell>{t.etiqueta}</TableCell>
                    <TableCell>{db.usuarios.find((u) => u.id === t.usuario_id)?.nombre}</TableCell>
                    <TableCell className="tabular text-right">{fmtMoney(tot)}</TableCell>
                    <TableCell className="tabular text-right">{fmtMoney(t.efectivo_esperado ?? 0)}</TableCell>
                    <TableCell className="tabular text-right">{fmtMoney(t.efectivo_declarado ?? 0)}</TableCell>
                    <TableCell className="text-right">
                      <Badge variant={d < 0 ? "destructive" : d > 0 ? "warning" : "success"}>{d === 0 ? "Cuadrada" : `${d > 0 ? "+" : "−"}${fmtMoney(Math.abs(d))}`}</Badge>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
      <Dialog open={!!detalle} onOpenChange={(o) => !o && setDetalle(null)}>
        <DialogContent className="sm:max-w-lg">
          {detalle && r && (
            <>
              <DialogHeader>
                <DialogTitle>{detalle.etiqueta} · {fmtDateTime(detalle.apertura)}</DialogTitle>
                <DialogDescription>Cajero/a {db.usuarios.find((u) => u.id === detalle.usuario_id)?.nombre} · {r.cantidad} ventas · cierre {detalle.cierre ? fmtDateTime(detalle.cierre) : ""}</DialogDescription>
              </DialogHeader>
              <div className="grid grid-cols-2 gap-2 text-sm">
                {(Object.keys(r.porMedio) as (keyof typeof r.porMedio)[]).map((k) => (
                  <div key={k} className="bg-muted flex justify-between rounded-md px-3 py-2"><span className="text-muted-foreground">{MEDIO_LABEL[k]}</span><span className="tabular font-semibold">{fmtMoney(r.porMedio[k])}</span></div>
                ))}
                <div className="bg-muted flex justify-between rounded-md px-3 py-2"><span className="text-muted-foreground">Ingresos</span><span className="tabular font-semibold">{fmtMoney(r.ingresos)}</span></div>
                <div className="bg-muted flex justify-between rounded-md px-3 py-2"><span className="text-muted-foreground">Egresos</span><span className="tabular font-semibold">{fmtMoney(r.egresos)}</span></div>
              </div>
              <ArqueoResumen t={detalle} />
              {detalle.observaciones && <p className="text-muted-foreground text-sm">Obs.: {detalle.observaciones}</p>}
            </>
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
