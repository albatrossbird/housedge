// The acknowledgment email sent when a subscription starts (trial or paid).
//
// California's automatic-renewal law (Bus. & Prof. Code § 17602, amended
// effective 2025-07-01 to cover trials that convert to paid) and Virginia's
// (Va. Code § 59.1-207.46) want the renewal terms, the cancellation policy
// and how to cancel confirmed in a form the customer can keep. Stripe's
// receipts carry the amount and none of that, so this sends one email per
// subscription through Resend.
//
// ONCE PER SUBSCRIPTION, whoever asks: the webhook tries on
// customer.subscription.created and again on checkout.session.completed, so
// a send that failed the first time gets a second chance. The subscription's
// own metadata records `ack_sent_at`, and Resend's Idempotency-Key covers two
// tries racing each other.
//
// A failed send NEVER fails the webhook. A webhook answering 500 is retried
// by Stripe for three days and can get the endpoint disabled, which would
// stop plans being granted; a missing email is not worth that. The failure
// is returned in the webhook's body and logged.
//
// Needs RESEND_API_KEY (a sending key, server-only) and a sender on the
// verified marketslap.com domain: EMAIL_FROM, default below.
import { stripe, catalogKeyOf } from "./stripe.js";
import { CATALOG, dollars, renewalTerms } from "./plans.js";
import { LEGAL } from "../legal.js";

const DEFAULT_FROM = "MarketSlap <support@marketslap.com>";
const day = sec => new Date(sec * 1000).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "America/New_York" });
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// The email for one subscription, as Stripe holds it now. Pure, so the
// wording is pinned by a test rather than discovered in an inbox.
export function ackEmail(sub, { site = `https://${LEGAL.site}` } = {}) {
  const recurring = (sub.items?.data ?? []).find(it => it.price?.recurring) ?? sub.items?.data?.[0];
  const item = CATALOG[catalogKeyOf(recurring?.price)];
  if (!item) return null;
  const trialing = sub.status === "trialing" && sub.trial_end;
  const terms = renewalTerms(trialing ? CATALOG.trial : item);
  const name = `MarketSlap ${item.name}`;
  const lines = [
    `Thanks for subscribing to ${name}.`,
    "",
    trialing
      ? `Your ${CATALOG.trial.trialDays}-day trial has started. Unless you cancel before ${day(sub.trial_end)}, ${item.name} renews automatically at ${dollars(item.amount)} a ${item.interval}, charged to the card you used, until you cancel.`
      : `${item.name} renews automatically at ${dollars(item.amount)} a ${item.interval}, charged to the card you used, until you cancel. Your next charge is on ${day(sub.current_period_end)}.`,
    `What you agreed to: ${terms}`,
    "",
    "How to cancel: anytime, online, at",
    `${site}/account -> Manage billing -> Cancel plan.`,
    trialing
      ? "Cancel before the trial ends and you pay nothing more."
      : "You keep access to the end of the period you have paid for. Payments already made are not refunded, except where the law requires (see the Terms).",
    "",
    `Your price is a founding price: it stays the same for as long as your subscription stays active.`,
    "",
    `Terms: ${site}/terms`,
    `Privacy: ${site}/privacy`,
    `Questions: ${LEGAL.email}`,
    "",
    `${LEGAL.entity}`,
  ];
  const text = lines.join("\n");
  const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;font-size:15px;line-height:1.5;color:#0e1220">${lines
    .map(l => (l === "" ? "<br>" : `<div>${esc(l).replace(/(https:\/\/\S+)/g, '<a href="$1">$1</a>')}</div>`)).join("")}</div>`;
  return { subject: trialing ? `Your ${name} trial: how renewal and cancelling work` : `Your ${name} subscription: how renewal and cancelling work`, text, html };
}

export async function sendEmail({ to, subject, text, html, idempotencyKey }, env = process.env) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body: JSON.stringify({ from: env.EMAIL_FROM || DEFAULT_FROM, to: [to], reply_to: LEGAL.email, subject, text, html }),
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) throw new Error(`resend ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return r.json();
}

// Send the acknowledgment for one subscription, once. Returns what it did;
// never throws.
export async function acknowledgeSubscription(subId, { emailOf, env = process.env } = {}) {
  try {
    if (!subId) return { ack: "no subscription" };
    if (!env.RESEND_API_KEY) return { ack: "skipped: RESEND_API_KEY is not set" };
    const sub = await stripe("GET", `/subscriptions/${encodeURIComponent(subId)}`);
    if (sub.metadata?.ack_sent_at) return { ack: "already sent", at: sub.metadata.ack_sent_at };
    if (!["active", "trialing", "past_due"].includes(sub.status)) return { ack: `skipped: subscription ${sub.status}` };
    const to = await emailOf(sub.customer);
    if (!to) return { ack: "skipped: no email for the customer" };
    const mail = ackEmail(sub);
    if (!mail) return { ack: "skipped: not a plan we sell" };
    await sendEmail({ to, ...mail, idempotencyKey: `ack-${sub.id}` }, env);
    await stripe("POST", `/subscriptions/${encodeURIComponent(sub.id)}`, { metadata: { ack_sent_at: new Date().toISOString() } });
    return { ack: "sent", to };
  } catch (e) {
    console.error(`acknowledgment for ${subId}: ${e.message}`);
    return { ack: "failed", error: e.message };
  }
}
