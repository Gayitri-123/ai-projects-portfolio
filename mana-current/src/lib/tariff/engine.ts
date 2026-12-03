import type { Band, BillInput, BillLine, BillResult, Category, SlabGroup, SlabLine, TariffSchedule } from "./types";

// All money is computed in whole paise (integers) and converted back to rupees at the end, so slab sums never
// pick up floating-point drift (0.1 + 0.2 style errors).
const toPaise = (rupees: number) => Math.round(rupees * 100);
const toRupees = (paise: number) => paise / 100;

export const KW_PER_HP = 0.746;

/** First band whose upper bound fits `q` (bands are in ascending order; null = no limit). */
export function pickBand(bands: Band[], q: number): Band | undefined {
  return bands.find((b) => b.upto === null || q <= b.upto);
}

/** The slab group that applies to this month's units: the first whose maxUnits fits. */
export function pickGroup(groups: SlabGroup[], units: number): SlabGroup | undefined {
  return groups.find((g) => g.maxUnits === null || units <= g.maxUnits);
}

/** Telescopic billing: each slab charges only the units that fall inside it. */
export function telescopic(group: SlabGroup, units: number): { lines: SlabLine[]; paise: number } {
  const lines: SlabLine[] = [];
  let paise = 0;
  let from = 0;
  for (const slab of group.slabs) {
    if (units <= from) break;
    const to = slab.upto === null ? units : Math.min(units, slab.upto);
    const inSlab = to - from;
    if (inSlab > 0) {
      const amountPaise = Math.round(inSlab * toPaise(slab.rate));
      paise += amountPaise;
      lines.push({ from: from + 1, to, units: inSlab, rate: slab.rate, amount: toRupees(amountPaise) });
    }
    if (slab.upto === null) break;
    from = slab.upto;
  }
  return { lines, paise };
}

const fmt = (n: number) => n.toLocaleString("en-IN", { maximumFractionDigits: 2 });

export function findCategory(schedule: TariffSchedule, id: string): Category | undefined {
  return schedule.categories.find((c) => c.id === id);
}

