"use client";
import * as React from "react";
import { Plus, Pencil, Trash2, Truck, Tags, Phone, Mail } from "lucide-react";
import { useStore } from "@/lib/store";
import type { Categoria, Proveedor } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ConfirmDialog, Field, PageHeader, useAction } from "@/components/common";

export default function ProveedoresPage() {
  const { db, eliminarProveedor, eliminarCategoria, guardarCategoria } = useStore();
  const run = useAction();
  const [edit, setEdit] = React.useState<Proveedor | "new" | null>(null);
  const [borrar, setBorrar] = React.useState<Proveedor | null>(null);
  const [cat, setCat] = React.useState("");
  const [editCat, setEditCat] = React.useState<Categoria | null>(null);
  const count = (k: "proveedor_id" | "categoria_id", id: string) => db.productos.filter((p) => p.activo && p[k] === id).length;

  return (
    <div>
      <PageHeader title="Proveedores y categorías" description="Datos de contacto de proveedores y organización del catálogo.">
        <Button onClick={() => setEdit("new")}><Plus /> Nuevo proveedor</Button>
      </PageHeader>
      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Truck className="size-5" /> Proveedores</CardTitle></CardHeader>
          <CardContent className="px-2">
            <Table>
              <TableHeader><TableRow><TableHead>Proveedor</TableHead><TableHead>Contacto</TableHead><TableHead>Teléfono</TableHead><TableHead>Email</TableHead><TableHead className="text-right">Productos</TableHead><TableHead /></TableRow></TableHeader>
              <TableBody>
                {db.proveedores.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">{p.nombre}</TableCell>
                    <TableCell>{p.contacto}</TableCell>
                    <TableCell><a className="hover:underline inline-flex items-center gap-1" href={`tel:${p.telefono}`}><Phone className="size-3" />{p.telefono}</a></TableCell>
                    <TableCell><a className="hover:underline inline-flex items-center gap-1" href={`mailto:${p.email}`}><Mail className="size-3" />{p.email}</a></TableCell>
                    <TableCell className="text-right"><Badge variant="secondary">{count("proveedor_id", p.id)}</Badge></TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon-sm" onClick={() => setEdit(p)}><Pencil /></Button>
                      <Button variant="ghost" size="icon-sm" onClick={() => setBorrar(p)}><Trash2 className="text-destructive" /></Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><Tags className="size-5" /> Categorías</CardTitle><CardDescription>Usadas para filtrar y para aumentos masivos.</CardDescription></CardHeader>
          <CardContent className="grid gap-3">
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (run(() => guardarCategoria({ id: editCat?.id, nombre: cat }), editCat ? "Categoría actualizada" : "Categoría creada")) { setCat(""); setEditCat(null); } }}>
              <Input value={cat} onChange={(e) => setCat(e.target.value)} placeholder={editCat ? `Renombrar ${editCat.nombre}` : "Nueva categoría"} />
              <Button type="submit">{editCat ? "Guardar" : <Plus />}</Button>
            </form>
            <ul className="divide-y rounded-md border">
              {db.categorias.map((c) => (
                <li key={c.id} className="flex items-center gap-2 px-3 py-2 text-sm">
                  <span className="flex-1 font-medium">{c.nombre}</span>
                  <Badge variant="secondary">{count("categoria_id", c.id)}</Badge>
                  <Button variant="ghost" size="icon-sm" onClick={() => { setEditCat(c); setCat(c.nombre); }}><Pencil /></Button>
                  <Button variant="ghost" size="icon-sm" onClick={() => run(() => eliminarCategoria(c.id), "Categoría eliminada")}><Trash2 className="text-destructive" /></Button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
      <ProveedorDialog value={edit} onClose={() => setEdit(null)} />
      <ConfirmDialog open={!!borrar} onOpenChange={(o) => !o && setBorrar(null)} destructive confirmLabel="Eliminar" title={`¿Eliminar ${borrar?.nombre}?`}
        description="Solo se puede eliminar si no tiene productos asociados." onConfirm={() => borrar && run(() => eliminarProveedor(borrar.id), "Proveedor eliminado")} />
    </div>
  );
}

function ProveedorDialog({ value, onClose }: { value: Proveedor | "new" | null; onClose: () => void }) {
  return value ? <ProveedorForm key={value === "new" ? "new" : value.id} value={value} onClose={onClose} /> : null;
}

function ProveedorForm({ value, onClose }: { value: Proveedor | "new"; onClose: () => void }) {
  const { guardarProveedor } = useStore();
  const run = useAction();
  const [f, setF] = React.useState(() => {
    const p = value === "new" ? null : value;
    return { nombre: p?.nombre ?? "", contacto: p?.contacto ?? "", telefono: p?.telefono ?? "", email: p?.email ?? "" };
  });
  return (
    <Dialog open={!!value} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader><DialogTitle>{value === "new" ? "Nuevo proveedor" : "Editar proveedor"}</DialogTitle></DialogHeader>
        <form className="grid gap-3" onSubmit={(e) => { e.preventDefault(); if (run(() => guardarProveedor({ id: value === "new" ? undefined : value.id, ...f }), "Proveedor guardado")) onClose(); }}>
          <Field label="Razón social / nombre"><Input value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} required autoFocus /></Field>
          <Field label="Contacto"><Input value={f.contacto} onChange={(e) => setF({ ...f, contacto: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Teléfono"><Input value={f.telefono} onChange={(e) => setF({ ...f, telefono: e.target.value })} /></Field>
            <Field label="Email"><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
          </div>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancelar</Button><Button type="submit">Guardar</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
