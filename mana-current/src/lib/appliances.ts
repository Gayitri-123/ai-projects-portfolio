// Starting values for the appliance calculator. They are typical figures, not ratings for any specific model:
// every value is editable, and the page asks people to use the wattage on their appliance's label.
export interface ApplianceRow {
  id: string;
  name: string;
  watts: number;
  count: number;
  hoursPerDay: number;
  daysPerMonth: number;
}

export const APPLIANCE_PRESETS: Omit<ApplianceRow, "id">[] = [
  { name: "Air Conditioner (1.5 ton)", watts: 1500, count: 1, hoursPerDay: 6, daysPerMonth: 30 },
  { name: "Refrigerator (average running draw)", watts: 60, count: 1, hoursPerDay: 24, daysPerMonth: 30 },
  { name: "Television", watts: 100, count: 1, hoursPerDay: 5, daysPerMonth: 30 },
  { name: "Washing Machine", watts: 500, count: 1, hoursPerDay: 1, daysPerMonth: 15 },
  { name: "Water Heater (geyser)", watts: 2000, count: 1, hoursPerDay: 0.5, daysPerMonth: 30 },
  { name: "Ceiling Fan", watts: 75, count: 3, hoursPerDay: 12, daysPerMonth: 30 },
  { name: "Water Pump (1 HP)", watts: 750, count: 1, hoursPerDay: 1, daysPerMonth: 30 },
  { name: "LED Light", watts: 9, count: 8, hoursPerDay: 6, daysPerMonth: 30 },
];

/** Monthly kWh for one row: watts × count × hours × days ÷ 1000. */
export function monthlyKwh(r: Pick<ApplianceRow, "watts" | "count" | "hoursPerDay" | "daysPerMonth">): number {
  const ok = [r.watts, r.count, r.hoursPerDay, r.daysPerMonth].every((n) => Number.isFinite(n) && n >= 0);
  if (!ok) return 0;
  return (r.watts * r.count * Math.min(r.hoursPerDay, 24) * Math.min(r.daysPerMonth, 31)) / 1000;
}

export const totalKwh = (rows: ApplianceRow[]) => rows.reduce((s, r) => s + monthlyKwh(r), 0);
