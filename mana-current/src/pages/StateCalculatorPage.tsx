import { Link } from "react-router-dom";
import BillCalculator from "../components/BillCalculator";
import PageHeader from "../components/PageHeader";
import TariffTables from "../components/TariffTables";
import Faq from "../components/Faq";
import { breadcrumbLd, calculatorLd, faqLd, Seo } from "../lib/seo";
import { ROUTES } from "../routes";
import { useTariffs } from "../lib/tariff/store";
import { scheduleFor } from "../lib/tariff/engine";
import { currentMonth } from "../lib/format";
import type { StateCode } from "../lib/tariff/types";

const COPY: Record<StateCode, { path: string; name: string; title: string; description: string; intro: string; faqs: { q: string; a: string }[] }> = {
  AP: {
    path: ROUTES.ap,
    name: "Andhra Pradesh",
    title: "AP Electricity Bill Calculator 2026-27 (APSPDCL, APCPDCL, APEPDCL)",
    description: "Andhra Pradesh current bill calculator using the APERC FY 2026-27 tariff: domestic telescopic slabs from ₹1.90 to ₹9.75 per unit, fixed and customer charges, for APSPDCL, APCPDCL and APEPDCL.",
    intro: "Calculate your Andhra Pradesh current bill with the APERC retail supply tariff for FY 2026-27, which applies to APSPDCL, APCPDCL and APEPDCL from 1 April 2026 to 31 March 2027.",
    faqs: [
      { q: "What are the AP domestic electricity slab rates for 2026-27?", a: "Category I(A) Domestic is billed telescopically: 0–30 units ₹1.90, 31–75 ₹3.00, 76–125 ₹4.50, 126–225 ₹6.00, 226–400 ₹8.75 and above 400 units ₹9.75 per unit, plus a fixed charge of ₹10 per kW and a customer charge of ₹25 to ₹55 a month (APERC RST Order FY 2026-27)." },
      { q: "Do APSPDCL, APCPDCL and APEPDCL have different tariffs?", a: "No. The APERC order applies the same retail supply tariff to all three distribution companies in FY 2026-27." },
      { q: "Is electricity duty included?", a: "No. The order says tariffs are exclusive of electricity duty under the AP Electricity Duty Act, 1939 and of FPPCA, so those are not added to this estimate." },
    ],
  },
  TG: {
    path: ROUTES.tg,
    name: "Telangana",
    title: "Telangana Electricity Bill Calculator 2026-27 (TGSPDCL, TGNPDCL)",
    description: "TGSPDCL and TGNPDCL bill calculator using the TGERC FY 2026-27 tariff: LT-I(A), LT-I(B)(i) and LT-I(B)(ii) domestic slabs, commercial, industrial and agriculture tariffs, fixed and customer charges.",
    intro: "Calculate your Telangana current bill with the TGERC retail supply tariff order for FY 2026-27 (dated 30 March 2026), effective from 1 April 2026 for TGSPDCL and TGNPDCL.",
    faqs: [
      { q: "What are the Telangana domestic electricity slab rates for 2026-27?", a: "Up to 100 units a month (LT-I(A)): 0–50 units ₹1.95, 51–100 ₹3.10. From 101 to 200 units (LT-I(B)(i)): 0–100 ₹3.40, 101–200 ₹4.80. Above 200 units (LT-I(B)(ii)): 0–200 ₹5.10, 201–300 ₹7.70, 301–400 ₹9.00, 401–800 ₹9.50, above 800 ₹10.00 per unit (TGERC order, Table 3-52)." },
      { q: "Is the TSSPDCL bill calculator the same as TGSPDCL?", a: "Yes. TSSPDCL was renamed TGSPDCL (and TSNPDCL became TGNPDCL) in 2024. Both use the same TGERC tariff." },
      { q: "What customer charges apply in Telangana?", a: "For domestic consumers the customer charge is ₹40 up to 50 units, ₹70 for 51–100, ₹90 for 101–200, ₹100 for 201–300, ₹120 for 301–400, ₹140 for 401–800 and ₹160 above 800 units a month." },
    ],
  },
};

export default function StateCalculatorPage({ state }: { state: StateCode }) {
  const c = COPY[state];
  const { schedules } = useTariffs();
  const schedule = scheduleFor(schedules, state, `${currentMonth()}-01`);
  return (
    <>
      <Seo title={c.title} description={c.description} path={c.path}
        jsonLd={[calculatorLd(`${c.name} Electricity Bill Calculator`, c.path, c.description), faqLd(c.faqs),
          breadcrumbLd([{ name: "Home", path: "/" }, { name: `${c.name} Electricity Bill Calculator`, path: c.path }])]} />
      <PageHeader eyebrow={`${c.name} · FY 2026-27`} title={`${c.name} Electricity Bill Calculator`}>{c.intro}</PageHeader>
      <div className="container-x py-10"><BillCalculator key={state} lockedState={state} /></div>
      <section className="container-x py-8">
        <h2 className="h2">{c.name} electricity tariff rates</h2>
        <p className="lead mt-2">The rates this calculator uses, as published in the tariff order. <Link to={ROUTES.tariffs} className="font-semibold text-navy-700 underline decoration-volt-400 underline-offset-2">Compare both states</Link>.</p>
        <div className="mt-6">
          {schedule ? <TariffTables schedule={schedule} /> : <p className="rounded-xl bg-amber-50 p-4 text-amber-900">Official tariff data for this month is not available yet.</p>}
        </div>
      </section>
      <section className="container-x py-8">
        <h2 className="h2">{c.name} electricity bill FAQ</h2>
        <div className="mt-6 max-w-3xl"><Faq items={c.faqs} /></div>
      </section>
    </>
  );
}
