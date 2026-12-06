"use client";
import * as React from "react";
import Link from "next/link";
import {
  Barcode, Minus, Plus, Trash2, Scale, Banknote, ArrowRightLeft, CreditCard, BookUser, ShoppingCart, AlertTriangle, Keyboard, Search,
} from "lucide-react";
import { toast } from "sonner";
import { useStore } from "@/lib/store";
import { saldoCliente, stockBajo, turnoAbierto } from "@/lib/calc";
import { buscarProductos } from "@/lib/search";
import type { MedioPago, Producto, Venta } from "@/lib/types";
import { MEDIO_LABEL } from "@/lib/types";
import { cn, fmtMoney, fmtNum, fmtQty, parseNum, round3 } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/native-select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TicketDialog } from "@/components/ticket";
import { AbrirTurnoCard } from "@/components/abrir-turno";
import { useAction } from "@/components/common";

interface Linea { key: string; producto_id: string; cantidad: number }

const MEDIOS: { id: MedioPago; label: string; icon: typeof Banknote; key: string }[] = [
  { id: "EFECTIVO", label: "Efectivo", icon: Banknote, key: "F3" },
  { id: "TRANSFERENCIA", label: "Transferencia", icon: ArrowRightLeft, key: "F4" },
  { id: "TARJETA", label: "Débito/Créd./QR", icon: CreditCard, key: "F6" },
  { id: "FIADO", label: "Fiado", icon: BookUser, key: "F7" },
];

