// Accounts: the flag, sessions, profiles and referrals, and the board each
// plan may see — driven end to end through the API routes against a fake
// Supabase (Auth and REST), with no network.
process.env.SUPABASE_URL = "https://fake.supabase.co";
process.env.SUPABASE_ANON_KEY = "anon-key";
process.env.SUPABASE_SERVICE_ROLE_KEY = "service-key";
process.env.SPORTS_BOARD_URL = "https://scanner.example/data.json";
process.env.SPORTS_PROMO_URL = "https://scanner.example/promo.json";

const { accountsMode, emailAllowed, safeNext } = await import("../lib/auth/config.js");
const { parseCookies, serializeCookie } = await import("../lib/auth/cookies.js");
const { entitlementsOf, limitBoard, FREE_EV_CAP, FREE_ARB_CAP } = await import("../lib/entitlements.js");
const { normalizeCode, ensureProfile } = await import("../lib/auth/profiles.js");
const { getSession } = await import("../lib/auth/session.js");
const board = (await import("../pages/api/sports-board.js")).default;
const promoRoute = (await import("../pages/api/sports-promos.js")).default;
const send = (await import("../pages/api/auth/send.js")).default;
const verify = (await import("../pages/api/auth/verify.js")).default;
const refRoute = (await import("../pages/api/auth/ref.js")).default;
const callback = (await import("../pages/api/auth/callback.js")).default;
const me = (await import("../pages/api/me.js")).default;
const prefs = (await import("../pages/api/prefs.js")).default;

let failed = 0;
const ok = (c, w, extra = "") => { if (c) console.log(`  ok  ${w}`); else { failed++; console.error(`FAIL ${w} ${extra}`); } };

