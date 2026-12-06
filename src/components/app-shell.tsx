"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard, ShoppingCart, Wallet, Package, Boxes, Users, Truck, LogOut, Store, Menu, X, RotateCcw, Circle,
} from "lucide-react";
import { useStore } from "@/lib/store";
import { turnoAbierto } from "@/lib/calc";
import type { Rol } from "@/lib/types";
import { cn, fmtTime } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { ConfirmDialog } from "@/components/common";
import { toast } from "sonner";

export const NAV: { href: string; label: string; icon: typeof Store; roles: Rol[]; key?: string }[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, roles: ["admin"] },
  { href: "/pos", label: "Punto de Venta", icon: ShoppingCart, roles: ["admin", "cajero"], key: "F10" },
  { href: "/caja", label: "Caja / Turnos", icon: Wallet, roles: ["admin", "cajero"] },
  { href: "/productos", label: "Productos", icon: Package, roles: ["admin", "cajero"] },
  { href: "/inventario", label: "Compras y Stock", icon: Boxes, roles: ["admin"] },
  { href: "/clientes", label: "Clientes / Fiado", icon: Users, roles: ["admin", "cajero"] },
  { href: "/proveedores", label: "Proveedores", icon: Truck, roles: ["admin"] },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, db, logout, resetDemo, modo, syncing } = useStore();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [confirmReset, setConfirmReset] = React.useState(false);

  const item = NAV.find((n) => pathname.startsWith(n.href));
  const allowed = !!user && (!item || item.roles.includes(user.rol));

  React.useEffect(() => {
    if (!user) router.replace("/login");
    else if (!allowed) router.replace("/pos");
  }, [user, allowed, router]);

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F10") { e.preventDefault(); router.push("/pos"); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  React.useEffect(() => { setOpen(false); }, [pathname]);

  if (!user || !allowed) {
    return <div className="text-muted-foreground flex min-h-screen items-center justify-center">Verificando acceso…</div>;
  }

  const turno = turnoAbierto(db);
  const cajeroTurno = turno ? db.usuarios.find((u) => u.id === turno.usuario_id) : null;
  const links = NAV.filter((n) => n.roles.includes(user.rol));

  const sidebar = (
    <nav className="flex h-full flex-col gap-1 p-3">
      <div className="mb-4 flex items-center gap-2 px-2 pt-1">
        <div className="bg-primary text-primary-foreground rounded-lg p-1.5"><Store className="size-5" /></div>
        <div className="leading-tight">
          <p className="text-sm font-bold">Don Julio</p>
          <p className="text-sidebar-foreground/60 text-[11px]">Almacén & Despensa</p>
        </div>
      </div>
      {links.map((n) => {
        const active = pathname.startsWith(n.href);
        return (
          <Link
            key={n.href}
            href={n.href}
            className={cn(
              "flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors",
              active ? "bg-primary text-primary-foreground" : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-foreground"
            )}
          >
            <n.icon className="size-4.5" />
            <span className="flex-1">{n.label}</span>
            {n.key && <kbd className="rounded bg-black/20 px-1.5 text-[10px]">{n.key}</kbd>}
          </Link>
        );
      })}
      <div className="mt-auto grid gap-2 pt-4">
        <div className="bg-sidebar-accent/60 rounded-md p-3 text-xs">
          <div className="flex items-center gap-1.5 font-semibold">
            <Circle className={cn("size-2.5 fill-current", turno ? "text-emerald-400" : "text-red-400")} />
            {turno ? "Caja abierta" : "Caja cerrada"}
          </div>
          {turno && <p className="text-sidebar-foreground/70 mt-1">{turno.etiqueta} · {cajeroTurno?.nombre} · desde {fmtTime(turno.apertura)}</p>}
        </div>
        {user.rol === "admin" && modo === "demo" && (
          <button onClick={() => setConfirmReset(true)} className="text-sidebar-foreground/60 hover:text-sidebar-foreground flex cursor-pointer items-center gap-2 px-3 py-1 text-xs">
            <RotateCcw className="size-3.5" /> Restaurar datos demo
          </button>
        )}
      </div>
    </nav>
  );

  return (
    <div className="flex min-h-screen">
      <aside className="bg-sidebar text-sidebar-foreground border-sidebar-border sticky top-0 hidden h-screen w-60 shrink-0 border-r lg:block print:hidden">{sidebar}</aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden print:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} />
          <aside className="bg-sidebar text-sidebar-foreground absolute inset-y-0 left-0 w-64">{sidebar}</aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="bg-background/90 sticky top-0 z-30 flex h-14 items-center gap-2 border-b px-3 backdrop-blur sm:px-5 print:hidden">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setOpen((o) => !o)}>
            {open ? <X /> : <Menu />}
          </Button>
          <p className="truncate text-sm font-semibold">{item?.label ?? ""}</p>
          <div className="ml-auto flex items-center gap-2">
            <span className="text-muted-foreground hidden items-center gap-1.5 text-xs md:flex" title={modo === "supabase" ? "Datos en Supabase" : "Datos guardados en este navegador"}>
              <Circle className={cn("size-2 fill-current", modo === "demo" ? "text-amber-500" : syncing ? "animate-pulse text-sky-500" : "text-emerald-500")} />
              {modo === "demo" ? "Modo demo" : syncing ? "Guardando…" : "Supabase"}
            </span>
            <div className="hidden text-right leading-tight sm:block">
              <p className="text-sm font-semibold">{user.nombre}</p>
              <p className="text-muted-foreground text-xs">{user.rol === "admin" ? "Dueño / Admin" : "Cajera/o"}</p>
            </div>
            <ThemeToggle />
            <Button variant="outline" size="sm" onClick={async () => { await logout(); router.replace("/login"); }}>
              <LogOut /> <span className="hidden sm:inline">Salir</span>
            </Button>
          </div>
        </header>
        <main className="flex-1 p-3 sm:p-5">{children}</main>
      </div>
      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title="¿Restaurar datos demo?"
        description="Se borran todas las ventas, turnos y cambios hechos en este navegador y se vuelve a cargar el seed inicial."
        confirmLabel="Restaurar"
        destructive
        onConfirm={() => { resetDemo(); toast.success("Datos demo restaurados"); }}
      />
    </div>
  );
}
