import PageHeader from "../components/PageHeader";
import { Seo } from "../lib/seo";
import { ROUTES } from "../routes";

export default function PrivacyPage() {
  return (
    <>
      <Seo title="Privacy Policy" description="How Mana Current handles data: calculations run in your browser, anonymous usage counts, and contact messages." path={ROUTES.privacy} />
      <PageHeader eyebrow="Privacy policy" title="Privacy Policy" />
      <div className="container-x prose-x max-w-3xl py-10">
        <p><em>Last updated: 10 November 2026.</em></p>
        <h2>Calculations</h2>
        <p>Bills are calculated in your browser. We don't ask for your name, service number, address or meter number to calculate a bill.</p>
        <h2>Anonymous usage counts</h2>
        <p>When you run a calculator we record which calculator you used, the state, the consumer category and a range of units (for example "101–200"), never your exact reading. These counts help us decide which tariffs to add next. They contain no personal information and are not linked to you.</p>
        <h2>Contact form</h2>
        <p>If you send us a message, we store your name, email and message to reply to you. We don't share them or use them for marketing. Ask us to delete them at any time through the contact form.</p>
        <h2>Cookies</h2>
        <p>The public site doesn't set advertising or tracking cookies. The admin area stores a login session in your browser for administrators only.</p>
        <h2>Accuracy</h2>
        <p>Results are estimates based on the official tariff orders and are not an official bill. See the tariff source shown with each result.</p>
      </div>
    </>
  );
}
