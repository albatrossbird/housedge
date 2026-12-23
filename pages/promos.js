// /promos: the sportsbooks' public promotions running now, and what the Pro
// converter holds for each book (counts only). Public, outside the wall,
// in the sitemap. Reads /api/promo-offers (lib/promoPublic.js): the books'
// own public offers, which they show anyone, plus COUNTS of converter lines
// by book and the best bonus-bet conversion at each. Never a line of ours.
//
// Every offer leads two ways: "What's it worth?" to the free calculator with
// the bonus amount filled in, and "Convert it" to pricing (a day pass covers
// a one-off sign-up bonus). Wording rules apply: never "risk-free".
import { useEffect, useState } from "react";
import LegalPage, { h2, p, li } from "../components/LegalPage.js";
import { T, card } from "../components/AccountShell.js";
import PromoPitch from "../components/PromoPitch.js";
import GuideLinks from "../components/GuideLinks.js";
import { bookName, slugOfVenue, bookBonusLine, etTime, etDay } from "../lib/promoPublic.js";
import { promoProps } from "../lib/promoServer.js";

// The one figure a page quotes per book. The scanner's (v59): dollars a $100
// bonus bet converts to, the typical across that book's games on the next 5
// days' game lines at +200 to +500. Ours, until it lands: the same idea from
// the converter's own lines. Never the best line.
export const bonusLineText = bl => !bl ? ""
  : bl.kind === "scanner" ? `; a $${bl.amount} bonus bet converts to about $${bl.cash} profit there right now, the typical across ${bl.games} game${bl.games === 1 ? "" : "s"} at +200 to +500`
  : `; on a typical game, the best bonus-bet conversion there at +200 to +500 keeps ${pct(bl.kept)} right now`;
import { CATALOG, dollars } from "../lib/billing/plans.js";

const pct = x => `${Math.round(x * 1000) / 10}%`;
const a = { color: "var(--accent)" };
const btn = { display: "inline-block", border: `1px solid ${T.border}`, borderRadius: 999, padding: "7px 13px", fontSize: 13.5, fontWeight: 650, textDecoration: "none", color: T.text, background: T.raised };
// The feed's type keys ("odds_boost", "bonus") as words.
const typeName = t => String(t || "").replace(/_/g, " ").replace(/^\w/, c => c.toUpperCase());
// An offer whose end has passed is not "running now". Judged at the moment the
// data was read, so the server's page and the browser's agree.
export const isLive = (o, now = Date.now()) => !(o.ends && Number.isFinite(Date.parse(o.ends)) && Date.parse(o.ends) < now);
export const liveOffers = data => (data?.offers || []).filter(o => isLive(o, Date.parse(data.scannedAt)));

