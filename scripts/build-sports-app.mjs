// Builds the site's /sports page from the MarketSlap Pro board app.
//
//   node scripts/build-sports-app.mjs <board.html>   -> public/sports-app/index.html
//
// The board app is the scanner's (its own repo builds it, as a Claude
// artifact with the scan inlined). The site serves the SAME app, so free and
// Pro are one product, and only changes what has to differ on a public site:
//
//   - no inlined scan: ROWS/ARBS start empty and the page reads the board
//     through the site's own API, /api/sports-board (the public, cached free
//     view) or ?tier=member (the signed-in reader's plan), every 30 seconds. That
//     API is the whitelist (lib/sportsBoard.js) and the plan cut
//     (lib/entitlements.js); nothing here widens either.
//   - what a plan does not unlock arrives as `locked` counts, shown as cards
//     that say how many and lead to sign-up or pricing.
//   - Tracker: a signed-in member's bets live in their account
//     (/api/tracker, 0037), settled each morning from the scanner's results
//     feed once that is connected; a signed-out reader's live in the browser.
//   - site navigation, the Pro badge only for a reader who has Pro, and the
//     legal footer.
//
// Every edit is an exact string replacement that must match ONCE: when the
// app changes under it, the build fails naming the edit, rather than
// shipping a page with a piece silently missing.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { HELP, LINKS_STATEMENT } from "../lib/legal.js";

const src = process.argv[2];
if (!src) { console.error("usage: node scripts/build-sports-app.mjs <board.html>"); process.exit(2); }
let html = readFileSync(src, "utf8");

function once(name, from, to) {
  const n = typeof from === "string" ? html.split(from).length - 1 : (html.match(new RegExp(from.source, from.flags.includes("g") ? from.flags : from.flags + "g")) || []).length;
  if (n !== 1) throw new Error(`edit "${name}": expected 1 match, found ${n}`);
  html = html.replace(from, () => to);   // a function: "$" in the new text is never a pattern
}

// ---- Head
once("title", "<title>MarketSlap Pro</title>",
  `<title>MarketSlap: sports arbitrage and +EV</title>\n<link rel="icon" href="/favicon.ico" sizes="any">\n<link rel="apple-touch-icon" href="/apple-touch-icon.png">\n<link rel="manifest" href="/site.webmanifest">\n<meta name="description" content="Sports arbitrage and +EV prices across Kalshi, Polymarket US, Novig, ProphetX, and the sportsbooks, after fees, rescanned every 2 minutes.">`);
once("claude meta", '<meta name="claude:viewport-fit-sides" content="cover">\n', "");

// ---- The scan is read from the site, never inlined
once("rows", /^let ROWS = .*$/m, "let ROWS = [];");
once("arbs", /^let ARBS = .*$/m, "let ARBS = [];");
once("scanned", /^let SCANNED = .*$/m, 'let SCANNED = "";');
// The promo converter's snapshot (v46): read from /api/sports-promos instead,
// through the same whitelist as the board (lib/sportsBoard.js).
once("promos", /^let PROMOS = .*$/m, "let PROMOS = [];");
once("offers", /^let OFFERS = .*$/m, "let OFFERS = [];");
// The app reads promo.json beside itself every minute and, if its first read
// fails, keeps its snapshot and stops. Here there is no snapshot, so it keeps
// trying, and a hidden tab skips the read (one timer, as the app has it).
once("promo fetch", "const r = await fetch(`promo.json?_=${Date.now()}`, { cache: \"no-store\" });",
  'const r = await fetch(promoUrl(), { cache: "no-store" });');
// The converter is Pro only (2026-12-11): the route sends a free reader no
// line, only a locked summary, which sitePromos() shows as a lock card.
once("promo lock", "const d = await r.json(); promoOk = true;", "const d = await r.json(); promoOk = true; sitePromos(d);");
// The first read waits for /api/me (siteBoot), so a Pro reader asks for the
// member URL at once rather than drawing the locked view first.
once("promo first read", "loadPromos();   // async: its first read lands after the page has drawn\n", "");
once("promo lock card", '<details class="offers" id="poffers" hidden>', '<div class="lockc" id="lockP" hidden></div>\n    <details class="offers" id="poffers" hidden>');
// "Use in converter" on a public offer leads a free reader to the upgrade
// card instead of filling a converter that has no lines for them.
once("promo offer gate", "const o = OFFERS.find(x => x.id === b.dataset.offer); if (!o?.convert) return;",
  "const o = OFFERS.find(x => x.id === b.dataset.offer); if (!o?.convert) return; if (sitePromoGate()) return;");
