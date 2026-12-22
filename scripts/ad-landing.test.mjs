// /bonus-bet-calculator is where the X ads land. X approved us as an
// aggregator (case POLICY-33263, 2026-12-21); its policy says a landing page
// must have no way to place a bet. It does not ban sportsbook links there. We
// hold this page to the simpler, stricter rule: no link leaves the site. This
// reads the page and every component it renders, and fails on any that does.
import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
let bad = 0; const ok = (c, m) => { console.log(`${c ? "ok  " : "FAIL"} ${m}`); if (!c) bad++; };

const root = resolve(import.meta.dirname, "..");
const seen = new Set();
(function walk(file) {
  if (seen.has(file)) return;
  seen.add(file);
  for (const [, spec] of readFileSync(file, "utf8").matchAll(/(?:from|import)\s*\(?\s*["'](\.[^"']+)["']/g)) {
    const base = resolve(dirname(file), spec);
    const hit = [base, `${base}.js`, `${base}.mjs`].find(f => /\.m?js$/.test(f) && existsSync(f));
    if (hit) walk(hit);
  }
})(resolve(root, "pages/bonus-bet-calculator.js"));

// On-site links, the helpline, and the three expressions that only hold them.
// A new expression fails here until someone checks where it points.
const EXPRESSIONS = new Set(["{href}", "{acct.href}", "{HELP.tel}"]);
export const onSite = h => EXPRESSIONS.has(h) || /^["'`{]*(\/(?!\/)|#|tel:|mailto:)/.test(h);
ok(["{o.link}", '"https://sportsbook.fanduel.com"', '"//draftkings.com"'].every(h => !onSite(h)) && onSite('"/pricing"') && onSite("{`/convert/${slug}`}"), "the rule tells a sportsbook link from one of ours");

const src = [...seen].map(f => [f.slice(root.length + 1), readFileSync(f, "utf8")]);
const hrefs = src.flatMap(([f, s]) => [...s.matchAll(/\bhref=("[^"]*"|'[^']*'|\{`[^`]*`\}|\{[^}]*\})/g)].map(m => [f, m[1]]));
const away = hrefs.filter(([, h]) => !onSite(h));
ok(seen.size >= 5 && hrefs.length >= 15, `read ${seen.size} files and ${hrefs.length} links`);
ok(!away.length, `no link on the calculator page leaves the site ${JSON.stringify(away)}`);
ok(!src.some(([, s]) => /window\.open|location\.(href|assign|replace)/.test(s)), "nothing on it opens another site from code");
ok(!src.some(([, s]) => /promo-offers|sports-promos/.test(s)), "it reads no offers feed, whose rows carry sportsbook links");
process.exit(bad ? 1 : 0);
