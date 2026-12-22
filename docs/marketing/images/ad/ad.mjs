// Renders a paid-ad image (1200x1200, 1:1, X and Instagram feed) in the site's dark theme.
// Usage: node docs/marketing/images/ad/ad.mjs <ads.json> <out-dir>
// ads.json: { "ads": [ { "name", "kicker", "title", "from", "to", "note", "cta", "url", "pill", "legal" } ] }
// outs: [[label, value], [label, value]] draws two outcome tiles; sub: a line under the title.
// Leave out from/to for a headline-only ad; **bold** in the title takes the logo gradient; size = title px.
// A paid ad carries "21+" and the helpline; here it sits small at the bottom of the image,
// so the post text can read like a normal post (owner, 2026-12-21).
import { readFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const [, , specPath, outDir] = process.argv;
const spec = JSON.parse(readFileSync(specPath, "utf8"));
const here = path.dirname(new URL(import.meta.url).pathname);
const logo = readFileSync(path.join(here, "../../../../public/logo-mark-dark.svg"), "utf8");
const esc = (s = "") => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const rich = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\n/g, "<br>");
const GRAD = "background:linear-gradient(90deg,#9B80FF 0%,#6B63E8 45%,#2AA5C0 100%)";
const html = (a) => `<!doctype html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}
body{width:1200px;height:1200px;background:#0a0c11;color:#f3f5f9;position:relative;overflow:hidden;
 font-family:-apple-system,"SF Pro Display","Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased}
.glow{position:absolute;right:-260px;top:-300px;width:1100px;height:1100px;border-radius:50%;
 background:radial-gradient(circle,rgba(107,99,232,.30),rgba(42,165,192,.10) 45%,transparent 70%)}
.wrap{position:absolute;inset:84px 90px 64px 90px;display:flex;flex-direction:column}
.brand{display:flex;align-items:center;gap:18px;font-size:38px;font-weight:700;letter-spacing:-.5px}
.brand svg{width:58px;height:58px}
.main{flex:1;display:flex;flex-direction:column;justify-content:center}
.kicker{font-size:32px;font-weight:700;color:#8f86ff;letter-spacing:1px;text-transform:uppercase;margin-bottom:22px}
.title{font-size:${a.size || 92}px;line-height:1.04;font-weight:800;letter-spacing:-2.5px}
.title b{${GRAD};-webkit-background-clip:text;background-clip:text;color:transparent}
.title+.note{margin-top:40px}
.card{margin-top:52px;border:2px solid #232836;background:#10131b;border-radius:28px;padding:38px 44px;display:flex;align-items:center;justify-content:space-between}
.side .lab{font-size:28px;color:#8b93a7;margin-bottom:8px}
.side .val{font-size:74px;font-weight:800;letter-spacing:-2px;font-variant-numeric:tabular-nums}
.side.to .val{${GRAD};-webkit-background-clip:text;background-clip:text;color:transparent}
.arrow{font-size:60px;color:#5a6274}
.sub{font-size:${a.subSize || 52}px;font-weight:700;color:#d5dae6;margin-top:26px;letter-spacing:-.5px}
.outs{margin-top:44px;display:flex;gap:24px}
.out{flex:1;border:2px solid #232836;background:#10131b;border-radius:28px;padding:30px 36px}
.out .lab{font-size:30px;color:#aab3c5;margin-bottom:6px}
.out .val{font-size:84px;font-weight:800;letter-spacing:-2px;display:inline-block;${GRAD};-webkit-background-clip:text;background-clip:text;color:transparent}
.outs+.note,.sub+.note{margin-top:26px}
.note{font-size:28px;color:#8b93a7;margin-top:22px;line-height:1.4}
.cta{display:flex;align-items:center;justify-content:space-between;margin-top:8px}
.cta .t{font-size:36px;font-weight:700}
.cta .u{font-size:30px;color:#aab3c5;margin-top:6px}
.pill{${GRAD};color:#fff;font-size:32px;font-weight:800;padding:18px 34px;border-radius:999px}
.legal{font-size:28px;color:#8b93a7;margin-top:30px;padding-top:22px;border-top:2px solid #1a1e28}
</style></head><body><div class="glow"></div><div class="wrap">
<div class="brand">${logo}MarketSlap</div>
<div class="main">
<div class="kicker">${esc(a.kicker)}</div>
<div class="title">${rich(a.title)}</div>
${a.from ? `<div class="card"><div class="side"><div class="lab">${esc(a.from[0])}</div><div class="val">${esc(a.from[1])}</div></div>
<div class="arrow">→</div>
<div class="side to"><div class="lab">${esc(a.to[0])}</div><div class="val">${esc(a.to[1])}</div></div></div>` : ""}
${a.sub ? `<div class="sub">${rich(a.sub)}</div>` : ""}${a.outs ? `<div class="outs">${a.outs.map(([l, v]) => `<div class="out"><div class="lab">${esc(l)}</div><div class="val">${esc(v)}</div></div>`).join("")}</div>` : ""}
<div class="note">${rich(a.note)}</div>
</div>
<div class="cta"><div><div class="t">${esc(a.cta)}</div><div class="u">${esc(a.url)}</div></div><div class="pill">${esc(a.pill)}</div></div>
<div class="legal">${esc(a.legal)}</div>
</div></body></html>`;
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 1200 }, deviceScaleFactor: 1 });
for (const a of spec.ads) {
  await page.setContent(html(a));
  const f = path.join(outDir, `ad-${a.name}.png`);
  await page.screenshot({ path: f }); console.log(f);
}
await browser.close();
