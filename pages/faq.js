// FAQ. Prices come from lib/billing/plans.js and the free caps from
// lib/entitlements.js, so this page cannot quote a number the site does not
// charge or show. The sports named come from the last scan
// (/api/board-summary), so NBA appears here the day the scanner turns it on.
import { useEffect, useState } from "react";
import LegalPage, { h2, p } from "../components/LegalPage.js";
import JsonLd, { faqPage } from "../components/JsonLd.js";
import { SPORTSBOOKS, EXCHANGES, list } from "../lib/coverage.js";
import { CATALOG, dollars } from "../lib/billing/plans.js";
import { FREE_ARB_CAP, FREE_EV_CAP } from "../lib/entitlements.js";
import { LEGAL } from "../lib/legal.js";

const pct = x => `${Math.round(x * 1000) / 10}%`;

// "NFL, college football and NBA" from the summary's display names.
function sportsLine(names) {
  const order = ["NFL", "College football", "NBA", "NHL", "Premier League", "Champions League", "MLS", "College basketball", "MLB"], rank = x => (order.includes(x) ? order.indexOf(x) : 99);
  const n = [...(names && names.length ? names : ["NFL", "College football"])].sort((a, b) => rank(a) - rank(b))
    .map(x => (x.startsWith("College") ? x.toLowerCase() : x));
  return n.length > 1 ? `${n.slice(0, -1).join(", ")} and ${n.at(-1)}` : n[0];
}

const qa = sports => [
  ["What is an arb?",
    "Both sides of the same line priced on two venues so that, after fees, backing both returns more than you stake in total, whichever side wins. The board works out each side's stake for the amount you enter. Most arbs are small, often under 1%, and they close as prices move."],
  ["What is +EV?",
    "A price better than the fair price, which we work out from the sportsbooks with their margin removed. It is a long-run idea, not a sure thing: any single bet can lose, and our own published record shows exchange picks losing after fees. The board's Learn tab has the full history."],
  ["Which venues do you cover?",
    `US sportsbooks (${list(SPORTSBOOKS)}) and prediction markets (${list(EXCHANGES)}), on games before they start; no live betting. Sports right now: ${sportsLine(sports)}. Turn on only the books you have accounts with.`],
  ["Why only games before they start, and why about every 2 minutes?",
    "The board covers games before they start and is rescanned about every 2 minutes, a little longer on the busiest slates; it shows when the last scan ran. Arbs on games before they start often stay open for minutes or hours, so there is time to place both sides with care. Live arbs close in seconds, one side can be repriced or rejected before you finish, and many come from one book's price lagging the game, which books tend to void as an obvious error and are quick to limit accounts for. Limit-friendly is not limit-proof: any account that keeps winning can be limited. Prices can still move between scans, so check the price in the venue's app, and on an arb bet the exchange side first and confirm it filled."],
  ["What does Free include, and what is Pro?",
    `Free shows arbs under ${pct(FREE_ARB_CAP)} and +EV prices under ${pct(FREE_EV_CAP)}, and counts the rest so you can see what is there. Pro shows every arb and +EV price the board finds, and adds the promo converter for bonus bets, no-sweats, and profit boosts, for ${dollars(CATALOG.pro.amount)} a month or ${dollars(CATALOG.pro_year.amount)} a year. There is also a ${dollars(CATALOG.pass.amount)} day pass, and a ${dollars(CATALOG.trial.amount)} trial: ${CATALOG.trial.trialDays} days of Pro that becomes Pro monthly unless you cancel first.`],
  ["What is the promo converter?",
    "A Pro tool that turns sportsbooks' promotions into profit: bonus bets, no-sweat bets, profit boosts, and cash bets with a playthrough. For each line it shows where to place the promo and the best price for the other side at another sportsbook or exchange, with the stake for each, so that, converted correctly, you profit whichever side wins. Each line shows how much of the promo you keep: a bonus bet converts to less than its face value, and keeps more at longer odds. Free accounts see the count of lines and DraftKings' and Bally Bet's public promos."],
  ["How much is a bonus bet worth?",
    "Usually 60% to 75% of its face value in cash on a game line at +200 to +500: a bonus bet does not return its stake, so it converts best on underdogs, hedged at a fair price; longer odds keep a little more but need several times the bonus in cash to hedge. The free bonus bet calculator at /bonus-bet-calculator works out the hedge and what you keep for any odds; the Pro converter finds the best live hedge for you."],
  ["How do I convert a promo?",
    "Pick the promo type, your book, and the amount on the Promos tab, then open a line. Place both bets at the stakes shown. When the hedge is at an exchange, place it first and check it filled for the full amount, then place the promo bet at your book. Check both prices are still there before you bet: prices move. Check the promo's own terms too, since minimum odds, eligible markets, and expiry differ by book."],
  ["How do I cancel?",
    "From your account page: Manage billing, then cancel. No email or phone call needed. You keep Pro until the end of the period you paid for."],
  ["How does MarketSlap compare with other tools?",
    `Most arb and +EV tools are built for speed: they rescan in seconds, cover live betting, and often cost $80 to $200 or more a month for arbs. MarketSlap does less on purpose: games before they start only, rescanned about every 2 minutes, on one simple board with one plan, for ${dollars(CATALOG.pro.amount)} a month.`],
  ["Can I use this where sports betting is not legal?",
    "No. MarketSlap is for people 21 and over, and you should only bet where it is legal for you. MarketSlap shows prices; it does not take bets or hold money."],
  ["Will a sportsbook limit me?",
    "It can. Sportsbooks limit accounts that win, especially on player props, and can void a bet they call an obvious error. No one can see your own account's limit but the book, so check the full stake is accepted before you bet the other side."],
  ["What is the Prediction markets tab?",
    "The same question on Kalshi and Polymarket priced side by side after fees, for politics, economics, crypto, and sports games. It is free with an account."],
];

export default function Faq() {
  const [sports, setSports] = useState(null);
  useEffect(() => {
    fetch("/api/board-summary").then(r => (r.ok ? r.json() : null)).then(d => d && Array.isArray(d.sports) && d.sports.length && setSports(d.sports)).catch(() => {});
  }, []);
  return (
    <LegalPage title="FAQ" active="faq" effective={false} metaTitle="Sports arbitrage and +EV betting FAQ · MarketSlap"
      description="What an arb and +EV are, which sportsbooks and exchanges are covered, what Free and Pro include, how to cancel, and whether books limit you."
      head={<JsonLd data={faqPage(qa(sports))} />}>
      {qa(sports).map(([q, a]) => (
        <section key={q}>
          <h2 style={h2}>{q}</h2>
          <p style={p}>{a}</p>
        </section>
      ))}
      <h2 style={h2}>Something else?</h2>
      <p style={p}>Email <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>.</p>
    </LegalPage>
  );
}
