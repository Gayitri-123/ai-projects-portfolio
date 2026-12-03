import BillCalculator from "../components/BillCalculator";
import PageHeader from "../components/PageHeader";
import Faq from "../components/Faq";
import { FAQS } from "../data/faq";
import { breadcrumbLd, calculatorLd, faqLd, Seo } from "../lib/seo";
import { ROUTES } from "../routes";

export default function BillCalculatorPage() {
  const description = "Calculate your monthly electricity bill for Andhra Pradesh or Telangana: domestic, commercial, industrial and agriculture, with a slab-wise breakdown from the official FY 2026-27 tariff orders.";
  return (
    <>
      <Seo title="Electricity Bill Calculator for AP & Telangana (FY 2026-27)" description={description} path={ROUTES.bill}
        jsonLd={[calculatorLd("Electricity Bill Calculator", ROUTES.bill, description), breadcrumbLd([{ name: "Home", path: "/" }, { name: "Electricity Bill Calculator", path: ROUTES.bill }]), faqLd(FAQS.slice(0, 4))]} />
      <PageHeader eyebrow="Monthly electricity calculator" title="Electricity Bill Calculator">
        Enter your monthly units to see your estimated bill, with every charge explained and linked to the official tariff order.
      </PageHeader>
      <div className="container-x py-10"><BillCalculator /></div>
      <section className="container-x py-8">
        <h2 className="h2">Questions about your bill</h2>
        <div className="mt-6 max-w-3xl"><Faq items={FAQS.slice(0, 4)} /></div>
      </section>
    </>
  );
}
