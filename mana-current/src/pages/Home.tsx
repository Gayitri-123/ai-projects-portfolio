import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import BillCalculator from "../components/BillCalculator";
import Faq from "../components/Faq";
import { Arrow, Bolt, Chart, Check, Doc, MapPin, Plug, Sun } from "../components/Icons";
import { FAQS } from "../data/faq";
import { ROUTES } from "../routes";
import { calculatorLd, faqLd, Seo } from "../lib/seo";
import { dateLabel, inr0 } from "../lib/format";
import { DEFAULT_UPDATES, useSiteContent, type TariffUpdate } from "../lib/content";
import type { BillResult } from "../lib/tariff/types";

export default function Home() {
  const [quick, setQuick] = useState<BillResult | null>(null);
  const onResult = useCallback((r: BillResult | null) => setQuick(r), []);
  const updates = useSiteContent<TariffUpdate[]>("tariff_updates", DEFAULT_UPDATES);

  return (
    <>
      <Seo
        title="Mana Current: AP & Telangana Electricity Bill Calculator"
        description="Know your electricity bill before it arrives. Calculate AP and Telangana (TGSPDCL, TGNPDCL, APSPDCL, APCPDCL, APEPDCL) current bills from the official FY 2026-27 tariff orders."
        path="/"
        jsonLd={[calculatorLd("Mana Current Electricity Bill Calculator", "/", "Electricity bill calculator for Andhra Pradesh and Telangana."), faqLd(FAQS)]}
      />

      {/* Hero */}
      <section className="relative overflow-hidden bg-navy-950 text-white">
        <div className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-volt-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 left-10 h-80 w-80 rounded-full bg-navy-500/30 blur-3xl" />
        <div className="container-x relative grid items-center gap-10 py-14 sm:py-20 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-navy-100">
              <span className="h-1.5 w-1.5 rounded-full bg-volt-400" /> Official FY 2026-27 tariffs · APERC & TGERC
            </span>
            <h1 className="mt-5 text-4xl font-extrabold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
              Know Your Electricity Bill <span className="text-volt-400">Before It Arrives.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-navy-100">Calculate your electricity bill instantly for Andhra Pradesh and Telangana.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to={ROUTES.bill} className="btn-volt px-6 py-3.5 text-base">Calculate My Bill <Arrow className="h-4 w-4" /></Link>
              <a href="#calculators" className="btn border border-white/20 px-6 py-3.5 text-base text-white hover:bg-white/10">Explore Power Calculators</a>
            </div>
            <ul className="mt-8 grid gap-2 text-sm text-navy-100 sm:grid-cols-2">
              {["Slab-by-slab breakdown", "Fixed and customer charges", "Source and page for every rate", "Free, no sign-up"].map((t) => (
                <li key={t} className="flex items-center gap-2"><Check className="h-4 w-4 text-volt-400" />{t}</li>
              ))}
            </ul>
          </div>

          {/* Quick calculator */}
          <div className="rounded-3xl bg-white p-6 text-navy-900 shadow-2xl shadow-black/30 sm:p-7">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-lg font-bold">Quick bill estimate</h2>
              <span className="chip"><Bolt className="h-3.5 w-3.5 text-volt-600" /> Instant</span>
            </div>
            <BillCalculator compact onResult={onResult} />
            {quick?.ok && (
              <div className="mt-5 rounded-2xl bg-navy-50 p-4">
                <p className="text-sm text-navy-600">Estimated bill</p>
                <p className="text-3xl font-extrabold text-navy-950">{inr0(quick.roundedTotal)}</p>
                <p className="mt-1 text-xs text-navy-500">{quick.category.code} · {quick.units} units · 1 kW load assumed · duty and FSA not included</p>
                <Link to={`${ROUTES.bill}?state=${quick.schedule.state}&units=${quick.units}`} className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-navy-700 hover:text-navy-950">See full breakdown <Arrow className="h-4 w-4" /></Link>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* State cards */}
      <section className="container-x py-16">
        <p className="eyebrow">Choose your state</p>
        <h2 className="h2 mt-2">Separate tariff engines for each state</h2>
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {[
            { to: ROUTES.ap, name: "Andhra Pradesh", reg: "APERC", discoms: "APSPDCL · APCPDCL · APEPDCL", slabs: "6 telescopic domestic slabs from ₹1.90 to ₹9.75" },
            { to: ROUTES.tg, name: "Telangana", reg: "TGERC", discoms: "TGSPDCL · TGNPDCL", slabs: "Domestic groups LT-I(A), (B)(i) and (B)(ii), ₹1.95 to ₹10.00" },
          ].map((s) => (
            <Link key={s.to} to={s.to} className="card group p-6 transition hover:-translate-y-0.5 hover:border-navy-200">
              <div className="flex items-start justify-between">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-navy-950 text-volt-400"><MapPin /></span>
                <span className="chip">{s.reg} · FY 2026-27</span>
              </div>
              <h3 className="mt-4 text-xl font-bold text-navy-950">{s.name} Electricity Bill Calculator</h3>
              <p className="mt-1 text-sm text-navy-500">{s.discoms}</p>
              <p className="mt-3 text-sm text-navy-700">{s.slabs}</p>
              <span className="mt-5 inline-flex items-center gap-1 text-sm font-semibold text-navy-800 group-hover:text-navy-950">Calculate {s.name} bill <Arrow className="h-4 w-4" /></span>
            </Link>
          ))}
        </div>
      </section>

      {/* Popular calculators */}
      <section id="calculators" className="scroll-mt-20 bg-navy-50/60 py-16">
        <div className="container-x">
          <p className="eyebrow">Power calculators</p>
          <h2 className="h2 mt-2">Popular calculators</h2>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { to: ROUTES.bill, icon: <Bolt />, t: "Monthly Bill Calculator", d: "Your bill from units consumed, with every charge itemised." },
              { to: ROUTES.appliance, icon: <Plug />, t: "Appliance Power Calculator", d: "What your AC, geyser or pump uses each month, and what it costs." },
              { to: ROUTES.compare, icon: <Chart />, t: "Bill Comparison", d: "Compare two months: units, bill and percentage change." },
              { to: ROUTES.solar, icon: <Sun />, t: "Solar Savings Calculator", d: "System size, generation, savings and payback, with every assumption shown." },
            ].map((c) => (
              <Link key={c.to} to={c.to} className="card group p-5 transition hover:-translate-y-0.5">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-volt-100 text-volt-700">{c.icon}</span>
                <h3 className="mt-4 font-bold text-navy-950">{c.t}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-navy-600">{c.d}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="container-x py-16">
        <p className="eyebrow">How it works</p>
        <h2 className="h2 mt-2">Three steps to your estimate</h2>
        <ol className="mt-8 grid gap-5 md:grid-cols-3">
          {[
            { t: "Pick your state and category", d: "Domestic, commercial, industrial or agriculture, single or three phase." },
            { t: "Enter your units", d: "Present reading minus previous reading. Add your sanctioned load for exact fixed charges." },
            { t: "See every charge", d: "Energy charges slab by slab, fixed and customer charges, and the tariff order each comes from." },
          ].map((s, i) => (
            <li key={s.t} className="card p-6">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-navy-950 text-sm font-bold text-volt-400">{i + 1}</span>
              <h3 className="mt-4 font-bold text-navy-950">{s.t}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-navy-600">{s.d}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Tariff updates */}
      <section className="bg-navy-50/60 py-16">
        <div className="container-x">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="eyebrow">Latest tariff updates</p>
              <h2 className="h2 mt-2">What changed this year</h2>
            </div>
            <Link to={ROUTES.tariffs} className="btn-ghost"><Doc className="h-4 w-4" /> All tariff rates</Link>
          </div>
          <div className="mt-8 grid gap-5 md:grid-cols-2">
            {updates.map((u) => (
              <article key={u.title} className="card p-6">
                <div className="flex items-center gap-2 text-xs text-navy-500">
                  <span className="chip">{u.state === "AP" ? "Andhra Pradesh" : "Telangana"}</span>
                  <time dateTime={u.date}>{dateLabel(u.date)}</time>
                </div>
                <h3 className="mt-3 font-bold text-navy-950">{u.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-navy-600">{u.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="container-x py-16">
        <p className="eyebrow">FAQ</p>
        <h2 className="h2 mt-2">Frequently asked questions</h2>
        <div className="mt-8 max-w-3xl"><Faq items={FAQS} /></div>
      </section>
    </>
  );
}