once("promo hidden", "async function loadPromos() {\n  clearTimeout(promoT); promoT = null;\n",
  'async function loadPromos() {\n  clearTimeout(promoT); promoT = null;\n  if (document.visibilityState === "hidden") { promoT = setTimeout(loadPromos, 60e3); return; }\n');
once("promo retry", "  } catch { if (!promoOk) return; }\n  promoT = setTimeout(loadPromos, 60e3);", "  } catch {}\n  promoT = setTimeout(loadPromos, 60e3);");
once("updated", /<p class="upd" id="upd"[^>]*><span id="updt">[^<]*<\/span><\/p>/, '<p class="upd" id="upd"><span id="updt">Loading…</span></p>');

// ---- Top bar: brand goes home, Pro badge only for Pro, site links
once("brand", '<h1 class="brand" aria-label="MarketSlap Pro">', '<h1 class="brand" aria-label="MarketSlap"><a href="/" class="home" aria-label="MarketSlap home">');
once("pro pill", '<span class="pro" aria-hidden="true">Pro</span></h1>', '</a><span class="pro" id="propill" hidden>Pro</span></h1>');
once("nav", "</select></label>\n  </div>\n</header>",
  `</select></label>\n    <nav class="site" aria-label="Site"><a href="/" aria-current="page">Sports</a><a href="/markets"><span class="long">Prediction markets</span><span class="short">Markets</span></a><a href="/pricing">Pricing</a><a href="/account" id="acct" hidden>Account</a></nav>\n  </div>\n</header>`);

// ---- Locked counts and read errors
once("err banner", '<p class="banner" id="nostate">', '<p class="banner" id="loaderr" role="status" hidden></p>\n  <p class="banner" id="nostate">');
once("lock arbs", '<p class="count num" id="acount"></p>', '<p class="count num" id="acount"></p>\n    <div class="lockc" id="lockA" hidden></div>');
once("lock ev", '<p class="count num" id="count"></p>', '<p class="count num" id="count"></p>\n    <div class="lockc" id="lockE" hidden></div>');

// ---- Tracker: this browser, results by hand
once("tracker banner", "Tracking saves to this page's own storage. Open the board in Claude while signed in to use it.",
  "Tracking could not save in this browser. Private browsing can block it.");
once("tracker learn", "<li><b>Results</b> come from the final box score, checked once a day after the games. You can also mark a result yourself, and undo it.</li>",
  '<li id="trkhow"><b>Saved to your account</b> when you are signed in, so it follows you to any device; otherwise in this browser only. Mark each result yourself once the game is over, and undo it if you need to.</li>');
once("tracker db", 'try { db = await window.claude?.use?.("db"); } catch {}', "try { db = await window.__siteDbReady; } catch {}");
once("tracker sign-in banner", '<p class="banner" id="tnodb" hidden>', '<p class="banner" id="tsign" hidden></p>\n    <p class="banner" id="tnodb" hidden>');

// ---- Footer on every view
once("footer", "  </section>\n</main>",
  `  </section>\n  <footer class="sitefoot"><p>Information only, not betting advice. Prices move between scans, so check the venue before you bet, and only bet where it is legal for you.</p><p>${LINKS_STATEMENT}</p><p>${HELP.minAge}+ only. Gambling problem? Call or text <a href="${HELP.tel}" style="white-space:nowrap"><b>${HELP.phone}</b></a> <span style="white-space:nowrap">(${HELP.digits})</span>.</p><p><a href="/about">About</a> · <a href="/faq">FAQ</a> · <a href="/contact">Contact</a> · <a href="/responsible-gambling">Responsible gambling</a> · <a href="/terms">Terms</a> · <a href="/privacy">Privacy</a></p></footer>\n</main>`);

