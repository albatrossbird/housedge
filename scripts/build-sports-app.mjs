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
//     view) or ?tier=member (the signed-in reader's plan), every minute. That
//     API is the whitelist (lib/sportsBoard.js) and the plan cut
//     (lib/entitlements.js); nothing here widens either.
//   - what a plan does not unlock arrives as `locked` counts, shown as cards
//     that say how many and lead to sign-up or pricing.
//   - Tracker saves in the browser (localStorage) where the artifact used its
//     own database, and results are marked by hand.
//   - site navigation, the Pro badge only for a reader who has Pro, and the
//     legal footer.
//
// Every edit is an exact string replacement that must match ONCE: when the
// app changes under it, the build fails naming the edit, rather than
// shipping a page with a piece silently missing.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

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
  `<title>Sports board · MarketSlap</title>\n<meta name="description" content="Sports arbitrage and +EV prices across Kalshi, Polymarket US, Novig, ProphetX and the sportsbooks, after fees.">`);
once("claude meta", '<meta name="claude:viewport-fit-sides" content="cover">\n', "");

// ---- The scan is read from the site, never inlined
once("rows", /^let ROWS = .*$/m, "let ROWS = [];");
once("arbs", /^let ARBS = .*$/m, "let ARBS = [];");
once("scanned", /^let SCANNED = .*$/m, 'let SCANNED = "";');
once("updated", /<p class="upd" id="upd"[^>]*><span id="updt">[^<]*<\/span><\/p>/, '<p class="upd" id="upd"><span id="updt">Loading…</span></p>');

// ---- Top bar: brand goes home, Pro badge only for Pro, site links
once("brand", '<h1 class="brand" aria-label="MarketSlap Pro">', '<h1 class="brand" aria-label="MarketSlap"><a href="/" class="home" aria-label="MarketSlap home">');
once("pro pill", '<span class="pro" aria-hidden="true">Pro</span></h1>', '</a><span class="pro" id="propill" hidden>Pro</span></h1>');
once("nav", "</select></label>\n  </div>\n</header>",
  `</select></label>\n    <nav class="site" aria-label="Site"><a href="/">Markets</a><a href="/pricing">Pricing</a><a href="/account" id="acct" hidden>Account</a></nav>\n  </div>\n</header>`);

// ---- Locked counts and read errors
once("err banner", '<p class="banner" id="nostate">', '<p class="banner" id="loaderr" role="status" hidden></p>\n  <p class="banner" id="nostate">');
once("lock arbs", '<p class="count num" id="acount"></p>', '<p class="count num" id="acount"></p>\n    <div class="lockc" id="lockA" hidden></div>');
once("lock ev", '<p class="count num" id="count"></p>', '<p class="count num" id="count"></p>\n    <div class="lockc" id="lockE" hidden></div>');

// ---- Tracker: this browser, results by hand
once("tracker banner", "Tracking saves to this page's own storage. Open the board in Claude while signed in to use it.",
  "Tracking could not save in this browser. Private browsing can block it.");
once("tracker learn", "<li><b>Results</b> come from the final box score, checked once a day after the games. You can also mark a result yourself, and undo it.</li>",
  "<li><b>Saved in this browser</b>, on this device only, not in your account. Mark each result yourself once the game is over, and undo it if you need to.</li>");
once("tracker db", 'try { db = await window.claude?.use?.("db"); } catch {}', "try { db = localDb(); } catch {}");

// ---- Footer on every view
once("footer", "  </section>\n</main>",
  `  </section>\n  <footer class="sitefoot"><p>Information only, not betting advice. Prices move between scans, so check the venue before you bet, and only bet where it is legal for you.</p><p><a href="/terms">Terms</a> · <a href="/privacy">Privacy</a> · <a href="mailto:support@marketslap.com">support@marketslap.com</a></p></footer>\n</main>`);

// ---- Reading the board: replace the app's data.json poll
once("poll", /async function poll\(\) \{[\s\S]*?\n\}\n/, `async function poll() {
  if (document.visibilityState === "hidden") return void setTimeout(poll, 60e3);
  try {
    const r = await fetch(boardUrl(), { cache: "no-store" });
    const d = await r.json().catch(() => null);
    if (!r.ok || !d) siteError(d?.error || \`HTTP \${r.status}\`); else { siteError(null); siteData(d); }
  } catch (e) { siteError(e.message); }
  setTimeout(poll, 60e3);
}
`);
once("start", /\npoll\(\);\n<\/script>/, "\nsiteBoot();\n</script>");

// ---- Site styles and the two helper scripts
const SITE_CSS = `<style>
.brand .home { display: flex; align-items: center; gap: 10px; color: inherit; text-decoration: none; }
nav.site { display: flex; gap: 14px; }
nav.site a { color: var(--muted); font-weight: 650; font-size: 14px; text-decoration: none; white-space: nowrap; }
nav.site a:hover { color: var(--accent); }
@media (max-width: 640px) { nav.site { order: 4; flex-basis: 100%; justify-content: flex-end; margin: -4px 0 2px; } }
.lockc { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; padding: 14px 16px; border-radius: 18px; background: var(--accent-soft); border: 1px dashed var(--accent); }
.lockc .lt { flex: 1; min-width: 200px; display: grid; gap: 3px; }
.lockc b { font-size: 15px; }
.lockc span { color: var(--muted); font-size: 13.5px; }
.lockc a { flex: none; display: inline-flex; align-items: center; min-height: 38px; padding: 0 16px; border-radius: 999px; background: var(--accent); color: var(--on-accent); font-weight: 700; font-size: 14px; text-decoration: none; }
.sitefoot { color: var(--muted); font-size: 12px; line-height: 1.5; display: grid; gap: 4px; margin-top: 8px; }
.sitefoot p { margin: 0; }
.sitefoot a { color: inherit; }
</style>`;

