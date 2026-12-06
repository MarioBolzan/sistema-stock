"use client";
import * as React from "react";
import { Search } from "lucide-react";
import { useStore } from "@/lib/store";
import { buscarProductos } from "@/lib/search";
import type { Producto } from "@/lib/types";
import { cn, fmtQty } from "@/lib/utils";
import { Input } from "@/components/ui/input";

/** Buscador de productos con lista desplegable (Enter = primer resultado / código exacto) */
export function ProductPicker({ onPick, placeholder = "Buscar producto o escanear código…", filter }: { onPick: (p: Producto) => void; placeholder?: string; filter?: (p: Producto) => boolean }) {
  const { db } = useStore();
  const [q, setQ] = React.useState("");
  const [hl, setHl] = React.useState(0);
  const res = buscarProductos(filter ? db.productos.filter(filter) : db.productos, q, 8);
  const pick = (p: Producto) => { onPick(p); setQ(""); setHl(0); };
  return (
    <div className="relative">
      <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
      <Input
        value={q}
        onChange={(e) => { setQ(e.target.value); setHl(0); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setHl((h) => Math.min(h + 1, res.length - 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setHl((h) => Math.max(h - 1, 0)); }
          if (e.key === "Enter") { e.preventDefault(); const ex = db.productos.find((p) => p.activo && p.codigo === q.trim()); const p = ex ?? res[hl]; if (p) pick(p); }
          if (e.key === "Escape") setQ("");
        }}
        placeholder={placeholder}
        className="h-10 pl-9"
      />
      {q && (
        <div className="bg-popover absolute z-20 mt-1 w-full overflow-hidden rounded-md border shadow-lg">
          {res.length === 0 && <p className="text-muted-foreground p-3 text-sm">Sin resultados</p>}
          {res.map((p, i) => (
            <button key={p.id} type="button" onMouseEnter={() => setHl(i)} onClick={() => pick(p)}
              className={cn("flex w-full cursor-pointer justify-between gap-2 px-3 py-2 text-left text-sm", i === hl ? "bg-accent" : "")}>
              <span className="truncate">{p.nombre} <span className="text-muted-foreground text-xs">{p.codigo}</span></span>
              <span className="text-muted-foreground tabular shrink-0 text-xs">{fmtQty(p.stock_actual, p.tipo_venta)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
