import type { Band, Category, TariffSchedule } from "./types";

// Checks a schedule before it is used or published, so a typo in the admin editor can't produce a wrong bill.
// Returns a list of problems; an empty list means the schedule is usable.

// Per-unit rates are a few rupees; monthly amounts (fixed, customer, minimum charges) can be a few thousand.
const isRate = (n: unknown) => typeof n === "number" && Number.isFinite(n) && n >= 0 && n < 1000;
const isAmount = (n: unknown) => typeof n === "number" && Number.isFinite(n) && n >= 0 && n < 100000;
const isDate = (s: unknown) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

function checkAscending(bands: { upto: number | null }[], where: string, out: string[]) {
  let last = -1;
  bands.forEach((b, i) => {
    if (b.upto === null) {
      if (i !== bands.length - 1) out.push(`${where}: only the last entry may have no upper limit.`);
      return;
    }
    if (!Number.isFinite(b.upto) || b.upto <= last) out.push(`${where}: limits must increase (entry ${i + 1}).`);
    last = b.upto;
  });
}

function checkBands(bands: Band[], where: string, out: string[], mustBeOpen: boolean) {
  if (!Array.isArray(bands) || bands.length === 0) return out.push(`${where}: at least one entry is needed.`);
  bands.forEach((b, i) => { if (!isAmount(b.value)) out.push(`${where}: entry ${i + 1} has an invalid amount.`); });
  checkAscending(bands, where, out);
  if (mustBeOpen && bands[bands.length - 1].upto !== null) out.push(`${where}: the last entry must have no upper limit.`);
}

function checkCategory(c: Category, out: string[]) {
  const w = `${c.code || c.id}`;
  if (!c.id || !c.name) out.push(`${w}: id and name are required.`);
  if (!["domestic", "commercial", "industrial", "agriculture"].includes(c.group)) out.push(`${w}: unknown consumer group.`);
  if (!c.phases?.length) out.push(`${w}: at least one phase is required.`);
  if (!c.energy?.groups?.length) out.push(`${w}: at least one slab group is required.`);
  c.energy?.groups?.forEach((g, gi) => {
    if (!g.slabs?.length) out.push(`${w} group ${gi + 1}: at least one slab is required.`);
    g.slabs?.forEach((s, si) => { if (!isRate(s.rate)) out.push(`${w} group ${g.id} slab ${si + 1}: invalid rate.`); });
    checkAscending(g.slabs ?? [], `${w} group ${g.id} slabs`, out);
    const last = g.slabs?.[g.slabs.length - 1];
    // A group must cover every unit it can be chosen for.
    if (last && last.upto !== null && (g.maxUnits === null || last.upto < g.maxUnits)) {
      out.push(`${w} group ${g.id}: slabs end at ${last.upto} units but the group applies up to ${g.maxUnits ?? "any number of"} units.`);
    }
  });
  checkAscending((c.energy?.groups ?? []).map((g) => ({ upto: g.maxUnits })), `${w} slab groups`, out);
  if (c.energy?.groups?.length && c.energy.groups[c.energy.groups.length - 1].maxUnits !== null) out.push(`${w}: the last slab group must have no upper limit.`);
  if (c.fixed?.basis !== "none") checkBands(c.fixed?.rateByUnits ?? [], `${w} fixed charge`, out, true);
  if (c.fixed?.excess && (!isAmount(c.fixed.excess.rate) || !(c.fixed.excess.aboveKw > 0))) out.push(`${w}: invalid excess-load fixed charge.`);
  if (c.customer?.basis !== "none") checkBands(c.customer?.bands ?? [], `${w} customer charge`, out, c.customer?.basis !== "by_load_hp");
  if (c.minimum) {
    for (const k of ["singlePhase", "threePhase"] as const) {
      const v = c.minimum[k];
      if (v !== null && !isAmount(v)) out.push(`${w}: invalid ${k} minimum charge.`);
    }
  }
}

export function validateSchedule(s: TariffSchedule): string[] {
  const out: string[] = [];
  if (!s || typeof s !== "object") return ["The schedule is empty."];
  if (!["AP", "TG"].includes(s.state)) out.push("State must be AP or TG.");
  if (!isDate(s.effectiveFrom)) out.push("Effective-from date must be YYYY-MM-DD.");
  if (s.effectiveTo !== null && !isDate(s.effectiveTo)) out.push("Effective-to date must be YYYY-MM-DD or empty.");
  if (isDate(s.effectiveFrom) && s.effectiveTo && isDate(s.effectiveTo) && s.effectiveTo < s.effectiveFrom) out.push("Effective-to is before effective-from.");
  if (!s.order?.url || !/^https?:\/\//.test(s.order.url)) out.push("An official tariff order link is required.");
  if (!s.sources?.length) out.push("At least one official source is required.");
  if (!s.discoms?.length) out.push("At least one DISCOM is required.");
  if (s.duty?.status === "per_unit" && (!isRate(s.duty.rate) || !s.duty.source)) out.push("Electricity duty needs a rate and its official source.");
  if (!s.categories?.length) out.push("At least one consumer category is required.");
  const ids = new Set<string>();
  s.categories?.forEach((c) => {
    if (ids.has(c.id)) out.push(`Duplicate category id ${c.id}.`);
    ids.add(c.id);
    checkCategory(c, out);
  });
  return out;
}