/** Calculate an estimated bill. Never guesses a rate: anything missing from the schedule is an error. */
export function calculateBill(schedule: TariffSchedule, input: BillInput): BillResult {
  const category = findCategory(schedule, input.categoryId);
  if (!category) return { ok: false, reason: "Tariff data for this consumer category is not available." };
  const units = input.units;
  if (!Number.isFinite(units) || units < 0) return { ok: false, reason: "Enter the units consumed (0 or more)." };
  if (!Number.isInteger(units)) return { ok: false, reason: "Enter whole units, as printed on your meter reading." };
  if (units > 1_000_000) return { ok: false, reason: "That is more than a low-tension service can consume in a month." };
  if (!category.phases.includes(input.phase)) return { ok: false, reason: `${category.name} is not supplied on ${input.phase}-phase.` };

  const assumptions: string[] = [];
  const warnings: string[] = [];
  let load = input.loadKw ?? null;
  if (load !== null && (!Number.isFinite(load) || load <= 0)) return { ok: false, reason: "Sanctioned load must be more than 0 kW." };
  if (load === null && category.fixed.basis !== "none") {
    load = 1;
    assumptions.push("No sanctioned load was entered, so 1 kW was assumed for the fixed charge. Enter the load from your bill for an exact figure.");
  }
  load = load ?? 0;
  if (input.phase === "single" && category.singlePhaseMaxKw && load > category.singlePhaseMaxKw) {
    warnings.push(`Single-phase supply is only given up to ${category.singlePhaseMaxKw} kW; a ${fmt(load)} kW service would normally be three-phase.`);
  }

  const group = pickGroup(category.energy.groups, units);
  if (!group || group.slabs.length === 0) return { ok: false, reason: "Tariff slabs for this consumption are not available." };

  // Energy charges
  const energy = telescopic(group, units);
  let energyPaise = energy.paise;
  const lines: BillLine[] = [];
  lines.push({
    key: "energy",
    label: "Energy charges",
    amount: toRupees(energyPaise),
    detail: energy.lines.length ? `${group.label}, ${units} units` : "No units consumed",
  });

  // Minimum energy charge (only when the order specifies one for this category and phase)
  const min = category.minimum ? (input.phase === "single" ? category.minimum.singlePhase : category.minimum.threePhase) : null;
  if (min !== null && min !== undefined && energyPaise < toPaise(min)) {
    const topUp = toPaise(min) - energyPaise;
    lines.push({
      key: "minimum",
      label: `${category.minimum!.label} top-up`,
      amount: toRupees(topUp),
      detail: `Energy charges are below the ${input.phase}-phase minimum of Rs ${fmt(min)}, so the difference is added.`,
    });
    energyPaise += topUp;
  }

  // Fixed charges
  let fixedPaise = 0;
  if (category.fixed.basis !== "none") {
    const rateBand = pickBand(category.fixed.rateByUnits, units);
    if (!rateBand) return { ok: false, reason: "Fixed-charge data for this consumption is not available." };
    const billedLoad = category.fixed.loadRounding === "ceil" ? Math.ceil(load) : load;
    const quantity = category.fixed.basis === "per_hp" ? billedLoad / KW_PER_HP : billedLoad;
    const unitLabel = category.fixed.basis === "per_hp" ? "HP" : "kW";
    const excess = category.fixed.excess;
    if (excess && billedLoad > excess.aboveKw) {
      fixedPaise = Math.round(excess.aboveKw * toPaise(rateBand.value)) + Math.round((billedLoad - excess.aboveKw) * toPaise(excess.rate));
      lines.push({
        key: "fixed",
        label: "Fixed charges",
        amount: toRupees(fixedPaise),
        detail: `${excess.aboveKw} kW × Rs ${fmt(rateBand.value)} + ${fmt(billedLoad - excess.aboveKw)} kW × Rs ${fmt(excess.rate)} (load above ${excess.aboveKw} kW)`,
      });
    } else {
      fixedPaise = Math.round(quantity * toPaise(rateBand.value));
      lines.push({
        key: "fixed",
        label: "Fixed charges",
        amount: toRupees(fixedPaise),
        detail: `${fmt(Number(quantity.toFixed(3)))} ${unitLabel} × Rs ${fmt(rateBand.value)} per ${unitLabel}${category.fixed.loadRounding === "ceil" && billedLoad !== load ? ` (${fmt(load)} kW rounded up: "per kW and part thereof")` : ""}`,
      });
    }
  }

  // Customer charges
  let customerPaise = 0;
  if (category.customer.basis !== "none") {
    const q = category.customer.basis === "by_load_hp" ? load / KW_PER_HP : units;
    const band = pickBand(category.customer.bands, q);
    if (!band) {
      return { ok: false, reason: category.customer.basis === "by_load_hp"
        ? `Customer charges for a ${fmt(Number(q.toFixed(1)))} HP load are not in the tariff order for this category (it may be a high-tension service).`
        : "Customer-charge data for this consumption is not available." };
    }
    customerPaise = toPaise(band.value);
    const basisText = category.customer.basis === "by_units" ? `for ${units} units in the month`
      : category.customer.basis === "by_load_hp" ? `for a ${fmt(Number(q.toFixed(1)))} HP load` : "per month";
    lines.push({ key: "customer", label: "Customer charges", amount: band.value, detail: `Rs ${fmt(band.value)} ${basisText}` });
  }

  // Electricity duty: only with an official rate in the schedule
  let dutyPaise = 0;
  if (schedule.duty.status === "per_unit") {
    dutyPaise = Math.round(units * toPaise(schedule.duty.rate));
    lines.push({ key: "duty", label: "Electricity duty", amount: toRupees(dutyPaise), detail: `${units} units × Rs ${fmt(schedule.duty.rate)} (${schedule.duty.source})` });
  }

  if (category.verification === "partial") {
    for (const n of category.notes.filter((x) => x.startsWith("ASSUMPTION"))) assumptions.push(n.replace(/^ASSUMPTION:\s*/, ""));
  }
  const notIncluded = [
    ...(schedule.duty.status === "not_included" ? [{ label: "Electricity duty", status: "not_included" as const, note: schedule.duty.note }] : []),
    ...schedule.otherCharges,
  ];

  const totalPaise = energyPaise + fixedPaise + customerPaise + dutyPaise;
  return {
    ok: true,
    schedule: { id: schedule.id, state: schedule.state, fy: schedule.fy, effectiveFrom: schedule.effectiveFrom, effectiveTo: schedule.effectiveTo, validation: schedule.validation },
    category: { id: category.id, code: category.code, name: category.name, verification: category.verification },
    units,
    billingUnit: category.billingUnit[input.phase],
    group: { id: group.id, label: group.label },
    slabs: energy.lines,
    lines,
    notIncluded,
    total: toRupees(totalPaise),
    roundedTotal: Math.round(totalPaise / 100),
    loadKwUsed: load,
    assumptions,
    warnings,
  };
}

/**
 * Which schedule is in force on a date (YYYY-MM-DD) for a state, and optionally a DISCOM. A DISCOM with its own
 * tariff gets its own schedule listing only that DISCOM. Returns undefined when none covers it.
 */
export function scheduleFor(schedules: TariffSchedule[], state: string, date: string, discom?: string): TariffSchedule | undefined {
  return schedules
    .filter((s) => s.state === state && s.effectiveFrom <= date && (s.effectiveTo === null || date <= s.effectiveTo))
    .filter((s) => !discom || s.discoms.some((d) => d.code === discom))
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom))[0];
}
