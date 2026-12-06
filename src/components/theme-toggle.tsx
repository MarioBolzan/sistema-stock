"use client";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";

export function ThemeToggle({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <Button variant="ghost" size="icon" className={className} onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")} title="Cambiar modo claro / oscuro">
      <Sun className="hidden dark:block" />
      <Moon className="dark:hidden" />
      <span className="sr-only">Cambiar tema</span>
    </Button>
  );
}
