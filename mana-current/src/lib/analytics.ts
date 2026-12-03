import { supabase } from "./supabase";

type Calculator = "bill" | "quick" | "appliance" | "compare" | "solar";

/** Units grouped into ranges, so analytics never hold an exact meter reading. */
export function unitsBucket(units?: number | null): string | null {
  if (units == null || !Number.isFinite(units)) return null;
  const edges = [50, 100, 200, 300, 500, 1000];
  let lo = 0;
  for (const e of edges) {
    if (units <= e) return `${lo}-${e}`;
    lo = e + 1;
  }
  return "1000+";
}

/** Fire-and-forget: anonymous usage counts for the admin dashboard. Never blocks or breaks a calculation. */
export function track(calculator: Calculator, state?: string | null, category?: string | null, units?: number | null) {
  if (!supabase) return;
  void supabase
    .from("calculator_events")
    .insert({ calculator, state: state ?? null, category: category ?? null, units_bucket: unitsBucket(units) })
    .then(() => undefined, () => undefined);
}
