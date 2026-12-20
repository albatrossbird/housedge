// Renders X header banners (1500x500) in the site's dark theme.
// Usage: node docs/marketing/images/banner/banner.mjs <banners.json> <out-dir>
// banners.json: { "banners": [ { "name": "a", "title": "...", "sub": "...", "accent": "logo" } ] }
// accent: "logo" (the logo's purple-to-teal gradient), "blue", or green by default.
// X puts the profile photo over the bottom-left and crops top and bottom on
// some screens, so text sits right of center and inside the middle band.
import { readFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const [, , specPath, outDir] = process.argv;
const spec = JSON.parse(readFileSync(specPath, "utf8"));
const esc = (s = "") => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const rich = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
const html = (b) => `<!doctype html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}
body{width:1500px;height:500px;background:#0a0c11;color:#f3f5f9;position:relative;overflow:hidden;
 font-family:-apple-system,"SF Pro Display","Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased}
.glow{position:absolute;right:-260px;top:-420px;width:1100px;height:1100px;border-radius:50%;
 background:radial-gradient(circle,rgba(107,99,232,.30),rgba(42,165,192,.10) 45%,transparent 70%)}
.wrap{position:absolute;left:420px;right:90px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center}
.title{font-size:${b.size || 62}px;line-height:1.08;font-weight:800;letter-spacing:-1.5px}
.title b{${b.accent === "logo" ? "background:linear-gradient(90deg,#9B80FF 0%,#6B63E8 45%,#2AA5C0 100%);-webkit-background-clip:text;background-clip:text;color:transparent" : b.accent === "blue" ? "color:#5b8cff" : "color:#2fd17c"}}
.sub{font-size:32px;color:#aab3c5;margin-top:22px}
.sub b{color:#f3f5f9}
.url{position:absolute;right:90px;bottom:44px;font-size:24px;color:#8b93a7}
</style></head><body><div class="glow"></div><div class="wrap">
<div class="title">${rich(b.title)}</div>${b.sub ? `<div class="sub">${rich(b.sub)}</div>` : ""}</div>
<div class="url">marketslap.com</div></body></html>`;
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1500, height: 500 }, deviceScaleFactor: 1 });
for (const b of spec.banners) {
  await page.setContent(html(b));
  const f = path.join(outDir, `banner-${b.name}.png`);
  await page.screenshot({ path: f }); console.log(f);
}
await browser.close();
