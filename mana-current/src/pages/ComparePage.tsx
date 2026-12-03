import { useState } from "react";
import PageHeader from "../components/PageHeader";
import { useTariffPicker } from "../components/TariffPicker";
import { compareMonths } from "../lib/compare";
import { breadcrumbLd, calculatorLd, Seo } from "../lib/seo";
import { ROUTES } from "../routes";
import { inr, num, pct } from "../lib/format";
import { track } from "../lib/analytics";

type Mode = "units" | "amounts";

export default function ComparePage() {
  const picker = useTariffPicker();
  const [mode, setMode] = useState<Mode>("units");
  const [a, setA] = useState({ label: "Previous month", units: "", amount: "" });
  const [b, setB] = useState({ label: "This month", units: "", amount: "" });
  const [shown, setShown] = useState(false);

  const month = (m: typeof a) => {
    const units = m.units === "" ? NaN : Number(m.units);
    if (mode === "amounts") return { units, bill: m.amount === "" ? NaN : Number(m.amount), error: null as string | null };
    const r = picker.bill(units);
    return r.ok ? { units, bill: r.total, error: null } : { units, bill: NaN, error: r.reason };
  };
  const ma = month(a), mb = month(b);
  const valid = [ma.units, mb.units, ma.bill, mb.bill].every(Number.isFinite);
  const cmp = valid ? compareMonths(ma, mb) : null;

  const field = (m: typeof a, set: (v: typeof a) => void, id: string) => (
    <div className="card space-y-4 p-5">
      <input aria-label="Month name" className="input font-semibold" value={m.label} onChange={(e) => set({ ...m, label: e.target.value })} />
      <div>
        <label className="label" htmlFor={`${id}-u`}>Units consumed</label>
        <input id={`${id}-u`} className="input" inputMode="numeric" value={m.units} onChange={(e) => set({ ...m, units: e.target.value.replace(/[^0-9]/g, "") })} placeholder="e.g. 210" />
      </div>
      {mode === "amounts" && (
        <div>
          <label className="label" htmlFor={`${id}-a`}>Bill amount (₹)</label>
          <input id={`${id}-a`} className="input" inputMode="decimal" value={m.amount} onChange={(e) => set({ ...m, amount: e.target.value.replace(/[^0-9.]/g, "") })} placeholder="from your bill" />
        </div>
      )}
    </div>
  );

  const tone = (n: number) => (n > 0 ? "text-red-600" : n < 0 ? "text-volt-700" : "text-navy-900");
  const description = "Compare your electricity bills for two months: the difference in units, the difference in the bill, and the percentage increase or decrease.";
  return (
    <>
      <Seo title="Electricity Bill Comparison: Compare Two Months" description={description} path={ROUTES.compare}
        jsonLd={[calculatorLd("Electricity Bill Comparison", ROUTES.compare, description), breadcrumbLd([{ name: "Home", path: "/" }, { name: "Bill Comparison", path: ROUTES.compare }])]} />
      <PageHeader eyebrow="Bill comparison" title="Compare Two Electricity Bills">
        See how much your consumption and bill changed between two months, and why a few extra units can cost more than you expect.
      </PageHeader>
      <div className="container-x space-y-6 py-10">
        <div className="seg max-w-md" role="group" aria-label="Comparison mode">
          <button type="button" aria-pressed={mode === "units"} onClick={() => setMode("units")}>Calculate from units</button>
          <button type="button" aria-pressed={mode === "amounts"} onClick={() => setMode("amounts")}>Use my bill amounts</button>
        </div>
        {mode === "units" && <div className="card p-5">{picker.ui}</div>}
        <div className="grid gap-5 md:grid-cols-2">{field(a, setA, "a")}{field(b, setB, "b")}</div>
        <button className="btn-primary" disabled={!valid} onClick={() => { setShown(true); track("compare", mode === "units" ? picker.state : null, mode === "units" ? picker.category?.id : null, mb.units); }}>Compare bills</button>
        {(ma.error || mb.error) && <p className="text-sm text-amber-800">{ma.error || mb.error}</p>}
        {shown && cmp && (
          <div className="card overflow-hidden">
            <div className="grid divide-y divide-navy-100 md:grid-cols-3 md:divide-x md:divide-y-0">
              <div className="p-6"><p className="text-sm text-navy-500">Consumption difference</p><p className={`mt-1 text-3xl font-extrabold ${tone(cmp.unitsDiff)}`}>{cmp.unitsDiff > 0 ? "+" : ""}{num(cmp.unitsDiff, 0)} units</p><p className="text-sm text-navy-600">{cmp.unitsPct === null ? "No base month to compare with" : pct(cmp.unitsPct)}</p></div>
              <div className="p-6"><p className="text-sm text-navy-500">Bill difference</p><p className={`mt-1 text-3xl font-extrabold ${tone(cmp.billDiff)}`}>{cmp.billDiff > 0 ? "+" : cmp.billDiff < 0 ? "−" : ""}{inr(Math.abs(cmp.billDiff))}</p><p className="text-sm text-navy-600">{cmp.billPct === null ? "No base month to compare with" : pct(cmp.billPct)}</p></div>
              <div className="p-6 text-sm text-navy-700">
                <p><span className="font-semibold">{a.label}:</span> {num(ma.units, 0)} units, {inr(ma.bill)}</p>
                <p className="mt-1"><span className="font-semibold">{b.label}:</span> {num(mb.units, 0)} units, {inr(mb.bill)}</p>
                {cmp.unitsPct !== null && cmp.billPct !== null && cmp.billPct > cmp.unitsPct + 1 && (
                  <p className="mt-3 rounded-lg bg-navy-50 p-2 text-xs">Your bill rose faster than your units. Higher slabs (and, in Telangana, moving into a higher domestic group) charge more per unit.</p>
                )}
                {mode === "units" && <p className="mt-3 text-xs text-navy-500">Bills calculated from the official tariff, before electricity duty and fuel surcharge.</p>}
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
