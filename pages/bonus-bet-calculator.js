// /bonus-bet-calculator: a free, public page (outside the account wall) that
// answers the question most people with a sportsbook promo have: what is this
// bonus bet actually worth, and how much do I bet on the other side?
//
// It is MATHS ONLY. It runs the board's own promo formula (lib/promoMath.js)
// on odds the reader types in; it shows no line, price, game or hedge from the
// scanner, so it gives none of the Pro converter away. The converter's job is
// finding the best live hedge across the books and exchanges, after fees, and
// that is what the page sells at the end.
//
// Wording rules apply (lib/coverage.js): "converted correctly, you profit
// whichever side wins"; never "risk-free" or "guaranteed"; 21+ and the
// helpline are in the footer. The page is in sitemap.xml: it is meant to be
// found from search ("how much is a bonus bet worth").
import { useMemo, useState } from "react";
import LegalPage, { h2, p, li } from "../components/LegalPage.js";
import JsonLd, { faqPage } from "../components/JsonLd.js";
import { T, card, input } from "../components/AccountShell.js";
import { promoMath, americanToDecimal, PROMO_TYPES } from "../lib/promoMath.js";
import { CATALOG, dollars } from "../lib/billing/plans.js";
import { SPORTSBOOKS, EXCHANGES, list } from "../lib/coverage.js";

const TYPE_NAMES = { bonus: "Bonus bet (stake not returned)", nosweat: "No-sweat bet (losing stake refunded as a bonus bet)", boost: "Profit boost", cash: "Cash bet (a playthrough)" };
const AMOUNT_LABEL = { bonus: "Bonus bet amount", nosweat: "No-sweat bet amount", boost: "Bet amount", cash: "Bet amount" };

// "$100" for a whole amount, "$66.67" otherwise (the canonical link comes from _app.js).
const money = x => { const a = Math.abs(x); return (x < 0 ? "-" : "") + "$" + (Number.isInteger(Math.round(a * 100) / 100) ? a.toFixed(0) : a.toFixed(2)); };
const pct = x => `${Math.round(x * 1000) / 10}%`;
const sel = { ...input, appearance: "none", WebkitAppearance: "none", cursor: "pointer" };
const lab = { display: "block", fontSize: 12, fontWeight: 650, letterSpacing: ".06em", textTransform: "uppercase", color: T.muted, margin: "0 0 6px" };
const field = { display: "grid", gap: 0 };

const QA = [
  ["How much is a bonus bet worth?",
    "Usually 50% to 80% of its face value in cash, depending on the odds. A bonus bet does not return its stake, so a $100 bonus bet at +300 pays $300 if it wins, not $400. Hedging the other side at a fair price turns that into about $65 to $70 whichever way the game goes. At short odds like -110 it keeps under 50%, which is why bonus bets go on underdogs."],
  ["Why do longer odds keep more of a bonus bet?",
    "Because the stake you never get back is a smaller share of what a long shot pays. At +100 the lost stake is half the payout; at +400 it is a fifth. The hedge costs more as the odds get longer, but the lost stake shrinks faster. Most bonus bets convert best somewhere between +200 and +500, as long as the other side is priced fairly."],
  ["What does \"converted correctly\" mean?",
    "Both bets placed at the prices shown, for the stakes the maths gives, before either price moves. Place the hedge first where you can (an exchange order can sit unfilled), check it filled, then place the promo bet. Read the promo's terms: minimum odds, eligible markets, and expiry. A bonus bet usually expires in about seven days."],
  ["Is this risk-free?",
    "No. A price can move between the two bets, a bet can be voided (a player who does not play, a postponed game), or one side can fail to fill. Converted correctly it profits whichever side wins, but each step has to go right. Never bet money you cannot afford to lose."],
  ["What is the difference between a bonus bet and a no-sweat bet?",
    "A bonus bet is free money that pays out its winnings only. A no-sweat bet (also called first-bet insurance or a second chance) is your own cash, and if it loses the book gives the stake back as a bonus bet. That refund is worth about 70% of its face value once you convert it, which the calculator accounts for."],
];

