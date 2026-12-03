import { calculateBill, pickGroup, scheduleFor, telescopic } from "./engine";
import { validateSchedule } from "./validate";
import type { BillResult, TariffSchedule } from "./types";
import tgJson from "../../data/tariffs/tg-fy2026-27.json";
import apJson from "../../data/tariffs/ap-fy2026-27.json";

const TG = tgJson as TariffSchedule;
const AP = apJson as TariffSchedule;

// Expected amounts below are worked out by hand from the official order rates (not from the engine), e.g.
// TG LT-I 80 units: 50 × 1.95 + 30 × 3.10 = 97.50 + 93.00 = 190.50.

function ok(r: BillResult) {
  if (!r.ok) throw new Error(`expected a bill, got: ${r.reason}`);
  return r;
}
const line = (r: ReturnType<typeof ok>, key: string) => r.lines.find((l) => l.key === key)?.amount;

describe("shipped tariff data", () => {
  it.each([["Telangana", TG], ["Andhra Pradesh", AP]])("%s schedule passes validation", (_n, s) => {
    expect(validateSchedule(s)).toEqual([]);
  });
  it("uses separate tariff structures for the two states", () => {
    expect(TG.categories.map((c) => c.id)).not.toEqual(AP.categories.map((c) => c.id));
    expect(TG.categories[0].energy.groups[0].slabs[0].rate).toBe(1.95);
    expect(AP.categories[0].energy.groups[0].slabs[0].rate).toBe(1.9);
  });
});

describe("Telangana LT-I Domestic (FY 2026-27)", () => {
  const bill = (units: number, loadKw: number | null = 1) => ok(calculateBill(TG, { categoryId: "tg-lt1-domestic", phase: "single", units, loadKw }));

  it("80 units: LT-I(A), two slabs", () => {
    const r = bill(80);
    expect(r.group.id).toBe("LT-I(A)");
    expect(line(r, "energy")).toBe(190.5);
    expect(line(r, "fixed")).toBe(10);
    expect(line(r, "customer")).toBe(70);
    expect(r.total).toBe(270.5);
    expect(r.roundedTotal).toBe(271);
  });
  it("exactly 100 units stays in LT-I(A)", () => {
    const r = bill(100);
    expect(r.group.id).toBe("LT-I(A)");
    expect(line(r, "energy")).toBe(252.5); // 50 × 1.95 + 50 × 3.10
    expect(r.total).toBe(332.5);
  });
  it("101 units moves the whole month to LT-I(B)(i), billed from its own first slab", () => {
    const r = bill(101);
    expect(r.group.id).toBe("LT-I(B)(i)");
    expect(line(r, "energy")).toBe(344.8); // 100 × 3.40 + 1 × 4.80
    expect(line(r, "customer")).toBe(90);
    expect(r.total).toBe(444.8);
  });
  it("150 units: LT-I(B)(i)", () => {
    expect(bill(150).total).toBe(680); // 340 + 240 + fixed 10 + customer 90
  });
  it("250 units: LT-I(B)(ii)", () => {
    const r = bill(250);
    expect(r.group.id).toBe("LT-I(B)(ii)");
    expect(r.slabs.map((s) => [s.from, s.to, s.rate])).toEqual([[1, 200, 5.1], [201, 250, 7.7]]);
    expect(r.total).toBe(1515); // 1020 + 385 + 10 + 100
  });
  it("900 units at 2 kW: every slab, Rs 50/kW fixed above 800 units", () => {
    const r = bill(900, 2);
    expect(line(r, "energy")).toBe(7490); // 1020 + 770 + 900 + 3800 + 1000
    expect(line(r, "fixed")).toBe(100);
    expect(line(r, "customer")).toBe(160);
    expect(r.total).toBe(7750);
  });
  it("800 units keeps the Rs 10/kW fixed charge", () => {
    expect(line(bill(800, 2), "fixed")).toBe(20);
  });
  it("0 units still pays fixed and customer charges", () => {
    const r = bill(0);
    expect(line(r, "energy")).toBe(0);
    expect(r.total).toBe(50);
  });
  it("assumes 1 kW and says so when no load is given", () => {
    const r = bill(80, null);
    expect(r.loadKwUsed).toBe(1);
    expect(r.assumptions.join(" ")).toMatch(/1 kW was assumed/);
  });
  it("does not round a part kW up (the TG order doesn't say to)", () => {
    expect(line(bill(80, 1.5), "fixed")).toBe(15);
  });
  it("lists electricity duty and FSA as not included instead of inventing them", () => {
    const r = bill(80);
    expect(r.lines.some((l) => l.key === "duty")).toBe(false);
    expect(r.notIncluded.map((n) => n.label)).toEqual(expect.arrayContaining(["Electricity duty", "Fuel Surcharge Adjustment (FSA/FCA)"]));
  });
});

