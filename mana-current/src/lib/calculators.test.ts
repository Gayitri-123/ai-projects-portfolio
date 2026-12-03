import { monthlyKwh, totalKwh } from "./appliances";
import { estimateSolar, paybackYears, roundUpHalf } from "./solar";
import { compareMonths } from "./compare";
import { unitsBucket } from "./analytics";

describe("appliance consumption", () => {
  it("watts × count × hours × days ÷ 1000", () => {
    expect(monthlyKwh({ watts: 1500, count: 1, hoursPerDay: 6, daysPerMonth: 30 })).toBe(270);
    expect(monthlyKwh({ watts: 9, count: 8, hoursPerDay: 6, daysPerMonth: 30 })).toBeCloseTo(12.96);
  });
  it("caps hours at 24 and days at 31, and ignores bad input", () => {
    expect(monthlyKwh({ watts: 100, count: 1, hoursPerDay: 30, daysPerMonth: 40 })).toBe(74.4);
    expect(monthlyKwh({ watts: -5, count: 1, hoursPerDay: 1, daysPerMonth: 1 })).toBe(0);
  });
  it("sums rows", () => {
    expect(totalKwh([
      { id: "a", name: "a", watts: 1000, count: 1, hoursPerDay: 1, daysPerMonth: 30 },
      { id: "b", name: "b", watts: 500, count: 2, hoursPerDay: 1, daysPerMonth: 30 },
    ])).toBe(60);
  });
});

describe("solar", () => {
  it("suggests a size that covers the month, rounded up to 0.5 kW", () => {
    const e = estimateSolar({ monthlyUnits: 300, genPerKwPerDay: 4 })!;
    expect(e.suggestedKw).toBe(2.5); // 300 / 120 = 2.5
    expect(e.monthlyGeneration).toBe(300);
    expect(e.unitsRemaining).toBe(0);
    expect(roundUpHalf(2.51)).toBe(3);
  });
  it("uses the system size given and reports what is left", () => {
    const e = estimateSolar({ monthlyUnits: 300, genPerKwPerDay: 4, systemKw: 1 })!;
    expect(e.unitsOffset).toBe(120);
    expect(e.unitsRemaining).toBe(180);
  });
  it("payback needs savings", () => {
    expect(paybackYears(120000, 1000)).toBe(10);
    expect(paybackYears(120000, 0)).toBeNull();
  });
});

describe("bill comparison", () => {
  it("differences and percentages", () => {
    expect(compareMonths({ units: 200, bill: 1000 }, { units: 250, bill: 1500 })).toEqual({ unitsDiff: 50, billDiff: 500, unitsPct: 25, billPct: 50 });
  });
  it("no percentage against a zero month", () => {
    expect(compareMonths({ units: 0, bill: 0 }, { units: 10, bill: 50 }).unitsPct).toBeNull();
  });
});

describe("analytics never keep exact readings", () => {
  it.each([[0, "0-50"], [50, "0-50"], [51, "51-100"], [999, "501-1000"], [5000, "1000+"], [null, null]])("%s → %s", (u, b) => {
    expect(unitsBucket(u as number | null)).toBe(b);
  });
});
