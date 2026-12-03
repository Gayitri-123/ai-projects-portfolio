import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../../lib/supabase";
import { useTariffs } from "../../lib/tariff/store";
import type { TariffSchedule } from "../../lib/tariff/types";
import { dateLabel } from "../../lib/format";
import ScheduleEditor from "./ScheduleEditor";

export interface VersionRow {
  id: string;
  schedule_key: string;
  state: "AP" | "TG";
  version: number;
  data: TariffSchedule;
  effective_from: string;
  effective_to: string | null;
  status: "draft" | "published" | "archived";
  change_note: string;
  created_at: string;
  published_at: string | null;
}

export default function TariffAdmin() {
  const { reload } = useTariffs();
  const [rows, setRows] = useState<VersionRow[]>([]);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<{ base: TariffSchedule; key: string; isNew: boolean } | null>(null);
  const [flash, setFlash] = useState("");

  const load = useCallback(async () => {
    const { data, error: err } = await supabase!.from("tariff_versions").select("*").order("schedule_key").order("version", { ascending: false });
    if (err) setError(err.message); else setRows(data as VersionRow[]);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const byKey = useMemo(() => {
    const m = new Map<string, VersionRow[]>();
    rows.forEach((r) => m.set(r.schedule_key, [...(m.get(r.schedule_key) ?? []), r]));
    return [...m.entries()];
  }, [rows]);

  async function publish(r: VersionRow) {
    if (!confirm(`Publish ${r.schedule_key} version ${r.version}? It replaces the currently published version on the live site.`)) return;
    const { error: err } = await supabase!.rpc("publish_tariff_version", { version_id: r.id });
    if (err) { setError(err.message); return; }
    setFlash(`Published ${r.schedule_key} v${r.version}.`);
    await load();
    reload();
  }

  if (editing) {
    return (
      <ScheduleEditor
        base={editing.base}
        scheduleKey={editing.key}
        isNew={editing.isNew}
        nextVersion={(rows.filter((r) => r.schedule_key === editing.key).map((r) => r.version).sort((a, b) => b - a)[0] ?? 0) + 1}
        existingKeys={byKey.map(([k]) => k)}
        onCancel={() => setEditing(null)}
        onSaved={async (msg) => { setEditing(null); setFlash(msg); await load(); }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Tariff schedules</h1>
          <p className="text-sm text-navy-600">Every save creates a new draft version; publishing makes it live and archives the previous one. History is never deleted.</p>
        </div>
      </div>
      {flash && <p className="rounded-xl bg-volt-50 p-3 text-sm text-volt-700">{flash}</p>}
      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {byKey.map(([key, versions]) => {
        const live = versions.find((v) => v.status === "published");
        const latest = versions[0];
        return (
          <section key={key} className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-navy-100 p-5">
              <div>
                <h2 className="font-bold">{latest.data.stateName}: {latest.data.fy} <span className="ml-1 font-mono text-xs text-navy-500">{key}</span></h2>
                <p className="text-sm text-navy-600">{live ? `Live: v${live.version}, effective ${dateLabel(live.effective_from)}${live.effective_to ? ` to ${dateLabel(live.effective_to)}` : ""}` : "Nothing published yet"}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button className="btn-primary px-4 py-2" onClick={() => setEditing({ base: structuredClone(latest.data), key, isNew: false })}>Edit (new version)</button>
                <button className="btn-ghost px-4 py-2" onClick={() => setEditing({ base: { ...structuredClone(latest.data), id: "", fy: "", effectiveFrom: "", effectiveTo: null }, key: "", isNew: true })}>Start next year from this</button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="table-x">
                <thead><tr><th>Version</th><th>Status</th><th>Effective</th><th>Change note</th><th>Saved</th><th /></tr></thead>
                <tbody>
                  {versions.map((v) => (
                    <tr key={v.id}>
                      <td className="font-medium">v{v.version}</td>
                      <td><span className={`chip ${v.status === "published" ? "bg-volt-100 text-volt-700" : v.status === "draft" ? "bg-amber-50 text-amber-800" : ""}`}>{v.status}</span></td>
                      <td className="whitespace-nowrap">{v.effective_from} → {v.effective_to ?? "open"}</td>
                      <td className="max-w-md text-navy-600">{v.change_note}</td>
                      <td className="whitespace-nowrap text-navy-500">{new Date(v.created_at).toLocaleString("en-IN")}</td>
                      <td className="whitespace-nowrap text-right">
                        <button className="mr-2 text-sm font-medium text-navy-600 hover:text-navy-950" onClick={() => setEditing({ base: structuredClone(v.data), key, isNew: false })}>Edit from this</button>
                        {v.status !== "published" && <button className="text-sm font-semibold text-volt-700 hover:text-volt-600" onClick={() => publish(v)}>Publish</button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
      {rows.length === 0 && !error && <p className="text-navy-500">No tariff versions yet. Run the seed (npm run db:reset) to load the official FY 2026-27 schedules.</p>}
    </div>
  );
}