// ---- Reading the board: replace the app's data.json poll
// The app's own loop (2026-12-07): one timer (pollT), every 30 seconds,
// stopped while the tab is hidden, and its visibilitychange listener calls
// poll() when the tab comes back. So this keeps that shape exactly: clear
// the one timer first, or every return to the tab would start a second
// loop. Unlike the app, a failure never stops it (pollDead stays false):
// the site says the read failed and keeps trying.
once("poll", /async function poll\(\) \{[\s\S]*?\n\}\n/, `async function poll() {
  clearTimeout(pollT); pollT = null;
  if (document.visibilityState === "hidden") return;
  try {
    const r = await fetch(boardUrl(), { cache: "no-store" });
    const d = await r.json().catch(() => null);
    if (!r.ok || !d) siteError(d?.error || \`HTTP \${r.status}\`); else { siteError(null); siteData(d); }
  } catch (e) { siteError(e.message); }
  pollT = setTimeout(poll, 30e3);
}
`);
// A tied two-way moneyline pays 50c a contract at Kalshi, Polymarket US and
// Novig, where a sportsbook refunds it. The settle job stores those legs as
// "tie" (lib/tracker.js legOutcome); the page must price and name it alike.
once("tie profit", "outcomes[i] === \"loss\" ? (l.free ? 0 : -l.stake * (1 - (l.refund || 0))) : 0), 0);",
  "outcomes[i] === \"loss\" ? (l.free ? 0 : -l.stake * (1 - (l.refund || 0))) : outcomes[i] === \"tie\" ? l.stake * (l.decNet / 2 - 1) : 0), 0);");
once("tie label", 'push: "Push", void: "Void" };', `push: "Push", void: "Void", tie: "Tie, 50¢" };
const TIE_HALF = new Set(["kalshi", "polymarket", "novig"]), canTie = d => d.market === "h2h" && d.legs.some(l => TIE_HALF.has(l.venue));`);
once("tie style", ".oc.push, .oc.void {", ".oc.push, .oc.void, .oc.tie {");
once("tie record", '${rec("push") + rec("void") ? `–${rec("push") + rec("void")}` : ""}', '${rec("push") + rec("void") + rec("tie") ? `–${rec("push") + rec("void") + rec("tie")}` : ""}');
once("tie button", '+ `<button type="button" class="btn" data-res="${esc(id)}|p">Push / void</button>', '+ (canTie(d) ? `<button type="button" class="btn" data-res="${esc(id)}|t">Tie</button>` : "") + `<button type="button" class="btn" data-res="${esc(id)}|p">Push / void</button>');
once("tie by hand", 'outs = what === "p" ? Array(n).fill("push") :', 'outs = what === "p" ? Array(n).fill("push") : what === "t" ? d.legs.map(l => TIE_HALF.has(l.venue) ? "tie" : "push") :');
once("tie learn", "a push or void gives the stake back. Novig settles a voided market", "a push or void gives the stake back. When an NFL game ends in a tie, a sportsbook refunds a moneyline bet, but Kalshi, Polymarket US, and Novig pay 50¢ a contract, so an arb between the two is not flat. Novig settles a voided market");
once("poll timer", "let pollOk = false, pollDead = false, pollT = null;", "let pollOk = false, pollDead = false, pollT = null;");
once("start", /\npoll\(\);\n<\/script>/, "\nsiteBoot();\n</script>");

// ---- Site styles and the two helper scripts
const SITE_CSS = `<style>
.brand .home { display: flex; align-items: center; gap: 10px; color: inherit; text-decoration: none; }
nav.site { display: flex; gap: 14px; }
nav.site a { color: var(--muted); font-weight: 650; font-size: 14px; text-decoration: none; white-space: nowrap; }
nav.site a:hover { color: var(--fg); }
nav.site a { padding: 4px 0; border-bottom: 2px solid transparent; }
nav.site a[aria-current="page"] { color: var(--fg); border-bottom-color: var(--accent); }
nav.site .short { display: none; }
/* The app wraps its bar only under 420px; the nav takes its own row under 640px, so the bar must wrap there too,
   or a 430px phone scrolls sideways (2026-12-06). */
@media (max-width: 640px) { .bar-in { flex-wrap: wrap; row-gap: 0; } nav.site { order: 4; flex-basis: 100%; justify-content: flex-start; gap: 18px; margin: -2px 0 2px; } nav.site .long { display: none; } nav.site .short { display: inline; } }
.lockc { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; padding: 14px 16px; border-radius: 18px; background: var(--accent-soft); border: 1px dashed var(--accent); }
.lockc .lt { flex: 1; min-width: 200px; display: grid; gap: 3px; }
.lockc b { font-size: 15px; }
.lockc span { color: var(--muted); font-size: 13.5px; }
.lockc a { flex: none; display: inline-flex; align-items: center; min-height: 38px; padding: 0 16px; border-radius: 999px; background: var(--accent); color: var(--on-accent); font-weight: 700; font-size: 14px; text-decoration: none; }
/* Promos, locked (Pro only, 2026-12-11): the converter's controls go; the lock card and the books' public offers stay. */
#v-promo.plocked > .group, #v-promo.plocked > .chips, #v-promo.plocked > .search, #v-promo.plocked > .tpanel,
#v-promo.plocked > #pcount, #v-promo.plocked > #pcards, #v-promo.plocked > #pmore, #v-promo.plocked > #pempty { display: none !important; }
.lockc.flash { animation: lockflash 1.2s ease-out; }
@keyframes lockflash { 0%, 40% { box-shadow: 0 0 0 4px var(--accent); } 100% { box-shadow: 0 0 0 0 transparent; } }
@media (prefers-reduced-motion: reduce) { .lockc.flash { animation: none; } }
.sitefoot { color: var(--muted); font-size: 12px; line-height: 1.5; display: grid; gap: 4px; margin-top: 8px; }
.sitefoot p { margin: 0; }
.sitefoot a { color: inherit; }
#tsign a { color: var(--accent); font-weight: 650; }
</style>`;

