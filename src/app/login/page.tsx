"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Store, ShieldCheck, ShoppingCart, LogIn, Database } from "lucide-react";
import { useStore } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { ThemeToggle } from "@/components/theme-toggle";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { toast } from "sonner";

export default function LoginPage() {
  const { db, user, login, loginAs } = useStore();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  useEffect(() => {
    if (user) router.replace(user.rol === "admin" ? "/dashboard" : "/pos");
  }, [user, router]);

  const go = async (fn: () => Promise<{ rol: string }>) => {
    setLoading(true);
    try {
      const u = await fn();
      router.replace(u.rol === "admin" ? "/dashboard" : "/pos");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center bg-gradient-to-br from-emerald-50 via-background to-amber-50 p-4 dark:from-emerald-950/40 dark:via-background dark:to-background">
      <ThemeToggle className="absolute top-4 right-4" />
      <div className="grid w-full max-w-4xl gap-6 md:grid-cols-2">
        <div className="flex flex-col justify-center gap-4">
          <div className="flex items-center gap-3">
            <div className="bg-primary text-primary-foreground rounded-xl p-3"><Store className="size-7" /></div>
            <div>
              <p className="text-muted-foreground text-sm font-medium">Sistema de Stock · POS · Caja</p>
              <h1 className="text-2xl font-bold leading-tight">{db.comercio.nombre}</h1>
            </div>
          </div>
          <p className="text-muted-foreground">
            Punto de venta rápido para mostrador, control de stock con trazabilidad, caja por turnos con arqueo y cuenta corriente de clientes.
          </p>
          <div className="flex flex-wrap gap-2">
            {isSupabaseConfigured ? (
              <Badge variant="success"><Database /> Conectado a Supabase</Badge>
            ) : (
              <Badge variant="warning"><Database /> Modo demo · datos guardados en este navegador</Badge>
            )}
          </div>
        </div>

        <Card className="shadow-lg">
          <CardHeader>
            <CardTitle className="text-xl">Ingresar</CardTitle>
            <CardDescription>Acceso rápido con un usuario demo o con email y contraseña.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => go(() => loginAs("u-julio"))}
                disabled={loading}
                className="hover:border-primary hover:bg-accent group flex cursor-pointer flex-col items-start gap-1 rounded-lg border p-4 text-left transition"
              >
                <ShieldCheck className="text-primary size-6" />
                <span className="font-semibold">Julio</span>
                <span className="text-muted-foreground text-xs">Dueño / Admin · acceso total</span>
              </button>
              <button
                type="button"
                onClick={() => go(() => loginAs("u-sofia"))}
                disabled={loading}
                className="hover:border-primary hover:bg-accent group flex cursor-pointer flex-col items-start gap-1 rounded-lg border p-4 text-left transition"
              >
                <ShoppingCart className="size-6 text-amber-600" />
                <span className="font-semibold">Sofía</span>
                <span className="text-muted-foreground text-xs">Cajera · mostrador y caja</span>
              </button>
            </div>
            <div className="flex items-center gap-3"><Separator className="flex-1" /><span className="text-muted-foreground text-xs">o con credenciales</span><Separator className="flex-1" /></div>
            <form
              className="grid gap-3"
              onSubmit={(e) => { e.preventDefault(); go(() => login(email, password)); }}
            >
              <div className="grid gap-1.5">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="julio@donjulio.com" required />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="password">Contraseña</Label>
                <Input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" required />
              </div>
              <Button type="submit" size="lg" disabled={loading}><LogIn /> {loading ? "Ingresando…" : "Ingresar"}</Button>
            </form>
            <div className="bg-muted text-muted-foreground rounded-md p-3 text-xs leading-relaxed">
              <strong className="text-foreground">Credenciales demo</strong><br />
              Dueño: julio@donjulio.com / julio123<br />
              Cajera: sofia@donjulio.com / sofia123
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
