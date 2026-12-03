import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** null when the site runs without a backend: calculators still work from the bundled official tariffs. */
export const supabase: SupabaseClient | null = url && anonKey ? createClient(url, anonKey) : null;
