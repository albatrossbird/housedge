// The free bonus bet calculator: a promo, an amount and both sides' American
// odds in; the hedge stake, what you keep whichever side wins, and both
// outcomes out. Maths from lib/promoMath.js, the board's own formula, so this
// and the Pro converter cannot disagree. Used by /bonus-bet-calculator and
// each /convert/<book> guide. It shows nothing from the scanner.
import { useMemo, useState } from "react";
import { T, card, input } from "./AccountShell.js";
import { p } from "./LegalPage.js";
import { ResultNudge } from "./PromoPitch.js";
import { promoMath, americanToDecimal, PROMO_TYPES, PROMO_HEDGE_WARN } from "../lib/promoMath.js";

const TYPE_NAMES = { bonus: "Bonus bet (stake not returned)", nosweat: "No-sweat bet (losing stake refunded as a bonus bet)", boost: "Profit boost", cash: "Cash bet (a playthrough)" };
const AMOUNT_LABEL = { bonus: "Bonus bet", nosweat: "No-sweat bet", boost: "Bet", cash: "Bet" };

// "$100" for a whole amount, "$66.67" otherwise.
export const money = x => { const a = Math.abs(x); return (x < 0 ? "-" : "") + "$" + (Number.isInteger(Math.round(a * 100) / 100) ? a.toFixed(0) : a.toFixed(2)); };
export const pct = x => `${Math.round(x * 1000) / 10}%`;
const sel = { ...input, appearance: "none", WebkitAppearance: "none", cursor: "pointer" };
const lab = { display: "block", fontSize: 12, fontWeight: 650, letterSpacing: ".06em", textTransform: "uppercase", color: T.muted, margin: "0 0 6px" };
const field = { display: "grid", gap: 0 };
const fmtAm = s => { const n = Number(s); return Number.isFinite(n) && n !== 0 ? (n > 0 ? `+${Math.round(n)}` : `${Math.round(n)}`) : "those odds"; };
const fmtDec = d => (d >= 2 ? `+${Math.round((d - 1) * 100)}` : `${-Math.round(100 / (d - 1))}`);

export default function BonusBetCalc({ initial = {}, style = {} }) {
  const [type, setType] = useState(initial.type || "bonus");
  const [amount, setAmount] = useState(String(initial.amount ?? "100"));
  const [promoAm, setPromoAm] = useState(String(initial.promoAm ?? "+300"));
  const [hedgeAm, setHedgeAm] = useState(String(initial.hedgeAm ?? "-350"));
  const [boost, setBoost] = useState("50");
  const [refund, setRefund] = useState("70");

  const m = useMemo(() => {
    const d1 = americanToDecimal(promoAm), d2 = americanToDecimal(hedgeAm);
    return promoMath(type, d1, d2, { amount: Number(amount), boost: (Number(boost) || 0) / 100, refund: Math.min(100, Math.max(0, Number(refund) || 0)) / 100 });
  }, [type, amount, promoAm, hedgeAm, boost, refund]);
  const S = Number(amount) || 0;
  const good = m && m.profit > 0;
  const headline = !m ? null
    : type === "bonus" ? `Your ${money(S)} bonus bet is worth ${money(m.profit)} profit, win or lose (${pct(m.rate)}).`
    : type === "nosweat" ? `This no-sweat bet locks in ${money(m.profit)} whichever side wins.`
    : type === "boost" ? `This boost ${good ? "locks in" : "comes to"} ${money(m.profit)} whichever side wins.`
    : `Playing this through costs ${money(-m.profit)} whichever side wins.`;

  return (
    <section style={{ ...card, padding: "18px", display: "grid", gap: 14, ...style }}>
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
          <label style={lab} htmlFor="ham">Other side's odds</label>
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
          {m.hedge > PROMO_HEDGE_WARN * S && <p data-bighedge style={{ ...p, margin: 0, fontSize: 13.5, color: T.no, fontWeight: 650 }}>
            This needs {money(m.hedge)} in cash on the other side, over {PROMO_HEDGE_WARN} times the {type === "bonus" ? "bonus" : "promo"}. A shorter price, around +200 to +500, keeps about as much for far less cash.
          </p>}
        </div>
      ) : (
        <p data-result style={{ ...p, margin: 0, color: T.muted }}>Enter American odds on both sides (like +300 and -350) and an amount.</p>
      )}
      {m && <ResultNudge type={type} profit={m.profit} />}
    </section>
  );
}