export default function BonusBetCalculator() {
  const [type, setType] = useState("bonus");
  const [amount, setAmount] = useState("100");
  const [promoAm, setPromoAm] = useState("300");
  const [hedgeAm, setHedgeAm] = useState("-350");
  const [boost, setBoost] = useState("50");
  const [refund, setRefund] = useState("70");

  const m = useMemo(() => {
    const d1 = americanToDecimal(promoAm), d2 = americanToDecimal(hedgeAm);
    return promoMath(type, d1, d2, { amount: Number(amount), boost: (Number(boost) || 0) / 100, refund: Math.min(100, Math.max(0, Number(refund) || 0)) / 100 });
  }, [type, amount, promoAm, hedgeAm, boost, refund]);
  const S = Number(amount) || 0;
  const good = m && m.profit > 0;
  const headline = !m ? null
    : type === "bonus" ? `Your ${money(S)} bonus bet is worth ${money(m.profit)} in cash (${pct(m.rate)}).`
    : type === "nosweat" ? `This no-sweat bet locks in ${money(m.profit)} whichever side wins.`
    : type === "boost" ? `This boost ${good ? "locks in" : "comes to"} ${money(m.profit)} whichever side wins.`
    : `Playing this through costs ${money(-m.profit)} whichever side wins.`;

  const faq = faqPage ? faqPage(QA) : null;
  return (
    <LegalPage title="Bonus bet calculator" active={null} effective={false}
      metaTitle="Bonus bet calculator: what your bonus bet is worth in cash · MarketSlap"
      description="Free calculator: type in your bonus bet, no-sweat bet, or profit boost and the odds, and see how much to hedge and what you keep in cash whichever side wins."
      head={faq && <JsonLd data={faq} />}>
      <p style={p}>
        A sportsbook bonus bet is worth cash, usually 50% to 80% of its face value, if you hedge the other side. Type in your promo
        and the odds and this works out the hedge and what you keep. The maths is the same the MarketSlap promo converter runs; the
        converter's job is finding you the best hedge price live, across {COVERAGE_LINE}.
      </p>

      <section style={{ ...card, padding: "18px", margin: "18px 0", display: "grid", gap: 14 }}>
        <div style={field}>
          <label style={lab} htmlFor="ptype">Promo</label>
          <select id="ptype" style={sel} value={type} onChange={e => setType(e.target.value)}>
            {PROMO_TYPES.map(t => <option key={t} value={t}>{TYPE_NAMES[t]}</option>)}
          </select>
        </div>
        <div style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 150px), 1fr))" }}>
          <div style={field}>
            <label style={lab} htmlFor="amt">{AMOUNT_LABEL[type]} ($)</label>
            <input id="amt" style={input} inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} />
          </div>
          <div style={field}>
            <label style={lab} htmlFor="pam">Promo bet odds</label>
            <input id="pam" style={input} inputMode="numeric" placeholder="+300" value={promoAm} onChange={e => setPromoAm(e.target.value)} />
          </div>
          <div style={field}>
            <label style={lab} htmlFor="ham">Hedge odds (other side)</label>
            <input id="ham" style={input} inputMode="numeric" placeholder="-350" value={hedgeAm} onChange={e => setHedgeAm(e.target.value)} />
          </div>
          {type === "boost" && <div style={field}>
            <label style={lab} htmlFor="bst">Boost (%)</label>
            <input id="bst" style={input} inputMode="numeric" value={boost} onChange={e => setBoost(e.target.value)} />
          </div>}
          {type === "nosweat" && <div style={field}>
            <label style={lab} htmlFor="ref">Refund worth (%)</label>
            <input id="ref" style={input} inputMode="numeric" value={refund} onChange={e => setRefund(e.target.value)} />
          </div>}
        </div>

        {m ? (
          <div data-result style={{ background: good ? T.yesSoft : T.noSoft, border: `1px solid ${good ? T.yes : T.no}`, borderRadius: 16, padding: "14px 16px", display: "grid", gap: 8 }}>
            <p style={{ ...p, margin: 0, font: "800 20px/1.25 var(--display)", color: good ? T.yes : T.no }}>{headline}</p>
            <p style={{ ...p, margin: 0, fontSize: 14.5 }}>
              Bet <b>{money(m.hedge)}</b> on the other side at {fmtAm(hedgeAm)}.
              {type === "boost" && <> The boost makes {fmtAm(promoAm)} pay like {fmtDec(m.dec)}.</>}
              {type === "nosweat" && <> If the promo bet loses, its refund comes back as a bonus bet, counted here at {refund}% of face value: convert it with the bonus bet option above.</>}
            </p>
            <p style={{ ...p, margin: 0, fontSize: 13, color: T.muted }}>
              If the promo bet wins: {money(S * (m.dec - 1))} won{type === "cash" || type === "boost" ? " plus your stake back" : ""}, {money(m.hedge)} lost on the hedge.
              If the hedge wins: {money(m.hedge * (americanToDecimal(hedgeAm) - 1))} won{type === "bonus" ? ", nothing lost (the bonus bet was free)" : type === "nosweat" ? `, ${money(S)} back as a bonus bet` : `, ${money(S)} lost on the promo bet`}.
              {" "}Hedge odds should be the price after the venue's fee: an exchange price before fees reads slightly better than you get.
            </p>
          </div>
        ) : (
          <p data-result style={{ ...p, margin: 0, color: T.muted }}>Enter American odds on both sides (like +300 and -350) and an amount.</p>
        )}
      </section>

      <section style={{ ...card, padding: "18px", margin: "0 0 22px", background: T.accentSoft }}>
        <h2 style={{ ...h2, margin: "0 0 6px" }}>Want the best hedge price, live?</h2>
        <p style={{ ...p, fontSize: 14.5 }}>
          The maths is the easy part. The money is in the hedge price: a few cents better on the other side is a few dollars more
          kept, and the best price moves between {list(EXCHANGES)} and the sportsbooks all day. The MarketSlap promo converter scans
          them every 2 minutes, lists every line you can place a promo on with the best hedge after fees, works out both stakes,
          and links to both bets. Converted correctly, you profit whichever side wins.
        </p>
        <ul style={{ paddingLeft: 18, margin: "0 0 12px" }}>
          <li style={li}>A sign-up bonus to convert this week? A <b>{dollars(CATALOG.pass.amount)} day pass</b> gives you Pro for 24 hours.</li>
          <li style={li}>Promos most weeks? <b>Pro</b> is {dollars(CATALOG.pro.amount)} a month, and the first {CATALOG.trial.trialDays} days are {dollars(CATALOG.trial.amount)}.</li>
        </ul>
        <a href="/pricing" style={{ display: "inline-block", background: "var(--accent)", color: T.onAccent, fontWeight: 700, borderRadius: 999, padding: "12px 20px", textDecoration: "none" }}>See plans</a>
      </section>

      {QA.map(([q, a]) => <section key={q}><h2 style={h2}>{q}</h2><p style={p}>{a}</p></section>)}

      <h2 style={h2}>How the maths works</h2>
      <p style={p}>
        For a bonus bet of <b>B</b> at decimal odds <b>D</b> (so +300 is 4.0), hedged at decimal odds <b>H</b> after fees: hedge stake =
        B × (D − 1) ÷ H, and the cash you keep whichever side wins = B × (D − 1) − hedge. A no-sweat bet counts the refund as part of
        the losing side's return, so its hedge = B × (D − refund) ÷ H. A profit boost of X% turns D into 1 + (D − 1) × (1 + X).
        A cash playthrough hedges the whole payout, B × D ÷ H, and shows what the playthrough costs.
      </p>
    </LegalPage>
  );
}

const COVERAGE_LINE = `${list(EXCHANGES)} and sportsbooks like ${list(SPORTSBOOKS.slice(0, 3))}`;
const fmtAm = s => { const n = Number(s); return Number.isFinite(n) && n !== 0 ? (n > 0 ? `+${Math.round(n)}` : `${Math.round(n)}`) : "those odds"; };
const fmtDec = d => (d >= 2 ? `+${Math.round((d - 1) * 100)}` : `${-Math.round(100 / (d - 1))}`);
