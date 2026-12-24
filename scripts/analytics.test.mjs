// What a visitor count may carry (lib/analytics.js): the page and utm_ tags,
// never a sign-in token, a Stripe session, or any other query value.
import { readFileSync, readdirSync } from "node:fs";
import { afterSignIn, beforeSend } from "../lib/analytics.js";
let bad = 0; const ok = (c, m, d = "") => { console.log(`${c ? "ok  " : "FAIL"} ${m}${c ? "" : ` ${d}`}`); if (!c) bad++; };
const o = "https://marketslap.com", view = url => beforeSend({ type: "pageview", url: o + url })?.url;

ok(view("/auth/confirm?token_hash=SECRET&type=email") === undefined, "the page holding a sign-in token is never sent");
ok(view("/account?checkout=done&session_id=cs_live_X#a") === `${o}/account`, "a Stripe session id and the hash are dropped", view("/account?session_id=x"));
ok(view("/signup?next=%2Fmarkets&error=a%40x.com") === `${o}/signup`, "sign-up's next and error are dropped");
ok(view("/bonus-bet-calculator?utm_source=x&utm_campaign=bonus&twclid=abc&email=a") === `${o}/bonus-bet-calculator?utm_source=x&utm_campaign=bonus`, "utm tags stay, click ids and anything else go");
const e = beforeSend({ type: "event", url: `${o}/auth/done?next=%2F`, payload: { name: "Signed up" } });
ok(e?.url === `${o}/auth/done` && e.payload.name === "Signed up", "the sign-up event is sent from /auth/done, without its query");
ok(beforeSend({ type: "pageview", url: "nonsense" }) === null, "an address that cannot be read is not sent");
ok(afterSignIn(true, "/markets?a=1") === "/auth/done?next=%2Fmarkets%3Fa%3D1" && afterSignIn(false, "/markets") === "/markets", "only a new account passes through the counting page");

const root = new URL("..", import.meta.url), files = [];
(function walk(d) { for (const f of readdirSync(new URL(d, root), { withFileTypes: true })) f.isDirectory() ? walk(`${d}${f.name}/`) : /\.m?js$/.test(f.name) && files.push(d + f.name); })("pages/");
for (const d of ["lib/", "lib/auth/", "lib/billing/", "components/"]) for (const f of readdirSync(new URL(d, root))) if (/\.js$/.test(f)) files.push(d + f);
const src = files.map(f => [f, readFileSync(new URL(f, root), "utf8")]);
ok(!src.some(([, s]) => s.includes("@vercel/analytics/server")), "the server-side tracker, which forwards cookies, is not used");
const calls = src.flatMap(([f, s]) => [...s.matchAll(/\btrack\(([^)]*)\)/g)].filter(m => m[1]).map(m => `${f}: ${m[1]}`));
ok(calls.sort().join() === "pages/account.js: FIRST_PAYMENT,pages/auth/done.js: SIGNED_UP", "two events, each a name with nothing attached", calls.join());
process.exit(bad ? 1 : 0);
