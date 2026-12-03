import { useCallback, useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";

interface Msg { id: number; name: string; email: string; topic: string; message: string; created_at: string; handled: boolean }
const TOPICS: Record<string, string> = { general: "General", tariff_error: "Bill doesn't match", feedback: "Feedback", partnership: "Partnership" };

export default function MessagesAdmin() {
  const [rows, setRows] = useState<Msg[]>([]);
  const [showHandled, setShowHandled] = useState(false);
  const load = useCallback(() => {
    let q = supabase!.from("contact_messages").select("*").order("created_at", { ascending: false }).limit(200);
    if (!showHandled) q = q.eq("handled", false);
    q.then(({ data }) => setRows((data as Msg[]) ?? []));
  }, [showHandled]);
  useEffect(load, [load]);

  async function markHandled(id: number) {
    await supabase!.from("contact_messages").update({ handled: true }).eq("id", id);
    load();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Messages</h1>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showHandled} onChange={(e) => setShowHandled(e.target.checked)} />Show handled</label>
      </div>
      {rows.length === 0 && <p className="text-navy-500">No messages.</p>}
      {rows.map((m) => (
        <article key={m.id} className="card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold">{m.name} <span className="font-normal text-navy-500">&lt;{m.email}&gt;</span></p>
            <div className="flex items-center gap-2 text-xs"><span className="chip">{TOPICS[m.topic] ?? m.topic}</span><time className="text-navy-500">{new Date(m.created_at).toLocaleString("en-IN")}</time></div>
          </div>
          <p className="mt-3 whitespace-pre-wrap text-sm text-navy-700">{m.message}</p>
          {!m.handled && <button className="btn-ghost mt-4 px-3 py-2" onClick={() => markHandled(m.id)}>Mark handled</button>}
        </article>
      ))}
    </div>
  );
}
