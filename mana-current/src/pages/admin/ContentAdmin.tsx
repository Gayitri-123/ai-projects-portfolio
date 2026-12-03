import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import { DEFAULT_UPDATES, type TariffUpdate } from "../../lib/content";

export default function ContentAdmin() {
  const [updates, setUpdates] = useState<TariffUpdate[]>(DEFAULT_UPDATES);
  const [announcement, setAnnouncement] = useState({ enabled: false, text: "" });
  const [contact, setContact] = useState({ email: "", note: "" });
  const [msg, setMsg] = useState("");

  useEffect(() => {
    supabase!.from("site_content").select("key, value").then(({ data }) => {
      for (const r of data ?? []) {
        if (r.key === "tariff_updates") setUpdates(r.value as TariffUpdate[]);
        if (r.key === "announcement") setAnnouncement(r.value as typeof announcement);
        if (r.key === "contact") setContact(r.value as typeof contact);
      }
    });
  }, []);

  async function save(key: string, value: unknown) {
    const { data: u } = await supabase!.auth.getUser();
    const { error } = await supabase!.from("site_content").upsert({ key, value, updated_at: new Date().toISOString(), updated_by: u.user?.id });
    setMsg(error ? `Couldn't save: ${error.message}` : "Saved. It shows on the site on the next page load.");
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Website content</h1>
      {msg && <p className="rounded-xl bg-navy-50 p-3 text-sm">{msg}</p>}

      <section className="card space-y-3 p-5">
        <h2 className="font-bold">Announcement bar</h2>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={announcement.enabled} onChange={(e) => setAnnouncement({ ...announcement, enabled: e.target.checked })} />Show at the top of every page</label>
        <input className="input" maxLength={200} placeholder="e.g. FY 2027-28 tariffs are now live" value={announcement.text} onChange={(e) => setAnnouncement({ ...announcement, text: e.target.value })} />
        <button className="btn-primary" onClick={() => save("announcement", announcement)}>Save announcement</button>
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="font-bold">Latest tariff updates (home page)</h2>
        {updates.map((u, i) => (
          <div key={i} className="space-y-2 rounded-xl border border-navy-100 p-3">
            <div className="grid gap-2 sm:grid-cols-[160px_160px_1fr_auto]">
              <input type="date" className="input" value={u.date} onChange={(e) => setUpdates(updates.map((x, j) => (j === i ? { ...x, date: e.target.value } : x)))} />
              <select className="input" value={u.state} onChange={(e) => setUpdates(updates.map((x, j) => (j === i ? { ...x, state: e.target.value as "AP" | "TG" } : x)))}><option value="AP">Andhra Pradesh</option><option value="TG">Telangana</option></select>
              <input className="input" placeholder="Title" value={u.title} onChange={(e) => setUpdates(updates.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))} />
              <button className="text-sm text-red-700" onClick={() => setUpdates(updates.filter((_, j) => j !== i))}>Remove</button>
            </div>
            <textarea className="input" rows={2} placeholder="Summary" value={u.body} onChange={(e) => setUpdates(updates.map((x, j) => (j === i ? { ...x, body: e.target.value } : x)))} />
          </div>
        ))}
        <div className="flex gap-2">
          <button className="btn-ghost" onClick={() => setUpdates([{ date: new Date().toISOString().slice(0, 10), state: "TG", title: "", body: "" }, ...updates])}>+ Add update</button>
          <button className="btn-primary" onClick={() => save("tariff_updates", updates.filter((u) => u.title.trim()))}>Save updates</button>
        </div>
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="font-bold">Contact page</h2>
        <input className="input" placeholder="Public contact email (optional)" value={contact.email} onChange={(e) => setContact({ ...contact, email: e.target.value })} />
        <textarea className="input" rows={2} value={contact.note} onChange={(e) => setContact({ ...contact, note: e.target.value })} />
        <button className="btn-primary" onClick={() => save("contact", contact)}>Save contact details</button>
      </section>
    </div>
  );
}
