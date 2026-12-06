"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/lib/store";

export default function Home() {
  const { user } = useStore();
  const router = useRouter();
  useEffect(() => {
    router.replace(!user ? "/login" : user.rol === "admin" ? "/dashboard" : "/pos");
  }, [user, router]);
  return <div className="flex min-h-screen items-center justify-center text-muted-foreground">Redirigiendo…</div>;
}
