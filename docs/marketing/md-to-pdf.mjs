// Renders a simple Markdown file (headings, paragraphs, lists, tables, bold,
// code) to a Letter PDF with the MarketSlap logo. No dependencies but Playwright.
// Usage: node docs/marketing/md-to-pdf.mjs <in.md> <out.pdf> [--skip-until="## Heading"] [--scale=0.9]
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const [, , inPath, outPath, ...flags] = process.argv;
const flag = (k) => (flags.find((f) => f.startsWith(`--${k}=`)) || "").split("=").slice(1).join("=");
const here = path.dirname(new URL(import.meta.url).pathname);
const logo = readFileSync(path.join(here, "../../public/logo-mark.svg"), "utf8");
let md = readFileSync(inPath, "utf8").replace(/<!--[\s\S]*?-->\n*/g, "");
const from = flag("from"), to = flag("to");
if (from) md = md.slice(md.indexOf(from));
if (to && md.includes(to)) md = md.slice(0, md.indexOf(to));
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/`(.+?)`/g, "<code>$1</code>");
const lines = md.split("\n"), out = [];
let i = 0;
while (i < lines.length) {
  const l = lines[i];
  if (/^---\s*$/.test(l)) { out.push("<hr>"); i++; }
  else if (/^#{1,3} /.test(l)) { const n = l.match(/^#+/)[0].length; out.push(`<h${n}>${inline(l.replace(/^#+ /, ""))}</h${n}>`); i++; }
  else if (/^\|/.test(l)) {
    const rows = []; while (i < lines.length && /^\|/.test(lines[i])) rows.push(lines[i++]);
    const cells = (r) => r.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
    const head = cells(rows[0]), body = rows.slice(2).map(cells);
    out.push(`<table>${head.some(Boolean) ? `<tr>${head.map((c) => `<th>${inline(c)}</th>`).join("")}</tr>` : ""}${body.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join("")}</tr>`).join("")}</table>`);
  } else if (/^(\s*)([-*]|\d+\.) /.test(l)) {
    const ordered = /^\s*\d+\. /.test(l), items = [];
    while (i < lines.length && (/^(\s*)([-*]|\d+\.) /.test(lines[i]) || /^\s{2,}\S/.test(lines[i]))) {
      if (/^\s{2,}[-*] /.test(lines[i]) && items.length) items[items.length - 1] += `<div class="sub">${inline(lines[i].replace(/^\s*[-*] /, ""))}</div>`;
      else if (/^(\s*)([-*]|\d+\.) /.test(lines[i])) items.push(inline(lines[i].replace(/^(\s*)([-*]|\d+\.) /, "")));
      else items[items.length - 1] += " " + inline(lines[i].trim());
      i++;
    }
    out.push(`<${ordered ? "ol" : "ul"}>${items.map((x) => `<li>${x}</li>`).join("")}</${ordered ? "ol" : "ul"}>`);
  } else if (l.trim() === "") i++;
  else { const p = []; while (i < lines.length && lines[i].trim() !== "" && !/^(#{1,3} |\||---\s*$|(\s*)([-*]|\d+\.) )/.test(lines[i])) p.push(lines[i++].trim()); out.push(`<p>${inline(p.join(" "))}</p>`); }
}
const compact = flags.includes("--compact");
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box}body{font-family:-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;color:#141821;font-size:10.5pt;line-height:1.42;margin:0}
.brand{display:flex;align-items:center;gap:8px;font-weight:700;font-size:12pt;margin-bottom:10px}.brand svg{width:22px;height:22px}
h1{font-size:19pt;margin:0 0 8px;letter-spacing:-.3px}h2{font-size:12pt;margin:14px 0 5px;color:#2b4fd6}h3{font-size:10.5pt;margin:12px 0 4px}
p{margin:0 0 7px}ul,ol{margin:0 0 7px;padding-left:18px}li{margin-bottom:3px}.sub{margin-left:12px;color:#333}
table{border-collapse:collapse;width:100%;margin:0 0 8px}th,td{text-align:left;vertical-align:top;padding:4px 8px;border-bottom:1px solid #dfe3ea}th{font-size:9pt;color:#5a6373;text-transform:uppercase;letter-spacing:.3px}
td:first-child{width:38%;font-weight:600}code{font-family:ui-monospace,Menlo,monospace;font-size:9.5pt;background:#f1f3f7;padding:1px 4px;border-radius:3px}
hr{border:0;border-top:1px solid #dfe3ea;margin:12px 0}
${compact ? "body{font-size:9.6pt;line-height:1.34}h1{font-size:17pt;margin-bottom:6px}h2{margin:9px 0 4px;font-size:11pt}p,ul,ol,table{margin-bottom:5px}li{margin-bottom:1.5px}th,td{padding:2.5px 8px}.brand{margin-bottom:6px}" : ""}
</style></head><body><div class="brand">${logo}MarketSlap</div>${out.join("\n")}</body></html>`;
const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent(html);
await page.pdf({ path: outPath, format: "Letter", margin: { top: flag("margin") || "0.6in", bottom: flag("margin") || "0.6in", left: "0.7in", right: "0.7in" }, scale: Number(flag("scale")) || 1 });
await browser.close();
console.log(outPath);
