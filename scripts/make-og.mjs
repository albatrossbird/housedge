// Draws the share card, the 1200x630 image every share of the site renders
// (iMessage, X, Slack). It is the only part of the site people read WITHOUT
// visiting it, and twice now it has gone stale as a one-off file with no
// source: the first card kept "Same event, different market" after the hero
// changed, the second kept "Every sports arb" (banned wording) and "every 5
// minutes" after both changed. So the card is drawn from lib/coverage.js,
// the same constants the pages read, and written to OG_IMAGE from there.
//
//   node scripts/make-og.mjs
//
// Change OG_IMAGE to a new file name whenever the card changes: previews are
// cached by image URL, so an overwritten file keeps showing the old card.
// Inter is pulled from Google Fonts and embedded so the card renders the
// same on any machine.
import { readFileSync, writeFileSync, existsSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";
import { HEADLINE, SCAN_LINE, OG_IMAGE, EXCHANGES, SPORTSBOOKS } from "../lib/coverage.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const CACHE = join(root, "node_modules", ".cache-inter-og.woff2");
const pw = await import(process.env.PLAYWRIGHT_PATH || "playwright").catch(() => import("/opt/node-tools/node_modules/playwright/index.js"));

async function inter() {
  if (existsSync(CACHE)) return readFileSync(CACHE);
  const css = await (await fetch(
    "https://fonts.googleapis.com/css2?family=Inter:wght@400;600;800&display=swap",
    { headers: { "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36" } }
  )).text();
  const url = css.match(/\/\*\s*latin\s*\*\/[\s\S]*?url\((https:\/\/[^)]+)\)/)[1];
  const buf = Buffer.from(await (await fetch(url)).arrayBuffer());
  writeFileSync(CACHE, buf);
  return buf;
}

const font = (await inter()).toString("base64");
const markSvg = readFileSync(join(root, "public", "logo-mark-dark.svg"), "utf8").replace("<svg", '<svg width="62" height="64"');
const esc = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");

// The headline on two lines, split at its comma so neither line wraps mid-phrase.
const [h1, h2] = HEADLINE.includes(", ") ? [HEADLINE.slice(0, HEADLINE.indexOf(", ") + 1), HEADLINE.slice(HEADLINE.indexOf(", ") + 2)] : [HEADLINE, ""];
// Names, not counts: the exchanges first (accent), then the first five sportsbooks and "+ more".
const chips = [...EXCHANGES.map(n => [n, "x"]), ...SPORTSBOOKS.slice(0, 5).map(n => [n, "b"]), ["+ more", "b"]];

const html = `<style>
@font-face{font-family:'I';font-weight:100 900;src:url(data:font/woff2;base64,${font}) format('woff2')}
*{margin:0;padding:0;box-sizing:border-box}
body{width:1200px;height:630px;background:#0A0C11;font-family:'I',system-ui,sans-serif;position:relative;overflow:hidden;color:#F3F5F9}
body::after{content:"";position:absolute;right:-220px;top:-260px;width:820px;height:820px;border-radius:50%;background:radial-gradient(closest-side,rgba(91,140,255,.16),rgba(91,140,255,0))}
.top{position:absolute;left:94px;right:72px;top:82px;display:flex;align-items:center;justify-content:space-between}
.brand{display:flex;align-items:center;gap:22px}
.wm{font-size:30px;font-weight:800;letter-spacing:.09em;line-height:1}
.wm .b{background:linear-gradient(100deg,#9B80FF 0%,#7C6BF0 45%,#4FC3DA 95%);-webkit-background-clip:text;background-clip:text;color:transparent}
.u{font-size:22px;font-weight:600;color:#6B7FA8}
/* Flow, not absolute tops: a headline that wraps to a third line pushes the rest down instead of overprinting it. */
.pad{position:absolute;left:72px;top:196px;width:1060px;display:flex;flex-direction:column;gap:22px}
.h{font-size:56px;font-weight:800;letter-spacing:-0.02em;line-height:1.1}
.s{font-size:23px;font-weight:400;color:#96A6C8;line-height:1.4;max-width:1000px}
.chips{display:flex;flex-wrap:wrap;gap:12px 10px;margin-top:6px}
.c{font-size:19px;font-weight:600;padding:10px 20px;border-radius:999px;background:#1C2029;color:#E8ECF5;border:1px solid #262B37}
.c.x{background:rgba(91,140,255,.16);border-color:rgba(91,140,255,.45);color:#C9D6FF}
</style>
<div class="top"><div class="brand">${markSvg}<div class="wm">MARKET<span class="b">SLAP</span></div></div><div class="u">marketslap.com</div></div>
<div class="pad">
<div class="h">${esc(h1)}<br>${esc(h2)}</div>
<div class="s">${esc(SCAN_LINE)}</div>
<div class="chips">${chips.map(([n, k]) => `<span class="c ${k}">${esc(n)}</span>`).join("")}</div>
</div>`;

const chromium = (pw.default ?? pw).chromium;
const b = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await p.setContent(html);
await p.evaluate(() => document.fonts.ready);
await p.waitForTimeout(300);
const out = join(root, "public", OG_IMAGE.replace(/^\//, ""));
await p.screenshot({ path: out });
await b.close();
console.log(`wrote ${out} (1200x630)`);
