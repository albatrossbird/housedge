// The public promo pitch's dollar claims, against the prices we charge and
// the calculator's own formula. If a price or the range changes so that "one
// bonus bet can pay for a month of Pro" stops being true, this fails.
import { readFileSync } from "node:fs";
import { CATALOG } from "../lib/billing/plans.js";
import { promoMath, americanToDecimal } from "../lib/promoMath.js";
let bad = 0; const ok = (c, m) => { console.log(`${c ? "ok  " : "FAIL"} ${m}`); if (!c) bad++; };
const src = readFileSync(new URL("../components/PromoPitch.js", import.meta.url), "utf8");
const grab = re => src.match(re).slice(1).map(Number);
const [amount, low, high] = grab(/TYPICAL = \{ amount: (\d+), low: (\d+), high: (\d+)/);
const [promo, worse, better] = grab(/HEDGE_EXAMPLE = \{ promoAm: (\d+), worse: (-\d+), better: (-\d+)/);
const kept = h => promoMath("bonus", americanToDecimal(promo), americanToDecimal(h), { amount }).profit;
ok(low > CATALOG.pro.amount / 100, `the LOW end of a $${amount} bonus bet ($${low}) covers a month of Pro`);
ok(high > low, "the range is a range");
ok(Math.abs(kept(worse) - 54.545) < 0.01 && Math.abs(kept(better) - 66.667) < 0.01, "the hedge example is $54.55 against $66.67");
const copy = src.replace(/^\s*\/\/.*$/gm, "");
ok(!/risk-free|guaranteed|pregame|every sports arb|about every|every line/i.test(copy), "no banned wording in the pitch");
ok(/One bonus bet can pay/.test(copy) && /converted correctly/.test(copy), "the claim says can, beside converted correctly");
ok(/unless you cancel before then/.test(copy), "the trial says what it becomes, beside the button");
process.exit(bad ? 1 : 0);
