// What can be bought, at what price. Read by the pricing page (in the
// browser), by checkout, and by the webhook — one list, so the price a
// reader is shown is the price Stripe charges.
//
// Prices live HERE, not in the Stripe dashboard. lib/billing/stripe.js
// creates each Stripe Price on first use, keyed by `lookupKey`, which
// carries the amount: changing an amount below makes a NEW Stripe price for
// new buyers, and every existing subscription stays on the price it was sold
// at until it is moved by hand. That is the founding-price lock, for free.
//
// ONE paid plan (decided 2026-11-22): Pro, $39 a month or $329 a year, with
// every sports arb and every +EV price. The id stays `pro`. The old $29
// arbs-only plan (`arb`) is no longer sold (offered: false) but stays here,
// so a profile or subscription that names it still reads.
//
// `plan` is the profiles.plan a subscription grants (migration 0033); the
// day pass grants pass_until instead, so it never overwrites a plan.
export const CATALOG = {
  pro:      { key: "pro",      plan: "pro", product: "ms_pro",  name: "Pro",        amount: 3900,  interval: "month" },
  pro_year: { key: "pro_year", plan: "pro", product: "ms_pro",  name: "Pro",        amount: 32900, interval: "year" },
  pass:     { key: "pass",     plan: null,  product: "ms_pass", name: "Day pass",   amount: 500,   hours: 24 },
  // The $1 trial (decided 2026-11-11): $1 today for 3 days of Pro, then Pro
  // monthly at its full price unless cancelled first. `amount` is the
  // one-time fee; the subscription itself is `converts`, with Stripe's
  // trial_period_days. One per account: checkout refuses a customer who has
  // ever had a subscription.
  trial:    { key: "trial",    plan: null,  product: "ms_pro",  name: "Pro trial",  amount: 100,   trialDays: 3, converts: "pro" },
  // +EV on its own is not sold (2026-11-11): its backtests lose after fees
  // on the exchanges, so it rides inside Pro until the forward record shows
  // a kind of +EV that wins. Kept here so a plan that names it still reads.
  ev:       { key: "ev",       plan: "ev",  product: "ms_ev",   name: "+EV",        amount: 4900,  interval: "month", offered: false },
  // The arbs-only plan, sold as "Arbs" and then "Pro" before Pro became the
  // only plan (2026-11-22). Never sold to a real customer.
  arb:      { key: "arb",      plan: "arb", product: "ms_arb",  name: "Arbs",       amount: 2900,  interval: "month", offered: false },
  arb_year: { key: "arb_year", plan: "arb", product: "ms_arb",  name: "Arbs",       amount: 24900, interval: "year",  offered: false },
};

// What checkout will sell. Anything else in CATALOG is refused there.
export const isOffered = item => Boolean(item) && item.offered !== false;

export const PRODUCT_NAMES = {
  ms_ev: "MarketSlap +EV",
  ms_arb: "MarketSlap Arbs",
  ms_pro: "MarketSlap Pro",
  ms_pass: "MarketSlap Day Pass",
};

export const lookupKey = item => `ms_${item.key}_${item.amount}`;
export const isSubscription = item => Boolean(item?.interval);
export const isTrial = item => Boolean(item?.trialDays);
export const dollars = cents => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;

// The renewal terms, in one sentence, for whatever starts a subscription.
// Shown on Stripe's checkout page above the pay button, stored on the
// Checkout Session and subscription beside the time the buyer agreed to
// them, and repeated in the acknowledgment email: California's and
// Virginia's automatic-renewal laws want the terms disclosed, agreed to and
// confirmed in writing, and one string means the three cannot disagree.
// Null for anything that does not renew (the day pass).
export function renewalTerms(item) {
  if (isTrial(item)) {
    const to = CATALOG[item.converts];
    return `${dollars(item.amount)} today for ${item.trialDays} days of ${to.name}. Then ${to.name} renews automatically at ${dollars(to.amount)} a ${to.interval} until you cancel. Cancel before the trial ends and you pay nothing more.`;
  }
  if (isSubscription(item)) return `${item.name} renews automatically at ${dollars(item.amount)} a ${item.interval} until you cancel.`;
  return null;
}
