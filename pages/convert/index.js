// /convert: the hub for the sportsbook guides. It holds what is the same at
// every book (the steps in full, withdrawing, what can go wrong), so the
// guides themselves can carry only what is that book's own.
import LegalPage, { h2, p, li } from "../../components/LegalPage.js";
import JsonLd, { faqPage } from "../../components/JsonLd.js";
import { T, card } from "../../components/AccountShell.js";
import PromoPitch from "../../components/PromoPitch.js";
import { useOffers } from "../promos.js";
import { BOOK_SLUGS, bookName, bonusTable, etTime } from "../../lib/promoPublic.js";
import { BOOK_TERMS } from "../../lib/bookTerms.js";
import { promoProps } from "../../lib/promoServer.js";
import { EXCHANGES, list } from "../../lib/coverage.js";

const a = { color: "var(--accent)" };
const QA = [
  ["Can I withdraw a bonus bet as cash?",
    "Not directly. A bonus bet can only be wagered, and only its winnings are paid as cash you can withdraw. Converting means placing the bonus bet on one side and your own cash on the other side at a different book or an exchange, so you profit whichever side wins."],
  ["Is converting a bonus bet risk-free?",
    "No. A price can move between the two bets, a bet can be voided (a player who does not play, a postponed game), or one side can fail to fill. A book's terms can also let it withhold a reward or trim the promos it offers an account that only bets promos. Converted correctly it profits whichever side wins, but each step has to go right."],
];

export default function ConvertHub({ initial }) {
  const { data } = useOffers(initial);
  const table = bonusTable(data?.bonusValue);
  return (
    <LegalPage title="How to convert a bonus bet at each sportsbook" active={null} effective={false}
      metaTitle="How to Convert a Bonus Bet at Each Sportsbook · MarketSlap"
      description="Turn a sportsbook bonus bet into profit: the steps, what can go wrong, and a guide for each sportsbook with its expiry, minimum odds, and what a bonus bet is worth there now."
      head={<JsonLd data={faqPage(QA)} />}>
      <p style={p}>
        A bonus bet usually converts to 60% to 75% of its face value in profit on a game line at +200 to +500, when you hedge the other
        side somewhere else. The steps are the same everywhere. The expiry, the odds rules, and what it is worth are not, so pick your sportsbook.
      </p>
      <div style={{ display: "grid", gap: 10, margin: "14px 0 8px" }}>
        {Object.entries(BOOK_SLUGS).map(([slug, venue]) => {
          const o = table?.rows.find(r => r.venue === venue)?.overall;
          return (
            <div key={slug} style={{ ...card, padding: "12px 16px" }}>
              <a href={`/convert/${slug}`} style={{ ...a, fontSize: 15.5, fontWeight: 700 }}>How to convert a {bookName(venue)} bonus bet</a>
              <p style={{ ...p, margin: "3px 0 0", fontSize: 14, color: T.muted }}>
                {o ? `A $${table.amount} bonus bet is typically worth about $${o.cash} profit. ` : ""}Lasts {BOOK_TERMS[venue].lasts}.
              </p>
            </div>
          );
        })}
      </div>
      <p style={{ ...p, fontSize: 13, color: T.muted }}>
        {table ? `Figures from the scan at ${etTime(table.builtAt)}, converted correctly. ` : ""}<a href="/bonus-bet-value" style={a}>See them by sport</a>.
      </p>

      <h2 style={h2}>The four steps</h2>
      <ol style={{ paddingLeft: 20, margin: "0 0 10px" }}>
        <li style={li}><b>Pick a line at +200 to +500 at the book with the bonus bet.</b> Longer odds keep more of it, because the stake you never get back is a smaller share of the payout. Past +500 the hedge needs far more cash.</li>
        <li style={li}><b>Find the other side's best price elsewhere</b>: another sportsbook, or an exchange ({list(EXCHANGES)}), where the fee is small and the price is often tighter.</li>
        <li style={li}><b>Size the hedge.</b> Put both prices into the <a href="/bonus-bet-calculator" style={a}>free calculator</a>. It gives the cash stake for the other side and what you keep whichever side wins.</li>
        <li style={li}><b>Place the hedge first, check it filled, then place the bonus bet.</b> An exchange order can sit unfilled; a sportsbook bet is instant. Prices move, so do both within a minute or two.</li>
      </ol>
      {QA.map(([q, ans]) => <section key={q}><h2 style={h2}>{q}</h2><p style={p}>{ans}</p></section>)}
      <div style={{ height: 8 }} />
      <PromoPitch />
      <p style={{ ...p, fontSize: 13, color: T.muted }}>MarketSlap is not affiliated with these sportsbooks and is not paid by any of them. 21+ only; bet only where it is legal for you.</p>
    </LegalPage>
  );
}

export const getStaticProps = () => promoProps();
