// Solar estimates. Every input that isn't the user's own (generation per kW, export credit) is an explicit,
// editable assumption shown on the page.
export interface SolarInput {
  monthlyUnits: number;
  /** kWh generated per kW of panels per day. */
  genPerKwPerDay: number;
  /** Panel capacity in kW; when missing, the size that covers the monthly units is suggested. */
  systemKw?: number | null;
  daysPerMonth?: number;
}

export interface SolarEstimate {
  suggestedKw: number;
  systemKw: number;
  monthlyGeneration: number;
  unitsOffset: number;
  unitsRemaining: number;
  surplusUnits: number;
}

/** Rounded up to the next 0.5 kW, the step installers usually quote in. */
export const roundUpHalf = (kw: number) => Math.ceil(kw * 2) / 2;

export function estimateSolar(i: SolarInput): SolarEstimate | null {
  const days = i.daysPerMonth ?? 30;
  if (!(i.monthlyUnits >= 0) || !(i.genPerKwPerDay > 0)) return null;
  const perKwMonth = i.genPerKwPerDay * days;
  const suggestedKw = i.monthlyUnits === 0 ? 0 : roundUpHalf(i.monthlyUnits / perKwMonth);
  const systemKw = i.systemKw && i.systemKw > 0 ? i.systemKw : suggestedKw;
  const monthlyGeneration = systemKw * perKwMonth;
  const unitsOffset = Math.min(i.monthlyUnits, monthlyGeneration);
  return {
    suggestedKw,
    systemKw,
    monthlyGeneration,
    unitsOffset,
    unitsRemaining: Math.max(0, i.monthlyUnits - monthlyGeneration),
    surplusUnits: Math.max(0, monthlyGeneration - i.monthlyUnits),
  };
}

/** Simple payback in years: net cost ÷ yearly savings. null when there are no savings to pay it back. */
export function paybackYears(netCost: number, monthlySavings: number): number | null {
  if (!(netCost >= 0) || !(monthlySavings > 0)) return null;
  return netCost / (monthlySavings * 12);
}
