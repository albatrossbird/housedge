// Photographs the live free calculator in each state the Reel shows.
const { chromium } = require("playwright");
const fs = require("fs");
(async () => {
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 400, height: 1500 }, deviceScaleFactor: 3, colorScheme: "dark", locale: "en-US" });
  const p = await c.newPage();
  await p.goto("https://marketslap.com/bonus-bet-calculator", { waitUntil: "networkidle", timeout: 40000 });
  await p.addStyleTag({ content: "*{caret-color:transparent!important;transition:none!important;animation:none!important} section:has(#ptype){min-height:698px;align-content:start} section:has(#ptype) ~ *{visibility:hidden!important}" });
  const sec = p.locator("section:has(#ptype)").first();
  const box = await sec.boundingBox();
  const meta = { box, states: [] };
  const clip = { x: box.x, y: box.y, width: box.width, height: 698 };
  let i = 0;
  const snap = async (name) => {
    const f = `s${String(i++).padStart(2, "0")}-${name}.png`;
    await p.screenshot({ path: f, clip });
    const rects = await p.evaluate(() => Object.fromEntries(["ptype", "amt", "pam", "ham", "bst", "ref"].map(id => { const e = document.getElementById(id); if (!e) return [id, null]; const r = e.getBoundingClientRect(); return [id, [r.x, r.y, r.width, r.height]]; })));
    const res = await p.evaluate(() => { const e = document.querySelector("[data-result]"); const r = e.getBoundingClientRect(); return { text: e.innerText.slice(0, 160), rect: [r.x, r.y, r.width, r.height] }; });
    meta.states.push({ f, name, rects, res });
  };
  for (const id of ["amt", "pam", "ham"]) await p.fill("#" + id, "");
  await p.evaluate(() => document.activeElement.blur());
  await snap("blank");
  for (const [id, text] of [["amt", "100"], ["pam", "+300"], ["ham", "-350"]]) {
    await p.focus("#" + id); await snap(id + "-focus");
    for (let k = 1; k <= text.length; k++) { await p.fill("#" + id, text.slice(0, k)); await snap(`${id}-${k}`); }
  }
  await p.evaluate(() => document.activeElement.blur()); await snap("bonus-done");
  await p.selectOption("#ptype", "nosweat"); await p.evaluate(() => document.activeElement.blur()); await snap("nosweat");
  await p.selectOption("#ptype", "boost"); await p.evaluate(() => document.activeElement.blur()); await snap("boost");
  fs.writeFileSync("meta.json", JSON.stringify(meta, null, 1));
  for (const s of meta.states) console.log(s.f, "|", s.res.text.replace(/\n+/g, " / ").slice(0, 130), "|", s.res.rect.map(Math.round).join(","));
  await b.close();
})();
