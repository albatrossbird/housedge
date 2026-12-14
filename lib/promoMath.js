// The promo converter's maths, in one place for the free public calculator
// (/bonus-bet-calculator) and anything else on the site that quotes what a
// promo is worth. It is the SAME formula the board app runs (its promoMath,
// board v46): the free page and the Pro converter must never disagree about
// what a bonus bet turns into.
//
//   bonus    stake is not returned: a $100 bonus bet at +300 pays $300, not $400
//   nosweat  a losing stake comes back as a bonus bet, worth `refund` (0-1)
//   boost    a cash bet whose profit is multiplied by (1 + boost)
//   cash     a plain cash bet (a playthrough): hedge it to lose as little as possible
//
// The hedge is sized so both outcomes pay the same. `profit` is that payout,
// after the hedge venue's fee (pass the hedge's NET decimal odds, as the board
// does with decNet). `rate` is profit over the promo amount: for a bonus bet,
// the share of its face value kept as cash.

export function americanToDecimal(am) {
  const a = Number(am);
  if (!Number.isFinite(a) || a === 0 || (a > -100 && a < 100)) return null;
  return a > 0 ? 1 + a / 100 : 1 + 100 / -a;
}

export function decimalToAmerican(dec) {
  const d = Number(dec);
  if (!Number.isFinite(d) || d <= 1) return null;
  return d >= 2 ? Math.round((d - 1) * 100) : -Math.round(100 / (d - 1));
}

export const PROMO_TYPES = ["bonus", "nosweat", "boost", "cash"];

// The free calculator warns when the hedge is over this many times the promo
// amount: past +500 a bonus bet's hedge costs several times the bonus in cash
// and keeps less (see PROMO_MAX_DEC in lib/sportsBoard.js).
export const PROMO_HEDGE_WARN = 5;

export function promoMath(type, d1, d2, { amount = 100, boost = 0, refund = 0.7 } = {}) {
  if (!PROMO_TYPES.includes(type) || !(d1 > 1) || !(d2 > 1) || !(amount > 0)) return null;
  const S = amount, D = type === "boost" ? 1 + (d1 - 1) * (1 + boost) : d1;
  const hedge = type === "bonus" ? S * (D - 1) / d2 : type === "nosweat" ? S * (D - refund) / d2 : S * D / d2;
  const profit = S * (D - 1) - hedge;
  return { dec: D, hedge, profit, rate: profit / S };
}

// What a bonus bet at `promoAm` is worth when hedged at `hedgeAm`, as a share
// of its face value. The headline number on the calculator.
export const bonusKept = (promoAm, hedgeAm) => {
  const m = promoMath("bonus", americanToDecimal(promoAm), americanToDecimal(hedgeAm));
  return m ? m.rate : null;
};