describe("Telangana LT-II Commercial", () => {
  const bill = (units: number, phase: "single" | "three", loadKw: number) =>
    ok(calculateBill(TG, { categoryId: "tg-lt2-commercial", phase, units, loadKw }));
  it("40 units single-phase: LT-II(A)", () => {
    expect(bill(40, "single", 1).total).toBe(360); // 280 + fixed 30 + customer 50
  });
  it("5 units single-phase tops energy up to the Rs 50 minimum", () => {
    const r = bill(5, "single", 1);
    expect(line(r, "energy")).toBe(35);
    expect(line(r, "minimum")).toBe(15);
    expect(r.total).toBe(130); // 50 + 30 + 50
  });
  it("400 units three-phase 3 kW: LT-II(B), Rs 100/kW fixed above 300 units", () => {
    const r = bill(400, "three", 3);
    expect(line(r, "energy")).toBe(3870); // 850 + 1980 + 1040
    expect(line(r, "fixed")).toBe(300);
    expect(line(r, "customer")).toBe(120);
    expect(r.total).toBe(4290);
  });
});

describe("Telangana LT-III Industry", () => {
  it("customer charge follows the load in HP", () => {
    const r = ok(calculateBill(TG, { categoryId: "tg-lt3-industry", phase: "three", units: 1000, loadKw: 10 }));
    expect(r.total).toBe(8800); // 7700 + 1000 + 100 (13.4 HP)
    const r2 = ok(calculateBill(TG, { categoryId: "tg-lt3-industry", phase: "three", units: 1000, loadKw: 30 }));
    expect(line(r2, "customer")).toBe(350); // 40.2 HP
  });
  it("refuses a load above the LT customer-charge table instead of guessing", () => {
    const r = calculateBill(TG, { categoryId: "tg-lt3-industry", phase: "three", units: 1000, loadKw: 100 });
    expect(r.ok).toBe(false);
  });
});

describe("Andhra Pradesh Category I(A) Domestic (FY 2026-27)", () => {
  const bill = (units: number, loadKw: number | null = 1) => ok(calculateBill(AP, { categoryId: "ap-cat1a-domestic", phase: "single", units, loadKw }));
  it("200 units at 1.5 kW: telescopic, part kW rounded up", () => {
    const r = bill(200, 1.5);
    expect(line(r, "energy")).toBe(867); // 57 + 135 + 225 + 450
    expect(line(r, "fixed")).toBe(20); // 2 kW × 10 ("per kW and part thereof")
    expect(line(r, "customer")).toBe(50);
    expect(r.total).toBe(937);
  });
  it("30 units: first slab only", () => {
    expect(bill(30).total).toBe(92); // 57 + 10 + 25
  });
  it("500 units: all six slabs, paise-exact", () => {
    const r = bill(500);
    expect(line(r, "energy")).toBe(3523.25); // 57 + 135 + 225 + 600 + 1531.25 + 975
    expect(r.total).toBe(3588.25);
    expect(r.roundedTotal).toBe(3588);
  });
  it("load above 75 kW pays Rs 75/kW on the excess", () => {
    expect(line(bill(100, 80), "fixed")).toBe(1125); // 75 × 10 + 5 × 75
  });
});

