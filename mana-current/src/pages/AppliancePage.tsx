import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import { useTariffPicker } from "../components/TariffPicker";
import { APPLIANCE_PRESETS, monthlyKwh, totalKwh, type ApplianceRow } from "../lib/appliances";
import { breadcrumbLd, calculatorLd, Seo } from "../lib/seo";
import { ROUTES } from "../routes";
import { inr, inr0, num } from "../lib/format";
import { track } from "../lib/analytics";
import { Arrow, Close } from "../components/Icons";

let nextId = 0;
const newId = () => `row-${++nextId}`;

export default function AppliancePage() {
  const [rows, setRows] = useState<ApplianceRow[]>(() => APPLIANCE_PRESETS.map((p) => ({ ...p, id: newId() })));
  const picker = useTariffPicker();
  const total = totalKwh(rows);
  const units = Math.round(total);
  const bill = useMemo(() => picker.bill(units), [picker, units]);
  const energyCharges = bill.ok ? bill.lines.filter((l) => l.key === "energy" || l.key === "minimum").reduce((s, l) => s + l.amount, 0) : 0;

  const update = (id: string, patch: Partial<ApplianceRow>) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const numIn = (v: string) => (v === "" ? 0 : Math.max(0, Number(v.replace(/[^0-9.]/g, "")) || 0));

  const description = "Work out how many units your AC, refrigerator, geyser, fans, pump and lights use in a month, and what they cost on the AP or Telangana tariff.";
  return (
    <>
      <Seo title="Appliance Power & Electricity Usage Calculator" description={description} path={ROUTES.appliance}
        jsonLd={[calculatorLd("Appliance Power Calculator", ROUTES.appliance, description), breadcrumbLd([{ name: "Home", path: "/" }, { name: "Appliance Power Calculator", path: ROUTES.appliance }])]} />
      <PageHeader eyebrow="Appliance & usage calculator" title="Appliance Power Calculator">
        Add your appliances to estimate monthly consumption and cost. Starting wattages are typical values: replace them with the rating on your appliance's label for a better estimate.
      </PageHeader>
      <div className="container-x grid gap-8 py-10 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="table-x min-w-[680px]">
              <thead><tr><th>Appliance</th><th>Watts</th><th>Qty</th><th>Hours/day</th><th>Days/month</th><th className="text-right">kWh/month</th><th /></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td><input aria-label="Appliance name" className="input py-2" value={r.name} onChange={(e) => update(r.id, { name: e.target.value })} /></td>
                    <td><input aria-label={`${r.name} watts`} className="input w-24 py-2" inputMode="decimal" value={r.watts} onChange={(e) => update(r.id, { watts: numIn(e.target.value) })} /></td>
                    <td><input aria-label={`${r.name} quantity`} className="input w-16 py-2" inputMode="numeric" value={r.count} onChange={(e) => update(r.id, { count: numIn(e.target.value) })} /></td>
                    <td><input aria-label={`${r.name} hours per day`} className="input w-20 py-2" inputMode="decimal" value={r.hoursPerDay} onChange={(e) => update(r.id, { hoursPerDay: Math.min(24, numIn(e.target.value)) })} /></td>
                    <td><input aria-label={`${r.name} days per month`} className="input w-20 py-2" inputMode="numeric" value={r.daysPerMonth} onChange={(e) => update(r.id, { daysPerMonth: Math.min(31, numIn(e.target.value)) })} /></td>
                    <td className="text-right font-medium">{num(monthlyKwh(r), 1)}</td>
                    <td><button className="rounded-lg p-1.5 text-navy-400 hover:bg-navy-50 hover:text-red-600" aria-label={`Remove ${r.name}`} onClick={() => setRows((rs) => rs.filter((x) => x.id !== r.id))}><Close className="h-4 w-4" /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap gap-2 border-t border-navy-100 p-4">
            <button className="btn-ghost py-2" onClick={() => setRows((rs) => [...rs, { id: newId(), name: "Custom appliance", watts: 100, count: 1, hoursPerDay: 1, daysPerMonth: 30 }])}>+ Add appliance</button>
            <button className="btn-ghost py-2" onClick={() => setRows(APPLIANCE_PRESETS.map((p) => ({ ...p, id: newId() })))}>Reset to typical values</button>
          </div>
        </div>

        <aside className="space-y-5">
          <div className="card p-5">
            <h2 className="font-bold text-navy-950">Tariff for the cost estimate</h2>
            <div className="mt-4 [&_.grid]:grid-cols-1 [&_.grid]:sm:grid-cols-2 [&_.grid]:lg:grid-cols-1">{picker.ui}</div>
          </div>
          <div className="card overflow-hidden">
            <div className="bg-navy-950 p-5 text-white">
              <p className="text-sm text-navy-200">Monthly consumption</p>
              <p className="text-3xl font-extrabold">{num(total, 1)} kWh</p>
              <p className="mt-3 text-sm text-navy-200">Estimated monthly bill</p>
              <p className="text-3xl font-extrabold text-volt-400">{bill.ok ? inr0(bill.roundedTotal) : "—"}</p>
            </div>
            <div className="space-y-3 p-5 text-sm">
              {!bill.ok && <p className="text-amber-800">{bill.reason}</p>}
              {bill.ok && rows.filter((r) => monthlyKwh(r) > 0).length > 0 && (
                <>
                  <p className="font-semibold text-navy-900">Share of energy charges</p>
                  <ul className="space-y-1.5">
                    {rows.filter((r) => monthlyKwh(r) > 0).sort((a, b) => monthlyKwh(b) - monthlyKwh(a)).map((r) => (
                      <li key={r.id} className="flex justify-between gap-2"><span className="truncate text-navy-600">{r.name}</span><span className="font-medium">{total > 0 ? inr((monthlyKwh(r) / total) * energyCharges) : inr(0)}</span></li>
                    ))}
                  </ul>
                  <p className="hint">Energy charges split by each appliance's share of units. Fixed and customer charges ({inr(bill.total - energyCharges)}) are not split.</p>
                </>
              )}
              <Link to={`${ROUTES.bill}?state=${picker.state}&units=${units}`} onClick={() => track("appliance", picker.state, picker.category?.id, units)} className="btn-primary w-full">See full bill for {units} units <Arrow className="h-4 w-4" /></Link>
            </div>
          </div>
        </aside>
      </div>
    </>
  );
}
