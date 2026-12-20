// Renders X header banners (1500x500) in the site's dark theme.
// Usage: node docs/marketing/images/banner/banner.mjs <banners.json> <out-dir>
// banners.json: { "banners": [ { "name": "a", "title": "...", "sub": "...", "accent": "logo" } ] }
// accent: "logo" (the logo's purple-to-teal gradient), "blue", or green by default.
// Per banner: w, h (default 1500x500, X), left/right (text insets, px), size (title px), url: false.
// Facebook cover: 1640x924. Its phone view shows all of it with the profile photo over the
// bottom-left ~47% x 59%; desktop crops ~16% off top and bottom. So text goes right, mid-height.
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
const rich = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\n/g, "<br>");
// X on a phone shows the middle ~83% of the width (x 128-1372), with the status bar over the
// top 150px, a back button (x 175-283) and a search button (x 1222-1324) at y 203-304, and the
// profile photo over the bottom-left (phone: x 155-385 from y 453; desktop: x 40-375 from y 333).
const box = (x, y, w, h, c) => `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;background:${c}"></div>`;
const XDEBUG = box(0, 0, 128, 500, "rgba(255,0,0,.5)") + box(1372, 0, 128, 500, "rgba(255,0,0,.5)") + box(128, 0, 1244, 150, "rgba(255,160,0,.4)") +
  box(175, 203, 108, 101, "rgba(255,255,0,.5)") + box(1222, 203, 102, 101, "rgba(255,255,0,.5)") + box(155, 453, 230, 47, "rgba(0,200,255,.5)") + box(40, 333, 335, 167, "rgba(0,200,255,.3)");
const html = (b) => `<!doctype html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}
body{width:${b.w || 1500}px;height:${b.h || 500}px;background:#0a0c11;color:#f3f5f9;position:relative;overflow:hidden;
 font-family:-apple-system,"SF Pro Display","Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased}
.glow{position:absolute;right:-260px;top:-420px;width:1100px;height:1100px;border-radius:50%;
 background:radial-gradient(circle,rgba(107,99,232,.30),rgba(42,165,192,.10) 45%,transparent 70%)}
.wrap{position:absolute;left:${b.left || 420}px;right:${b.right || 90}px;top:${b.top || 0}px;bottom:${b.bottom || 0}px;display:flex;flex-direction:column;justify-content:center}
.title{font-size:${b.size || 62}px;line-height:1.08;font-weight:800;letter-spacing:-1.5px}
.title b{${b.accent === "logo" ? "background:linear-gradient(90deg,#9B80FF 0%,#6B63E8 45%,#2AA5C0 100%);-webkit-background-clip:text;background-clip:text;color:transparent" : b.accent === "blue" ? "color:#5b8cff" : "color:#2fd17c"}}
.sub{font-size:32px;color:#aab3c5;margin-top:22px}
.sub b{color:#f3f5f9}
.url{position:absolute;right:90px;bottom:44px;font-size:24px;color:#8b93a7}
</style></head><body><div class="glow"></div><div class="wrap">
<div class="title">${rich(b.title)}</div>${b.sub ? `<div class="sub">${rich(b.sub)}</div>` : ""}</div>
${b.url === false ? "" : `<div class="url">marketslap.com</div>`}${process.argv.includes("--debug-x") ? XDEBUG : ""}</body></html>`;
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1500, height: 500 }, deviceScaleFactor: 1 });
for (const b of spec.banners) {
  await page.setViewportSize({ width: b.w || 1500, height: b.h || 500 });
  await page.setContent(html(b));
  const f = path.join(outDir, `banner-${b.name}.png`);
  await page.screenshot({ path: f }); console.log(f);
}
await browser.close();
