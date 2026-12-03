export interface Comparison {
  unitsDiff: number;
  billDiff: number;
  unitsPct: number | null;
  billPct: number | null;
}

/** Second month against the first. Percentages are null when the first month is 0 (no base to compare with). */
export function compareMonths(a: { units: number; bill: number }, b: { units: number; bill: number }): Comparison {
  const p = (from: number, to: number) => (from === 0 ? null : ((to - from) / from) * 100);
  return {
    unitsDiff: b.units - a.units,
    billDiff: Math.round((b.bill - a.bill) * 100) / 100,
    unitsPct: p(a.units, b.units),
    billPct: p(a.bill, b.bill),
  };
}
