import { createBrowserClient } from "@supabase/ssr";

export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

/** true cuando hay claves reales (no placeholders) en .env.local */
export const isSupabaseConfigured =
  supabaseUrl.startsWith("https://") && !supabaseUrl.includes("TU-PROYECTO") && supabaseAnonKey.length > 20 && !supabaseAnonKey.startsWith("TU_");

export function createClient() {
  if (!isSupabaseConfigured) throw new Error("Supabase no está configurado: la app funciona en modo demo (localStorage).");
  return createBrowserClient(supabaseUrl, supabaseAnonKey);
}
