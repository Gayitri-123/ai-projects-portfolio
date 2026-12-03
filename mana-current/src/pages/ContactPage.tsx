import { useState } from "react";
import PageHeader from "../components/PageHeader";
import { Seo } from "../lib/seo";
import { ROUTES } from "../routes";
import { supabase } from "../lib/supabase";
import { useSiteContent } from "../lib/content";
import { Check } from "../components/Icons";

export default function ContactPage() {
  const contact = useSiteContent<{ email: string; note: string }>("contact", { email: "", note: "Found a tariff that doesn't match your bill? Tell us the category, units and the amounts on your bill." });
  const [form, setForm] = useState({ name: "", email: "", topic: "general", message: "" });
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!form.name.trim() || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(form.email) || form.message.trim().length < 5) {
      setError("Please enter your name, a valid email and a message.");
      return;
    }
    if (!supabase) { setError("The contact form isn't connected yet. Please try again later."); return; }
    setStatus("sending");
    const { error: err } = await supabase.from("contact_messages").insert({
      name: form.name.trim().slice(0, 100), email: form.email.trim().slice(0, 200), topic: form.topic, message: form.message.trim().slice(0, 4000),
    });
    if (err) { setStatus("error"); setError("Your message couldn't be sent. Please try again."); return; }
    setStatus("sent");
  }

  return (
    <>
      <Seo title="Contact Us" description="Contact Mana Current about the electricity bill calculator, a tariff that doesn't match your bill, or feedback." path={ROUTES.contact} />
      <PageHeader eyebrow="Contact us" title="Get in touch">{contact.note}</PageHeader>
      <div className="container-x grid gap-8 py-10 md:grid-cols-[minmax(0,1fr)_300px]">
        {status === "sent" ? (
          <div className="card flex items-start gap-3 p-6"><Check className="h-6 w-6 text-volt-600" /><div><p className="font-semibold">Thanks, your message was sent.</p><p className="mt-1 text-sm text-navy-600">We read every message, especially reports of tariff differences.</p></div></div>
        ) : (
          <form onSubmit={submit} className="card space-y-4 p-6" noValidate>
            <div className="grid gap-4 sm:grid-cols-2">
              <div><label className="label" htmlFor="c-name">Name</label><input id="c-name" className="input" maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
              <div><label className="label" htmlFor="c-email">Email</label><input id="c-email" type="email" className="input" maxLength={200} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            </div>
            <div>
              <label className="label" htmlFor="c-topic">Topic</label>
              <select id="c-topic" className="input" value={form.topic} onChange={(e) => setForm({ ...form, topic: e.target.value })}>
                <option value="general">General question</option>
                <option value="tariff_error">My bill doesn't match the estimate</option>
                <option value="feedback">Feedback</option>
                <option value="partnership">Partnership</option>
              </select>
            </div>
            <div><label className="label" htmlFor="c-msg">Message</label><textarea id="c-msg" rows={6} className="input" maxLength={4000} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} /></div>
            <p className="text-xs text-navy-500">Please don't include your service number or account details. We only use your email to reply.</p>
            {error && <p className="text-sm font-medium text-red-700" role="alert">{error}</p>}
            <button className="btn-primary" disabled={status === "sending"}>{status === "sending" ? "Sending…" : "Send message"}</button>
          </form>
        )}
        <aside className="card h-fit p-6 text-sm text-navy-700">
          <p className="font-semibold text-navy-950">Billing problems?</p>
          <p className="mt-2">For disputes about an actual bill, meter or supply, contact your DISCOM directly. Mana Current can't change or check your account.</p>
          {contact.email && <p className="mt-4">Email: <a className="font-medium text-navy-700 underline" href={`mailto:${contact.email}`}>{contact.email}</a></p>}
        </aside>
      </div>
    </>
  );
}
