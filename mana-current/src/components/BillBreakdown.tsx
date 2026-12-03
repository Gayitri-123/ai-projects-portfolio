import type { BillResult, TariffSchedule } from "../lib/tariff/types";
import { dateLabel, inr, inr0, monthLabel, num } from "../lib/format";
import { External, Info, Warn } from "./Icons";

type Ok = Extract<BillResult, { ok: true }>;

export default function BillBreakdown({ result, schedule, month }: { result: Ok; schedule: TariffSchedule; month?: string }) {
  const r = result;
  return (
    <div className="card overflow-hidden">
      <div className="bg-navy-950 p-6 text-white sm:p-7">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-volt-500 px-2.5 py-1 font-semibold text-navy-950">Estimated bill</span>
          <span className="rounded-full bg-white/10 px-2.5 py-1">{schedule.stateName}</span>
          <span className="rounded-full bg-white/10 px-2.5 py-1">{r.category.code}: {r.category.name}</span>
          {month && <span className="rounded-full bg-white/10 px-2.5 py-1">{monthLabel(month)}</span>}
        </div>
        <p className="mt-5 text-sm text-navy-200">Total estimated electricity bill</p>
        <p className="mt-1 text-4xl font-extrabold tracking-tight sm:text-5xl">{inr0(r.roundedTotal)}</p>
        <p className="mt-2 text-sm text-navy-200">
          {inr(r.total)} before rounding · {num(r.units, 0)} {r.billingUnit} · {r.group.label}
        </p>
      </div>

      <div className="space-y-6 p-6 sm:p-7">
        {r.warnings.length > 0 && (
          <ul className="space-y-2">
            {r.warnings.map((w) => (
              <li key={w} className="flex gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-900"><Warn className="mt-0.5 h-4 w-4 flex-none" />{w}</li>
            ))}
          </ul>
        )}

        <section>
          <h3 className="mb-2 text-sm font-semibold text-navy-900">Bill breakdown</h3>
          <table className="table-x">
            <tbody>
              <tr><td className="text-navy-600">Total units consumed</td><td className="text-right font-medium">{num(r.units, 0)} {r.billingUnit}</td></tr>
              {r.lines.map((l) => (
                <tr key={l.key}>
                  <td><span className="font-medium text-navy-900">{l.label}</span><span className="block text-xs text-navy-500">{l.detail}</span></td>
                  <td className="whitespace-nowrap text-right font-medium">{inr(l.amount)}</td>
                </tr>
              ))}
              {r.notIncluded.map((n) => (
                <tr key={n.label}>
                  <td><span className="font-medium text-navy-900">{n.label}</span><span className="block text-xs text-navy-500">{n.note}</span></td>
                  <td className="whitespace-nowrap text-right text-xs font-medium text-navy-500">Not included</td>
                </tr>
              ))}
              <tr>
                <td className="font-bold text-navy-950">Total estimated bill</td>
                <td className="whitespace-nowrap text-right text-base font-bold text-navy-950">{inr(r.total)}</td>
              </tr>
            </tbody>
          </table>
        </section>

        {r.slabs.length > 0 && (
          <section>
            <h3 className="mb-2 text-sm font-semibold text-navy-900">How the energy charges were calculated</h3>
            <div className="overflow-x-auto">
              <table className="table-x">
                <thead><tr><th>Slab</th><th className="text-right">Units</th><th className="text-right">Rate</th><th className="text-right">Amount</th></tr></thead>
                <tbody>
                  {r.slabs.map((s) => (
                    <tr key={s.from}>
                      <td>{s.from}–{s.to}</td>
                      <td className="text-right">{num(s.units, 0)}</td>
                      <td className="text-right">{inr(s.rate)}</td>
                      <td className="text-right font-medium">{inr(s.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="hint">Telescopic billing: each slab's rate applies only to the units inside that slab.</p>
          </section>
        )}

        {r.assumptions.length > 0 && (
          <section className="rounded-xl border border-navy-100 bg-navy-50/60 p-4">
            <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-navy-900"><Info className="h-4 w-4" /> Assumptions in this estimate</h3>
            <ul className="list-disc space-y-1 pl-5 text-sm text-navy-700">{r.assumptions.map((a) => <li key={a}>{a}</li>)}</ul>
          </section>
        )}

        <TariffSource schedule={schedule} />
      </div>
    </div>
  );
}

export function TariffSource({ schedule }: { schedule: TariffSchedule }) {
  return (
    <section className="rounded-xl border border-navy-100 p-4 text-sm">
      <h3 className="font-semibold text-navy-900">Tariff source</h3>
      <p className="mt-1 text-navy-600">
        {schedule.regulator}, {schedule.fy}. Effective {dateLabel(schedule.effectiveFrom)}
        {schedule.effectiveTo ? ` to ${dateLabel(schedule.effectiveTo)}` : ""}.
      </p>
      <ul className="mt-2 space-y-1">
        {schedule.sources.map((s) => (
          <li key={s.url + s.label}><a href={s.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-start gap-1 text-navy-600 underline decoration-volt-400 underline-offset-2 hover:text-navy-900">{s.label} <External className="mt-0.5 h-3.5 w-3.5 flex-none" /></a></li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-navy-500">
        {schedule.validation.status === "verified" ? `Checked against ${schedule.validation.checkedAgainst}. ` : `${schedule.validation.note} `}
        This is an estimate, not an official bill. Your DISCOM's bill is final.
      </p>
    </section>
  );
}
