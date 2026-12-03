import { Link } from "react-router-dom";
import PageHeader from "../components/PageHeader";
import { Seo } from "../lib/seo";
import { ROUTES } from "../routes";

export default function AboutPage() {
  return (
    <>
      <Seo title="About Mana Current" description="Mana Current is an independent electricity bill estimator for Andhra Pradesh and Telangana, built on the official APERC and TGERC tariff orders." path={ROUTES.about} />
      <PageHeader eyebrow="About us" title="Accurate estimates, from the official tariff orders" />
      <div className="container-x prose-x max-w-3xl py-10">
        <p>Mana Current helps households, shops, farmers and small industries in Andhra Pradesh and Telangana understand their electricity bill before it arrives. "Mana" means "our" in Telugu.</p>
        <h2>How we work</h2>
        <ul>
          <li><strong>Official sources only.</strong> Every rate comes from the retail supply tariff order of the Andhra Pradesh Electricity Regulatory Commission (APERC) or the Telangana Electricity Regulatory Commission (TGERC), with the page it was taken from.</li>
          <li><strong>No invented numbers.</strong> Where the order doesn't give a figure (electricity duty, fuel surcharge), we say it isn't included instead of guessing. Where we had to interpret a billing rule, the result says so.</li>
          <li><strong>Separate engines per state.</strong> The two states structure their tariffs differently, so each has its own tariff data, and the calculator never mixes them.</li>
          <li><strong>Versioned data.</strong> Tariffs are stored with their effective dates and full change history, so a bill for a given month uses the tariff in force that month.</li>
        </ul>
        <h2>What we are not</h2>
        <p>Mana Current is independent. We are not affiliated with APSPDCL, APCPDCL, APEPDCL, TGSPDCL, TGNPDCL, APERC or TGERC. Our results are estimates; the bill from your DISCOM is always final.</p>
        <p>Spotted a difference from your bill? <Link to={ROUTES.contact}>Tell us</Link> and we'll check it against the order.</p>
      </div>
    </>
  );
}