// ---- fake Supabase -------------------------------------------------------
const S = {};
function reset() {
  Object.assign(S, {
    users: { u1: { id: "u1", email: "a@x.com", user_metadata: {} }, u2: { id: "u2", email: "b@x.com", user_metadata: {} } },
    access: { AT1: "u1", AT2: "u2" },          // live access tokens
    refresh: { RT1: "u1" },                    // live refresh tokens
    hashes: {}, codes: {}, pkce: {},
    profiles: [], affiliates: [{ code: "CREATOR", name: "C", profile_id: "u9", active: true }, { code: "OLDCODE", name: "O", profile_id: null, active: false }],
    authDown: false, otpSent: [], insertRace: false, scanner: null, promoFile: null,
  });
}
const session = uid => { const at = `AT-${uid}-${Math.random()}`; const rt = `RT-${uid}-${Math.random()}`; S.access[at] = uid; S.refresh[rt] = uid; return { access_token: at, refresh_token: rt, expires_in: 3600, user: S.users[uid] }; };
const J = (status, body) => new Response(body == null ? "" : JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const qp = u => Object.fromEntries(u.searchParams);

globalThis.fetch = async (url, opts = {}) => {
  const u = new URL(url);
  const body = opts.body ? JSON.parse(opts.body) : null;
  const bearer = String(opts.headers?.Authorization || "").replace(/^Bearer /, "");
  if (u.host === "scanner.example" && u.pathname === "/promo.json") return S.promoFile ? J(200, S.promoFile) : J(500, {});
  if (u.host === "scanner.example") return S.scanner ? J(200, S.scanner) : J(500, {});
  if (u.pathname.startsWith("/auth/v1/")) {
    if (S.authDown) return J(503, { msg: "down" });
    const p = u.pathname.slice(9);
    if (p === "user" && opts.method === "PUT") { const uid = S.access[bearer]; if (!uid) return J(401, { msg: "invalid JWT" }); S.users[uid].user_metadata = body.data; S.putUser = (S.putUser || 0) + 1; return J(200, S.users[uid]); }
    if (p === "user") return S.access[bearer] ? J(200, S.users[S.access[bearer]]) : J(401, { msg: "invalid JWT" });
    if (p === "token" && u.searchParams.get("grant_type") === "refresh_token") {
      const uid = S.refresh[body.refresh_token]; if (!uid) return J(400, { error_description: "Invalid Refresh Token" });
      delete S.refresh[body.refresh_token]; return J(200, session(uid));
    }
    if (p === "token" && u.searchParams.get("grant_type") === "pkce") {
      const uid = S.pkce[`${body.auth_code}|${body.code_verifier}`]; return uid ? J(200, session(uid)) : J(400, { msg: "bad code" });
    }
    if (p === "otp") {
      S.otpSent.push(body);
      if (!Object.values(S.users).some(x => x.email === body.email)) { const id = `n${Object.keys(S.users).length}`; S.users[id] = { id, email: body.email, user_metadata: body.data || {} }; }
      return J(200, {});
    }
    if (p === "verify") {
      const uid = body.token_hash ? S.hashes[body.token_hash] : S.codes[`${body.email}|${body.token}`];
      return uid ? J(200, session(uid)) : J(403, { msg: "Token has expired or is invalid" });
    }
    if (p === "logout") return new Response(null, { status: 204 });
    return J(404, {});
  }
  if (u.pathname.startsWith("/rest/v1/")) {
    if (opts.headers?.apikey !== "service-key") return J(401, { message: "no key" });
    const table = u.pathname.slice(9), q = qp(u);
    const rows = table === "profiles" ? S.profiles : S.affiliates;
    if (S.no0039 && table === "profiles" && /board_prefs/.test(u.search + (opts.body || ""))) return J(400, { code: "42703", message: "column profiles.board_prefs does not exist" });
    if ((opts.method || "GET") === "GET") {
      return J(200, rows.filter(r => Object.entries(q).every(([k, v]) => k === "select" || (v.startsWith("eq.") ? String(r[k]) === v.slice(3) : v === "is.true" ? r[k] === true : true))));
    }
    if (opts.method === "PATCH" && table === "profiles") {
      const hit = rows.filter(r => Object.entries(q).every(([k, v]) => String(r[k]) === v.slice(3)));
      for (const r of hit) Object.assign(r, body); S.patches = (S.patches || 0) + 1; return new Response(null, { status: 204 });
    }
    if (opts.method === "POST" && table === "profiles") {
      if (S.insertRace) { S.profiles.push({ ...body[0], plan: "free", referred_by: "RACER" }); return J(201, []); }
      const made = body.filter(b => !S.profiles.some(p => p.id === b.id)).map(b => ({ plan: "free", plan_until: null, pass_until: null, ...b }));
      S.profiles.push(...made); return J(201, made);
    }
  }
  return J(404, {});
};

function mkRes() {
  const res = { statusCode: 200, headers: {}, body: undefined, location: null };
  res.status = c => { res.statusCode = c; return res; };
  res.json = b => { res.body = b; return res; };
  res.setHeader = (k, v) => { res.headers[k.toLowerCase()] = v; };
  res.getHeader = k => res.headers[k.toLowerCase()];
  res.redirect = (c, l) => { res.statusCode = c; res.location = l; return res; };
  res.cookies = () => Object.fromEntries([].concat(res.headers["set-cookie"] ?? []).map(c => { const [kv, ...attrs] = c.split("; "); const i = kv.indexOf("="); return [kv.slice(0, i), { value: decodeURIComponent(kv.slice(i + 1)), attrs }]; }));
  return res;
}
const mkReq = ({ method = "GET", query = {}, body, cookies = {}, origin } = {}) => ({
  method, query, body, headers: { host: "marketslap.com", ...(origin ? { origin } : {}), cookie: Object.entries(cookies).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("; ") },
});
async function run(handler, reqOpts) { const res = mkRes(); await handler(mkReq(reqOpts), res); return res; }

// ---- config, cookies -----------------------------------------------------
ok(accountsMode({}) === "off" && accountsMode({ ACCOUNTS_MODE: "ON" }) === "on" && accountsMode({ ACCOUNTS_MODE: "yes" }) === "off", "the flag: off by default, unknown values read as off");
ok(emailAllowed("A@x.com", { ACCOUNTS_MODE: "preview", ACCOUNTS_ALLOWLIST: "a@x.com, b@y.com" }) && !emailAllowed("c@x.com", { ACCOUNTS_MODE: "preview", ACCOUNTS_ALLOWLIST: "a@x.com" }) && !emailAllowed("a@x.com", {}), "preview admits only the allowlist; off admits nobody");
ok(safeNext("/account") === "/account" && safeNext("//evil.com") === "/" && safeNext("https://evil.com") === "/" && safeNext("/\\evil.com") === "/" && safeNext(undefined) === "/", "only on-site paths are post-sign-in destinations");
const c = serializeCookie("ms_at", "a b", { maxAge: 60, secure: true });
ok(/HttpOnly/.test(c) && /Secure/.test(c) && /SameSite=Lax/.test(c) && /Max-Age=60/.test(c) && parseCookies("x=1; ms_at=a%20b").ms_at === "a b", "session cookies are httpOnly, Secure, Lax; values round-trip");

// ---- entitlements --------------------------------------------------------
const now = Date.parse("2026-11-03T12:00:00Z");
const e = p => entitlementsOf(p, now);
ok(!e(null).ev && !e(null).arb, "no profile is the free plan");
ok(e({ plan: "ev" }).ev && !e({ plan: "ev" }).arb && e({ plan: "arb" }).arb && !e({ plan: "arb" }).ev, "the +EV and Arbitrage plans each unlock their own board only");
ok(e({ plan: "pro", plan_until: "2026-12-01T00:00:00Z" }).arb && !e({ plan: "pro", plan_until: "2026-11-01T00:00:00Z" }).ev && e({ plan: "pro", plan_until: "2026-11-01T00:00:00Z" }).plan === "free", "a plan past its end is free");
ok(e({ plan: "ev", pass_until: "2026-11-03T20:00:00Z" }).arb && e({ plan: "ev", pass_until: "2026-11-03T20:00:00Z" }).plan === "ev" && !e({ plan: "free", pass_until: "2026-11-03T11:00:00Z" }).ev, "a day pass unlocks everything until it ends, beside the plan held");

const B = {
  scannedAt: "2026-11-03T12:00:00.000Z", ageSeconds: 0, truncated: false,
  rows: [{ sport: "nfl", label: "low", evNet: 0.01, link: "https://a" }, { sport: "nfl", label: "edge", evNet: 0.031, link: "https://b" }, { sport: "mlb", label: "big", evNet: 0.08, link: "https://c" }, { sport: "mlb", label: "cap", evNet: FREE_EV_CAP }],
  arbs: [{ sport: "nfl", ret: 0.02, legs: [{ link: "https://d" }] }, { sport: "nba", ret: 0.01, legs: [] }],
};
const free = limitBoard(B);
const freeJson = JSON.stringify(free);
ok(free.rows.map(r => r.label).join() === "low" && !/"edge"|"big"|https:\/\/b|https:\/\/c|https:\/\/d/.test(freeJson), "free: prices at the cap or above, and every arb, are not in the response at all", freeJson);
ok(free.locked.ev.count === 3 && free.locked.ev.bySport.mlb === 2 && free.locked.arb.count === 2 && free.locked.arb.bySport.nba === 1 && free.arbs.length === 0, "free: what is locked is counted, by sport");
const evOnly = limitBoard(B, { ev: true, arb: false });
ok(evOnly.rows.length === 4 && evOnly.arbs.length === 0 && !evOnly.locked.ev && evOnly.locked.arb.count === 2, "+EV plan: every price, arbs counted");
const small = limitBoard({ ...B, arbs: [...B.arbs, { sport: "nfl", ret: 0.003, legs: [{ link: "https://small" }] }, { sport: "nfl", ret: FREE_ARB_CAP, legs: [] }, { sport: "nfl", legs: [] }] });
ok(small.arbs.length === 1 && small.arbs[0].ret === 0.003 && small.locked.arb.count === 4 && small.locked.arb.cap === FREE_ARB_CAP, "free: arbs under the arb cap in full; at the cap, above it, or with no return, counted only");
const pro = limitBoard(B, { ev: true, arb: true });
ok(pro.rows.length === 4 && pro.arbs.length === 2 && pro.locked === null, "Sports Pro: the whole board");
{
  const E = { ...B, ended: [{ sport: "nfl", ret: -0.01, ended: true, legs: [{ link: "https://ended" }] }] };
  ok(limitBoard(E).ended.length === 0 && !/https:\/\/ended/.test(JSON.stringify(limitBoard(E))) && limitBoard(E, { ev: true, arb: false }).ended.length === 0, "ended arbs: none for a reader without arbs");
  ok(limitBoard(E, { ev: true, arb: true }).ended.length === 1 && limitBoard(E).locked.arb.count === 2, "ended arbs: all for Pro, and never in a locked count");
}
{
  const E = { ...B, evEnded: [{ sport: "mlb", evNet: 0.04, ended: true, link: "https://evended" }, { sport: "mlb", evNet: -0.02, ended: true, label: "under" }] };
  ok(limitBoard(E).evEnded.length === 0 && !/https:\/\/evended|"under"/.test(JSON.stringify(limitBoard(E))), "ended +EV prices: none for a reader without +EV, whatever their EV");
  ok(limitBoard(E, { ev: true, arb: false }).evEnded.length === 2 && limitBoard(E, { ev: true, arb: true }).evEnded.length === 2, "ended +EV prices: all for a reader with +EV");
  ok(limitBoard(E).locked.ev.count === 3, "ended +EV prices are never in a locked count");
}

// ---- profiles and referrals ----------------------------------------------
ok(normalizeCode(" creator ") === "CREATOR" && normalizeCode("a b") === null && normalizeCode("ab") === null && normalizeCode(null) === null, "codes are trimmed, capitalised and checked");
reset();
let p = await ensureProfile(S.users.u1, { ref: "creator", agreedAt: "2026-11-03T00:00:00Z" });
ok(p.referred_by === "CREATOR" && p.agreed_18_at === "2026-11-03T00:00:00Z" && p.email === "a@x.com", "a first sign-in creates the profile with the referral and the age confirmation");
p = await ensureProfile(S.users.u1, { ref: "OTHER" });
ok(p.referred_by === "CREATOR" && S.profiles.length === 1, "a later sign-in never rewrites the referral");
reset(); S.affiliates[0].profile_id = "u1";
ok((await ensureProfile(S.users.u1, { ref: "CREATOR" })).referred_by === null, "a code is not credited for its own owner's account");
reset();
ok((await ensureProfile(S.users.u1, { ref: "OLDCODE" })).referred_by === null && (await ensureProfile(S.users.u2, { ref: "NOPE" })).referred_by === null, "inactive and unknown codes credit no one");
reset(); S.insertRace = true;
ok((await ensureProfile(S.users.u1, {})).referred_by === "RACER", "a concurrent first sign-in reads the row that won, not an empty answer");

// ---- sessions ------------------------------------------------------------
process.env.ACCOUNTS_MODE = "on";
reset();
let res = mkRes();
ok((await getSession(mkReq({ cookies: { ms_at: "AT1" } }), res)).user?.id === "u1" && !res.headers["set-cookie"], "a live access token is a session, with no cookie churn");
res = mkRes();
let s = await getSession(mkReq({ cookies: { ms_at: "DEAD", ms_rt: "RT1" } }), res);
ok(s.user?.id === "u1" && res.cookies().ms_at?.value.startsWith("AT-u1") && res.cookies().ms_rt?.value.startsWith("RT-u1"), "an expired access token is renewed with the refresh token, and both cookies replaced");
res = mkRes();
s = await getSession(mkReq({ cookies: { ms_at: "DEAD", ms_rt: "GONE" } }), res);
ok(s.user === null && res.cookies().ms_at?.attrs.includes("Max-Age=0") && res.cookies().ms_rt?.attrs.includes("Max-Age=0"), "a rejected refresh token signs out and clears both cookies");
S.authDown = true; res = mkRes();
s = await getSession(mkReq({ cookies: { ms_at: "AT1", ms_rt: "RT1" } }), res);
ok(s.user === null && s.unavailable && !res.headers["set-cookie"], "an Auth outage keeps the cookies: a blip must not sign everyone out");
res = mkRes();
s = await getSession(mkReq({ cookies: { ms_at: "AT1" } }), res);
ok(s.unavailable && !res.headers["set-cookie"], "...including when only the access token is held");
S.authDown = false;
process.env.ACCOUNTS_MODE = "preview"; process.env.ACCOUNTS_ALLOWLIST = "b@x.com"; res = mkRes();
ok((await getSession(mkReq({ cookies: { ms_at: "AT1" } }), res)).user === null && res.cookies().ms_at?.attrs.includes("Max-Age=0"), "preview: an email taken off the allowlist loses its session on the next request");
process.env.ACCOUNTS_MODE = "off";
ok((await getSession(mkReq({ cookies: { ms_at: "AT1" } }), mkRes())).user === null, "off: no sessions at all");

// ---- routes --------------------------------------------------------------
reset();
S.scanner = { scannedAt: "2026-11-03T12:00:00Z", rows: B.rows, arbs: B.arbs };
process.env.ACCOUNTS_MODE = "off";
res = await run(board, {});
ok(res.statusCode === 200 && res.body.rows.length === 4 && res.body.arbs.length === 2 && /s-maxage/.test(res.headers["cache-control"]), "off: the public board is whole, exactly as before accounts");
ok((await run(me, {})).body.enabled === false && (await run(send, { method: "POST", body: { email: "a@x.com", agree: true } })).statusCode === 404, "off: /api/me says disabled and the sign-in routes answer 404");
process.env.ACCOUNTS_MODE = "preview"; process.env.ACCOUNTS_ALLOWLIST = "a@x.com";
ok((await run(board, {})).body.rows.length === 4, "preview: the public board stays whole for everyone");
process.env.ACCOUNTS_MODE = "on";
res = await run(board, {});
ok(res.body.rows.length === 1 && res.body.arbs.length === 0 && res.body.locked.arb.count === 2 && /public/.test(res.headers["cache-control"]), "on: the public (cached) URL serves only the free view");
res = await run(board, { query: { tier: "member" } });
ok(res.statusCode === 401 && /no-store/.test(res.headers["cache-control"]), "the member URL needs a session and is never cached");
S.profiles.push({ id: "u1", email: "a@x.com", plan: "pro", plan_until: null, pass_until: null });
res = await run(board, { query: { tier: "member" }, cookies: { ms_at: "AT1" } });
ok(res.statusCode === 200 && res.body.rows.length === 4 && res.body.arbs.length === 2 && /private/.test(res.headers["cache-control"]), "a Sports Pro member gets the whole board, privately");
res = await run(board, { query: { tier: "member" }, cookies: { ms_at: "AT2" } });
ok(res.statusCode === 200 && res.body.rows.length === 1 && S.profiles.some(p => p.id === "u2"), "a member with no profile yet gets one, on the free plan");

// The promo converter is Pro only (2026-12-11): a free reader gets NO line,
// only counts by sport and the best bonus-bet conversion; Pro gets every line.
console.log("promo converter");
const soon = new Date(Date.now() + 86400e3).toISOString(), past = new Date(Date.now() - 3600e3).toISOString();
const pline = (sport, family, commence, pdec, hdec, game) => ({ sport, event: game, game, home: "H", away: "A", commence, market: "h2h", family, subject: null, who: null, point: null,
  propLimit: null, side: "H", label: `${game} H`, hside: "A", hlabel: `${game} A`,
  p: [{ venue: "draftkings", am: 400, dec: pdec, link: "https://sportsbook.draftkings.com/secret-line", ageS: 10 }],
  h: [{ venue: "draftkings", am: -500, dec: 1.2, decNet: 1.2, limit: null, link: "https://x.test/a", ageS: 5 }, { venue: "novig", am: -400, dec: hdec, decNet: hdec, limit: 500, link: "https://novig.us/secret-hedge", ageS: 5 }] });   // $500 covers a $100 bonus bet's hedge (v57 rule)
S.promoFile = { scannedAt: new Date().toISOString(),
  promos: [pline("basketball_nba", "main", soon, 5, 1.25, "Knicks at Celtics"), pline("americanfootball_nfl", "main", soon, 3, 1.5, "Jets at Bills"),
           pline("basketball_nba", "prop", soon, 9, 1.1, "Prop game"), pline("basketball_nba", "main", past, 9, 1.1, "Started game")],
  offers: [{ id: "dk-1", book: "draftkings", type: "profit_boost", label: "Boost", title: "50% NBA boost", detail: "max $25", sport: "basketball_nba", states: [], ends: soon,
    link: "https://sportsbook.draftkings.com/promos", boost: null, targeted: false, convert: { type: "boost", boost: 50, amount: 25 } }] };
process.env.ACCOUNTS_MODE = "off";
res = await run(promoRoute, {});
ok(res.statusCode === 200 && res.body.promos.length === 4 && !res.body.locked, "off: the converter is whole, like the board");
process.env.ACCOUNTS_MODE = "on";
res = await run(promoRoute, {});
const noLines = b => b.promos.length === 0 && !/secret-line|secret-hedge|Knicks at Celtics|Jets at Bills/.test(JSON.stringify(b));
ok(res.statusCode === 200 && noLines(res.body) && res.body.offers.length === 1 && /public/.test(res.headers["cache-control"]), "on: the public (cached) URL carries no promo line, only the books' public offers");
ok(res.body.locked.promo.count === 2 && res.body.locked.promo.bySport.basketball_nba === 1 && res.body.locked.promo.bySport.americanfootball_nfl === 1,
  "the locked count is what Pro sees by default: props and started games left out, the promo's own book never its hedge", JSON.stringify(res.body.locked));
ok(res.body.locked.promo.bestBonus === 0.8, "the best bonus-bet conversion is computed on the server: (5 - 1) x (1 - 1/1.25) = 80%", JSON.stringify(res.body.locked));
res = await run(promoRoute, { query: { tier: "member" } });
ok(res.statusCode === 401 && /no-store/.test(res.headers["cache-control"]), "signed out, the member URL is 'sign in first' and never cached");
res = await run(promoRoute, { query: { tier: "member" }, cookies: { ms_at: "AT2" } });
ok(res.statusCode === 200 && noLines(res.body) && res.body.locked.promo.count === 2 && res.body.offers.length === 1 && /private/.test(res.headers["cache-control"]), "a signed-in FREE account gets no promo line: the locked summary and the public offers");
res = await run(promoRoute, { query: { tier: "member" }, cookies: { ms_at: "AT1" } });
ok(res.statusCode === 200 && res.body.promos.length === 4 && !res.body.locked && /secret-line/.test(JSON.stringify(res.body)), "a Pro account gets every line, links included, privately");
S.profiles.find(p => p.id === "u2").plan = "arb";
res = await run(promoRoute, { query: { tier: "member" }, cookies: { ms_at: "AT2" } });
ok(noLines(res.body), "the retired arbs-only plan does not carry the converter");
S.profiles.find(p => p.id === "u2").pass_until = new Date(Date.now() + 3600e3).toISOString();
res = await run(promoRoute, { query: { tier: "member" }, cookies: { ms_at: "AT2" } });
ok(res.body.promos.length === 4, "a day pass does");
ok(entitlementsOf({ plan: "pro" }).promo === true && entitlementsOf({ plan: "free" }).promo === false && entitlementsOf({ plan: "ev" }).promo === false, "promo entitlement: Pro or a day pass only");

// sign-in by email
reset();
res = await run(send, { method: "POST", body: { email: "new@x.com" } });
ok(res.statusCode === 400 && /21/.test(res.body.error), "no link without the 21+ confirmation");
res = await run(send, { method: "POST", body: { email: "new@x.com", agree: true }, origin: "https://evil.com" });
ok(res.statusCode === 403, "a cross-site POST is refused");
res = await run(send, { method: "POST", body: { email: "New@X.com", agree: true }, cookies: { ms_ref: "CREATOR" }, origin: "https://marketslap.com" });
ok(res.statusCode === 200 && S.otpSent[0].email === "new@x.com" && S.otpSent[0].data.ref === "CREATOR" && S.otpSent[0].data.agreed_18_at, "the link request carries the referral and the age confirmation on the new user");
const newId = Object.values(S.users).find(x => x.email === "new@x.com").id;
S.hashes.H1 = newId;
res = await run(verify, { method: "POST", body: { token_hash: "H1", type: "email" } });   // a different browser: no ms_ref cookie
const prof = S.profiles.find(p => p.id === newId);
ok(res.statusCode === 200 && res.cookies().ms_at && /HttpOnly/.test(res.cookies().ms_at.attrs.join(";")) && prof?.referred_by === "CREATOR" && prof?.agreed_18_at, "the link signs in on any device, and the profile keeps the referral from the device that asked", JSON.stringify(prof));
res = await run(verify, { method: "POST", body: { token_hash: "H1-used" } });
ok(res.statusCode === 400 && /expired/.test(res.body.error) && !res.headers["set-cookie"], "a spent link says so and signs nobody in");
S.codes["a@x.com|123456"] = "u1";
res = await run(verify, { method: "POST", body: { email: "a@x.com", code: "123 456" } });
ok(res.statusCode === 200 && res.body.created === true && S.profiles.some(p => p.id === "u1"), "the code typed from the email signs in too, and says the account is new");
S.codes["a@x.com|111222"] = "u1";
res = await run(verify, { method: "POST", body: { email: "a@x.com", code: "111222" } });
ok(res.statusCode === 200 && res.body.created === false, "a later sign-in is not a new account");
process.env.ACCOUNTS_MODE = "preview"; process.env.ACCOUNTS_ALLOWLIST = "b@x.com";
ok((await run(send, { method: "POST", body: { email: "a@x.com", agree: true } })).statusCode === 403, "preview: no link for an email off the allowlist");
S.codes["a@x.com|654321"] = "u1";
res = await run(verify, { method: "POST", body: { email: "a@x.com", code: "654321" } });
ok(res.statusCode === 403 && !res.headers["set-cookie"], "preview: and no session for one either, even with a valid code");
process.env.ACCOUNTS_MODE = "on";

// Google
S.pkce["C1|V1"] = "u2";
res = await run(callback, { query: { code: "C1" }, cookies: { ms_pkce: "V1", ms_agree: "2026-11-03T00:00:00Z", ms_next: "/account", ms_ref: "creator" } });
ok(res.statusCode === 302 && res.location === "/auth/done?next=%2Faccount" && res.cookies().ms_at && S.profiles.find(p => p.id === "u2")?.referred_by === "CREATOR", "Google: the code is exchanged, the profile made with the referral, and the reader lands where they were going");
S.pkce["C1b|V1"] = "u2";
res = await run(callback, { query: { code: "C1b" }, cookies: { ms_pkce: "V1", ms_next: "/account" } });
ok(res.statusCode === 302 && res.location === "/account", "Google: a returning member goes straight on, and is not counted as a sign-up", res.location);
res = await run(callback, { query: { code: "C1" }, cookies: { ms_next: "//evil.com" } });
ok(res.statusCode === 302 && res.location.startsWith("/signup?error=") && !res.cookies().ms_at, "Google: no verifier, no session");
res = await run(callback, { query: { code: "C1" }, cookies: { ms_pkce: "WRONG" } });
ok(res.location.startsWith("/signup?error="), "Google: a verifier that does not match is refused");

// referral cookie: first touch wins, only real codes
reset();
res = await run(refRoute, { method: "POST", body: { code: "creator" } });
ok(res.statusCode === 200 && res.cookies().ms_ref?.value === "CREATOR" && res.cookies().ms_ref.attrs.includes("HttpOnly"), "a real code is remembered, httpOnly");
res = await run(refRoute, { method: "POST", body: { code: "OTHER" }, cookies: { ms_ref: "CREATOR" } });
ok(res.body.kept && !res.headers["set-cookie"], "first touch wins: a held code is not replaced");
ok((await run(refRoute, { method: "POST", body: { code: "NOPE" } })).statusCode === 404 && (await run(refRoute, { method: "POST", body: { code: "OLDCODE" } })).statusCode === 404, "unknown and inactive codes are not stored");

// /api/me
S.profiles.push({ id: "u1", email: "a@x.com", plan: "ev", plan_until: "2099-01-01T00:00:00Z", pass_until: null });
S.affiliates.push({ code: "ACODE", name: "A", profile_id: "u1", active: true });
res = await run(me, { query: { full: "1" }, cookies: { ms_at: "AT1" } });
ok(res.body.user.email === "a@x.com" && res.body.plan.id === "ev" && res.body.entitlements.ev && !res.body.entitlements.arb && res.body.affiliateCode === "ACODE" && /no-store/.test(res.headers["cache-control"]), "/api/me: the plan, what it unlocks, and the reader's own code");
ok(!JSON.stringify(res.body).includes("AT1") && !JSON.stringify(res.body).includes("service-key"), "/api/me never echoes a token or key");

// /api/prefs: the board's state follows the account (2026-12-07)
S.users.u1.user_metadata = { ref: "CREATOR", agreed_18_at: "2026-11-03T00:00:00Z" };
res = await run(prefs, { method: "POST", body: { state: "VA" }, cookies: { ms_at: "AT1" }, origin: "https://marketslap.com" });
ok(res.statusCode === 200 && S.users.u1.user_metadata.board_state === "va" && S.users.u1.user_metadata.ref === "CREATOR" && S.users.u1.user_metadata.agreed_18_at, "prefs: the state is saved, lower-cased, and the referral and age agreement are kept");
res = await run(me, { cookies: { ms_at: "AT1" } });
ok(res.body.prefs?.state === "va", "/api/me returns the saved state");
const puts = S.putUser;
ok((await run(prefs, { method: "POST", body: { state: "<x>" }, cookies: { ms_at: "AT1" }, origin: "https://marketslap.com" })).statusCode === 400 && S.putUser === puts, "prefs: anything but two letters is refused and nothing is written");
ok((await run(prefs, { method: "POST", body: { state: "nj" } , origin: "https://marketslap.com" })).statusCode === 401, "prefs: signed out is 401 (the board keeps it in the browser)");
ok((await run(prefs, { method: "POST", body: { state: "nj" }, cookies: { ms_at: "AT1" }, origin: "https://evil.example" })).statusCode === 403 && S.putUser === puts, "prefs: a cross-site POST is refused");
res = await run(prefs, { method: "POST", body: { state: "" }, cookies: { ms_at: "AT1" }, origin: "https://marketslap.com" });
ok(res.statusCode === 200 && !("board_state" in S.users.u1.user_metadata) && S.users.u1.user_metadata.ref === "CREATOR", "prefs: an empty state clears it and keeps the rest");
res = await run(prefs, { method: "POST", body: { state: "ny" }, cookies: { ms_at: "DEAD", ms_rt: "RT1" }, origin: "https://marketslap.com" });
ok(res.statusCode === 200 && S.users.u1.user_metadata.board_state === "ny", "prefs: works on a refreshed session too, as the user");

// /api/prefs board settings (board v49, 2026-12-12): profiles.board_prefs, 0039
{
  const at1 = { ms_at: "AT1" }, o = "https://marketslap.com";
  const board = { off: ["kalshi", 7, "bet365"], toff: ["prop"], pair: ["a", "b", "c"], round: 5, state: "va", total: "250", awin: "24", asize: "250", pmax: "any", phedge: "250", at: 1000, view: "arbs", evil: "x".repeat(10) };
  res = await run(prefs, { method: "GET", cookies: at1 });
  ok(res.statusCode === 200 && res.body.board === null, "board prefs: none saved reads as null");
  res = await run(prefs, { method: "POST", body: { board }, cookies: at1, origin: o });
  const saved = S.profiles.find(p => p.id === "u1")?.board_prefs;
  ok(res.statusCode === 200 && saved && saved.off.join() === "kalshi,bet365" && saved.pair.join() === "b,c" && saved.round === 5 && saved.total === "250" && saved.asize === "250" && saved.pmax === "any" && saved.phedge === "250" && saved.at === 1000, "board prefs: saved through the whitelist (strings only, last two pair, round)", JSON.stringify(saved));
  ok(!("view" in saved) && !("evil" in saved), "board prefs: fields the board does not name are dropped");
  res = await run(prefs, { method: "GET", cookies: at1 });
  ok(res.body.board?.total === "250" && res.headers["cache-control"] === "private, no-store", "board prefs: read back as the member, never cached");
  const n = S.patches;
  res = await run(prefs, { method: "POST", body: { board: { ...board, total: "5", at: 500 } }, cookies: at1, origin: o });
  ok(res.body.kept === true && res.body.board.total === "250" && S.patches === n, "board prefs: an older copy never overwrites a newer one");
  ok((await run(prefs, { method: "POST", body: { board: { total: "x".repeat(70), off: Array(300).fill("y".repeat(64)) } }, cookies: at1, origin: o })).statusCode === 400, "board prefs: over 4KB is refused");
  ok((await run(prefs, { method: "POST", body: { board: "nope" }, cookies: at1, origin: o })).statusCode === 400 && S.patches === n, "board prefs: a non-object is refused and nothing is written");
  ok((await run(prefs, { method: "GET" })).statusCode === 401 && (await run(prefs, { method: "POST", body: { board }, origin: o })).statusCode === 401, "board prefs: signed out is 401 (the board keeps them in the browser)");
  ok((await run(prefs, { method: "POST", body: { board }, cookies: at1, origin: "https://evil.example" })).statusCode === 403 && S.patches === n, "board prefs: a cross-site POST is refused");
  S.no0039 = true;
  res = await run(prefs, { method: "GET", cookies: at1 });
  ok(res.statusCode === 503 && res.body.needsMigration === "0039", "board prefs: before migration 0039, a clear 503", JSON.stringify(res.body));
  S.no0039 = false;
  res = await run(prefs, { method: "POST", body: { board: null }, cookies: at1, origin: o });
  ok(res.statusCode === 200 && S.profiles.find(p => p.id === "u1").board_prefs === null, "board prefs: null clears them");
  res = await run(prefs, { method: "POST", body: { state: "nj" }, cookies: at1, origin: o });
  ok(res.statusCode === 200 && S.users.u1.user_metadata.board_state === "nj", "the state path is unchanged");
}

console.log(failed ? `\n${failed} FAILED` : "\nall passed");
process.exit(failed ? 1 : 0);
