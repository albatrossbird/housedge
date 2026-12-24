// The list of sportsbook guides, on /promos, /bonus-bet-value and every guide
// (which leaves itself out), so each page links to all the others. The names
// are the page titles people search for, not "click here".
import { BOOK_SLUGS, bookName } from "../lib/promoPublic.js";
import { h2 } from "./LegalPage.js";
import { T } from "./AccountShell.js";

const a = { color: "var(--accent)", display: "inline-block", padding: "4px 0" };

export default function GuideLinks({ except = null, title = "Other sportsbooks" }) {
  return (
    <section>
      <h2 style={h2}>{title}</h2>
      <ul style={{ listStyle: "none", padding: 0, margin: "0 0 8px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(280px, 100%), 1fr))", gap: "2px 18px", fontSize: 15 }}>
        {Object.entries(BOOK_SLUGS).filter(([slug]) => slug !== except).map(([slug, venue]) => (
          <li key={slug}><a href={`/convert/${slug}`} style={a}>How to convert a {bookName(venue)} bonus bet</a></li>
        ))}
      </ul>
      <p style={{ margin: "0 0 14px", fontSize: 14, color: T.muted }}>
        Compare them: <a href="/bonus-bet-value" style={{ color: "var(--accent)" }}>what a $100 bonus bet is worth at each sportsbook</a>.
      </p>
    </section>
  );
}
