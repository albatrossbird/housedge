// The Pro pitch on the public promo pages (/bonus-bet-calculator, /promos,
// /convert/<book>), and the one-line version under the calculator's result.
//
// The claim is "one bonus bet can pay for a month of Pro", because it holds
// for the reader these pages are for: a $100 bonus bet is usually worth $60 to
// $75 profit and Pro is $39. The arb version of "pays for itself in a day" is
// NOT used here: over 2026-12-13..21 the first ten arbs of a morning at $500
// each made a median $41, cleared $39 on 4 of 8 days, and needed about $5,000
// in play, which is not this reader. Wording rules: lib/coverage.js. "Can",
// never "will"; "converted correctly" beside it; never "risk-free".
//
// Not "every line you can place a promo on": the scanner's promo file is a
// SELECTION (the best-priced lines per book, sport, and odds band).
//
// Every dollar here is computed, from lib/billing/plans.js and
// lib/promoMath.js, so a price change cannot leave the pitch behind.
import { T, card } from "./AccountShell.js";
import { h2, p } from "./LegalPage.js";
import { CATALOG, dollars } from "../lib/billing/plans.js";
import { EXCHANGES, list } from "../lib/coverage.js";
import { promoMath, americanToDecimal } from "../lib/promoMath.js";

// "Usually 60% to 75% of its face value at +200 to +500" (the site's one range).
export const TYPICAL = { amount: 100, low: 60, high: 75 };
// The same $100 bonus bet at +300, hedged at a worse and a better price.
export const HEDGE_EXAMPLE = { promoAm: 300, worse: -450, better: -350 };

const usd = x => `$${Number.isInteger(Math.round(x * 100) / 100) ? Math.round(x) : x.toFixed(2)}`;
const am = n => (n > 0 ? `+${n}` : `${n}`);
export const keptAt = hedgeAm => promoMath("bonus", americanToDecimal(HEDGE_EXAMPLE.promoAm), americanToDecimal(hedgeAm), { amount: TYPICAL.amount }).profit;

// What the reader's own result covers, in words. Null when there is nothing
// true and useful to say (a playthrough, a loss, or under the day pass).
export function coversText(type, profit) {
  if (type === "cash" || !(profit > 0)) return null;
  const month = CATALOG.pro.amount / 100, day = CATALOG.pass.amount / 100, cents = Math.round(profit * 100) / 100;
  if (cents >= month) return { covers: `a month of Pro (${dollars(CATALOG.pro.amount)})`, left: cents - month };
  if (cents >= day) return { covers: `a day pass (${dollars(CATALOG.pass.amount)})`, left: cents - day };
  return null;
}

export function ResultNudge({ type, profit }) {
  const c = coversText(type, profit);
  return (
    <div data-nudge style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", justifyContent: "space-between" }}>
      <p style={{ ...p, margin: 0, fontSize: 14.5, flex: "1 1 260px" }}>
        {c ? <>At these prices, this one promo covers <b>{c.covers}</b>{c.left >= 0.01 ? <> with {usd(c.left)} left over</> : null}. </> : null}
        Pro finds the bet and the hedge for you.
      </p>
      <a href="#pro" style={{ ...btn(false), flex: "0 0 auto" }}>See what Pro does</a>
    </div>
  );
}

const btn = primary => ({
  display: "inline-flex", alignItems: "center", justifyContent: "center", minHeight: 46, padding: "0 20px", boxSizing: "border-box",
  borderRadius: 999, fontWeight: 700, fontSize: 15, textDecoration: "none", textAlign: "center",
  background: primary ? "var(--accent)" : T.raised, color: primary ? T.onAccent : T.text, border: primary ? 0 : `1px solid ${T.border}`,
});
const row = last => ({ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "baseline", padding: "10px 0", borderBottom: last ? 0 : `1px solid ${T.border}`, fontSize: 15 });
const num = { fontWeight: 800, whiteSpace: "nowrap" };
const h3 = { font: "750 16px/1.3 var(--display)", margin: "18px 0 6px" };

