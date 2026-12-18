// Renders carousel slides to PNG (1080x1350, Instagram 4:5) in the site's dark theme.
// Usage: node docs/marketing/images/render.mjs <slides.json> <out-dir>
// slides.json: { "slides": [ { "kicker": "...", "title": "...", "body": "...", "foot": "..." } ] }
import { readFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const [, , specPath, outDir] = process.argv;
const spec = JSON.parse(readFileSync(specPath, "utf8"));
const here = path.dirname(new URL(import.meta.url).pathname);
const logo = readFileSync(path.join(here, "../../../public/logo-mark-dark.svg"), "utf8");
const esc = (s = "") => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const n = spec.slides.length;

const page_ = (s, i) => `<!doctype html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}
body{width:1080px;height:1350px;background:#0a0c11;color:#f3f5f9;
 font-family:-apple-system,"SF Pro Display","Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;
 -webkit-font-smoothing:antialiased;position:relative;overflow:hidden}
.glow{position:absolute;inset:-200px -200px auto auto;width:900px;height:900px;border-radius:50%;
 background:radial-gradient(circle,rgba(107,99,232,.28),rgba(42,165,192,.10) 45%,transparent 70%)}
.wrap{position:absolute;inset:96px 96px 96px 96px;display:flex;flex-direction:column}
.brand{display:flex;align-items:center;gap:18px;font-size:34px;font-weight:700;letter-spacing:-.5px}
.brand svg{width:52px;height:52px}
.main{flex:1;display:flex;flex-direction:column;justify-content:center}
.kicker{font-size:34px;font-weight:700;color:#5b8cff;margin-bottom:28px;letter-spacing:.5px;text-transform:uppercase}
.title{font-size:${s.big ? 104 : 84}px;line-height:1.06;font-weight:800;letter-spacing:-2px}
.body{font-size:44px;line-height:1.35;color:#aab3c5;margin-top:40px}
.body b{color:#f3f5f9}
.foot{display:flex;justify-content:space-between;align-items:center;font-size:30px;color:#8b93a7}
.rows{margin-top:44px;display:flex;flex-direction:column;gap:6px}
.row{display:flex;justify-content:space-between;align-items:baseline;font-size:50px;padding:14px 0;border-bottom:2px solid #1c2029}
.row span:first-child{color:#d5dae6}.row span:last-child{font-weight:800;color:#2fd17c;font-variant-numeric:tabular-nums}
.note{font-size:28px;color:#8b93a7;margin-top:28px;line-height:1.4}
.dots{display:flex;gap:12px}.dots i{width:14px;height:14px;border-radius:50%;background:#262b37}.dots i.on{background:#5b8cff}
</style></head><body><div class="glow"></div><div class="wrap">
<div class="brand">${logo}MarketSlap</div>
<div class="main">${s.kicker ? `<div class="kicker">${esc(s.kicker)}</div>` : ""}
<div class="title">${esc(s.title)}</div>${s.body ? `<div class="body">${esc(s.body).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")}</div>` : ""}${s.rows ? `<div class="rows">${s.rows.map(([a, b]) => `<div class="row"><span>${esc(a)}</span><span>${esc(b)}</span></div>`).join("")}</div>` : ""}${s.note ? `<div class="note">${esc(s.note)}</div>` : ""}</div>
<div class="foot"><span>${esc(s.foot || "marketslap.com")}</span><span class="dots">${Array.from({ length: n }, (_, k) => `<i class="${k === i ? "on" : ""}"></i>`).join("")}</span></div>
</div></body></html>`;

mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 1 });
for (const [i, s] of spec.slides.entries()) {
  await page.setContent(page_(s, i));
  const file = path.join(outDir, `slide-${i + 1}.png`);
  await page.screenshot({ path: file });
  console.log(file);
}
await browser.close();
