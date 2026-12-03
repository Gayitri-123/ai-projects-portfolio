import { useEffect, useMemo, useState } from "react";
import { useTariffs } from "../lib/tariff/store";
import { calculateBill, scheduleFor } from "../lib/tariff/engine";
import type { CategoryGroup, Phase, StateCode, TariffSchedule } from "../lib/tariff/types";
import { currentMonth } from "../lib/format";
import { GROUPS, STATES } from "./BillCalculator";

/** State / category / phase / load selection shared by the appliance, comparison and solar calculators. */
export function useTariffPicker(initialState: StateCode = "TG") {
  const { schedules } = useTariffs();
  const [state, setState] = useState<StateCode>(initialState);
  const [group, setGroup] = useState<CategoryGroup>("domestic");
  const [categoryId, setCategoryId] = useState("");
  const [phase, setPhase] = useState<Phase>("single");
  const [load, setLoad] = useState("");
  const schedule: TariffSchedule | undefined = useMemo(() => scheduleFor(schedules, state, `${currentMonth()}-01`), [schedules, state]);
  const inGroup = useMemo(() => schedule?.categories.filter((c) => c.group === group) ?? [], [schedule, group]);
  const category = inGroup.find((c) => c.id === categoryId) ?? inGroup[0];
  useEffect(() => { setCategoryId(inGroup[0]?.id ?? ""); }, [inGroup]);
  useEffect(() => { if (category && !category.phases.includes(phase)) setPhase(category.phases[0]); }, [category, phase]);

  const loadKw = load.trim() === "" ? null : Number(load);
  const bill = (units: number) => (schedule && category
    ? calculateBill(schedule, { categoryId: category.id, phase, units: Math.max(0, Math.round(units)), loadKw })
    : { ok: false as const, reason: "Official tariff data for this month is not available yet, so no cost can be estimated." });

  const ui = (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div>
        <label className="label" htmlFor="tp-state">State</label>
        <select id="tp-state" className="input" value={state} onChange={(e) => setState(e.target.value as StateCode)}>
          {STATES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="tp-group">Category</label>
        <select id="tp-group" className="input" value={group} onChange={(e) => setGroup(e.target.value as CategoryGroup)}>
          {GROUPS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
        </select>
        {inGroup.length > 1 && (
          <select aria-label="Sub-category" className="input mt-2" value={category?.id} onChange={(e) => setCategoryId(e.target.value)}>
            {inGroup.map((c) => <option key={c.id} value={c.id}>{c.code}: {c.name}</option>)}
          </select>
        )}
      </div>
      <div>
        <label className="label" htmlFor="tp-phase">Connection</label>
        <select id="tp-phase" className="input" value={phase} onChange={(e) => setPhase(e.target.value as Phase)}>
          {(category?.phases ?? ["single", "three"]).map((p) => <option key={p} value={p}>{p === "single" ? "Single phase" : "Three phase"}</option>)}
        </select>
      </div>
      <div>
        <label className="label" htmlFor="tp-load">Sanctioned load (kW)</label>
        <input id="tp-load" className="input" inputMode="decimal" placeholder="1 (assumed)" value={load} onChange={(e) => setLoad(e.target.value.replace(/[^0-9.]/g, ""))} />
      </div>
    </div>
  );
  return { state, schedule, category, phase, bill, ui };
}
