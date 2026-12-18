// The home page for a visitor without an account (2026-12-03). proxy.js
// rewrites "/" here when the account wall is on and no session cookie is
// present; everyone else gets the board itself at "/".
//
// The board behind the panel is PLACEHOLDER rows, blurred: no real game,
// line or price is sent to a signed-out browser, because a blur is only
// CSS and the network tab would show whatever was under it. What is real is
// the counts line, from /api/board-summary (numbers only).
import Head from "next/head";
import { useEffect, useState } from "react";
import { THEME_CSS, T, ACCENT, card } from "../components/AccountShell.js";
import SiteHeader, { SiteFooter } from "../components/SiteHeader.js";
import JsonLd, { organization, website, application } from "../components/JsonLd.js";
import { COVERAGE, SUMMARY, TITLE } from "../lib/coverage.js";
import { CATALOG, dollars } from "../lib/billing/plans.js";
import { FREE_ARB_CAP, FREE_EV_CAP } from "../lib/entitlements.js";

const pct = x => `${Math.round(x * 1000) / 10}%`;

function ago(s) {
  if (s == null) return null;
  if (s < 90) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  return `${Math.round(s / 3600)} h ago`;
}

// The three value points (wording rules in lib/coverage.js).
// In priority order (owner, 2026-12-10).
const VALUE = [
  ["Lower limit risk.", "Arbs on games before they start stay open for minutes, not seconds, so you're not racing the stale live lines sportsbooks are quickest to limit for."],
  ["A fraction of the price.", `Pro is ${dollars(CATALOG.pro.amount)} a month, where most arb tools charge $80 or more. Start free, or try Pro for ${dollars(CATALOG.trial.amount)}.`],
  ["Prediction markets built in.", "Kalshi, Polymarket US, Novig, and ProphetX priced beside the sportsbooks, with every venue's fees taken off."],
  ["Simple to use.", "Every arb and +EV price shows what to stake and links straight to the bet, and a tracker keeps your record."],
  ["Honest about results.", "+EV prices carry quality flags and a public track record, losses included. No promises of profit."],
];

// Shapes only: generic names, so nothing here reads as a real quote.
const SAMPLE = [
  ["Away @ Home", "Moneyline", "Kalshi", "Sportsbook", "+1.4%"],
  ["Away @ Home", "Player points 24.5", "Novig", "Sportsbook", "+0.9%"],
  ["Away @ Home", "Total 47.5", "Polymarket US", "Sportsbook", "+0.7%"],
  ["Away @ Home", "Spread -3.5", "ProphetX", "Sportsbook", "+2.1%"],
  ["Away @ Home", "Player receptions 5.5", "Kalshi", "Sportsbook", "+0.6%"],
];

