"use client";
import * as React from "react";
import Link from "next/link";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from "recharts";
import { DollarSign, TrendingUp, Receipt, AlertTriangle, Wallet, CalendarClock, ShoppingCart } from "lucide-react";
import { useStore } from "@/lib/store";
import { kpis, saldoCliente, stockBajo, turnoAbierto, vencimientoProximo, ventasDelDia, ventasDelMes, ventasValidas } from "@/lib/calc";
import type { MedioPago } from "@/lib/types";
import { MEDIO_LABEL } from "@/lib/types";
import { dayKey, diasHasta, fmtDate, fmtMoney, fmtNum, fmtQty } from "@/lib/utils";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader, StatCard } from "@/components/common";

const COLORS: Record<MedioPago, string> = { EFECTIVO: "var(--chart-1)", TRANSFERENCIA: "var(--chart-2)", TARJETA: "var(--chart-3)", FIADO: "var(--chart-4)" };

export default function DashboardPage() {
  const { db } = useStore();
  const [now] = React.useState(() => Date.now());
  const hoy = kpis(ventasDelDia(db));
  const mes = kpis(ventasDelMes(db));
  const activos = db.productos.filter((p) => p.activo);
  const criticos = activos.filter(stockBajo);
  const porVencer = activos.filter((p) => vencimientoProximo(p)).sort((a, b) => (a.fecha_vencimiento ?? "").localeCompare(b.fecha_vencimiento ?? ""));
  const deuda = db.clientes.filter((c) => c.activo).reduce((s, c) => s + Math.max(0, saldoCliente(db, c.id)), 0);
  const turno = turnoAbierto(db);

  const validas = ventasValidas(db);
  const dias = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - (6 - i));
    const k = dayKey(d);
    const vs = validas.filter((v) => dayKey(v.fecha) === k);
    const r = kpis(vs);
    return { dia: d.toLocaleDateString("es-AR", { weekday: "short", day: "2-digit" }), ventas: r.total, ganancia: r.ganancia };
  });
  const semana = validas.filter((v) => now - new Date(v.fecha).getTime() < 7 * 86400000);
  const medios = (Object.keys(MEDIO_LABEL) as MedioPago[]).map((m) => ({ medio: m, name: MEDIO_LABEL[m], value: semana.filter((v) => v.medio_pago === m).reduce((s, v) => s + v.total, 0) })).filter((x) => x.value > 0);
  const top = (() => {
    const m = new Map<string, { nombre: string; tipo: "UNIDAD" | "PESO"; cant: number; total: number }>();
    for (const v of ventasDelMes(db)) for (const it of v.items) {
      const x = m.get(it.producto_id) ?? { nombre: it.nombre, tipo: it.tipo_venta, cant: 0, total: 0 };
      x.cant += it.cantidad; x.total += it.subtotal; m.set(it.producto_id, x);
    }
    return [...m.values()].sort((a, b) => b.total - a.total).slice(0, 5);
  })();

  return (
    <div>
      <PageHeader title="Dashboard" description={`${db.comercio.nombre} · ${new Date().toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" })}`}>
        <Button asChild><Link href="/pos"><ShoppingCart /> Ir al POS</Link></Button>
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatCard label="Ventas de hoy" value={fmtMoney(hoy.total)} hint={`${hoy.cantidad} tickets`} icon={DollarSign} />
        <StatCard label="Ganancia neta hoy" value={fmtMoney(hoy.ganancia)} hint={hoy.total ? `Margen ${fmtNum((hoy.ganancia / hoy.total) * 100, 1)}%` : "—"} icon={TrendingUp} tone="success" />
        <StatCard label="Ticket promedio hoy" value={fmtMoney(hoy.ticket)} icon={Receipt} />
        <StatCard label="Stock crítico" value={criticos.length} hint="productos ≤ mínimo" icon={AlertTriangle} tone="danger" />
        <StatCard label="Deuda cuenta corriente" value={fmtMoney(deuda)} icon={Wallet} tone="warning" className="col-span-2 lg:col-span-1" />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Ventas del mes" value={fmtMoney(mes.total)} hint={`${mes.cantidad} tickets`} />
        <StatCard label="Costo de mercadería vendida (mes)" value={fmtMoney(mes.costo)} />
        <StatCard label="Ganancia neta estimada (mes)" value={fmtMoney(mes.ganancia)} hint={mes.total ? `Margen ${fmtNum((mes.ganancia / mes.total) * 100, 1)}%` : ""} tone="success" />
        <StatCard label="Ticket promedio (mes)" value={fmtMoney(mes.ticket)} hint={turno ? `Caja abierta: ${turno.etiqueta}` : "Caja cerrada"} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader><CardTitle>Ventas de los últimos 7 días</CardTitle><CardDescription>Venta total y ganancia neta estimada (venta − costo)</CardDescription></CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dias} margin={{ left: 8, right: 8 }}>
                <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="dia" tickLine={false} axisLine={false} fontSize={12} stroke="var(--muted-foreground)" />
                <YAxis tickLine={false} axisLine={false} fontSize={12} stroke="var(--muted-foreground)" tickFormatter={(v: number) => `$${Math.round(v / 1000)}k`} width={48} />
                <Tooltip formatter={(v) => fmtMoney(Number(v))} contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--popover-foreground)" }} cursor={{ fill: "var(--muted)" }} />
                <Legend />
                <Bar dataKey="ventas" name="Ventas" fill="var(--chart-1)" radius={[4, 4, 0, 0]} />
                <Bar dataKey="ganancia" name="Ganancia" fill="var(--chart-2)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Medios de pago</CardTitle><CardDescription>Últimos 7 días</CardDescription></CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={medios} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={2} isAnimationActive={false}>
                  {medios.map((m) => <Cell key={m.medio} fill={COLORS[m.medio]} />)}
                </Pie>
                <Tooltip formatter={(v) => fmtMoney(Number(v))} contentStyle={{ background: "var(--popover)", border: "1px solid var(--border)", borderRadius: 8, color: "var(--popover-foreground)" }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle>Top 5 productos del mes</CardTitle></CardHeader>
          <CardContent className="px-2">
            <Table>
              <TableHeader><TableRow><TableHead>Producto</TableHead><TableHead className="text-right">Cant.</TableHead><TableHead className="text-right">Facturado</TableHead></TableRow></TableHeader>
              <TableBody>
                {top.map((t, i) => (
                  <TableRow key={t.nombre}>
                    <TableCell className="font-medium"><span className="text-muted-foreground mr-2">{i + 1}.</span>{t.nombre}</TableCell>
                    <TableCell className="tabular text-right">{fmtQty(t.cant, t.tipo)}</TableCell>
                    <TableCell className="tabular text-right font-semibold">{fmtMoney(t.total)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-center justify-between"><CardTitle className="flex items-center gap-2"><AlertTriangle className="text-destructive size-4" /> Stock crítico</CardTitle><Button asChild variant="link" size="sm"><Link href="/inventario">Cargar compra</Link></Button></CardHeader>
          <CardContent className="px-2">
            <Table>
              <TableBody>
                {criticos.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">{p.nombre}</TableCell>
                    <TableCell className="tabular text-destructive text-right font-semibold">{fmtQty(p.stock_actual, p.tipo_venta)}</TableCell>
                    <TableCell className="tabular text-muted-foreground text-right text-xs">mín. {fmtQty(p.stock_minimo, p.tipo_venta)}</TableCell>
                  </TableRow>
                ))}
                {criticos.length === 0 && <TableRow><TableCell className="text-muted-foreground">Todo en orden 👌</TableCell></TableRow>}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><CalendarClock className="size-4 text-amber-600" /> Vencimientos próximos (7 días)</CardTitle></CardHeader>
          <CardContent className="px-2">
            <Table>
              <TableBody>
                {porVencer.map((p) => {
                  const d = diasHasta(p.fecha_vencimiento)!;
                  return (
                    <TableRow key={p.id}>
                      <TableCell className="font-medium">{p.nombre}</TableCell>
                      <TableCell className="text-right">{fmtDate(p.fecha_vencimiento!)}</TableCell>
                      <TableCell className="text-right"><Badge variant={d <= 1 ? "destructive" : "warning"}>{d < 0 ? "Vencido" : d === 0 ? "Hoy" : `${d} ${d === 1 ? "día" : "días"}`}</Badge></TableCell>
                    </TableRow>
                  );
                })}
                {porVencer.length === 0 && <TableRow><TableCell className="text-muted-foreground">Sin vencimientos próximos</TableCell></TableRow>}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
