import type { Producto } from "./types";

export function norm(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function buscarProductos(productos: Producto[], q: string, limit = 8) {
  const t = norm(q.trim());
  if (!t) return [];
  const words = t.split(/\s+/);
  return productos
    .filter((p) => p.activo && (p.codigo.startsWith(t) || words.every((w) => norm(p.nombre).includes(w))))
    .sort((a, b) => Number(b.codigo === t) - Number(a.codigo === t) || a.nombre.localeCompare(b.nombre))
    .slice(0, limit);
}
