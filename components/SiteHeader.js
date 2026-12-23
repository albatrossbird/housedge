// One header for the whole site (2026-12-03). Sports is the product and
// the home page; Prediction markets is the second tab. Every page that is
// ours wears this; the sports board app (static HTML) carries the same
// links, written in by scripts/build-sports-app.mjs.
//
// No emoji: icons next to a gradient logo read as a hobby project. The
// tabs say what they are.
//
// On a phone the tabs keep Sports and Markets beside the menu button, and
// the menu holds the rest. Sports and Prediction markets are NOT repeated
// in the menu: the tabs are always on screen, and repeating them put two
// highlighted rows in one menu (2026-12-06). `menuExtra` lets a page add its own section
// (the markets page lists its categories); `children` render inside the
// sticky bar, under it (the markets page's pinned card).
import { useEffect, useState } from "react";
import { HELP, LINKS_STATEMENT } from "../lib/legal.js";
import { T, ACCENT } from "./AccountShell.js";

const CSS = `
.sh-tab, .ms-page .sh-tab { color: var(--muted); text-decoration: none; padding: 6px 0; border-bottom: 2px solid transparent; white-space: nowrap; }
.ms-page .sh-tab:hover { color: var(--fg); }
.ms-page .sh-tab[aria-current="page"] { color: var(--fg); border-bottom-color: var(--accent); }
.sh-short { display: none; }
.sh-mi, .ms-page .sh-mi { display: flex; justify-content: space-between; align-items: center; width: 100%; box-sizing: border-box; padding: 11px 16px; border: 0; border-top: 1px solid var(--line); background: transparent; color: var(--fg); font: inherit; font-size: 14.5px; text-align: left; text-decoration: none; cursor: pointer; }
.sh-mi:first-child, .sh-mh:first-child { border-top: 0; }
.ms-page .sh-mi[aria-current="page"] { color: var(--accent); font-weight: 700; background: var(--accent-soft); }
.sh-mh { padding: 10px 16px 6px; border-top: 1px solid var(--line); font-size: 11px; font-weight: 700; letter-spacing: .07em; text-transform: uppercase; color: var(--muted); }
@media (max-width: 640px) {
  .sh-wide { display: none !important; }
  .sh-long { display: none; }
  .sh-short { display: inline; }
  .sh-mark { width: 26px !important; height: auto !important; }
  .sh-wm { font-size: 15px !important; letter-spacing: .06em !important; }
}
`;

export function MenuLink({ href, onClick, current, children }) {
  return href
    ? <a className="sh-mi" href={href} aria-current={current ? "page" : undefined}>{children}</a>
    : <button type="button" className="sh-mi" onClick={onClick} aria-current={current ? "page" : undefined}>{children}</button>;
}
export function MenuHeading({ children }) {
  return <div className="sh-mh">{children}</div>;
}