const PRE = `<script>
// The page's database on the site, behind the small slice of the artifact
// database API the app uses (collection(name) with onSnapshot, and
// doc(id).set/update/delete), for its two collections: "bets" (the Tracker)
// and "prefs" (one doc, "board": books, stake and filters, board v49). The
// member's account when signed in (remoteDb: /api/tracker and /api/prefs),
// this browser otherwise (localDb: ms-tracker and ms-prefs). Any other name
// is refused, never stored among the bets. siteBoot decides, once it knows
// who is reading; the app waits on __siteDbReady.
window.__siteDbReady = new Promise(r => { window.__siteDbResolve = r; });
const noCollection = name => ({
  onSnapshot(cb, err) { if (err) setTimeout(() => err(new Error("no collection " + name)), 0); return () => {}; },
  doc: () => { const no = async () => { throw new Error("no collection " + name); }; return { set: no, update: no, delete: no }; },
});
function remotePrefs() {
  let doc = null;
  const subs = new Set();
  const emit = () => { const snap = { docs: doc ? [{ id: "board", data: () => doc }] : [] }; subs.forEach(f => f(snap)); };
  const call = async body => {
    const r = await fetch("/api/prefs", body === undefined ? { cache: "no-store" } : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "HTTP " + r.status);
    return j;
  };
  const put = async v => { const j = await call({ board: v }); doc = j.board || null; emit(); };
  return {
    onSnapshot(cb, err) { subs.add(cb); call().then(j => { doc = j.board || null; emit(); }).catch(e => err && err(e)); return () => subs.delete(cb); },
    doc: id => {
      if (id !== "board") return noCollection("prefs/" + id).doc();
      return { set: v => put(v), update: p => put({ ...(doc || {}), ...p }), delete: () => put(null) };
    },
  };
}
function remoteDb() {
  const bets = remoteBets(), prefs = remotePrefs();
  return { collection: name => (name === "bets" ? bets : name === "prefs" ? prefs : noCollection(name)) };
}
function remoteBets() {
  let cache = {}, timer = null;
  const subs = new Set();
  const emit = () => { const snap = { docs: Object.entries(cache).map(([id, v]) => ({ id, data: () => v })) }; subs.forEach(f => f(snap)); };
  const load = async () => {
    const r = await fetch("/api/tracker", { cache: "no-store" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const j = await r.json(); cache = Object.fromEntries((j.bets || []).map(b => [b.id, b.doc])); emit();
  };
  const send = async body => {
    const r = await fetch("/api/tracker", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error || "HTTP " + r.status); e.code = j.code; throw e; }
    return j;
  };
  return {
    onSnapshot(cb, err) {
      subs.add(cb); load().catch(e => err && err(e));
      // Results land overnight; pick them up while the page stays open.
      if (!timer) timer = setInterval(() => { if (document.visibilityState === "visible") load().catch(() => {}); }, 300e3);
      return () => subs.delete(cb);
    },
    doc: id => ({
      set: async v => { const j = await send({ op: "set", id, doc: v }); cache[id] = j.doc; emit(); },
      update: async p => { const j = await send({ op: "update", id, patch: p }); cache[id] = j.doc; emit(); },
      delete: async () => { await send({ op: "delete", id }); delete cache[id]; emit(); },
    }),
  };
}
function localDb() {
  const KEYS = { bets: "ms-tracker", prefs: "ms-prefs" };
  localStorage.setItem("ms-tracker-probe", "1"); localStorage.removeItem("ms-tracker-probe");
  const cols = {};
  return { collection: name => (KEYS[name] ? (cols[name] ||= localCollection(KEYS[name])) : noCollection(name)) };
}
function localCollection(KEY) {
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } };
  const subs = new Set();
  const emit = () => { const all = read(); const snap = { docs: Object.entries(all).map(([id, v]) => ({ id, data: () => v })) }; subs.forEach(f => f(snap)); };
  const writeAll = all => {
    try { localStorage.setItem(KEY, JSON.stringify(all)); }
    catch (e) { const err = new Error("storage full"); err.code = "quota_exceeded"; throw err; }
    emit();
  };
  return {
    onSnapshot(cb) { subs.add(cb); setTimeout(emit, 0); return () => subs.delete(cb); },
    doc: id => ({
      set: async v => { const all = read(); all[id] = v; writeAll(all); },
      update: async p => { const all = read(); all[id] = { ...(all[id] || {}), ...p }; writeAll(all); },
      delete: async () => { const all = read(); delete all[id]; writeAll(all); },
    }),
  };
}
</script>`;

