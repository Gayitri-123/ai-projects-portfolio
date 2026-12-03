// Tariff data model. A TariffSchedule is pure data (from an official tariff order); the engine
// in engine.ts knows nothing about any particular state or rate.

export type StateCode = "AP" | "TG";
export type CategoryGroup = "domestic" | "commercial" | "industrial" | "agriculture";
export type Phase = "single" | "three";

/** One slab of a telescopic table. `upto` is the cumulative unit count where the slab ends; null = no limit. */
export interface Slab {
  upto: number | null;
  rate: number; // Rs per unit
}

/**
 * A set of slabs that applies when the month's units are <= maxUnits (the first group that fits wins).
 * Telangana splits domestic consumers into LT-I(A)/(B)(i)/(B)(ii) this way; Andhra Pradesh has one group.
 */
export interface SlabGroup {
  id: string;
  label: string;
  maxUnits: number | null;
  slabs: Slab[];
}

/** A value that depends on a quantity (units consumed, or load in HP): the first band whose `upto` fits wins. */
export interface Band {
  upto: number | null;
  value: number;
}

export interface FixedCharge {
  basis: "per_kw" | "per_hp" | "none";
  /** "ceil" when the order says "per kW and part thereof"; "exact" when it doesn't say. */
  loadRounding: "ceil" | "exact";
  /** Rs per kW (or HP) per month, chosen by the month's units. */
  rateByUnits: Band[];
  /** A higher rate for load above a threshold (e.g. AP: above 75 kW). */
  excess?: { aboveKw: number; rate: number };
}

export interface CustomerCharge {
  basis: "by_units" | "by_load_hp" | "flat" | "none";
  bands: Band[];
}

export interface MinimumCharge {
  appliesTo: "energy";
  singlePhase: number | null;
  threePhase: number | null;
  label: string;
}

export interface Category {
  id: string;
  code: string;
  name: string;
  group: CategoryGroup;
  description: string;
  phases: Phase[];
  singlePhaseMaxKw?: number;
  billingUnit: Record<Phase, "kWh" | "kVAh">;
  kvahNote?: string;
  energy: { groups: SlabGroup[] };
  fixed: FixedCharge;
  customer: CustomerCharge;
  minimum: MinimumCharge | null;
  source: { pages: string };
  /** "official": every figure and rule is from the order. "partial": some billing rule is an assumption (see notes). */
  verification: "official" | "partial";
  notes: string[];
}

export interface Discom {
  code: string;
  name: string;
  region: string;
}

export interface ChargeNotice {
  label: string;
  status: "not_included";
  note: string;
}

export interface TariffSchedule {
  id: string;
  state: StateCode;
  stateName: string;
  fy: string;
  effectiveFrom: string; // YYYY-MM-DD
  effectiveTo: string | null;
  regulator: string;
  order: { title: string; date: string; url: string };
  sources: { label: string; url: string }[];
  discoms: Discom[];
  /** Electricity duty: only added when an official per-unit rate has been entered. */
  duty: { status: "not_included"; note: string } | { status: "per_unit"; rate: number; note: string; source: string };
  otherCharges: ChargeNotice[];
  validation: { status: "unverified" | "verified"; note: string; checkedAgainst?: string };
  categories: Category[];
}

export interface BillInput {
  categoryId: string;
  phase: Phase;
  units: number;
  /** Contracted / sanctioned load in kW. Optional: when missing, 1 kW is assumed and the result says so. */
  loadKw?: number | null;
}

export interface SlabLine {
  from: number;
  to: number;
  units: number;
  rate: number;
  amount: number;
}

export interface BillLine {
  key: "energy" | "fixed" | "customer" | "duty" | "minimum";
  label: string;
  amount: number;
  detail: string;
}

export type BillResult =
  | {
      ok: true;
      schedule: { id: string; state: StateCode; fy: string; effectiveFrom: string; effectiveTo: string | null; validation: TariffSchedule["validation"] };
      category: { id: string; code: string; name: string; verification: Category["verification"] };
      units: number;
      billingUnit: "kWh" | "kVAh";
      group: { id: string; label: string };
      slabs: SlabLine[];
      lines: BillLine[];
      notIncluded: ChargeNotice[];
      total: number; // exact, in rupees (2 decimals)
      roundedTotal: number; // to the nearest rupee
      loadKwUsed: number;
      assumptions: string[];
      warnings: string[];
    }
  | { ok: false; reason: string };
