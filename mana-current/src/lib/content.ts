import { useEffect, useState } from "react";
import { supabase } from "./supabase";

/** Admin-editable content (site_content table), with a fallback when there is no backend or no row. */
export function useSiteContent<T>(key: string, fallback: T): T {
  const [value, setValue] = useState<T>(fallback);
  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    supabase.from("site_content").select("value").eq("key", key).maybeSingle().then(({ data }) => {
      if (alive && data?.value != null) setValue(data.value as T);
    });
    return () => { alive = false; };
  }, [key]);
  return value;
}

export interface TariffUpdate { date: string; state: "AP" | "TG"; title: string; body: string }

export const DEFAULT_UPDATES: TariffUpdate[] = [
  { date: "2026-03-30", state: "TG", title: "TGERC retains retail tariffs for FY 2026-27", body: "The Telangana Electricity Regulatory Commission issued the FY 2026-27 retail supply tariff order on 30 March 2026, effective 1 April 2026, with domestic, commercial and industrial energy and fixed charges unchanged." },
  { date: "2026-03-25", state: "AP", title: "APERC issues FY 2026-27 retail supply tariffs", body: "The Andhra Pradesh Electricity Regulatory Commission's FY 2026-27 tariff schedule applies from 1 April 2026 to 31 March 2027 for APEPDCL, APCPDCL and APSPDCL." },
];