// active: "sports" | "markets" | "pricing" | "account" | "about" | "faq" | "contact" | null
export default function SiteHeader({ active = null, width = 1080, menuExtra = null, children = null }) {
  const [me, setMe] = useState(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    fetch("/api/me", { cache: "no-store" }).then(r => r.json()).then(setMe).catch(() => setMe({ enabled: false }));
  }, []);
  const acct = me?.enabled ? (me.user ? { href: "/account", label: "Account" } : { href: "/signup", label: "Sign up" }) : null;
  const cur = k => (active === k ? "page" : undefined);

  return (
    <header style={{ position: "sticky", top: 0, zIndex: 20, background: T.bg, borderBottom: `1px solid ${T.border}`, padding: "0 max(16px, env(safe-area-inset-left, 0px))" }}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div style={{ maxWidth: width, margin: "0 auto", minHeight: 58, display: "flex", alignItems: "center", gap: "clamp(10px, 3vw, 22px)" }}>
        <a href="/" aria-label="MarketSlap home" style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none", flexShrink: 0 }}>
          <picture style={{ display: "block" }}>
            <source srcSet="/logo-mark-dark.svg" media="(prefers-color-scheme: dark)" />
            <img src="/logo-mark.svg" alt="" aria-hidden="true" width={30} height={31} className="sh-mark" style={{ display: "block" }} />
          </picture>
          <span className="sh-wm" style={{ font: `800 18px/1 ${T.display}`, letterSpacing: "0.08em", color: T.text, whiteSpace: "nowrap" }}>
            MARKET<span className="ms-slap">SLAP</span>
          </span>
        </a>
        <nav aria-label="Site" style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: "clamp(12px, 3vw, 22px)", fontSize: 14.5, fontWeight: 650 }}>
          <a className="sh-tab" href="/" aria-current={cur("sports")}>Sports</a>
          <a className="sh-tab" href="/markets" aria-current={cur("markets")}>
            <span className="sh-long">Prediction markets</span><span className="sh-short">Markets</span>
          </a>
          <a className="sh-tab sh-wide" href="/pricing" aria-current={cur("pricing")}>Pricing</a>
          {acct && <a className="sh-tab sh-wide" href={acct.href} aria-current={cur("account")}>{acct.label}</a>}
        </nav>
        <button
          type="button"
          onClick={() => setOpen(o => !o)}
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          style={{
            width: 38, height: 38, borderRadius: 10, flexShrink: 0, cursor: "pointer", fontSize: 16, lineHeight: 1,
            border: `1px solid ${open ? ACCENT : T.border}`, background: open ? T.accentSoft : T.surface, color: open ? ACCENT : T.text,
            display: "inline-flex", alignItems: "center", justifyContent: "center",
          }}
        >
          {open ? "✕" : "☰"}
        </button>
      </div>
      {open && (
        <div style={{ maxWidth: width, margin: "0 auto", paddingBottom: 14 }}>
          <div style={{ border: `1px solid ${T.border}`, borderRadius: 14, background: T.surface, overflow: "hidden" }}>
            {menuExtra}
            {menuExtra && <MenuHeading>MarketSlap</MenuHeading>}
            <MenuLink href="/pricing" current={active === "pricing"}>Pricing</MenuLink>
            {acct && <MenuLink href={acct.href} current={active === "account"}>{me.user ? "Account" : "Sign up or sign in"}</MenuLink>}
            <MenuLink href="/about" current={active === "about"}>About</MenuLink>
            <MenuLink href="/faq" current={active === "faq"}>FAQ</MenuLink>
            <MenuLink href="/promos" current={active === "promos"}>Promos running now</MenuLink>
            <MenuLink href="/bonus-bet-calculator" current={active === "calculator"}>Bonus bet calculator</MenuLink>
            <MenuLink href="/bonus-bet-value">Bonus bet values by sportsbook</MenuLink>
            <MenuLink href="/convert">Sportsbook guides</MenuLink>
            <MenuLink href="/contact" current={active === "contact"}>Contact</MenuLink>
          </div>
        </div>
      )}
      {children}
    </header>
  );
}

// The footer every page of ours ends with.
export function SiteFooter({ width = 1080 }) {
  const a = { color: "inherit" };
  const help = { color: "inherit", fontWeight: 650 };
  return (
    <footer style={{ maxWidth: width, margin: "0 auto", padding: "8px max(16px, env(safe-area-inset-left, 0px)) 36px", fontSize: 12, lineHeight: 1.6, color: T.muted }}>
      <p style={{ margin: "0 0 4px" }}>
        Information only, not betting or investment advice. Prices move between scans, so check the venue before you trade, and only bet where it is legal for you.
        MarketSlap is not affiliated with Kalshi, Polymarket, or any sportsbook. {LINKS_STATEMENT}
      </p>
      <p style={{ margin: "0 0 4px" }}>
        {HELP.minAge}+ only. Gambling problem? Call or text <a href={HELP.tel} style={{ ...help, whiteSpace: "nowrap" }}>{HELP.phone}</a> <span style={{ whiteSpace: "nowrap" }}>({HELP.digits})</span>.
      </p>
      <p style={{ margin: 0 }}>
        <a href="/about" style={a}>About</a> · <a href="/faq" style={a}>FAQ</a> · <a href="/promos" style={a}>Promos</a> · <a href="/bonus-bet-calculator" style={a}>Bonus bet calculator</a> · <a href="/bonus-bet-value" style={a}>Bonus bet values</a> · <a href="/convert" style={a}>Sportsbook guides</a> · <a href="/contact" style={a}>Contact</a> · <a href="/responsible-gambling" style={a}>Responsible gambling</a> · <a href="/terms" style={a}>Terms</a> · <a href="/privacy" style={a}>Privacy</a>
      </p>
    </footer>
  );
}
