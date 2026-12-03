import { useState } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { ROUTES } from "../routes";
import { Bolt, Close, Menu } from "./Icons";
import { useSiteContent } from "../lib/content";
import { useTariffs } from "../lib/tariff/store";

const NAV = [
  { to: ROUTES.bill, label: "Bill Calculator" },
  { to: ROUTES.ap, label: "Andhra Pradesh" },
  { to: ROUTES.tg, label: "Telangana" },
  { to: ROUTES.appliance, label: "Appliances" },
  { to: ROUTES.solar, label: "Solar" },
  { to: ROUTES.tariffs, label: "Tariffs" },
];

export function Logo() {
  return (
    <Link to={ROUTES.home} className="flex items-center gap-2 font-extrabold tracking-tight text-navy-950">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-navy-950 text-volt-400"><Bolt className="h-5 w-5" /></span>
      <span className="text-lg">Mana <span className="text-volt-600">Current</span></span>
    </Link>
  );
}

export default function Layout() {
  const [open, setOpen] = useState(false);
  const announcement = useSiteContent<{ enabled: boolean; text: string }>("announcement", { enabled: false, text: "" });
  const { notice } = useTariffs();
  return (
    <div className="flex min-h-screen flex-col">
      {announcement.enabled && announcement.text && (
        <div className="bg-volt-500 px-4 py-2 text-center text-sm font-medium text-navy-950">{announcement.text}</div>
      )}
      <header className="sticky top-0 z-30 border-b border-navy-100/80 bg-white/90 backdrop-blur">
        <div className="container-x flex h-16 items-center justify-between gap-4">
          <Logo />
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Main">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} className={({ isActive }) => `rounded-lg px-3 py-2 text-sm font-medium transition ${isActive ? "bg-navy-50 text-navy-950" : "text-navy-600 hover:text-navy-950"}`}>{n.label}</NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <Link to={ROUTES.bill} className="btn-volt hidden px-4 py-2.5 sm:inline-flex">Calculate My Bill</Link>
            <button className="rounded-lg p-2 text-navy-700 lg:hidden" onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Menu">
              {open ? <Close /> : <Menu />}
            </button>
          </div>
        </div>
        {open && (
          <nav className="border-t border-navy-100 bg-white lg:hidden" aria-label="Mobile">
            <div className="container-x grid gap-1 py-3">
              {[...NAV, { to: ROUTES.compare, label: "Bill Comparison" }].map((n) => (
                <NavLink key={n.to} to={n.to} onClick={() => setOpen(false)} className="rounded-lg px-3 py-2.5 text-[15px] font-medium text-navy-800 hover:bg-navy-50">{n.label}</NavLink>
              ))}
              <Link to={ROUTES.bill} onClick={() => setOpen(false)} className="btn-volt mt-2">Calculate My Bill</Link>
            </div>
          </nav>
        )}
      </header>
      {notice && <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-sm text-amber-900">{notice}</div>}
      <main className="flex-1"><Outlet /></main>
      <Footer />
    </div>
  );
}

function Footer() {
  const col = (title: string, links: { to: string; label: string }[]) => (
    <div>
      <h3 className="mb-3 text-sm font-semibold text-white">{title}</h3>
      <ul className="space-y-2 text-sm">{links.map((l) => <li key={l.to}><Link to={l.to} className="text-navy-200 hover:text-white">{l.label}</Link></li>)}</ul>
    </div>
  );
  return (
    <footer className="mt-20 bg-navy-950 text-navy-200">
      <div className="container-x grid gap-10 py-14 md:grid-cols-4">
        <div className="md:col-span-1">
          <div className="flex items-center gap-2 text-lg font-extrabold text-white"><Bolt className="h-5 w-5 text-volt-400" /> Mana Current</div>
          <p className="mt-3 text-sm leading-relaxed">Electricity bill estimates for Andhra Pradesh and Telangana, calculated from the official APERC and TGERC tariff orders.</p>
        </div>
        {col("Calculators", [
          { to: ROUTES.bill, label: "Electricity Bill Calculator" },
          { to: ROUTES.ap, label: "AP Electricity Bill Calculator" },
          { to: ROUTES.tg, label: "Telangana Electricity Bill Calculator" },
          { to: ROUTES.appliance, label: "Appliance Power Calculator" },
          { to: ROUTES.solar, label: "Solar Savings Calculator" },
          { to: ROUTES.compare, label: "Bill Comparison" },
        ])}
        {col("Information", [
          { to: ROUTES.tariffs, label: "Electricity Tariff Rates" },
          { to: ROUTES.about, label: "About Us" },
          { to: ROUTES.contact, label: "Contact Us" },
          { to: ROUTES.privacy, label: "Privacy Policy" },
        ])}
        <div>
          <h3 className="mb-3 text-sm font-semibold text-white">Important</h3>
          <p className="text-sm leading-relaxed">Results are estimates, not an official bill. Electricity duty and fuel surcharges are not included. Mana Current is not affiliated with any DISCOM or regulatory commission.</p>
        </div>
      </div>
      <div className="border-t border-navy-800 py-5 text-center text-xs text-navy-500">© {new Date().getFullYear()} Mana Current</div>
    </footer>
  );
}
