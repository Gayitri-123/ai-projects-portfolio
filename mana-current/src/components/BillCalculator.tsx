import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useTariffs } from "../lib/tariff/store";
import { calculateBill, scheduleFor } from "../lib/tariff/engine";
import type { BillResult, CategoryGroup, Phase, StateCode } from "../lib/tariff/types";
import { currentMonth, monthLabel } from "../lib/format";
import { track } from "../lib/analytics";
import BillBreakdown from "./BillBreakdown";
import { Warn } from "./Icons";

export const GROUPS: { id: CategoryGroup; label: string }[] = [
  { id: "domestic", label: "Domestic" },
  { id: "commercial", label: "Commercial" },
  { id: "industrial", label: "Industrial" },
  { id: "agriculture", label: "Agriculture" },
];

export const STATES: { id: StateCode; label: string }[] = [
  { id: "AP", label: "Andhra Pradesh" },
  { id: "TG", label: "Telangana" },
];

interface Props {
  /** Fix the state (the AP and Telangana pages). */
  lockedState?: StateCode;
  /** Short form for the home page: state, category and units only. */
  compact?: boolean;
  onResult?: (r: BillResult | null) => void;
}

export default function BillCalculator({ lockedState, compact, onResult }: Props) {
  const { schedules, loading } = useTariffs();
  const [params] = useSearchParams();
  const initialState = lockedState ?? ((params.get("state") === "AP" || params.get("state") === "TG") ? (params.get("state") as StateCode) : "TG");

  const [state, setState] = useState<StateCode>(initialState);
  const [month, setMonth] = useState(currentMonth());
  const [discom, setDiscom] = useState("");
  const [group, setGroup] = useState<CategoryGroup>("domestic");
  const [categoryId, setCategoryId] = useState("");
  const [phase, setPhase] = useState<Phase>("single");
  const [units, setUnits] = useState(params.get("units") ?? "");
  const [load, setLoad] = useState("");
  const [result, setResult] = useState<BillResult | null>(null);

  // The schedule in force for the chosen month, state and DISCOM. No schedule means no estimate.
  const schedule = useMemo(() => scheduleFor(schedules, state, `${month}-01`, discom || undefined), [schedules, state, month, discom]);
  const discoms = useMemo(() => scheduleFor(schedules, state, `${month}-01`)?.discoms ?? [], [schedules, state, month]);
  const inGroup = useMemo(() => schedule?.categories.filter((c) => c.group === group) ?? [], [schedule, group]);
  const category = inGroup.find((c) => c.id === categoryId) ?? inGroup[0];

  useEffect(() => { setDiscom(""); }, [state]);
  useEffect(() => { setCategoryId(inGroup[0]?.id ?? ""); }, [inGroup]);
  useEffect(() => { if (category && !category.phases.includes(phase)) setPhase(category.phases[0]); }, [category, phase]);
  useEffect(() => { setResult(null); }, [state, month, discom, group, categoryId, phase]);
  useEffect(() => { onResult?.(result); }, [result, onResult]);

  const unitLabel = category?.billingUnit[phase] ?? "kWh";

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!schedule || !category) return;
    const u = units.trim() === "" ? NaN : Number(units);
    const l = load.trim() === "" ? null : Number(load);
    const r = calculateBill(schedule, { categoryId: category.id, phase, units: u, loadKw: l });
    setResult(r);
    if (r.ok) track(compact ? "quick" : "bill", state, category.id, u);
    if (r.ok && !compact) requestAnimationFrame(() => document.getElementById("bill-result")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  const noData = !loading && !schedule;

  return (
    <div className={compact ? "" : "grid gap-8 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]"}>
      <form onSubmit={submit} className={compact ? "space-y-4" : "card h-fit space-y-5 p-5 sm:p-6"} noValidate>
        {!lockedState && (
          <fieldset>
            <legend className="label">State</legend>
            <div className="seg" role="group">
              {STATES.map((s) => (
                <button key={s.id} type="button" aria-pressed={state === s.id} onClick={() => setState(s.id)}>{s.label}</button>
              ))}
            </div>
          </fieldset>
        )}

        {!compact && (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            <div>
              <label className="label" htmlFor="month">Billing month</label>
              <input id="month" type="month" className="input" value={month} min="2026-04" onChange={(e) => setMonth(e.target.value || currentMonth())} />
              <p className="hint">Picks the tariff in force that month.</p>
            </div>
            <div>
              <label className="label" htmlFor="discom">Distribution company (DISCOM)</label>
              <select id="discom" className="input" value={discom} onChange={(e) => setDiscom(e.target.value)} disabled={!discoms.length}>
                <option value="">{discoms.length ? "Any / not sure" : "—"}</option>
                {discoms.map((d) => <option key={d.code} value={d.code}>{d.code}</option>)}
              </select>
              <p className="hint">{schedule && schedule.discoms.length > 1 ? "Same tariff for every DISCOM in the state." : " "}</p>
            </div>
          </div>
        )}

        <div>
          <label className="label" htmlFor="group">Consumer category</label>
          <select id="group" className="input" value={group} onChange={(e) => setGroup(e.target.value as CategoryGroup)}>
            {GROUPS.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
          </select>
          {inGroup.length > 1 && (
            <select aria-label="Sub-category" className="input mt-2" value={category?.id} onChange={(e) => setCategoryId(e.target.value)}>
              {inGroup.map((c) => <option key={c.id} value={c.id}>{c.code}: {c.name}</option>)}
            </select>
          )}
          {category && <p className="hint">{category.code}: {category.description}</p>}
        </div>

        {!compact && category && (
          <fieldset>
            <legend className="label">Connection type</legend>
            <div className="seg" role="group">
              {(["single", "three"] as Phase[]).map((p) => (
                <button key={p} type="button" aria-pressed={phase === p} disabled={!category.phases.includes(p)} onClick={() => setPhase(p)}>
                  {p === "single" ? "Single phase" : "Three phase"}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        <div className={compact ? "" : "grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2"}>
          <div>
            <label className="label" htmlFor="units">Units consumed ({unitLabel})</label>
            <input id="units" className="input" inputMode="numeric" pattern="[0-9]*" placeholder="e.g. 180" value={units}
              onChange={(e) => setUnits(e.target.value.replace(/[^0-9]/g, ""))} />
            <p className="hint">Present reading minus previous reading for one month.</p>
          </div>
          {!compact && category?.fixed.basis !== "none" && (
            <div>
              <label className="label" htmlFor="load">Sanctioned load (kW) <span className="font-normal text-navy-500">optional</span></label>
              <input id="load" className="input" inputMode="decimal" placeholder="e.g. 2" value={load}
                onChange={(e) => setLoad(e.target.value.replace(/[^0-9.]/g, ""))} />
              <p className="hint">Printed on your bill as contracted or sanctioned load. 1 kW is assumed if empty.</p>
            </div>
          )}
        </div>

        {category?.kvahNote && phase === "three" && !compact && (
          <p className="rounded-xl bg-navy-50 p-3 text-xs leading-relaxed text-navy-700">{category.kvahNote}</p>
        )}

        {noData && (
          <div className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" role="status">
            <Warn className="mt-0.5 h-4 w-4 flex-none" />
            <span>Official tariff data for {STATES.find((s) => s.id === state)?.label} in {monthLabel(month)} is not available yet, so no estimate can be made. Pick a month from April 2026 to March 2027.</span>
          </div>
        )}
        {schedule && !category && (
          <div className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" role="status">
            <Warn className="mt-0.5 h-4 w-4 flex-none" />
            <span>Tariff data for this category is not available yet.</span>
          </div>
        )}

        <button className="btn-primary w-full" disabled={!schedule || !category || loading}>Calculate Bill</button>
        {result && !result.ok && <p className="text-sm font-medium text-red-700" role="alert">{result.reason}</p>}
      </form>

      {!compact && (
        <div id="bill-result" className="scroll-mt-24">
          {result?.ok && schedule ? <BillBreakdown result={result} schedule={schedule} month={month} /> : <EmptyResult />}
        </div>
      )}
    </div>
  );
}

function EmptyResult() {
  return (
    <div className="card grid h-full min-h-[320px] place-items-center p-8 text-center">
      <div>
        <p className="text-lg font-semibold text-navy-900">Your bill breakdown appears here</p>
        <p className="mt-2 text-sm text-navy-500">Energy charges slab by slab, fixed and customer charges, and the tariff order each figure comes from.</p>
      </div>
    </div>
  );
}