function Preview() {
  return (
    <div aria-hidden="true" style={{ display: "grid", gap: 10, filter: "blur(5px)", userSelect: "none", pointerEvents: "none", opacity: 0.85 }}>
      {SAMPLE.map(([game, mkt, a, b, ret], i) => (
        <div key={i} style={{ ...card, padding: "14px 16px", display: "grid", gap: 8 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
            <span style={{ fontSize: 13, color: T.muted }}>{game} · {mkt}</span>
            <span style={{ fontWeight: 800, color: T.yes }}>{ret}</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {[a, b].map(v => (
              <div key={v} style={{ background: T.raised, borderRadius: 12, padding: "10px 12px", display: "flex", justifyContent: "space-between" }}>
                <span style={{ fontWeight: 650 }}>{v}</span><span style={{ color: T.muted }}>+105</span>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

const btn = (kind) => ({
  display: "inline-flex", alignItems: "center", justifyContent: "center", minHeight: 46, padding: "0 22px", borderRadius: 999,
  fontWeight: 700, fontSize: 15, textDecoration: "none",
  ...(kind === "primary" ? { background: ACCENT, color: T.onAccent } : { background: T.raised, color: T.text, border: `1px solid ${T.border}` }),
});

export default function Welcome() {
  const [sum, setSum] = useState(null);
  // The scanner slows to every 30 minutes when nobody is looking, and this
  // read is what tells it someone is: a fresh scan lands about a minute
  // later. So an old first answer is asked again once, rather than leaving
  // "Last scan 22 min ago" on the front page.
  useEffect(() => {
    let t = null;
    const read = () => fetch(`/api/board-summary${t ? `?fresh=${Date.now()}` : ""}`).then(r => (r.ok ? r.json() : null)).catch(() => null);
    read().then(d => {
      setSum(d);
      if (d && d.ageSeconds > 300) t = setTimeout(() => read().then(d2 => d2 && setSum(d2)), 90e3);
    });
    return () => clearTimeout(t);
  }, []);

  const counts = sum && sum.arbs != null
    ? `Last scan ${ago(sum.ageSeconds)}: ${sum.arbs.toLocaleString("en-US")} ${sum.arbs === 1 ? "arb" : "arbs"} and ${sum.evPrices.toLocaleString("en-US")} +EV prices across ${sum.games} games and ${sum.books} books.`
    : null;

  return (
    <div className="ms-page" style={{ minHeight: "100vh", background: T.bg, fontFamily: T.ui, color: T.text }}>
      <Head>
        <title>{TITLE}</title>
        <meta name="description" content={`Limit-friendly arbs and +EV betting at a fraction of the price: arbs and +EV prices across ${COVERAGE}, after fees, for ${dollars(CATALOG.pro.amount)} a month. DraftKings, FanDuel, BetMGM, Caesars, bet365, Kalshi, Polymarket US, Novig, ProphetX, and more. 21+.`} />
      </Head>
      <style dangerouslySetInnerHTML={{ __html: THEME_CSS }} />
      <JsonLd data={organization()} />
      <JsonLd data={website()} />
      <JsonLd data={application()} />
      <SiteHeader active="sports" width={1000} />

      <main style={{ maxWidth: 1000, margin: "0 auto", padding: "32px max(16px, env(safe-area-inset-left, 0px)) 24px" }}>
        <section style={{ maxWidth: 680, marginBottom: 26 }}>
          <h1 style={{ font: "750 clamp(22px, 5vw, 30px)/1.25 var(--display)", letterSpacing: "-0.015em", margin: "0 0 16px" }}>
            {SUMMARY}
          </h1>
          <ul style={{ listStyle: "none", padding: 0, margin: "0 0 14px", display: "grid", gap: 10 }}>
            {VALUE.map(([h, t]) => (
              <li key={h} style={{ display: "grid", gridTemplateColumns: "18px minmax(0, 1fr)", gap: 10, fontSize: 16, lineHeight: 1.45 }}>
                <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 99, background: ACCENT, marginTop: 8, marginLeft: 4 }} />
                <span><b>{h}</b> <span style={{ color: T.muted }}>{t}</span></span>
              </li>
            ))}
          </ul>
          <p style={{ margin: "0 0 14px", fontSize: 14, lineHeight: 1.5, color: T.muted }}>
            Sportsbooks include DraftKings, FanDuel, BetMGM, Caesars, and bet365. Rescanned about every 2 minutes, games before they start only, no live betting.
          </p>
          {counts && (
            <p style={{ margin: "0 0 18px", fontSize: 14, display: "flex", gap: 8, alignItems: "baseline" }}>
              <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: 99, background: T.yes, flexShrink: 0, transform: "translateY(-1px)" }} />
              <span className="num">{counts}</span>
            </p>
          )}
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <a href="/signup" style={btn("primary")}>Sign up free</a>
            <a href="/pricing" style={btn("secondary")}>See Pro</a>
          </div>
        </section>

        <section style={{ position: "relative", marginBottom: 34 }}>
          <Preview />
          <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
            <div style={{ ...card, padding: "22px 22px 20px", maxWidth: 380, textAlign: "center", display: "grid", gap: 10 }}>
              <b style={{ font: "800 20px/1.2 var(--display)" }}>Sign up free to open the board</b>
              <span style={{ fontSize: 14, color: T.muted, lineHeight: 1.5 }}>
                Free shows arbs under {pct(FREE_ARB_CAP)} and +EV prices under {pct(FREE_EV_CAP)}, and counts the rest. Pro shows every one.
              </span>
              <a href="/signup" style={{ ...btn("primary"), marginTop: 4 }}>Sign up free</a>
              <a href="/signup" style={{ fontSize: 13, color: T.muted }}>Already have an account? Sign in</a>
            </div>
          </div>
        </section>

        <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(260px, 100%), 1fr))", gap: 12, marginBottom: 28 }}>
          {[
            ["Arbitrage", "Two sides of one line priced on different venues so that, after fees, backing both returns more than you stake. Each one shows the stake for each side and the return."],
            ["+EV prices", "Prices better than the fair price, worked out from the sportsbooks with their margin removed. The record is published on the board, losses included: exchange picks have lost after fees."],
            ["Tracker", "Track a bet in one tap. Results fill in from the final box score, and your record follows your account to any device."],
          ].map(([h, t]) => (
            <div key={h} style={{ ...card, padding: "16px 18px" }}>
              <b style={{ display: "block", font: "750 16px/1.3 var(--display)", marginBottom: 6 }}>{h}</b>
              <span style={{ fontSize: 14, color: T.muted, lineHeight: 1.5 }}>{t}</span>
            </div>
          ))}
        </section>

        <p style={{ margin: "0 0 8px", fontSize: 14, color: T.muted }}>
          Also on MarketSlap: <a href="/markets">prediction markets compared</a>, the same question on Kalshi and Polymarket side by side. <a href="/faq">Questions?</a>
        </p>
      </main>
      <SiteFooter width={1000} />
    </div>
  );
}