describe("Andhra Pradesh Category II(A)(i) Commercial", () => {
  it("three-phase is billed in kVAh with the Rs 200 minimum and flags its assumptions", () => {
    const r = ok(calculateBill(AP, { categoryId: "ap-cat2a-commercial", phase: "three", units: 10, loadKw: 2 }));
    expect(r.billingUnit).toBe("kVAh");
    expect(line(r, "minimum")).toBe(146); // 200 - 54
    expect(r.total).toBe(380); // 200 + 150 + 30
    expect(r.category.verification).toBe("partial");
    expect(r.assumptions.length).toBeGreaterThan(0);
  });
  it("customer charge changes at 50 units", () => {
    const at = (u: number) => line(ok(calculateBill(AP, { categoryId: "ap-cat2a-commercial", phase: "single", units: u, loadKw: 1 })), "customer");
    expect(at(49)).toBe(30);
    expect(at(50)).toBe(40);
    expect(at(101)).toBe(45);
  });
});

describe("Andhra Pradesh agriculture", () => {
  it("free power for non-corporate farmers bills nothing", () => {
    expect(ok(calculateBill(AP, { categoryId: "ap-cat5a-agri-free", phase: "three", units: 500 })).total).toBe(0);
  });
  it("corporate farmers pay energy and the customer charge, with no fixed charge", () => {
    const r = ok(calculateBill(AP, { categoryId: "ap-cat5a-agri-corporate", phase: "three", units: 100 }));
    expect(r.total).toBe(380); // 350 + 30
    expect(r.assumptions).toEqual([]); // no load needed, nothing assumed
  });
});

describe("input checks and missing data", () => {
  it.each([[-1], [10.5], [Number.NaN]])("rejects %s units", (u) => {
    expect(calculateBill(TG, { categoryId: "tg-lt1-domestic", phase: "single", units: u, loadKw: 1 }).ok).toBe(false);
  });
  it("shows a notice for an unknown category instead of a bill", () => {
    const r = calculateBill(TG, { categoryId: "tg-hoardings", phase: "single", units: 10 });
    expect(r).toEqual({ ok: false, reason: expect.stringMatching(/not available/) });
  });
  it("warns when a single-phase load is above 5 kW", () => {
    const r = ok(calculateBill(TG, { categoryId: "tg-lt1-domestic", phase: "single", units: 100, loadKw: 7 }));
    expect(r.warnings[0]).toMatch(/three-phase/);
  });
  it("has no schedule before FY 2026-27 starts, so no bill is made up", () => {
    expect(scheduleFor([TG, AP], "TG", "2026-03-31")).toBeUndefined();
    expect(scheduleFor([TG, AP], "TG", "2026-04-01")?.id).toBe("tg-fy2026-27");
    expect(scheduleFor([TG, AP], "AP", "2027-03-31")?.id).toBe("ap-fy2026-27");
    expect(scheduleFor([TG, AP], "AP", "2027-04-01")).toBeUndefined();
  });
});

describe("building blocks", () => {
  it("telescopic sums each slab separately", () => {
    const g = { id: "g", label: "g", maxUnits: null, slabs: [{ upto: 10, rate: 0.1 }, { upto: null, rate: 0.2 }] };
    expect(telescopic(g, 13).paise).toBe(160); // 10 × 10p + 3 × 20p, no float drift
  });
  it("picks the first group that fits", () => {
    expect(pickGroup(TG.categories[0].energy.groups, 200)?.id).toBe("LT-I(B)(i)");
    expect(pickGroup(TG.categories[0].energy.groups, 201)?.id).toBe("LT-I(B)(ii)");
  });
  it("validation catches a gap in the slabs and a missing order link", () => {
    const broken = structuredClone(TG);
    broken.categories[0].energy.groups[2].slabs[4].upto = 900; // last slab no longer open-ended
    broken.order.url = "";
    const problems = validateSchedule(broken);
    expect(problems.join(" ")).toMatch(/official tariff order link/);
    expect(problems.join(" ")).toMatch(/slabs end at 900/);
  });
});