// short: the claim, one line and the buttons, for the sportsbook guides. The
// full pitch repeated on nine guides was most of what made them near-copies.
export default function PromoPitch({ book = null, short = false }) {
  const month = CATALOG.pro.amount / 100, t = CATALOG.trial, worse = keptAt(HEDGE_EXAMPLE.worse), better = keptAt(HEDGE_EXAMPLE.better);
  const does = [
    [`Finds the ${book ? `${book} ` : ""}bet.`, "The best-priced lines for your promo, ranked by what you keep."],
    ["Finds the hedge.", `The best price on the other side after fees, across sportsbooks, ${list(EXCHANGES)}. Rescanned every 2 minutes.`],
    ["Sizes both bets.", "Your promo amount in, both stakes out, and links to both bets."],
    ["Keeps working after the promo.", "Pro also has every limit-friendly arb and +EV price the board finds."],
  ];
  return (
    <section id="pro" style={{ ...card, padding: "20px 18px", margin: "0 0 22px", background: T.accentSoft, scrollMarginTop: 80 }}>
      <h2 style={{ ...h2, font: "800 23px/1.2 var(--display)", letterSpacing: "-0.01em", margin: "0 0 8px" }}>One bonus bet can pay for a month of Pro</h2>
      <p style={{ ...p, margin: "0 0 12px" }}>
        The free calculator tells you what a bonus bet is worth once you have both prices. Pro finds {short && book ? `the ${book} line, the best hedge after fees, and both stakes` : "the prices"}.
      </p>
      {!short && <>
      <div style={{ ...card, boxShadow: "none", borderRadius: 16, padding: "4px 14px" }}>
        <div style={row()}><span>A ${TYPICAL.amount} bonus bet, converted correctly</span><span className="num" style={num}>${TYPICAL.low} to ${TYPICAL.high} profit</span></div>
        <div style={row()}><span>A month of Pro</span><span className="num" style={num}>{dollars(CATALOG.pro.amount)}</span></div>
        <div style={row(true)}><b>Left over from the first one</b><span className="num" style={{ ...num, color: T.yes }}>${TYPICAL.low - month} to ${TYPICAL.high - month}</span></div>
      </div>

      <h3 style={h3}>The hedge price decides what you keep</h3>
      <p style={{ ...p, margin: 0 }}>
        Take a ${TYPICAL.amount} bonus bet at {am(HEDGE_EXAMPLE.promoAm)}. Hedge it at {am(HEDGE_EXAMPLE.worse)} and you keep {usd(worse)}. Hedge
        it at {am(HEDGE_EXAMPLE.better)} and you keep {usd(better)}. Same bet, <b>{usd(better - worse)} more</b>, just from a better price on the other side.
      </p>

      <h3 style={h3}>What Pro does for you</h3>
      <ul style={{ listStyle: "none", padding: 0, margin: "0 0 16px", display: "grid", gap: 9 }}>
        {does.map(([b, text]) => (
          <li key={b} style={{ display: "flex", gap: 9, fontSize: 15, lineHeight: 1.5 }}>
            <span aria-hidden="true" style={{ color: T.yes, fontWeight: 800 }}>✓</span><span><b>{b}</b> {text}</span>
          </li>
        ))}
      </ul>
      </>}

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <a href="/pricing" style={{ ...btn(true), flex: "1 1 200px" }}>Try Pro for {dollars(t.amount)}</a>
        <a href="/pricing" style={{ ...btn(false), flex: "1 1 200px" }}>Get a {dollars(CATALOG.pass.amount)} day pass</a>
      </div>
      <p style={{ ...p, margin: "12px 0 0", fontSize: 13, color: T.muted }}>
        {dollars(t.amount)} today for {t.trialDays} days, then {dollars(CATALOG.pro.amount)} a month unless you cancel before then. One trial per account. The
        day pass is {CATALOG.pass.hours} hours of Pro and never renews. Converting takes your own cash for the hedge, and prices can move
        between the two bets.
      </p>
    </section>
  );
}
