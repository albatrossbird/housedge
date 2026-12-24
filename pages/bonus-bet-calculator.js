// /bonus-bet-calculator: a free, public page (outside the account wall) that
// answers the question most people with a sportsbook promo have: what is this
// bonus bet actually worth, and how much do I bet on the other side?
//
// It is MATH ONLY (components/BonusBetCalc.js, on lib/promoMath.js, the
// board's own formula): no line, price, game or hedge from the scanner, so it
// gives none of the Pro converter away. The converter's job is finding the
// best live hedge across the books and exchanges, after fees, and that is
// what the page sells under the calculator (components/PromoPitch.js).
//
// Wording rules apply (lib/coverage.js): "converted correctly, you profit
// whichever side wins"; never "risk-free" or "guaranteed"; 21+ and the
// helpline are in the footer. In sitemap.xml: it is meant to be found from
// search ("how much is a bonus bet worth"). ?amount=150 prefills the amount
// (the /promos page links an offer's bonus amount in).
//
// NO SPORTSBOOK LINKS on this page or anything it renders: X ads land here,
// and X allows no way to place a bet on a landing page. Our rule is stricter
// than X's on purpose (scripts/ad-landing.test.mjs; CLAUDE.md).
import { useRouter } from "next/router";
import LegalPage, { h2, p } from "../components/LegalPage.js";
import JsonLd, { faqPage } from "../components/JsonLd.js";
import BonusBetCalc from "../components/BonusBetCalc.js";
import PromoPitch from "../components/PromoPitch.js";

export const QA = [
  ["How much is a bonus bet worth?",
    "Usually 60% to 75% of its face value in profit on a game line at +200 to +500, more at longer odds, which need far more cash to hedge. A bonus bet does not return its stake, so a $100 bonus bet at +300 pays $300 if it wins, not $400. Hedging the other side at a fair price turns that into about $65 to $70 whichever way the game goes. At short odds like -110 it keeps under 50%, which is why bonus bets go on underdogs."],
  ["Why do longer odds keep more of a bonus bet?",
    "Because the stake you never get back is a smaller share of what a long shot pays. At +100 the lost stake is half the payout; at +400 it is a fifth. The hedge costs more as the odds get longer, but the lost stake shrinks faster. Most bonus bets convert best somewhere between +200 and +500, as long as the other side is priced fairly."],
  ["What does \"converted correctly\" mean?",
    "Both bets placed at the prices shown, for the stakes the math gives, before either price moves. Place the hedge first where you can (an exchange order can sit unfilled), check it filled, then place the promo bet. Read the promo's terms: minimum odds, eligible markets, and expiry. A bonus bet usually expires in about seven days."],
  ["Is this risk-free?",
    "No. A price can move between the two bets, a bet can be voided (a player who does not play, a postponed game), or one side can fail to fill. Converted correctly it profits whichever side wins, but each step has to go right. Never bet money you cannot afford to lose."],
  ["What is the difference between a bonus bet and a no-sweat bet?",
    "A bonus bet pays out its winnings only, never the stake. A no-sweat bet (also called first-bet insurance or a second chance) is your own cash, and if it loses the book gives the stake back as a bonus bet. That refund is worth about 70% of its face value once you convert it, which the calculator accounts for."],
];

export default function BonusBetCalculator() {
  const { query, isReady } = useRouter();
  const amt = Number(query.amount);
  const initial = isReady && Number.isFinite(amt) && amt > 0 ? { amount: Math.round(amt) } : {};
  return (
    <LegalPage title="Bonus bet calculator" active={null} effective={false}
      metaTitle="Bonus Bet Calculator and Free Bet Converter · MarketSlap"
      description="Free calculator: type in your bonus bet, no-sweat bet, or profit boost and the odds, and see how much to hedge and how much you profit whichever side wins."
      head={<JsonLd data={faqPage(QA)} />}>
      <p style={p}>
        Turn your sportsbook bonus bet into profit, win or lose. A $100 bonus bet is usually $60 to $75 profit on a game line at +200 to
        +500, converted correctly. Type in your promo and the odds and this works out the hedge and your profit.
      </p>
      {/* Always rendered, so it is in the served HTML; the key remounts it when ?amount= is read. */}
      <BonusBetCalc key={initial.amount || "d"} initial={initial} style={{ margin: "18px 0" }} />
      <PromoPitch />
      <p style={{ ...p, fontSize: 14 }}>See <a href="/bonus-bet-value" style={{ color: "var(--accent)" }}>what a $100 bonus bet is worth at each sportsbook</a>, what each book is running now on the <a href="/promos" style={{ color: "var(--accent)" }}>promos page</a>, or the guide for your book: {Object.entries(GUIDES).map(([slug, name], i) => <span key={slug}>{i ? ", " : ""}<a href={`/convert/${slug}`} style={{ color: "var(--accent)" }}>{name}</a></span>)}.</p>
      {QA.map(([q, a]) => <section key={q}><h2 style={h2}>{q}</h2><p style={p}>{a}</p></section>)}
      <h2 style={h2}>How the math works</h2>
      <p style={p}>
        For a bonus bet of <b>B</b> at decimal odds <b>D</b> (so +300 is 4.0), hedged at decimal odds <b>H</b> after fees: hedge stake =
        B × (D − 1) ÷ H, and your profit whichever side wins = B × (D − 1) − hedge. A no-sweat bet counts the refund as part of
        the losing side's return, so its hedge = B × (D − refund) ÷ H. A profit boost of X% turns D into 1 + (D − 1) × (1 + X).
        A cash playthrough hedges the whole payout, B × D ÷ H, and shows what the playthrough costs.
      </p>
    </LegalPage>
  );
}

const GUIDES = { draftkings: "DraftKings", fanduel: "FanDuel", betmgm: "BetMGM", caesars: "Caesars", bet365: "bet365", fanatics: "Fanatics", "hard-rock-bet": "Hard Rock Bet", betrivers: "BetRivers", "bally-bet": "Bally Bet" };
