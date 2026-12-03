import { useMemo, useState } from "react";
import { supabase } from "../../lib/supabase";
import { validateSchedule } from "../../lib/tariff/validate";
import { calculateBill } from "../../lib/tariff/engine";
import type { Band, Category, Phase, SlabGroup, TariffSchedule } from "../../lib/tariff/types";
import { inr } from "../../lib/format";

interface Props {
  base: TariffSchedule;
  scheduleKey: string;
  isNew: boolean;
  nextVersion: number;
  existingKeys: string[];
  onCancel: () => void;
  onSaved: (message: string) => void;
}

const numOrNull = (v: string) => (v.trim() === "" ? null : Number(v));
const blankCategory = (): Category => ({
  id: "", code: "", name: "", group: "domestic", description: "", phases: ["single", "three"], singlePhaseMaxKw: 5,
  billingUnit: { single: "kWh", three: "kWh" },
  energy: { groups: [{ id: "", label: "", maxUnits: null, slabs: [{ upto: null, rate: 0 }] }] },
  fixed: { basis: "per_kw", loadRounding: "exact", rateByUnits: [{ upto: null, value: 0 }] },
  customer: { basis: "flat", bands: [{ upto: null, value: 0 }] },
  minimum: null, source: { pages: "" }, verification: "official", notes: [],
});