export default function PosPage() {
  const { db, registrarVenta } = useStore();
  const run = useAction();
  const turno = turnoAbierto(db);
  const searchRef = React.useRef<HTMLInputElement>(null);
  const descRef = React.useRef<HTMLInputElement>(null);
  const pagoRef = React.useRef<HTMLInputElement>(null);

  const [query, setQuery] = React.useState("");
  const [hl, setHl] = React.useState(0);
  const [cart, setCart] = React.useState<Linea[]>([]);
  const [descuento, setDescuento] = React.useState("");
  const [descTipo, setDescTipo] = React.useState<"%" | "$">("%");
  const [medio, setMedio] = React.useState<MedioPago>("EFECTIVO");
  const [clienteId, setClienteId] = React.useState("");
  const [pagoCon, setPagoCon] = React.useState("");
  const [pesoProd, setPesoProd] = React.useState<{ p: Producto; lineKey?: string } | null>(null);
  const [ticket, setTicket] = React.useState<Venta | null>(null);
  const [showKeys, setShowKeys] = React.useState(false);

  const prodMap = React.useMemo(() => new Map(db.productos.map((p) => [p.id, p])), [db.productos]);

  // multiplicador "3*" antes del código
  const mult = /^(\d+)\s*\*\s*(.*)$/.exec(query);
  const qty = mult ? Number(mult[1]) : 1;
  const term = mult ? mult[2] : query;
  const results = React.useMemo(() => buscarProductos(db.productos, term), [db.productos, term]);

  // no robar el foco si hay un modal abierto (ej: lector de código muy rápido seguido de un producto por peso)
  const focusSearch = React.useCallback(() => setTimeout(() => { if (!document.querySelector("[role=dialog]")) searchRef.current?.focus(); }, 30), []);

  const lineas = cart.map((l) => {
    const p = prodMap.get(l.producto_id)!;
    return { ...l, p, subtotal: Math.round(p.precio_venta * l.cantidad) };
  });
  const subtotal = lineas.reduce((s, l) => s + l.subtotal, 0);
  const dVal = parseNum(descuento) || 0;
  const descMonto = Math.min(subtotal, Math.max(0, Math.round(descTipo === "%" ? (subtotal * dVal) / 100 : dVal)));
  const total = subtotal - descMonto;
  const pagoNum = parseNum(pagoCon);
  const vuelto = medio === "EFECTIVO" && pagoNum > 0 ? pagoNum - total : null;
  const cliente = db.clientes.find((c) => c.id === clienteId);
  const saldo = cliente ? saldoCliente(db, cliente.id) : 0;
  const disponible = cliente ? cliente.limite_credito - saldo : 0;

  const enCarrito = (id: string, exceptKey?: string) => cart.filter((l) => l.producto_id === id && l.key !== exceptKey).reduce((s, l) => s + l.cantidad, 0);

  function agregar(p: Producto, cantidad = 1) {
    if (p.tipo_venta === "PESO") { setPesoProd({ p }); setQuery(""); return; }
    const total = enCarrito(p.id) + cantidad;
    if (total > p.stock_actual) { toast.error(`Stock insuficiente de ${p.nombre}: quedan ${fmtQty(p.stock_actual, p.tipo_venta)}`); return; }
    setCart((c) => {
      const ex = c.find((l) => l.producto_id === p.id);
      if (ex) return c.map((l) => (l === ex ? { ...l, cantidad: l.cantidad + cantidad } : l));
      return [...c, { key: crypto.randomUUID(), producto_id: p.id, cantidad }];
    });
    setQuery(""); setHl(0); focusSearch();
  }

  function confirmarPeso(kg: number) {
    if (!pesoProd) return;
    const { p, lineKey } = pesoProd;
    if (!(kg > 0)) { toast.error("Ingresá un peso válido"); return; }
    if (enCarrito(p.id, lineKey) + kg > p.stock_actual + 1e-9) { toast.error(`Stock insuficiente: quedan ${fmtQty(p.stock_actual, "PESO")}`); return; }
    setCart((c) => lineKey ? c.map((l) => (l.key === lineKey ? { ...l, cantidad: round3(kg) } : l)) : [...c, { key: crypto.randomUUID(), producto_id: p.id, cantidad: round3(kg) }]);
    setPesoProd(null); focusSearch();
  }

  function setCant(key: string, cantidad: number) {
    const l = cart.find((x) => x.key === key);
    if (!l) return;
    const p = prodMap.get(l.producto_id)!;
    if (cantidad <= 0) { setCart((c) => c.filter((x) => x.key !== key)); return; }
    if (enCarrito(p.id, key) + cantidad > p.stock_actual) { toast.error(`Stock insuficiente: quedan ${fmtQty(p.stock_actual, p.tipo_venta)}`); return; }
    setCart((c) => c.map((x) => (x.key === key ? { ...x, cantidad } : x)));
  }

  function vaciar() {
    setCart([]); setDescuento(""); setPagoCon(""); setMedio("EFECTIVO"); setClienteId(""); focusSearch();
  }

  function cobrar() {
    if (!cart.length) { toast.error("El carrito está vacío"); return; }
    if (medio === "FIADO" && !clienteId) { toast.error("Elegí el cliente para la cuenta corriente"); return; }
    const v = run(() => registrarVenta({
      items: cart.map((l) => ({ producto_id: l.producto_id, cantidad: l.cantidad })),
      descuento: descMonto, medio_pago: medio, cliente_id: medio === "FIADO" ? clienteId : null,
      pago_con: medio === "EFECTIVO" && pagoNum > 0 ? pagoNum : null,
    }));
    if (v) { setTicket(v); setCart([]); setDescuento(""); setPagoCon(""); setMedio("EFECTIVO"); setClienteId(""); }
  }

  function onSearchKey(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") { e.preventDefault(); setHl((h) => Math.min(h + 1, results.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setHl((h) => Math.max(h - 1, 0)); }
    else if (e.key === "Escape") { setQuery(""); }
    else if (e.key === "Enter") {
      e.preventDefault();
      const t = term.trim();
      if (!t) { if (cart.length) cobrar(); return; }
      const exact = db.productos.find((p) => p.activo && p.codigo === t);
      const p = exact ?? results[hl] ?? null;
      if (p) agregar(p, qty);
      else { toast.error(`Sin resultados para "${t}"`); setQuery(""); }
    }
  }

  // Atajos globales
  const cobrarRef = React.useRef(cobrar);
  React.useEffect(() => { cobrarRef.current = cobrar; });
  const modalOpen = !!pesoProd || !!ticket;
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (modalOpen) return;
      const map: Record<string, () => void> = {
        F2: () => searchRef.current?.focus(),
        F3: () => { setMedio("EFECTIVO"); setTimeout(() => pagoRef.current?.focus(), 30); },
        F4: () => setMedio("TRANSFERENCIA"),
        F6: () => setMedio("TARJETA"),
        F7: () => setMedio("FIADO"),
        F8: () => descRef.current?.focus(),
        F9: () => vaciar(),
        F12: () => cobrarRef.current(),
      };
      if (map[e.key]) { e.preventDefault(); map[e.key](); }
      else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); cobrarRef.current(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modalOpen]);

  React.useEffect(() => { searchRef.current?.focus(); }, [turno?.id]);

  if (!turno) {
    return (
      <div className="mx-auto grid max-w-3xl gap-4">
        <div className="flex items-center gap-3 rounded-lg border border-amber-400/50 bg-amber-50 p-4 text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
          <AlertTriangle className="size-5 shrink-0" />
          <p className="text-sm">No hay un turno de caja abierto. Abrí uno para empezar a vender.</p>
        </div>
        <AbrirTurnoCard />
      </div>
    );
  }

  const rapidos = db.productos.filter((p) => p.activo).slice(0, 15);

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_440px]">
      {/* Columna izquierda: búsqueda */}
      <div className="grid content-start gap-4">
        <Card className="py-4">
          <CardContent className="px-4">
            <div className="relative">
              <Barcode className="text-muted-foreground absolute top-1/2 left-4 size-6 -translate-y-1/2" />
              <Input
                ref={searchRef}
                autoFocus
                value={query}
                onChange={(e) => { setQuery(e.target.value); setHl(0); }}
                onKeyDown={onSearchKey}
                placeholder="Escaneá el código o escribí el nombre…"
                className="h-16 pr-14 pl-14 text-xl font-medium md:text-xl"
                aria-label="Buscar producto o escanear código"
              />
              <kbd className="text-muted-foreground absolute top-1/2 right-4 -translate-y-1/2 rounded border px-1.5 text-xs">F2</kbd>
            </div>
            {mult && <p className="text-muted-foreground mt-2 text-sm">Cantidad: <strong>{qty}</strong> unidades</p>}
            {query && (
              <div className="mt-3 overflow-hidden rounded-lg border">
                {results.length === 0 && <p className="text-muted-foreground p-4 text-sm">Sin resultados.</p>}
                {results.map((p, i) => (
                  <button
                    key={p.id}
                    onMouseEnter={() => setHl(i)}
                    onClick={() => agregar(p, qty)}
                    className={cn("flex w-full cursor-pointer items-center gap-3 border-b px-4 py-3 text-left last:border-0", i === hl ? "bg-accent" : "hover:bg-muted")}
                  >
                    {p.tipo_venta === "PESO" ? <Scale className="text-primary size-5 shrink-0" /> : <ShoppingCart className="text-muted-foreground size-5 shrink-0" />}
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{p.nombre}</p>
                      <p className="text-muted-foreground text-xs">{p.codigo} · {db.categorias.find((c) => c.id === p.categoria_id)?.nombre}</p>
                    </div>
                    <div className="text-right">
                      <p className="tabular text-lg font-bold">{fmtMoney(p.precio_venta)}{p.tipo_venta === "PESO" && <span className="text-muted-foreground text-xs font-normal"> /kg</span>}</p>
                      <p className={cn("tabular text-xs", stockBajo(p) ? "text-destructive font-semibold" : "text-muted-foreground")}>Stock: {fmtQty(p.stock_actual, p.tipo_venta)}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="py-4">
          <CardHeader className="flex-row items-center justify-between px-4">
            <CardTitle className="text-base">Accesos rápidos</CardTitle>
            <Button variant="ghost" size="sm" onClick={() => setShowKeys((s) => !s)}><Keyboard /> Atajos</Button>
          </CardHeader>
          <CardContent className="px-4">
            {showKeys && (
              <div className="bg-muted mb-3 grid grid-cols-2 gap-x-6 gap-y-1 rounded-md p-3 text-sm sm:grid-cols-3">
                {[["F2", "Buscar / escanear"], ["Enter", "Agregar / cobrar"], ["↑ ↓", "Elegir resultado"], ["3*cód.", "Multiplicar cantidad"], ["F3", "Efectivo + paga con"], ["F4", "Transferencia"], ["F6", "Débito/Créd./QR"], ["F7", "Fiado"], ["F8", "Descuento"], ["F9", "Vaciar carrito"], ["F12 / Ctrl+Enter", "Cobrar"], ["F10", "Ir al POS"]].map(([k, d]) => (
                  <p key={k}><kbd className="bg-background rounded border px-1.5 text-xs font-semibold">{k}</kbd> <span className="text-muted-foreground">{d}</span></p>
                ))}
              </div>
            )}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {rapidos.map((p) => (
                <button
                  key={p.id}
                  onClick={() => agregar(p)}
                  disabled={p.stock_actual <= 0}
                  className="hover:border-primary hover:bg-accent flex min-h-20 cursor-pointer flex-col justify-between rounded-lg border p-2.5 text-left transition disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <span className="line-clamp-2 text-sm leading-tight font-medium">{p.nombre}</span>
                  <span className="mt-1 flex items-center justify-between gap-1">
                    <span className="tabular text-sm font-bold">{fmtMoney(p.precio_venta)}</span>
                    {p.tipo_venta === "PESO" ? <Scale className="text-primary size-3.5" /> : stockBajo(p) ? <AlertTriangle className="text-destructive size-3.5" /> : null}
                  </span>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Columna derecha: carrito y cobro */}
      <div className="grid content-start gap-4 xl:sticky xl:top-[4.5rem]">
        <Card className="gap-2 py-4">
          <CardHeader className="flex-row items-center justify-between px-4">
            <CardTitle className="flex items-center gap-2 text-base"><ShoppingCart className="size-4" /> Carrito <Badge variant="secondary">{cart.length}</Badge></CardTitle>
            {cart.length > 0 && <Button variant="ghost" size="sm" onClick={vaciar} className="text-destructive"><Trash2 /> Vaciar <kbd className="text-[10px]">F9</kbd></Button>}
          </CardHeader>
          <CardContent className="max-h-[38vh] overflow-y-auto px-2">
            {lineas.length === 0 ? (
              <div className="text-muted-foreground flex flex-col items-center gap-2 py-10 text-sm">
                <Search className="size-8 opacity-40" />
                Escaneá o buscá un producto para empezar
              </div>
            ) : (
              <ul className="divide-y">
                {lineas.map((l) => (
                  <li key={l.key} className="flex items-center gap-2 px-2 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{l.p.nombre}</p>
                      <p className="text-muted-foreground tabular text-xs">{fmtMoney(l.p.precio_venta)}{l.p.tipo_venta === "PESO" ? " /kg" : " c/u"}</p>
                    </div>
                    {l.p.tipo_venta === "PESO" ? (
                      <Button variant="outline" size="sm" className="tabular" onClick={() => setPesoProd({ p: l.p, lineKey: l.key })}>
                        <Scale /> {fmtNum(l.cantidad, 3)} kg
                      </Button>
                    ) : (
                      <div className="flex items-center gap-1">
                        <Button variant="outline" size="icon-sm" onClick={() => setCant(l.key, l.cantidad - 1)} aria-label="Restar"><Minus /></Button>
                        <Input
                          value={l.cantidad}
                          onChange={(e) => { const n = parseInt(e.target.value || "0"); if (!Number.isNaN(n)) setCant(l.key, n); }}
                          className="tabular h-8 w-12 px-1 text-center"
                          inputMode="numeric"
                          aria-label="Cantidad"
                        />
                        <Button variant="outline" size="icon-sm" onClick={() => setCant(l.key, l.cantidad + 1)} aria-label="Sumar"><Plus /></Button>
                      </div>
                    )}
                    <p className="tabular w-20 text-right font-semibold">{fmtMoney(l.subtotal)}</p>
                    <Button variant="ghost" size="icon-sm" onClick={() => setCant(l.key, 0)} aria-label="Quitar"><Trash2 className="text-muted-foreground" /></Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="gap-3 py-4">
          <CardContent className="grid gap-3 px-4">
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground w-24 text-sm">Descuento <kbd className="text-[10px]">F8</kbd></span>
              <div className="flex rounded-md border">
                {(["%", "$"] as const).map((t) => (
                  <button key={t} onClick={() => setDescTipo(t)} className={cn("cursor-pointer px-2.5 text-sm", descTipo === t ? "bg-primary text-primary-foreground rounded-md" : "")}>{t}</button>
                ))}
              </div>
              <Input ref={descRef} value={descuento} onChange={(e) => setDescuento(e.target.value)} placeholder="0" inputMode="decimal" className="tabular h-8 flex-1"
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); focusSearch(); } }} />
            </div>
            <div className="grid gap-1 text-sm">
              <div className="flex justify-between"><span className="text-muted-foreground">Subtotal</span><span className="tabular">{fmtMoney(subtotal)}</span></div>
              {descMonto > 0 && <div className="flex justify-between text-emerald-600"><span>Descuento</span><span className="tabular">-{fmtMoney(descMonto)}</span></div>}
            </div>
            <div className="bg-primary/10 flex items-baseline justify-between rounded-lg px-4 py-3">
              <span className="text-lg font-semibold">TOTAL</span>
              <span className="tabular text-4xl font-extrabold tracking-tight">{fmtMoney(total)}</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {MEDIOS.map((m) => (
                <button
                  key={m.id}
                  onClick={() => setMedio(m.id)}
                  className={cn("flex cursor-pointer items-center gap-2 rounded-lg border-2 px-3 py-2.5 text-left text-sm font-semibold transition", medio === m.id ? "border-primary bg-primary/10" : "border-border hover:bg-muted")}
                >
                  <m.icon className="size-4" /> <span className="flex-1">{m.label}</span>
                  <kbd className="text-muted-foreground text-[10px]">{m.key}</kbd>
                </button>
              ))}
            </div>

            {medio === "EFECTIVO" && (
              <div className="grid grid-cols-2 items-end gap-3">
                <label className="grid gap-1 text-sm">
                  <span className="text-muted-foreground">Paga con</span>
                  <Input ref={pagoRef} value={pagoCon} onChange={(e) => setPagoCon(e.target.value)} placeholder={String(total)} inputMode="decimal" className="tabular h-11 text-lg"
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); cobrar(); } }} />
                </label>
                <div className={cn("rounded-lg p-2 text-right", vuelto !== null && vuelto < 0 ? "bg-destructive/10" : "bg-muted")}>
                  <p className="text-muted-foreground text-xs">{vuelto !== null && vuelto < 0 ? "Falta" : "Vuelto"}</p>
                  <p className={cn("tabular text-2xl font-bold", vuelto !== null && vuelto < 0 && "text-destructive")}>{fmtMoney(Math.abs(vuelto ?? 0))}</p>
                </div>
                <div className="col-span-2 flex flex-wrap gap-1.5">
                  {[1000, 2000, 5000, 10000, 20000].map((b) => (
                    <Button key={b} variant="outline" size="sm" onClick={() => setPagoCon(String(b))}>{fmtMoney(b)}</Button>
                  ))}
                  <Button variant="outline" size="sm" onClick={() => setPagoCon(String(total))}>Justo</Button>
                </div>
              </div>
            )}

            {medio === "FIADO" && (
              <div className="grid gap-2">
                <NativeSelect value={clienteId} onChange={(e) => setClienteId(e.target.value)} aria-label="Cliente">
                  <option value="">Seleccioná un cliente…</option>
                  {db.clientes.filter((c) => c.activo).map((c) => (
                    <option key={c.id} value={c.id}>{c.apellido}, {c.nombre} — debe {fmtMoney(saldoCliente(db, c.id))}</option>
                  ))}
                </NativeSelect>
                {cliente && (
                  <div className={cn("rounded-md p-2 text-sm", total > disponible ? "bg-destructive/10 text-destructive" : "bg-muted")}>
                    Saldo actual {fmtMoney(saldo)} · Límite {fmtMoney(cliente.limite_credito)} · Disponible <strong>{fmtMoney(Math.max(0, disponible))}</strong>
                    {total > disponible && <p className="font-semibold">⚠ Esta venta supera el límite de crédito</p>}
                  </div>
                )}
                <Link href="/clientes" className="text-primary text-xs hover:underline">Gestionar clientes</Link>
              </div>
            )}

            <Button size="xl" className="w-full" onClick={cobrar} disabled={!cart.length}>
              Cobrar {fmtMoney(total)} <kbd className="rounded bg-black/20 px-1.5 text-xs">F12</kbd>
            </Button>
            <p className="text-muted-foreground text-center text-xs">{turno.etiqueta} · {MEDIO_LABEL[medio]}</p>
          </CardContent>
        </Card>
      </div>

      <PesoDialog item={pesoProd} onClose={() => { setPesoProd(null); focusSearch(); }} onConfirm={confirmarPeso} />
      <TicketDialog venta={ticket} onClose={() => { setTicket(null); focusSearch(); }} />
    </div>
  );
}

function PesoDialog(props: { item: { p: Producto; lineKey?: string } | null; onClose: () => void; onConfirm: (kg: number) => void }) {
  return props.item ? <PesoForm key={props.item.p.id + (props.item.lineKey ?? "")} item={props.item} onClose={props.onClose} onConfirm={props.onConfirm} /> : null;
}

function PesoForm({ item, onClose, onConfirm }: { item: { p: Producto; lineKey?: string }; onClose: () => void; onConfirm: (kg: number) => void }) {
  const [modo, setModo] = React.useState<"g" | "kg" | "$">("g");
  const [valor, setValor] = React.useState("");
  const inputRef = React.useRef<HTMLInputElement>(null);
  const p = item.p;

  const n = parseNum(valor);
  const kg = !(n > 0) ? 0 : modo === "g" ? round3(n / 1000) : modo === "kg" ? round3(n) : round3(n / p.precio_venta);
  const importe = Math.round(kg * p.precio_venta);

  return (
    <Dialog open={!!item} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Scale className="text-primary size-5" /> {p.nombre}</DialogTitle>
          <DialogDescription>{fmtMoney(p.precio_venta)} por kg · Stock {fmtQty(p.stock_actual, "PESO")}</DialogDescription>
        </DialogHeader>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); onConfirm(kg); }}>
          <div className="grid grid-cols-3 gap-2">
            {([["g", "Gramos"], ["kg", "Kilos"], ["$", "Importe $"]] as const).map(([m, l]) => (
              <Button key={m} type="button" variant={modo === m ? "default" : "outline"} onClick={() => { setModo(m); inputRef.current?.focus(); }}>{l}</Button>
            ))}
          </div>
          <div className="relative">
            <Input ref={inputRef} autoFocus value={valor} onChange={(e) => setValor(e.target.value)} inputMode="decimal" className="tabular h-16 pr-16 text-3xl font-bold md:text-3xl"
              placeholder={modo === "g" ? "250" : modo === "kg" ? "0,250" : "3000"}
              onKeyDown={(e) => {
                if (e.key === "Tab") { e.preventDefault(); setModo((m) => (m === "g" ? "kg" : m === "kg" ? "$" : "g")); }
              }} />
            <span className="text-muted-foreground absolute top-1/2 right-4 -translate-y-1/2 text-xl font-semibold">{modo}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {[100, 250, 500, 1000].map((g) => (
              <Button key={g} type="button" variant="secondary" size="sm" onClick={() => onConfirm(g / 1000)}>{g >= 1000 ? "1 kg" : `${g} g`}</Button>
            ))}
          </div>
          <div className="bg-muted grid grid-cols-2 rounded-lg p-3">
            <div><p className="text-muted-foreground text-xs">Peso</p><p className="tabular text-xl font-bold">{fmtNum(kg, 3)} kg</p></div>
            <div className="text-right"><p className="text-muted-foreground text-xs">Importe</p><p className="tabular text-xl font-bold">{fmtMoney(importe)}</p></div>
          </div>
          <p className="text-muted-foreground text-xs">Tab cambia la unidad · Enter confirma · Esc cancela</p>
          <Button type="submit" size="lg" disabled={!(kg > 0)}>Agregar al carrito</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
