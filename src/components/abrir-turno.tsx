"use client";
import { useState } from "react";
import { DoorOpen } from "lucide-react";
import { useStore } from "@/lib/store";
import { parseNum } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, useAction } from "@/components/common";

const ETIQUETAS = ["Turno Mañana", "Turno Tarde", "Turno Noche"];

function sugerida() {
  const h = new Date().getHours();
  return h < 14 ? "Turno Mañana" : h < 20 ? "Turno Tarde" : "Turno Noche";
}

export function AbrirTurnoCard({ compact }: { compact?: boolean }) {
  const { user, abrirTurno } = useStore();
  const run = useAction();
  const [etiqueta, setEtiqueta] = useState(sugerida);
  const [monto, setMonto] = useState("20000");
  return (
    <Card className={compact ? "border-amber-400/60" : ""}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><DoorOpen className="size-5" /> Abrir turno de caja</CardTitle>
        <CardDescription>Para registrar ventas tiene que haber un turno abierto. Cajero: <strong>{user?.nombre}</strong></CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
          onSubmit={(e) => { e.preventDefault(); run(() => abrirTurno({ etiqueta, monto_inicial: parseNum(monto) }), "Turno abierto. ¡Buenas ventas!"); }}
        >
          <Field label="Etiqueta del turno">
            <Input list="etiquetas-turno" value={etiqueta} onChange={(e) => setEtiqueta(e.target.value)} required />
            <datalist id="etiquetas-turno">{ETIQUETAS.map((x) => <option key={x} value={x} />)}</datalist>
          </Field>
          <Field label="Monto inicial (cambio en caja)">
            <Input inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} required className="tabular text-lg" />
          </Field>
          <Button type="submit" size="lg"><DoorOpen /> Abrir turno</Button>
        </form>
      </CardContent>
    </Card>
  );
}