export default function ScheduleEditor({ base, scheduleKey, isNew, nextVersion, existingKeys, onCancel, onSaved }: Props) {
  const [s, setS] = useState<TariffSchedule>(base);
  const [key, setKey] = useState(scheduleKey);
  const [note, setNote] = useState("");
  const [raw, setRaw] = useState<string | null>(null);
  const [rawError, setRawError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  const edit = (fn: (d: TariffSchedule) => void) => setS((prev) => { const d = structuredClone(prev); fn(d); return d; });
  const problems = useMemo(() => {
    const p = validateSchedule(s);
    if (isNew && !/^[a-z0-9-]{3,60}$/.test(key)) p.unshift("Schedule key must be 3-60 lowercase letters, digits or dashes (e.g. tg-fy2027-28).");
    if (isNew && existingKeys.includes(key)) p.unshift("That schedule key already exists; edit it instead.");
    if (s.id !== key) p.push(`The schedule id inside the data (${s.id || "empty"}) must match the key (${key || "empty"}).`);
    return p;
  }, [s, key, isNew, existingKeys]);

  async function save() {
    if (problems.length || !note.trim()) return;
    setSaving(true); setSaveError("");
    const { data: user } = await supabase!.auth.getUser();
    const { error } = await supabase!.from("tariff_versions").insert({
      schedule_key: key, state: s.state, version: isNew ? 1 : nextVersion, data: s,
      effective_from: s.effectiveFrom, effective_to: s.effectiveTo, order_url: s.order.url,
      status: "draft", change_note: note.trim(), created_by: user.user?.id,
    });
    setSaving(false);
    if (error) { setSaveError(error.message); return; }
    onSaved(`Saved ${key} v${isNew ? 1 : nextVersion} as a draft. Publish it to make it live.`);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{isNew ? "New tariff schedule" : `Edit ${scheduleKey}`} <span className="text-base font-normal text-navy-500">(saves as v{isNew ? 1 : nextVersion}, draft)</span></h1>
          <p className="text-sm text-navy-600">Enter figures exactly as printed in the official order, and note the page for each category.</p>
        </div>
        <div className="flex gap-2">
          <button className="btn-ghost" onClick={onCancel}>Cancel</button>
          <button className="btn-ghost" onClick={() => { setRaw(raw === null ? JSON.stringify(s, null, 2) : null); setRawError(""); }}>{raw === null ? "Edit raw JSON" : "Back to form"}</button>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          {raw !== null ? (
            <div className="card space-y-3 p-5">
              <textarea className="input h-[60vh] font-mono text-xs" spellCheck={false} value={raw} onChange={(e) => setRaw(e.target.value)} />
              {rawError && <p className="text-sm text-red-700">{rawError}</p>}
              <button className="btn-primary" onClick={() => { try { setS(JSON.parse(raw)); setRaw(null); } catch (e) { setRawError(`Invalid JSON: ${(e as Error).message}`); } }}>Apply JSON</button>
            </div>
          ) : (
            <>
              <Section title="Schedule">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Text label="Schedule key" value={key} disabled={!isNew} onChange={(v) => { setKey(v); edit((d) => { d.id = v; }); }} hint="e.g. tg-fy2027-28" />
                  <div>
                    <label className="label">State</label>
                    <select className="input" value={s.state} disabled={!isNew} onChange={(e) => edit((d) => { d.state = e.target.value as "AP" | "TG"; d.stateName = e.target.value === "AP" ? "Andhra Pradesh" : "Telangana"; })}>
                      <option value="AP">Andhra Pradesh</option><option value="TG">Telangana</option>
                    </select>
                  </div>
                  <Text label="Financial year" value={s.fy} onChange={(v) => edit((d) => { d.fy = v; })} hint="e.g. FY 2027-28" />
                  <Text label="Effective from" type="date" value={s.effectiveFrom} onChange={(v) => edit((d) => { d.effectiveFrom = v; })} />
                  <Text label="Effective to" type="date" value={s.effectiveTo ?? ""} onChange={(v) => edit((d) => { d.effectiveTo = v || null; })} hint="Empty = until replaced" />
                  <Text label="Regulator" value={s.regulator} onChange={(v) => edit((d) => { d.regulator = v; })} />
                  <Text label="Order title" value={s.order.title} onChange={(v) => edit((d) => { d.order.title = v; })} />
                  <Text label="Order date" value={s.order.date} onChange={(v) => edit((d) => { d.order.date = v; })} hint="YYYY-MM-DD" />
                  <Text label="Official order link" value={s.order.url} onChange={(v) => edit((d) => { d.order.url = v; })} />
                </div>
                <div className="mt-4 grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="label">Validation</label>
                    <select className="input" value={s.validation.status} onChange={(e) => edit((d) => { d.validation.status = e.target.value as "verified" | "unverified"; })}>
                      <option value="unverified">Not yet checked against a real bill</option>
                      <option value="verified">Checked against official sample bills</option>
                    </select>
                  </div>
                  <Text label={s.validation.status === "verified" ? "Checked against" : "Validation note"} value={s.validation.status === "verified" ? s.validation.checkedAgainst ?? "" : s.validation.note}
                    onChange={(v) => edit((d) => { if (d.validation.status === "verified") d.validation.checkedAgainst = v; else d.validation.note = v; })} />
                  <div>
                    <label className="label">Electricity duty</label>
                    <select className="input" value={s.duty.status} onChange={(e) => edit((d) => {
                      d.duty = e.target.value === "per_unit" ? { status: "per_unit", rate: 0, note: "", source: "" } : { status: "not_included", note: "Not stated in the tariff order, so not added." };
                    })}>
                      <option value="not_included">Not included</option><option value="per_unit">Per unit (official rate)</option>
                    </select>
                  </div>
                </div>
                {s.duty.status === "per_unit" && (
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <Num label="Duty (Rs per unit)" value={s.duty.rate} onChange={(v) => edit((d) => { if (d.duty.status === "per_unit") d.duty.rate = v ?? 0; })} />
                    <Text label="Official source for the duty rate" value={s.duty.source} onChange={(v) => edit((d) => { if (d.duty.status === "per_unit") d.duty.source = v; })} />
                  </div>
                )}
              </Section>

              <Section title="Sources">
                <ListEditor items={s.sources} blank={{ label: "", url: "" }} onChange={(v) => edit((d) => { d.sources = v; })}
                  render={(it, set) => (<div className="grid flex-1 gap-2 sm:grid-cols-2"><input className="input" placeholder="Label (document, table, pages)" value={it.label} onChange={(e) => set({ ...it, label: e.target.value })} /><input className="input" placeholder="https://" value={it.url} onChange={(e) => set({ ...it, url: e.target.value })} /></div>)} />
              </Section>

              <Section title="DISCOMs">
                <ListEditor items={s.discoms} blank={{ code: "", name: "", region: "" }} onChange={(v) => edit((d) => { d.discoms = v; })}
                  render={(it, set) => (<div className="grid flex-1 gap-2 sm:grid-cols-3"><input className="input" placeholder="Code" value={it.code} onChange={(e) => set({ ...it, code: e.target.value.toUpperCase() })} /><input className="input" placeholder="Name" value={it.name} onChange={(e) => set({ ...it, name: e.target.value })} /><input className="input" placeholder="Region" value={it.region} onChange={(e) => set({ ...it, region: e.target.value })} /></div>)} />
                <p className="hint mt-2">A DISCOM with a different tariff gets its own schedule listing only that DISCOM.</p>
              </Section>

              <Section title="Charges not included in estimates">
                <ListEditor items={s.otherCharges} blank={{ label: "", status: "not_included" as const, note: "" }} onChange={(v) => edit((d) => { d.otherCharges = v; })}
                  render={(it, set) => (<div className="grid flex-1 gap-2 sm:grid-cols-[1fr_2fr]"><input className="input" placeholder="Charge" value={it.label} onChange={(e) => set({ ...it, label: e.target.value })} /><input className="input" placeholder="Why it isn't included" value={it.note} onChange={(e) => set({ ...it, note: e.target.value })} /></div>)} />
              </Section>

              <Section title="Consumer categories">
                <div className="space-y-3">
                  {s.categories.map((c, ci) => (
                    <div key={ci} className="rounded-xl border border-navy-100">
                      <button type="button" className="flex w-full items-center justify-between p-4 text-left" onClick={() => setOpen(open === `${ci}` ? null : `${ci}`)}>
                        <span className="font-semibold">{c.code || "New category"}: {c.name} <span className="ml-1 text-xs font-normal text-navy-500">{c.group}</span></span>
                        <span className="text-sm text-navy-500">{open === `${ci}` ? "Close" : "Edit"}</span>
                      </button>
                      {open === `${ci}` && (
                        <CategoryEditor c={c} onChange={(nc) => edit((d) => { d.categories[ci] = nc; })}
                          onRemove={() => { if (confirm(`Remove ${c.code}?`)) { edit((d) => { d.categories.splice(ci, 1); }); setOpen(null); } }} />
                      )}
                    </div>
                  ))}
                  <button className="btn-ghost" onClick={() => { edit((d) => { d.categories.push(blankCategory()); }); setOpen(`${s.categories.length}`); }}>+ Add category</button>
                </div>
              </Section>
            </>
          )}
        </div>

        <aside className="space-y-5 xl:sticky xl:top-6 xl:h-fit">
          <div className="card p-5">
            <h2 className="font-bold">Checks</h2>
            {problems.length === 0 ? <p className="mt-2 text-sm text-volt-700">No problems found.</p> : (
              <ul className="mt-2 max-h-64 list-disc space-y-1 overflow-y-auto pl-5 text-sm text-red-700">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
            )}
          </div>
          <TestCalc schedule={s} disabled={problems.length > 0} />
          <div className="card space-y-3 p-5">
            <label className="label" htmlFor="change-note">What changed, and from which document?</label>
            <textarea id="change-note" rows={3} className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. FY 2027-28 rates from TGERC order dated …, Table …" />
            {saveError && <p className="text-sm text-red-700">{saveError}</p>}
            <button className="btn-primary w-full" disabled={saving || problems.length > 0 || !note.trim()} onClick={save}>{saving ? "Saving…" : "Save as draft"}</button>
            <p className="hint">Drafts aren't visible on the site until published.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}

function TestCalc({ schedule, disabled }: { schedule: TariffSchedule; disabled: boolean }) {
  const [cid, setCid] = useState("");
  const [units, setUnits] = useState("150");
  const [load, setLoad] = useState("1");
  const [phase, setPhase] = useState<Phase>("single");
  const id = cid || schedule.categories[0]?.id || "";
  const r = disabled || !id ? null : calculateBill(schedule, { categoryId: id, phase, units: Number(units), loadKw: numOrNull(load) });
  return (
    <div className="card space-y-3 p-5">
      <h2 className="font-bold">Test calculation</h2>
      <select className="input" value={id} onChange={(e) => setCid(e.target.value)}>
        {schedule.categories.map((c) => <option key={c.id} value={c.id}>{c.code}: {c.name}</option>)}
      </select>
      <div className="grid grid-cols-3 gap-2">
        <input aria-label="Units" className="input" value={units} onChange={(e) => setUnits(e.target.value.replace(/[^0-9]/g, ""))} />
        <input aria-label="Load kW" className="input" value={load} onChange={(e) => setLoad(e.target.value.replace(/[^0-9.]/g, ""))} />
        <select aria-label="Phase" className="input" value={phase} onChange={(e) => setPhase(e.target.value as Phase)}><option value="single">1φ</option><option value="three">3φ</option></select>
      </div>
      {disabled && <p className="text-sm text-navy-500">Fix the problems above to test.</p>}
      {r && !r.ok && <p className="text-sm text-red-700">{r.reason}</p>}
      {r?.ok && (
        <div className="text-sm">
          {r.lines.map((l) => <div key={l.key} className="flex justify-between"><span className="text-navy-600">{l.label}</span><span>{inr(l.amount)}</span></div>)}
          <div className="mt-1 flex justify-between border-t border-navy-100 pt-1 font-bold"><span>Total</span><span>{inr(r.total)}</span></div>
          <p className="hint">Compare with an official sample bill before publishing.</p>
        </div>
      )}
    </div>
  );
}

function CategoryEditor({ c, onChange, onRemove }: { c: Category; onChange: (c: Category) => void; onRemove: () => void }) {
  const up = (fn: (d: Category) => void) => { const d = structuredClone(c); fn(d); onChange(d); };
  return (
    <div className="space-y-5 border-t border-navy-100 p-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Text label="Id" value={c.id} onChange={(v) => up((d) => { d.id = v; })} hint="e.g. tg-lt1-domestic" />
        <Text label="Code" value={c.code} onChange={(v) => up((d) => { d.code = v; })} />
        <Text label="Name" value={c.name} onChange={(v) => up((d) => { d.name = v; })} />
        <div>
          <label className="label">Group</label>
          <select className="input" value={c.group} onChange={(e) => up((d) => { d.group = e.target.value as Category["group"]; })}>
            <option value="domestic">Domestic</option><option value="commercial">Commercial</option><option value="industrial">Industrial</option><option value="agriculture">Agriculture</option>
          </select>
        </div>
      </div>
      <Text label="Description" value={c.description} onChange={(v) => up((d) => { d.description = v; })} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <span className="label">Phases</span>
          {(["single", "three"] as Phase[]).map((p) => (
            <label key={p} className="mr-4 inline-flex items-center gap-1.5 text-sm"><input type="checkbox" checked={c.phases.includes(p)} onChange={(e) => up((d) => { d.phases = e.target.checked ? [...new Set([...d.phases, p])] : d.phases.filter((x) => x !== p); })} />{p}</label>
          ))}
        </div>
        {(["single", "three"] as Phase[]).map((p) => (
          <div key={p}>
            <label className="label">Billing unit ({p})</label>
            <select className="input" value={c.billingUnit[p]} onChange={(e) => up((d) => { d.billingUnit[p] = e.target.value as "kWh" | "kVAh"; })}><option>kWh</option><option>kVAh</option></select>
          </div>
        ))}
        <Num label="Single-phase max kW" value={c.singlePhaseMaxKw ?? null} onChange={(v) => up((d) => { d.singlePhaseMaxKw = v ?? undefined; })} />
      </div>

      <div>
        <h4 className="mb-2 text-sm font-semibold">Energy charges: slab groups</h4>
        <p className="hint mb-2">The first group whose "applies up to" covers the month's units is used, billed telescopically from its first slab. Slab limits are cumulative units within the group.</p>
        {c.energy.groups.map((g, gi) => (
          <GroupEditor key={gi} g={g} onChange={(ng) => up((d) => { d.energy.groups[gi] = ng; })} onRemove={c.energy.groups.length > 1 ? () => up((d) => { d.energy.groups.splice(gi, 1); }) : undefined} />
        ))}
        <button className="btn-ghost mt-2 py-2" onClick={() => up((d) => { d.energy.groups.push({ id: "", label: "", maxUnits: null, slabs: [{ upto: null, rate: 0 }] }); })}>+ Add group</button>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div>
          <h4 className="mb-2 text-sm font-semibold">Fixed charges</h4>
          <div className="grid gap-2 sm:grid-cols-2">
            <select className="input" value={c.fixed.basis} onChange={(e) => up((d) => { d.fixed.basis = e.target.value as Category["fixed"]["basis"]; })}>
              <option value="per_kw">Per kW per month</option><option value="per_hp">Per HP per month</option><option value="none">None</option>
            </select>
            <select className="input" value={c.fixed.loadRounding} onChange={(e) => up((d) => { d.fixed.loadRounding = e.target.value as "ceil" | "exact"; })}>
              <option value="exact">Load as entered</option><option value="ceil">Round part kW up ("part thereof")</option>
            </select>
          </div>
          {c.fixed.basis !== "none" && <BandEditor bands={c.fixed.rateByUnits} qty="units/month" onChange={(b) => up((d) => { d.fixed.rateByUnits = b; })} />}
        </div>
        <div>
          <h4 className="mb-2 text-sm font-semibold">Customer charges</h4>
          <select className="input" value={c.customer.basis} onChange={(e) => up((d) => { d.customer.basis = e.target.value as Category["customer"]["basis"]; if (d.customer.basis !== "none" && !d.customer.bands.length) d.customer.bands = [{ upto: null, value: 0 }]; })}>
            <option value="by_units">By units consumed</option><option value="by_load_hp">By load (HP)</option><option value="flat">Flat per month</option><option value="none">None</option>
          </select>
          {c.customer.basis !== "none" && <BandEditor bands={c.customer.bands} qty={c.customer.basis === "by_load_hp" ? "HP" : "units/month"} onChange={(b) => up((d) => { d.customer.bands = b; })} />}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!c.minimum} onChange={(e) => up((d) => { d.minimum = e.target.checked ? { appliesTo: "energy", singlePhase: 0, threePhase: 0, label: "Monthly minimum energy charges" } : null; })} />Monthly minimum energy charge</label>
        {c.minimum && <Num label="Single phase (Rs)" value={c.minimum.singlePhase} onChange={(v) => up((d) => { d.minimum!.singlePhase = v; })} />}
        {c.minimum && <Num label="Three phase (Rs)" value={c.minimum.threePhase} onChange={(v) => up((d) => { d.minimum!.threePhase = v; })} />}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Text label="Source pages in the order" value={c.source.pages} onChange={(v) => up((d) => { d.source.pages = v; })} />
        <div>
          <label className="label">Verification</label>
          <select className="input" value={c.verification} onChange={(e) => up((d) => { d.verification = e.target.value as "official" | "partial"; })}>
            <option value="official">Every figure and rule from the order</option><option value="partial">Includes assumptions (see notes)</option>
          </select>
        </div>
      </div>
      <div>
        <label className="label">Notes (one per line; start a line with "ASSUMPTION:" to show it with every result)</label>
        <textarea className="input" rows={4} value={c.notes.join("\n")} onChange={(e) => up((d) => { d.notes = e.target.value.split("\n").filter((x) => x.trim()); })} />
      </div>
      <button className="text-sm font-medium text-red-700 hover:underline" onClick={onRemove}>Remove category</button>
    </div>
  );
}

function GroupEditor({ g, onChange, onRemove }: { g: SlabGroup; onChange: (g: SlabGroup) => void; onRemove?: () => void }) {
  const up = (fn: (d: SlabGroup) => void) => { const d = structuredClone(g); fn(d); onChange(d); };
  return (
    <div className="mb-3 rounded-xl bg-navy-50/60 p-3">
      <div className="grid gap-2 sm:grid-cols-[1fr_2fr_1fr_auto]">
        <input className="input" placeholder="Group id" value={g.id} onChange={(e) => up((d) => { d.id = e.target.value; })} />
        <input className="input" placeholder="Label shown to users" value={g.label} onChange={(e) => up((d) => { d.label = e.target.value; })} />
        <input className="input" placeholder="Applies up to (units; empty = no limit)" value={g.maxUnits ?? ""} onChange={(e) => up((d) => { d.maxUnits = numOrNull(e.target.value); })} />
        {onRemove && <button className="text-sm text-red-700" onClick={onRemove}>Remove</button>}
      </div>
      <table className="table-x mt-2">
        <thead><tr><th>Slab ends at (units; empty = no limit)</th><th>Rate (Rs/unit)</th><th /></tr></thead>
        <tbody>
          {g.slabs.map((sl, si) => (
            <tr key={si}>
              <td><input className="input py-1.5" value={sl.upto ?? ""} onChange={(e) => up((d) => { d.slabs[si].upto = numOrNull(e.target.value); })} /></td>
              <td><input className="input py-1.5" value={sl.rate} onChange={(e) => up((d) => { d.slabs[si].rate = Number(e.target.value); })} /></td>
              <td>{g.slabs.length > 1 && <button className="text-sm text-red-700" onClick={() => up((d) => { d.slabs.splice(si, 1); })}>×</button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <button className="mt-1 text-sm font-medium text-navy-700" onClick={() => up((d) => { d.slabs.push({ upto: null, rate: 0 }); })}>+ Add slab</button>
    </div>
  );
}

function BandEditor({ bands, qty, onChange }: { bands: Band[]; qty: string; onChange: (b: Band[]) => void }) {
  const set = (i: number, patch: Partial<Band>) => onChange(bands.map((b, j) => (j === i ? { ...b, ...patch } : b)));
  return (
    <div className="mt-2">
      <table className="table-x">
        <thead><tr><th>Up to ({qty}; empty = no limit)</th><th>Rs</th><th /></tr></thead>
        <tbody>
          {bands.map((b, i) => (
            <tr key={i}>
              <td><input className="input py-1.5" value={b.upto ?? ""} onChange={(e) => set(i, { upto: numOrNull(e.target.value) })} /></td>
              <td><input className="input py-1.5" value={b.value} onChange={(e) => set(i, { value: Number(e.target.value) })} /></td>
              <td>{bands.length > 1 && <button className="text-sm text-red-700" onClick={() => onChange(bands.filter((_, j) => j !== i))}>×</button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <button className="mt-1 text-sm font-medium text-navy-700" onClick={() => onChange([...bands, { upto: null, value: 0 }])}>+ Add row</button>
    </div>
  );
}

function ListEditor<T>({ items, blank, onChange, render }: { items: T[]; blank: T; onChange: (v: T[]) => void; render: (it: T, set: (v: T) => void) => JSX.Element }) {
  return (
    <div className="space-y-2">
      {items.map((it, i) => (
        <div key={i} className="flex items-start gap-2">
          {render(it, (v) => onChange(items.map((x, j) => (j === i ? v : x))))}
          <button className="mt-2 text-sm text-red-700" aria-label="Remove" onClick={() => onChange(items.filter((_, j) => j !== i))}>×</button>
        </div>
      ))}
      <button className="text-sm font-medium text-navy-700" onClick={() => onChange([...items, structuredClone(blank)])}>+ Add</button>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="card p-5"><h2 className="mb-4 font-bold">{title}</h2>{children}</section>;
}

function Text({ label, value, onChange, hint, type = "text", disabled }: { label: string; value: string; onChange: (v: string) => void; hint?: string; type?: string; disabled?: boolean }) {
  return <div><label className="label">{label}</label><input type={type} className="input" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} />{hint && <p className="hint">{hint}</p>}</div>;
}

function Num({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number | null) => void }) {
  return <div><label className="label">{label}</label><input className="input" inputMode="decimal" value={value ?? ""} onChange={(e) => onChange(numOrNull(e.target.value.replace(/[^0-9.]/g, "")))} /></div>;
}
