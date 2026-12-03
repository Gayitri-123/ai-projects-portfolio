import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase } from "../supabase";
import { validateSchedule } from "./validate";
import type { TariffSchedule } from "./types";
import apBundled from "../../data/tariffs/ap-fy2026-27.json";
import tgBundled from "../../data/tariffs/tg-fy2026-27.json";

export const BUNDLED: TariffSchedule[] = [apBundled as TariffSchedule, tgBundled as TariffSchedule];

interface TariffState {
  schedules: TariffSchedule[];
  /** "database": published versions from Supabase; "bundled": the official data shipped with the site. */
  source: "database" | "bundled";
  loading: boolean;
  notice: string | null;
  reload: () => void;
}

const Ctx = createContext<TariffState>({ schedules: BUNDLED, source: "bundled", loading: false, notice: null, reload: () => {} });

export function TariffProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Omit<TariffState, "reload">>({
    schedules: BUNDLED, source: "bundled", loading: !!supabase, notice: null,
  });

  const load = useCallback(async () => {
    if (!supabase) return;
    setState((s) => ({ ...s, loading: true }));
    const { data, error } = await supabase.from("tariff_versions").select("data").eq("status", "published");
    if (error || !data) {
      setState({ schedules: BUNDLED, source: "bundled", loading: false,
        notice: "Live tariff data could not be loaded, so the official FY 2026-27 rates bundled with this site are shown." });
      return;
    }
    // A published schedule that fails validation is skipped rather than used to produce a wrong bill.
    const valid = data.map((r) => r.data as TariffSchedule).filter((s) => validateSchedule(s).length === 0);
    const skipped = data.length - valid.length;
    setState({
      schedules: valid.length ? valid : BUNDLED,
      source: valid.length ? "database" : "bundled",
      loading: false,
      notice: skipped ? `${skipped} published tariff schedule(s) failed validation and were skipped.` : null,
    });
  }, []);

  useEffect(() => { void load(); }, [load]);
  return <Ctx.Provider value={{ ...state, reload: () => void load() }}>{children}</Ctx.Provider>;
}

export const useTariffs = () => useContext(Ctx);
