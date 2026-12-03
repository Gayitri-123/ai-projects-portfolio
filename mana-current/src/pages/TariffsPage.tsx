import { useState } from "react";
import PageHeader from "../components/PageHeader";
import TariffTables from "../components/TariffTables";
import { STATES } from "../components/BillCalculator";
import { breadcrumbLd, Seo } from "../lib/seo";
import { ROUTES } from "../routes";
import { useTariffs } from "../lib/tariff/store";
import type { StateCode } from "../lib/tariff/types";
import { dateLabel } from "../lib/format";

export default function TariffsPage() {
  const { schedules, source } = useTariffs();
  const [state, setState] = useState<StateCode>("TG");
  const list = schedules.filter((s) => s.state === state).sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
  return (
    <>
      <Seo title="Electricity Tariff Rates 2026-27: Andhra Pradesh & Telangana" path={ROUTES.tariffs}
        description="Official FY 2026-27 electricity tariff rates for Andhra Pradesh (APERC) and Telangana (TGERC): slab rates, fixed charges and customer charges by category, with links to the tariff orders."
        jsonLd={breadcrumbLd([{ name: "Home", path: "/" }, { name: "Electricity Tariff Rates", path: ROUTES.tariffs }])} />
      <PageHeader eyebrow="Electricity tariff information" title="Electricity Tariff Rates 2026-27">
        Slab rates, fixed charges and customer charges by consumer category, transcribed from the official tariff orders, with the page each figure comes from.
      </PageHeader>
      <div className="container-x py-10">
        <div className="seg max-w-md" role="group" aria-label="State">
          {STATES.map((s) => <button key={s.id} type="button" aria-pressed={state === s.id} onClick={() => setState(s.id)}>{s.label}</button>)}
        </div>
        <p className="mt-3 text-xs text-navy-500">{source === "database" ? "Showing the latest published tariff versions." : "Showing the official tariffs bundled with this site."}</p>
        {list.length === 0 && <p className="mt-6 rounded-xl bg-amber-50 p-4 text-amber-900">No tariff data is available for this state.</p>}
        {list.map((s) => (
          <section key={s.id} className="mt-8">
            <h2 className="h2">{s.stateName}: {s.fy}</h2>
            <p className="mt-1 text-navy-600">{s.regulator} · effective {dateLabel(s.effectiveFrom)}{s.effectiveTo ? ` to ${dateLabel(s.effectiveTo)}` : ""} · DISCOMs: {s.discoms.map((d) => d.code).join(", ")}</p>
            <div className="mt-6"><TariffTables schedule={s} /></div>
          </section>
        ))}
      </div>
    </>
  );
}
