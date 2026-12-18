// Structured data for search engines and AI search (schema.org JSON-LD).
// One place for the site's identity, so every page describes MarketSlap the
// same way. Prices come from lib/billing/plans.js, never typed here, so the
// markup cannot quote a price Stripe does not charge.
import { CATALOG } from "../lib/billing/plans.js";
import { LEGAL } from "../lib/legal.js";
import { COVERAGE } from "../lib/coverage.js";

export const SITE = "https://marketslap.com";

// A <script> body: "<" escaped so text can never close the tag.
export default function JsonLd({ data }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

export const organization = () => ({
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "MarketSlap",
  legalName: LEGAL.entity,
  url: `${SITE}/`,
  logo: `${SITE}/icon-512.png`,
  email: LEGAL.email,
});

export const website = () => ({
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "MarketSlap",
  url: `${SITE}/`,
});

const usd = cents => (cents / 100).toFixed(2);

export const application = () => ({
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "MarketSlap",
  url: `${SITE}/`,
  applicationCategory: "FinanceApplication",
  operatingSystem: "Any (web browser)",
  description: `Sports arbitrage and +EV prices across ${COVERAGE}, including DraftKings, FanDuel, Kalshi, Polymarket US, Novig, and ProphetX, after fees, rescanned about every 2 minutes. Games before they start only, no live betting. For people 21 and over.`,
  offers: [
    { "@type": "Offer", name: "Free", price: "0", priceCurrency: "USD" },
    { "@type": "Offer", name: `${CATALOG.pro.name} monthly`, price: usd(CATALOG.pro.amount), priceCurrency: "USD" },
    { "@type": "Offer", name: `${CATALOG.pro_year.name} yearly`, price: usd(CATALOG.pro_year.amount), priceCurrency: "USD" },
    { "@type": "Offer", name: CATALOG.pass.name, price: usd(CATALOG.pass.amount), priceCurrency: "USD" },
  ],
  publisher: { "@type": "Organization", name: "MarketSlap", url: `${SITE}/` },
});

export const faqPage = pairs => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: pairs.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
});
