// Builds a text-card Reel (1080x1920, H.264, no audio) from reel.json:
// { "seconds": 2.6, "cards": [ { "kicker": "", "title": "", "body": "", "foot": "", "seconds": 4 } ] }
// Usage: node docs/marketing/reels/make-reel.mjs <reel.json> <out-dir>
import { readFileSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const [, , specPath, outDir] = process.argv;
const spec = JSON.parse(readFileSync(specPath, "utf8"));
const here = path.dirname(new URL(import.meta.url).pathname);
const logo = readFileSync(path.join(here, "../../../public/logo-mark-dark.svg"), "utf8");
const esc = (s = "") => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const hl = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const html = (c) => `<!doctype html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}
body{width:1080px;height:1920px;background:#0a0c11;color:#f3f5f9;position:relative;overflow:hidden;
 font-family:-apple-system,"SF Pro Display","Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased}
.glow{position:absolute;right:-300px;top:-200px;width:1100px;height:1100px;border-radius:50%;
 background:radial-gradient(circle,rgba(107,99,232,.30),rgba(42,165,192,.10) 45%,transparent 70%)}
.brand{position:absolute;top:150px;left:96px;display:flex;align-items:center;gap:20px;font-size:40px;font-weight:700}
.brand svg{width:60px;height:60px}
.main{position:absolute;left:96px;right:96px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center}
.kicker{font-size:40px;font-weight:700;color:#5b8cff;text-transform:uppercase;letter-spacing:.5px;margin-bottom:32px}
.title{font-size:${c.size || 112}px;line-height:1.05;font-weight:800;letter-spacing:-2px}
.title b{color:#2fd17c}
.body{font-size:52px;line-height:1.35;color:#aab3c5;margin-top:44px}.body b{color:#f3f5f9}
.foot{position:absolute;bottom:260px;left:96px;font-size:40px;color:#8b93a7}
</style></head><body><div class="glow"></div><div class="brand">${logo}MarketSlap</div>
<div class="main">${c.kicker ? `<div class="kicker">${esc(c.kicker)}</div>` : ""}<div class="title">${hl(c.title)}</div>${c.body ? `<div class="body">${hl(c.body)}</div>` : ""}</div>
${c.foot ? `<div class="foot">${esc(c.foot)}</div>` : ""}</body></html>`;
mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
const frames = [];
for (const [i, c] of spec.cards.entries()) {
  await page.setContent(html(c));
  const f = path.join(outDir, `card-${i + 1}.png`);
  await page.screenshot({ path: f }); frames.push(f);
}
await browser.close();
const fade = 0.35, n = frames.length;
// A card's own "seconds" overrides the reel's default; the last card gets +1s.
const dur = spec.cards.map((c, i) => (c.seconds || spec.seconds || 2.6) + (i === n - 1 ? 1 : 0));
const args = ["-y"];
frames.forEach((f, i) => args.push("-loop", "1", "-t", String(dur[i]), "-i", f));
let chain = "", last = "[0:v]", off = 0;
for (let i = 1; i < n; i++) {
  off += dur[i - 1] - fade;
  const out = i === n - 1 ? "[v]" : `[x${i}]`;
  chain += `${last}[${i}:v]xfade=transition=fade:duration=${fade}:offset=${off.toFixed(2)}${out};`;
  last = out;
}
args.push("-filter_complex", chain.replace(/;$/, ""), "-map", "[v]", "-r", "30", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", path.join(outDir, "reel.mp4"));
execFileSync("ffmpeg", args, { stdio: "ignore" });
console.log(path.join(outDir, "reel.mp4"));
