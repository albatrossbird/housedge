// Visitor counts, through Vercel Web Analytics (2026-12-24). It is turned on
// in the Vercel dashboard (Analytics, Enable), which starts serving the script
// from the NEXT deployment; until then the script is a 404 and nothing counts.
//
// Browser only. The package's server-side track() is not used: it forwards
// the visitor's whole Cookie header, sign-in tokens included, and the request
// URL, which on /api/auth/callback carries Google's code.
import { track } from "@vercel/analytics";

export const SIGNED_UP = "Signed up";
export const FIRST_PAYMENT = "First payment";
export { track };

// Everything after "?" is dropped except utm_ tags, because our own addresses
// carry a sign-in token (/auth/confirm), a Stripe session (/account), and
// where a reader was headed (/signup?next=). Sign-in steps are not page visits.
export function beforeSend(event) {
  let url;
  try { url = new URL(event.url); } catch { return null; }
  if (event.type === "pageview" && url.pathname.startsWith("/auth/")) return null;
  for (const k of [...url.searchParams.keys()]) if (!/^utm_[a-z]+$/.test(k)) url.searchParams.delete(k);
  url.hash = "";
  return { ...event, url: url.toString() };
}

// Where a sign-in goes next. A NEW account passes through /auth/done, the one
// place the sign-up event is sent: Google returns through the server and the
// board has no analytics script, so neither could send it.
export const afterSignIn = (created, next) => (created ? `/auth/done?next=${encodeURIComponent(next)}` : next);
