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
// The home page is decided first (homeTarget, below).
//
// Open without an account: the landing page and its counts, sign-up and sign-in,
// About, FAQ, Contact, Pricing, Terms, Privacy,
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

// Where "/" goes (2026-12-03): Sports is the home page. A reader with a
// session, or anyone while the wall is off, gets the board app itself; a
// visitor without one gets the landing page, which shows the board blurred
// with live counts (/api/board-summary) and never a price. Rewrites, not
// redirects, so the address stays marketslap.com.
export function homeTarget({ isWalled, signedIn }) {
  return isWalled && !signedIn ? "/welcome" : "/sports-app/index.html";
}

export function proxy(request) {
  const url = request.nextUrl;
  const signedIn = hasSession(request.cookies);
  if (url.pathname === "/") return NextResponse.rewrite(new URL(homeTarget({ isWalled: walled(), signedIn }), url));
  if (url.pathname === "/welcome") return signedIn ? NextResponse.redirect(new URL("/", url)) : NextResponse.next();
  if (!walled() || signedIn) return NextResponse.next();
  if (url.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "sign in to see MarketSlap", signIn: true }, { status: 401, headers: { "Cache-Control": "private, no-store" } });
  }
  return NextResponse.redirect(signupUrl(url));
}

export const config = {
  matcher: [
    "/", "/welcome", "/markets", "/sports-app/:path*", "/fees",
    "/api/markets", "/api/movers", "/api/search", "/api/sports-board", "/api/sports-promos",
  ],
};