const PRE = `<script>
// Tracker storage on the site: this browser's localStorage, behind the small
// slice of the artifact database API the app uses (collection("bets") with
// onSnapshot, and doc(id).set/update/delete).
function localDb() {
  const KEY = "ms-tracker";
  localStorage.setItem(KEY + "-probe", "1"); localStorage.removeItem(KEY + "-probe");
  const read = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } };
  const subs = new Set();
  const emit = () => { const all = read(); const snap = { docs: Object.entries(all).map(([id, v]) => ({ id, data: () => v })) }; subs.forEach(f => f(snap)); };
  const writeAll = all => {
    try { localStorage.setItem(KEY, JSON.stringify(all)); }
    catch (e) { const err = new Error("storage full"); err.code = "quota_exceeded"; throw err; }
    emit();
  };
  return { collection: () => ({
    onSnapshot(cb) { subs.add(cb); setTimeout(emit, 0); return () => subs.delete(cb); },
    doc: id => ({
      set: async v => { const all = read(); all[id] = v; writeAll(all); },
      update: async p => { const all = read(); all[id] = { ...(all[id] || {}), ...p }; writeAll(all); },
      delete: async () => { const all = read(); delete all[id]; writeAll(all); },
    }),
  }) };
}
</script>`;

const POST = `<script>
// The site's side: who is reading, which board they may see, and what is locked.
let ME = null, LOCKED = null;
const boardUrl = () => (ME && ME.user ? "/api/sports-board?tier=member" : "/api/sports-board");
function siteError(msg) {
  const el = $("loaderr");
  if (!msg) { el.hidden = true; return; }
  el.hidden = false;
  el.textContent = /not configured/.test(msg) ? "The sports board is not connected yet." : \`The board could not be read (\${msg}). It tries again every minute.\`;
}
function lockCard(el, title, detail) {
  const cta = ME && ME.user ? '<a href="/pricing">See plans</a>' : '<a href="/signup?next=/sports">Sign up free</a>';
  el.innerHTML = \`<span aria-hidden="true">🔒</span><div class="lt"><b>\${esc(title)}</b><span>\${esc(detail)}</span></div>\${cta}\`;
  el.hidden = false;
}
const bySport = m => Object.entries(m || {}).map(([s, n]) => \`\${SPORT[s] || s} \${n}\`).join(" · ");
function showLocked() {
  const L = LOCKED;
  if (L && L.arb) {
    const n = L.arb.count || 0;
    lockCard($("lockA"), n ? \`\${n} arbitrage \${n === 1 ? "pair" : "pairs"} right now\` : "No arbitrage right now",
      n ? \`\${bySport(L.arb.bySport)}. Pro shows both legs, the stakes and the return.\` : "Pro shows every pair as soon as a scan finds it.");
    $("aempty").hidden = true;
  } else $("lockA").hidden = true;
  if (L && L.ev && L.ev.count) {
    const n = L.ev.count, cap = Math.round(L.ev.cap * 100);
    lockCard($("lockE"), \`\${n} more \${n === 1 ? "price" : "prices"} at +\${cap}% EV or better\`, \`Free shows edges under +\${cap}%. Pro shows all of them.\`);
  } else $("lockE").hidden = true;
}
const _renderArbs = renderArbs;
renderArbs = function () { _renderArbs(); if (LOCKED && LOCKED.arb) { $("aempty").hidden = true; $("narbs").textContent = ""; $("acount").textContent = ""; } };
function siteData(d) {
  LOCKED = d.locked || null;
  if (d.scannedAt !== SCANNED) useData(d);   // same scan as last minute: nothing to redraw
  showLocked();
}
async function siteBoot() {
  $("acount").textContent = "Loading the board…"; $("aempty").hidden = true; $("empty").hidden = true;
  try { const r = await fetch("/api/me", { cache: "no-store" }); ME = await r.json(); } catch { ME = { enabled: false }; }
  const acct = $("acct");
  if (ME && ME.enabled) { acct.hidden = false; acct.textContent = ME.user ? "Account" : "Sign up"; acct.href = ME.user ? "/account" : "/signup?next=/sports"; }
  $("propill").hidden = !(ME && ME.entitlements && ME.entitlements.arb);
  poll();
}
</script>`;

once("site css", "</head><body>", `${SITE_CSS}</head><body>`);
once("pre script", /\n<script>\n/, `\n${PRE}\n<script>\n`);
once("post script", /\nsiteBoot\(\);\n<\/script>/, `\n</script>\n${POST}\n<script>siteBoot();</script>`);

mkdirSync("public/sports-app", { recursive: true });
writeFileSync("public/sports-app/index.html", html);
console.log(`wrote public/sports-app/index.html (${Math.round(html.length / 1024)}KB)`);
