import { useState } from "react";
import PageHeader from "../components/PageHeader";
import { useTariffPicker } from "../components/TariffPicker";
import { estimateSolar, paybackYears } from "../lib/solar";
import { breadcrumbLd, calculatorLd, Seo } from "../lib/seo";
import { ROUTES } from "../routes";
import { inr0, num } from "../lib/format";
import { track } from "../lib/analytics";
import { Info } from "../components/Icons";

export default function SolarPage() {
  const picker = useTariffPicker();
  const [units, setUnits] = useState("");
  const [gen, setGen] = useState("4");
  const [kw, setKw] = useState("");
  const [cost, setCost] = useState("");
  const [subsidy, setSubsidy] = useState("");
  const [show, setShow] = useState(false);

  const u = units === "" ? NaN : Number(units);
  const est = Number.isFinite(u) ? estimateSolar({ monthlyUnits: u, genPerKwPerDay: Number(gen), systemKw: kw === "" ? null : Number(kw) }) : null;
  const before = est ? picker.bill(u) : null;
  const after = est ? picker.bill(est.unitsRemaining) : null;
  const saving = before?.ok && after?.ok ? before.total - after.total : null;
  const netCost = cost === "" ? null : Math.max(0, Number(cost) - (subsidy === "" ? 0 : Number(subsidy)));
  const payback = saving !== null && netCost !== null ? paybackYears(netCost, saving) : null;
  const clean = (v: string) => v.replace(/[^0-9.]/g, "");

  const description = "Estimate the rooftop solar system size you need, its monthly generation, how much it could cut your AP or Telangana electricity bill, and the payback period.";
  return (
    <>
      <Seo title="Solar Savings Calculator for AP & Telangana" description={description} path={ROUTES.solar}
        jsonLd={[calculatorLd("Solar Savings Calculator", ROUTES.solar, description), breadcrumbLd([{ name: "Home", path: "/" }, { name: "Solar Savings Calculator", path: ROUTES.solar }])]} />
      <PageHeader eyebrow="Solar savings calculator" title="Solar Savings Calculator">
        A first estimate of rooftop solar size, generation, savings and payback. Every assumption is shown and editable. Get a site survey and quotes before you decide.
      </PageHeader>
      <div className="container-x grid gap-8 py-10 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-5">
          <div className="card p-5">{picker.ui}</div>
          <div className="card grid gap-4 p-5 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="s-units">Average monthly units (kWh)</label>
              <input id="s-units" className="input" inputMode="numeric" value={units} onChange={(e) => setUnits(e.target.value.replace(/[^0-9]/g, ""))} placeholder="e.g. 300" />
            </div>
            <div>
              <label className="label" htmlFor="s-gen">Generation per kW per day (kWh) <span className="font-normal text-amber-700">assumption</span></label>
              <input id="s-gen" className="input" inputMode="decimal" value={gen} onChange={(e) => setGen(clean(e.target.value))} />
              <p className="hint">4 is a common planning figure for south India; real output depends on tilt, shade, dust and season. Use your installer's figure if you have one.</p>
            </div>
            <div>
              <label className="label" htmlFor="s-kw">System size (kW) <span className="font-normal text-navy-500">optional</span></label>
              <input id="s-kw" className="input" inputMode="decimal" value={kw} onChange={(e) => setKw(clean(e.target.value))} placeholder={est ? `${est.suggestedKw} (suggested)` : "suggested from units"} />
            </div>
            <div>
              <label className="label" htmlFor="s-cost">Installed system cost (₹)</label>
              <input id="s-cost" className="input" inputMode="numeric" value={cost} onChange={(e) => setCost(clean(e.target.value))} placeholder="from your installer's quote" />
              <p className="hint">Needed for the payback period. We don't assume a price.</p>
            </div>
            <div>
              <label className="label" htmlFor="s-sub">Subsidy (₹) <span className="font-normal text-navy-500">optional</span></label>
              <input id="s-sub" className="input" inputMode="numeric" value={subsidy} onChange={(e) => setSubsidy(clean(e.target.value))} placeholder="e.g. from PM Surya Ghar, if eligible" />
              <p className="hint">Check the current amount on the official scheme portal.</p>
            </div>
            <div className="flex items-end">
              <button className="btn-primary w-full" disabled={!est} onClick={() => { setShow(true); track("solar", picker.state, picker.category?.id, u); }}>Estimate savings</button>
            </div>
          </div>
          <div className="rounded-2xl border border-navy-100 bg-navy-50/60 p-5 text-sm text-navy-700">
            <p className="flex items-center gap-1.5 font-semibold text-navy-900"><Info className="h-4 w-4" /> Assumptions</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Generation is the same every month (real output is lower in the monsoon and higher in summer).</li>
              <li>Solar units first offset your own consumption. Units exported beyond that are credited at ₹0 here; net-metering credit rules vary, so savings may be higher.</li>
              <li>Fixed and customer charges stay the same after solar.</li>
              <li>Panel degradation, maintenance, inverter replacement and tariff changes are ignored.</li>
              <li>Bills use the official FY 2026-27 tariff, before electricity duty and fuel surcharge.</li>
            </ul>
          </div>
        </div>

        <aside className="card h-fit overflow-hidden">
          <div className="bg-navy-950 p-6 text-white">
            <p className="text-sm text-navy-200">Estimated monthly saving</p>
            <p className="text-4xl font-extrabold text-volt-400">{show && saving !== null ? inr0(saving) : "—"}</p>
            <p className="mt-1 text-xs text-navy-300">Estimate only</p>
          </div>
          {show && est ? (
            <dl className="divide-y divide-navy-50 p-2 text-sm">
              {[
                ["Suggested system size", `${num(est.suggestedKw, 1)} kW`],
                ["System size used", `${num(est.systemKw, 1)} kW`],
                ["Monthly generation", `${num(est.monthlyGeneration, 0)} kWh`],
                ["Units still bought from the grid", `${num(est.unitsRemaining, 0)} kWh`],
                ["Bill without solar", before?.ok ? inr0(before.roundedTotal) : "—"],
                ["Bill with solar", after?.ok ? inr0(after.roundedTotal) : "—"],
                ["Yearly saving", saving !== null ? inr0(saving * 12) : "—"],
                ["Net system cost", netCost !== null ? inr0(netCost) : "Enter a cost"],
                ["Simple payback", payback !== null ? `${num(payback, 1)} years` : netCost === null ? "Enter a cost" : "No saving to pay back"],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 px-4 py-2.5"><dt className="text-navy-600">{k}</dt><dd className="text-right font-semibold text-navy-950">{v}</dd></div>
              ))}
              {est.surplusUnits > 0 && <p className="px-4 py-3 text-xs text-navy-500">About {num(est.surplusUnits, 0)} kWh a month would be exported and is not counted as a saving.</p>}
              {before && !before.ok && <p className="px-4 py-3 text-xs text-amber-800">{before.reason}</p>}
            </dl>
          ) : (
            <p className="p-6 text-sm text-navy-500">Enter your monthly units to see the estimate.</p>
          )}
        </aside>
      </div>
    </>
  );
}
