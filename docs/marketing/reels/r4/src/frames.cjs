// node frames.cjs test 0,1.5,...   or   node frames.cjs full <from> <to> <out.mp4>
const { chromium } = require("playwright");
const fs = require("fs"), { spawn } = require("child_process");
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  const logo = fs.readFileSync(__dirname + "/../../../../../public/logo-mark-dark.svg", "utf8");
  await p.setContent(fs.readFileSync(__dirname + "/page.html", "utf8").replace("__LOGO__", logo));
  const meta = JSON.parse(fs.readFileSync("meta.json", "utf8"));
  await p.evaluate(n => window.load(n), meta.states.map(s => [s.name, "data:image/png;base64," + fs.readFileSync(s.f).toString("base64")]));
  const [, , mode, a, z, out] = process.argv;
  if (mode === "test") {
    for (const t of a.split(",").map(Number)) { await p.evaluate(x => window.render(x), t); await p.screenshot({ path: `t-${t}.png` }); }
  } else {
    const ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", "30", "-c:v", "mjpeg", "-i", "-", "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-pix_fmt", "yuv420p", out], { stdio: ["pipe", "inherit", "inherit"] });
    const f0 = Math.round(Number(a) * 30), f1 = Math.round(Number(z) * 30);
    for (let f = f0; f < f1; f++) {
      await p.evaluate(x => window.render(x), f / 30);
      const buf = await p.screenshot({ type: "jpeg", quality: 95 });
      if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once("drain", r));
    }
    ff.stdin.end(); await new Promise(r => ff.on("close", r));
  }
  await b.close();
})();
