// lib/promoMath.js: the free calculator runs the board's own formula.
import { promoMath, americanToDecimal, decimalToAmerican, bonusKept } from "../lib/promoMath.js";

let fails = 0;
const ok = (c, msg, extra = "") => { console.log(`${c ? "  ok " : "FAIL"} ${msg} ${c ? "" : extra}`); if (!c) fails++; };
const near = (a, b, eps = 0.005) => Math.abs(a - b) < eps;

ok(americanToDecimal(300) === 4 && near(americanToDecimal(-350), 1.2857) && americanToDecimal(-110) === 1 + 100 / 110, "American to decimal, both signs");
ok(americanToDecimal(50) === null && americanToDecimal(0) === null && americanToDecimal("x") === null, "odds between -100 and +100, zero and junk are refused");
ok(decimalToAmerican(4) === 300 && decimalToAmerican(1.5) === -200 && decimalToAmerican(1) === null, "decimal to American round-trips");

// The board's own arithmetic (promoMath, board v46), checked by hand:
// $100 bonus at +300, hedged at -350 after fees: hedge 100*3/1.2857 = 233.33,
// profit 300 - 233.33 = 66.67 either way.
const b = promoMath("bonus", 4, americanToDecimal(-350), { amount: 100 });
ok(near(b.hedge, 233.33, 0.01) && near(b.profit, 66.67, 0.01) && near(b.rate, 0.667), "bonus bet: stake not returned, both sides pay the same", JSON.stringify(b));
// Both outcomes really do pay the same: promo wins -> 300 - 233.33; hedge wins -> 233.33*(1.2857-1) = 66.67.
ok(near(b.hedge * (americanToDecimal(-350) - 1), b.profit, 0.01), "bonus: the hedge winning pays the profit too");
ok(near(bonusKept(300, -350), 0.667) && near(bonusKept(-110, -110), 0.433, 0.001), "a bonus bet keeps ~67% at +300/-350 and ~43% at -110/-110");
ok(bonusKept(300, -350) > bonusKept(150, -170), "longer promo odds keep more of a bonus bet");

const n = promoMath("nosweat", 4, americanToDecimal(-350), { amount: 100, refund: 0.7 });
ok(near(n.hedge, 100 * (4 - 0.7) / 1.2857, 0.01) && near(n.profit, 300 - n.hedge, 0.01), "no-sweat: the refund's value lowers the hedge");
// Promo loses: -100 cash + 70 refund value + hedge profit = -30 + hedge*(d2-1) == profit? Check both sides match.
ok(near(-100 + 70 + n.hedge * (americanToDecimal(-350) - 1), n.profit, 0.01), "no-sweat: both sides pay the same, counting the refund at its value");

const bo = promoMath("boost", 2, 2, { amount: 100, boost: 0.5 });
ok(bo.dec === 2.5 && near(bo.hedge, 100 * 2.5 / 2) && near(bo.profit, 150 - 125), "profit boost: +100 boosted 50% reads as +150, hedged at even money");

const c = promoMath("cash", 2, 2, { amount: 100 });
ok(near(c.hedge, 100) && near(c.profit, 0), "a cash bet hedged at the same net price loses nothing and makes nothing");
ok(promoMath("bonus", 1, 2) === null && promoMath("bonus", 2, 2, { amount: 0 }) === null && promoMath("nope", 2, 2) === null, "bad odds, a zero amount or an unknown type return null");

if (fails) { console.log(`${fails} failed`); process.exit(1); }
console.log("all passed");
