// The account wall (2026-12-02): with ACCOUNTS_MODE=on, nothing on
// MarketSlap is readable without an account, free things included.
//
// Next's proxy (the former middleware) runs before the page, the API and
// the CDN cache, so a cached public response is never handed to a visitor
// without a session cookie. It only checks that a session cookie is
// PRESENT: the pages and routes behind it still verify the session for
// anything a plan unlocks (/api/sports-board?tier=member, /api/tracker), so a
// forged cookie gets at most the free view, which is all this wall guards.
//
// Open without an account: sign-up and sign-in, Pricing, Terms, Privacy,
// the account and billing routes, and every job route (crons carry no
// session; they have CRON_SECRET). The wall is an explicit list of content
// paths below, so a new job route is never walled by accident.
//
// A page redirects to /signup?next=<where they were going>, carrying any
// ?ref= affiliate code so the link still credits its creator. An API answers
// 401 with signIn: true.
//
// Off in `off` and `preview` (the allowlist already decides who can sign
// in), and REQUIRE_ACCOUNT=0 switches it off in `on` too.
import { NextResponse } from "next/server";
import { accountsMode } from "./lib/auth/config.js";
import { COOKIE } from "./lib/auth/cookies.js";

export function walled(env = process.env) {
  return accountsMode(env) === "on" && env.REQUIRE_ACCOUNT !== "0";
}

export function hasSession(cookies) {
  return Boolean(cookies.get(COOKIE.access)?.value || cookies.get(COOKIE.refresh)?.value);
}

export function signupUrl(url) {
  const to = new URL("/signup", url);
  const ref = url.searchParams.get("ref");
  const rest = new URLSearchParams(url.searchParams);
  rest.delete("ref");
  const next = url.pathname + (rest.toString() ? `?${rest}` : "");
  if (next !== "/") to.searchParams.set("next", next);
  if (ref) to.searchParams.set("ref", ref);
  return to;
}

export function proxy(request) {
  if (!walled() || hasSession(request.cookies)) return NextResponse.next();
  const url = request.nextUrl;
  if (url.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "sign in to see MarketSlap", signIn: true }, { status: 401, headers: { "Cache-Control": "private, no-store" } });
  }
  return NextResponse.redirect(signupUrl(url));
}

export const config = {
  matcher: [
    "/", "/sports", "/sports-app/:path*", "/fees",
    "/api/markets", "/api/movers", "/api/search", "/api/sports-board",
  ],
};
