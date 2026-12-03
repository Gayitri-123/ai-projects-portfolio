import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";

interface Row { day: string; calculator: string; state: string | null; total: number }
const NAMES: Record<string, string> = { bill: "Bill calculator", quick: "Home quick calculator", appliance: "Appliance calculator", compare: "Bill comparison", solar: "Solar calculator" };

export default function AnalyticsAdmin() {
  const [days, setDays] = useState(30);
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState("");
  useEffect(() => {
    supabase!.rpc("calculator_usage", { days }).then(({ data, error: err }) => {
      if (err) setError(err.message); else { setError(""); setRows((data as Row[]).map((r) => ({ ...r, total: Number(r.total) }))); }
    });
  }, [days]);

  const sum = (f: (r: Row) => boolean) => rows.filter(f).reduce((s, r) => s + r.total, 0);
  const total = sum(() => true);
  const byCalc = Object.keys(NAMES).map((k) => ({ k, n: sum((r) => r.calculator === k) })).sort((a, b) => b.n - a.n);
  const byDay = [...new Set(rows.map((r) => r.day))].sort().reverse().map((d) => ({ d, n: sum((r) => r.day === d) }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-2xl font-bold">Calculator usage</h1><p className="text-sm text-navy-600">Anonymous counts: calculator, state, category and a units range. No personal data.</p></div>
        <select className="input w-auto" value={days} onChange={(e) => setDays(Number(e.target.value))}>
          <option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option><option value={365}>Last year</option>
        </select>
      </div>
      {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Calculations" value={total} />
        <Stat label="Andhra Pradesh" value={sum((r) => r.state === "AP")} />
        <Stat label="Telangana" value={sum((r) => r.state === "TG")} />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <h2 className="mb-3 font-bold">By calculator</h2>
          <table className="table-x"><tbody>{byCalc.map((c) => <tr key={c.k}><td>{NAMES[c.k]}</td><td className="text-right font-medium">{c.n.toLocaleString("en-IN")}</td><td className="w-16 text-right text-navy-500">{total ? Math.round((c.n / total) * 100) : 0}%</td></tr>)}</tbody></table>
        </div>
        <div className="card p-5">
          <h2 className="mb-3 font-bold">By day</h2>
          {byDay.length === 0 ? <p className="text-sm text-navy-500">No calculations in this period yet.</p> : (
            <div className="max-h-80 overflow-y-auto"><table className="table-x"><tbody>{byDay.map((d) => <tr key={d.d}><td>{new Date(d.d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</td><td className="text-right font-medium">{d.n.toLocaleString("en-IN")}</td></tr>)}</tbody></table></div>
          )}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return <div className="card p-5"><p className="text-sm text-navy-500">{label}</p><p className="mt-1 text-3xl font-extrabold">{value.toLocaleString("en-IN")}</p></div>;
}
