import type { Category, TariffSchedule } from "../lib/tariff/types";
import { inr } from "../lib/format";
import { TariffSource } from "./BillBreakdown";

const range = (from: number, upto: number | null) => (upto === null ? `Above ${from}` : `${from + 1 === 1 ? 0 : from + 1}–${upto}`);

function slabRows(c: Category) {
  return c.energy.groups.flatMap((g) => {
    let from = 0;
    return g.slabs.map((s, i) => {
      const row = { group: i === 0 ? g.label : "", span: g.slabs.length, first: i === 0, units: range(from, s.upto), rate: s.rate };
      from = s.upto ?? from;
      return row;
    });
  });
}

export function CategoryTable({ c }: { c: Category }) {
  const fixed = c.fixed.basis === "none" ? "None"
    : c.fixed.rateByUnits.map((b, i, all) => `${inr(b.value, 0)}/kW${all.length > 1 ? (b.upto === null ? ` above ${all[i - 1]?.upto} units` : ` up to ${b.upto} units`) : ""}`).join("; ")
      + (c.fixed.excess ? `; ${inr(c.fixed.excess.rate, 0)}/kW for load above ${c.fixed.excess.aboveKw} kW` : "")
      + (c.fixed.loadRounding === "ceil" ? " (per kW and part thereof)" : "");
  const customer = c.customer.basis === "none" ? "None listed"
    : c.customer.bands.map((b, i, all) => {
        const prev = i === 0 ? 0 : (all[i - 1].upto ?? 0) + 1;
        const unit = c.customer.basis === "by_load_hp" ? " HP" : c.customer.basis === "by_units" ? " units" : "";
        return c.customer.basis === "flat" ? `${inr(b.value, 0)}/month` : `${b.upto === null ? `above ${all[i - 1]?.upto}` : `${prev}–${b.upto}`}${unit}: ${inr(b.value, 0)}`;
      }).join(" · ");
  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-navy-100 bg-navy-50/50 px-5 py-4">
        <div>
          <h3 className="font-bold text-navy-950">{c.code}: {c.name}</h3>
          <p className="text-sm text-navy-500">{c.description}</p>
        </div>
        <span className={`chip ${c.verification === "partial" ? "bg-amber-50 text-amber-800" : ""}`}>{c.verification === "official" ? "From the order" : "Includes assumptions"}</span>
      </div>
      <div className="overflow-x-auto px-2">
        <table className="table-x">
          <thead><tr><th>Group</th><th>Units per month</th><th className="text-right">Energy charge per unit</th></tr></thead>
          <tbody>
            {slabRows(c).map((r, i) => (
              <tr key={i}>
                <td className="text-navy-600">{r.group}</td>
                <td>{r.units}</td>
                <td className="text-right font-medium">{inr(r.rate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className="grid gap-3 border-t border-navy-100 px-5 py-4 text-sm sm:grid-cols-2">
        <div><dt className="font-medium text-navy-900">Fixed charges</dt><dd className="text-navy-600">{fixed}</dd></div>
        <div><dt className="font-medium text-navy-900">Customer charges</dt><dd className="text-navy-600">{customer}</dd></div>
        {c.minimum && <div><dt className="font-medium text-navy-900">{c.minimum.label}</dt><dd className="text-navy-600">Single phase {inr(c.minimum.singlePhase ?? 0, 0)} · Three phase {inr(c.minimum.threePhase ?? 0, 0)}</dd></div>}
        <div><dt className="font-medium text-navy-900">Billing unit</dt><dd className="text-navy-600">Single phase {c.billingUnit.single} · Three phase {c.billingUnit.three}</dd></div>
        <div className="sm:col-span-2"><dt className="font-medium text-navy-900">Source</dt><dd className="text-navy-600">{c.source.pages}</dd></div>
      </dl>
      {c.notes.length > 0 && (
        <ul className="list-disc space-y-1 border-t border-navy-100 px-5 py-4 pl-9 text-xs leading-relaxed text-navy-600">{c.notes.map((n) => <li key={n}>{n}</li>)}</ul>
      )}
    </div>
  );
}

export default function TariffTables({ schedule }: { schedule: TariffSchedule }) {
  return (
    <div className="space-y-5">
      {schedule.categories.map((c) => <CategoryTable key={c.id} c={c} />)}
      <TariffSource schedule={schedule} />
    </div>
  );
}