export function OfferCard({ o, at = null }) {
  const bonus = o.convert?.type === "bonus" && o.convert.amount > 0 ? o.convert.amount : null;
  const boosted = o.boost ? `boosted to ${o.boost.price > 0 ? "+" : ""}${o.boost.price}${o.boost.was != null ? ` from ${o.boost.was > 0 ? "+" : ""}${o.boost.was}` : ""}` : null;
  return (
    <div style={{ ...card, padding: "14px 16px", display: "grid", gap: 6 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap" }}>
        <b style={{ fontSize: 15 }}>{o.title || o.label || "Promotion"}</b>
        {o.type && <span style={{ fontSize: 12, color: T.muted, fontWeight: 650 }}>{typeName(o.type)}</span>}
      </div>
      {o.detail && <p style={{ ...p, margin: 0, fontSize: 14, color: T.muted }}>{o.detail}</p>}
      <p style={{ ...p, margin: 0, fontSize: 13, color: T.muted }}>
        {[boosted, o.starts && Date.parse(o.starts) > Date.parse(at) ? `starts ${etDay(o.starts)}` : null, etDay(o.ends) ? `ends ${etDay(o.ends)}` : null, etTime(o.seen) ? `seen ${etTime(o.seen)}` : null, o.states?.length ? o.states.map(s => s.toUpperCase()).join(", ") : null, o.targeted ? "targeted: may not show in your account" : null].filter(Boolean).join(" · ")}
      </p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
        {bonus && <a href={`/bonus-bet-calculator?amount=${bonus}`} style={btn}>What's ${bonus} in bonus bets worth?</a>}
        {/* A fixed boosted line cannot be converted; the feed says which offers can. */}
        {o.convert && <a href="/pricing" style={{ ...btn, background: "var(--accent)", color: T.onAccent, borderColor: "transparent" }}>Convert it</a>}
        {o.link && <a href={o.link} rel="nofollow noopener" target="_blank" style={btn}>At {bookName(o.book)}</a>}
      </div>
    </div>
  );
}

// Starts from the server's copy, then replaces it with a fresh one, so a page
// served from the cache never leaves a reader on old offers.
export function useOffers(initial = null) {
  const [d, setD] = useState(initial), [err, setErr] = useState(null);
  useEffect(() => { fetch("/api/promo-offers").then(r => r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))).then(setD).catch(e => setErr(e.message)); }, []);
  return { data: d, err };
}

export default function Promos({ initial }) {
  const { data, err } = useOffers(initial);
  const byBook = {};
  for (const o of liveOffers(data)) (byBook[o.book] ||= []).push(o);
  const books = Object.keys({ ...byBook, ...(data?.converter?.byBook || {}) }).sort((x, y) => bookName(x).localeCompare(bookName(y)));
  return (
    <LegalPage title="Sportsbook promos running now" active={null} effective={false}
      metaTitle="Sportsbook Promos Today and What They're Worth · MarketSlap"
      description="The bonus bets, boosts, and no-sweat offers US sportsbooks are running now, with a free calculator for how much profit each is worth and a converter that finds the best hedge.">
      <p style={p}>
        What the sportsbooks are showing right now, as they show it to anyone. A bonus bet is worth 60% to 75% of its face value in
        profit on a game line at +200 to +500 when you hedge the other side; the <a href="/bonus-bet-calculator" style={a}>free calculator</a> works out how much, and the
        Pro converter finds the best hedge across the books and exchanges. Your own bonus bets, no-sweats, and boost tokens are in
        your account at each book: bring those too.
      </p>
      {err && !data && <p style={{ ...p, color: T.muted }}>The promo list is not available right now ({err}). The calculator and guides below still work.</p>}
      {data && !books.length && <p style={{ ...p, color: T.muted }}>No public offers on the last scan. Check back on a game day.</p>}
      {etTime(data?.offersAt) && <p style={{ ...p, fontSize: 13, color: T.muted }}>Offers read from the books' pages {etTime(data.offersAt)}; converter lines from the scan at {etTime(data.scannedAt)}.</p>}
      {books.map(b => {
        const c = data?.converter?.byBook?.[b], slug = slugOfVenue(b), bl = bookBonusLine(data, b);
        return (
          <section key={b} style={{ margin: "22px 0 0" }}>
            <h2 style={{ ...h2, margin: "0 0 4px", display: "flex", gap: 10, alignItems: "baseline", flexWrap: "wrap" }}>
              {bookName(b)}
              {slug && <a href={`/convert/${slug}`} style={{ ...a, fontSize: 14, fontWeight: 600 }}>How to convert a {bookName(b)} bonus bet</a>}
            </h2>
            {c && <p style={{ ...p, fontSize: 13.5, color: T.muted }}>
              In the converter now: {c.lines} {bookName(b)} promo line{c.lines === 1 ? "" : "s"} with a hedge elsewhere
              {bonusLineText(bl)}. Pro and day-pass members see them.
            </p>}
            <div style={{ display: "grid", gap: 10 }}>{(byBook[b] || []).map(o => <OfferCard key={o.id || o.title} o={o} at={data.scannedAt} />)}</div>
            {!(byBook[b] || []).length && <p style={{ ...p, fontSize: 13.5, color: T.muted }}>No public offer listed for {bookName(b)} on the last scan; your account's own promos still convert.</p>}
          </section>
        );
      })}
      <div style={{ height: 22 }} />
      <PromoPitch />
      <GuideLinks title="Guides for each sportsbook" />
      <h2 style={h2}>Before you convert</h2>
      <ul style={{ paddingLeft: 20, margin: "0 0 10px" }}>
        <li style={li}>Read the promo's terms: minimum odds, eligible markets, expiry (usually 7 days; each guide has its book's own rule), and whether it is one per account.</li>
        <li style={li}>Place the hedge first where you can, check it filled, then place the promo bet. Prices move.</li>
        <li style={li}>Books can trim the promos they offer an account that only bets promos. Nothing here is a sure thing, and you must be 21 or older and in a state where the book is licensed.</li>
        <li style={li}>These are the books' own public offers, listed for information. MarketSlap is not paid by any sportsbook and gets nothing if you sign up with one.</li>
      </ul>
      <p style={{ ...p, fontSize: 13, color: T.muted }}>Day pass {dollars(CATALOG.pass.amount)} for 24 hours of Pro; Pro {dollars(CATALOG.pro.amount)} a month, first {CATALOG.trial.trialDays} days {dollars(CATALOG.trial.amount)}.</p>
    </LegalPage>
  );
}

export const getStaticProps = () => promoProps();
