"use client";
import { Printer } from "lucide-react";
import { useStore } from "@/lib/store";
import type { Venta } from "@/lib/types";
import { MEDIO_LABEL } from "@/lib/types";
import { fmtMoney, fmtNum } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

export function TicketDialog({ venta: v0, onClose }: { venta: Venta | null; onClose: () => void }) {
  const { db } = useStore();
  if (!v0) return null;
  // en modo Supabase el número definitivo lo asigna la base: se toma la versión actualizada si ya llegó
  const venta = db.ventas.find((v) => v.id === v0.id) ?? v0;
  const cajero = db.usuarios.find((u) => u.id === venta.usuario_id);
  const cliente = venta.cliente_id ? db.clientes.find((c) => c.id === venta.cliente_id) : null;
  return (
    <Dialog open={!!venta} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onClose(); } }}>
        <DialogHeader>
          <DialogTitle>Venta #{venta.numero} registrada</DialogTitle>
          <DialogDescription>Comprobante no fiscal. Enter para continuar.</DialogDescription>
        </DialogHeader>
        <div id="ticket-print" className="rounded-md border bg-white p-4 font-mono text-[12px] leading-snug text-black shadow-inner">
          <div className="text-center">
            <p className="text-sm font-bold">{db.comercio.nombre}</p>
            <p>{db.comercio.direccion}</p>
            <p>CUIT {db.comercio.cuit} · Tel {db.comercio.telefono}</p>
            <p className="mt-1">TICKET NO FISCAL N° {String(venta.numero).padStart(6, "0")}</p>
            <p>{new Date(venta.fecha).toLocaleString("es-AR")}</p>
            <p>Atendió: {cajero?.nombre}</p>
          </div>
          <div className="my-2 border-t border-dashed border-black" />
          {venta.items.map((it, i) => (
            <div key={i} className="mb-1">
              <p className="truncate">{it.nombre}</p>
              <div className="flex justify-between">
                <span>{it.tipo_venta === "PESO" ? `${fmtNum(it.cantidad, 3)} kg` : `${it.cantidad} u.`} x {fmtMoney(it.precio_unitario)}</span>
                <span>{fmtMoney(it.subtotal)}</span>
              </div>
            </div>
          ))}
          <div className="my-2 border-t border-dashed border-black" />
          <div className="flex justify-between"><span>Subtotal</span><span>{fmtMoney(venta.subtotal)}</span></div>
          {venta.descuento > 0 && <div className="flex justify-between"><span>Descuento</span><span>-{fmtMoney(venta.descuento)}</span></div>}
          <div className="flex justify-between text-sm font-bold"><span>TOTAL</span><span>{fmtMoney(venta.total)}</span></div>
          <div className="mt-1 flex justify-between"><span>Pago</span><span>{MEDIO_LABEL[venta.medio_pago]}</span></div>
          {venta.pago_con != null && <div className="flex justify-between"><span>Recibido</span><span>{fmtMoney(venta.pago_con)}</span></div>}
          {venta.vuelto != null && <div className="flex justify-between font-bold"><span>Vuelto</span><span>{fmtMoney(venta.vuelto)}</span></div>}
          {cliente && <p className="mt-1">Cta. Cte.: {cliente.nombre} {cliente.apellido}</p>}
          {venta.anulada && <p className="mt-2 text-center font-bold">*** ANULADA ***</p>}
          <p className="mt-3 text-center">¡Gracias por su compra!</p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => window.print()}><Printer /> Imprimir</Button>
          <Button onClick={onClose} data-autofocus>Nueva venta (Enter)</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