const POST = `<script>
// The site's side: who is reading, which board they may see, and what is locked.
let ME = null, LOCKED = null;
const boardUrl = () => (ME && ME.user ? "/api/sports-board?tier=member" : "/api/sports-board");
const promoUrl = () => (ME && ME.user ? "/api/sports-promos?tier=member" : "/api/sports-promos");
// The promo converter is Pro only. A locked read carries no line, only how
// many there are by sport and the best share of a bonus bet kept; the
// converter's controls hide and the books' public offers stay.
let PROMO_LOCK = null;
function sitePromos(d) {
  PROMO_LOCK = (d && d.locked && d.locked.promo) || null;
  $("v-promo").classList.toggle("plocked", !!PROMO_LOCK);
  if (!PROMO_LOCK) { $("lockP").hidden = true; return; }
  const L = PROMO_LOCK, n = L.count || 0, best = L.bestBonus != null ? Math.round(L.bestBonus * 100) : null;
  lockCard($("lockP"), n ? \`\${n} promo \${n === 1 ? "line" : "lines"} to convert right now\` : "The promo converter is part of Pro",
    [n ? bySport(L.bySport) + "." : null, best != null && best > 0 ? \`Up to \${best}% kept on a bonus bet.\` : null,
     "Pro converts bonus bets, no-sweats, and profit boosts, with both stakes and links to both bets."].filter(Boolean).join(" "));
}
function sitePromoGate() {
  if (!PROMO_LOCK) return false;
  $("poffers").open = false;
  $("lockP").scrollIntoView({ behavior: "smooth", block: "center" });
  $("lockP").classList.remove("flash"); void $("lockP").offsetWidth; $("lockP").classList.add("flash");
  return true;
}
function siteError(msg) {
  const el = $("loaderr");
  if (!msg) { el.hidden = true; return; }
  el.hidden = false;
  el.textContent = /not configured/.test(msg) ? "The sports board is not connected yet." : \`The board could not be read (\${msg}). It tries again every 30 seconds.\`;
}
function lockCard(el, title, detail) {
  const cta = ME && ME.user ? '<a href="/pricing">See plans</a>' : '<a href="/signup">Sign up free</a>';
  el.innerHTML = \`<span aria-hidden="true">🔒</span><div class="lt"><b>\${esc(title)}</b><span>\${esc(detail)}</span></div>\${cta}\`;
  el.hidden = false;
}
const bySport = m => Object.entries(m || {}).map(([s, n]) => \`\${SPORT[s] || s} \${n}\`).join(" · ");
function showLocked() {
  const L = LOCKED;
  const capTxt = c => \`+\${Math.round(c * 1000) / 10}%\`;
  if (L && L.arb && L.arb.count) {
    const n = L.arb.count, cap = L.arb.cap != null ? capTxt(L.arb.cap) : null;
    lockCard($("lockA"), \`\${n} \${ARBS.length ? "more " : ""}arbitrage \${n === 1 ? "pair" : "pairs"}\${cap ? \` at \${cap} or better\` : ""} right now\`,
      \`\${bySport(L.arb.bySport)}.\${cap ? \` Free shows arbs under \${cap}.\` : ""} Pro shows every one, with the stakes and the return.\`);
  } else $("lockA").hidden = true;
  if (L && L.ev && L.ev.count) {
    const n = L.ev.count, cap = capTxt(L.ev.cap);
    lockCard($("lockE"), \`\${n} more \${n === 1 ? "price" : "prices"} at \${cap} EV or better\`, \`Free shows edges under \${cap}. Pro shows all of them.\`);
  } else $("lockE").hidden = true;
}
const _renderArbs = renderArbs;
// Free with no arb under the cap right now: the lock card says what there
// is, so the filters' "nothing clears" message would mislead.
renderArbs = function () { _renderArbs(); if (LOCKED && LOCKED.arb && LOCKED.arb.count && !ARBS.length) { $("aempty").hidden = true; $("narbs").textContent = ""; $("acount").textContent = ""; } };
function siteData(d) {
  LOCKED = d.locked || null;
  if (d.scannedAt !== SCANNED) useData(d);   // same scan as last minute: nothing to redraw
  showLocked();
}
async function siteBoot() {
  $("acount").textContent = "Loading the board…"; $("aempty").hidden = true; $("empty").hidden = true;
  try { const r = await fetch("/api/me", { cache: "no-store" }); ME = await r.json(); } catch { ME = { enabled: false }; }
  const acct = $("acct");
  if (ME && ME.enabled) { acct.hidden = false; acct.textContent = ME.user ? "Account" : "Sign up"; acct.href = ME.user ? "/account" : "/signup"; }
  $("propill").hidden = !(ME && ME.entitlements && ME.entitlements.arb);
  siteState();
  await siteTracker();
  poll();
  loadPromos();
}
// The state follows a signed-in member (2026-12-07): the account's choice
// wins, since it is the one made last on any device; a state picked in this
// browser before the account had one is sent up once; every change after is
// saved to the account. Signed out, the app's own localStorage keeps it.
function siteState() {
  if (!(ME && ME.user)) return;
  const send = v => fetch("/api/prefs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ state: v }) }).catch(() => {});
  const mine = ME.prefs && ME.prefs.state, here = $("state").value;
  if (mine && mine !== here && [...$("state").options].some(o => o.value === mine)) { $("state").value = mine; save(); stateHint(); }
  else if (!mine && here) send(here);
  $("state").addEventListener("change", () => send($("state").value));
}
async function siteTracker() {
  let impl = null;
  if (ME && ME.user) {
    impl = remoteDb();
    // Bets tracked in this browser before signing in move into the account
    // once, never overwriting one already there.
    try {
      const local = JSON.parse(localStorage.getItem("ms-tracker") || "{}");
      if (Object.keys(local).length) {
        const r = await fetch("/api/tracker", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "import", bets: local }) });
        if (r.ok) localStorage.removeItem("ms-tracker");
      }
    } catch {}
  } else {
    try { impl = localDb(); } catch { impl = null; }
    if (ME && ME.enabled) {
      const b = $("tsign"); b.hidden = false;
      b.innerHTML = 'Saved in this browser only. <a href="/signup">Sign in</a> to keep tracked bets in your account, on any device.';
    }
  }
  if (ME && ME.features && ME.features.trackerResults) {
    $("trkhow").innerHTML = "<b>Saved to your account</b> when you are signed in, so it follows you to any device; otherwise in this browser only. <b>Results</b> for signed-in members are filled in from the final box score each morning after the games. You can also mark a result yourself, and undo it.";
  }
  window.__siteDbResolve(impl);
}
</script>`;

once("site css", "</head><body>", `${SITE_CSS}</head><body>`);
once("pre script", /\n<script>\n/, `\n${PRE}\n<script>\n`);
once("post script", /\nsiteBoot\(\);\n<\/script>/, `\n</script>\n${POST}\n<script>siteBoot();</script>`);

mkdirSync("public/sports-app", { recursive: true });
writeFileSync("public/sports-app/index.html", html);
console.log(`wrote public/sports-app/index.html (${Math.round(html.length / 1024)}KB)`);
