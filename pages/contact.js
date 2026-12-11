// Contact: one address, answered by a person.
import LegalPage, { h2, p } from "../components/LegalPage.js";
import { LEGAL } from "../lib/legal.js";

export default function Contact() {
  return (
    <LegalPage title="Contact" active="contact" effective={false} description="How to reach MarketSlap: email support for questions, corrections, billing, and account help.">
      <p style={p}>
        Email <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>. A person reads every message.
      </p>
      <h2 style={h2}>Helpful to include</h2>
      <p style={p}>
        For a price that looks wrong: the game, the market and line, the venue, and roughly when you saw it. For billing: the email
        you signed up with. Never send a password or a card number; we will never ask for one.
      </p>
      <h2 style={h2}>Billing and cancelling</h2>
      <p style={p}>
        You can cancel any time from <a href="/account">your account</a> (Manage billing), with no email needed. Answers to common
        questions are in the <a href="/faq">FAQ</a>.
      </p>
    </LegalPage>
  );
}
