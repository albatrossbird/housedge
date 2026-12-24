// /convert/<book>: "How to convert a <Book> bonus bet", one page per bettable
// sportsbook (lib/promoPublic.js BOOK_SLUGS), rendered on the server and
// rebuilt every 15 minutes (lib/promoServer.js).
//
// What makes each page its own, and not one text with the name swapped (a
// near-copy a search engine may ignore): that book's figures by sport, its
// offers now, and its own expiry and minimum odds with sources
// (lib/bookTerms.js). Text that is the same for every book lives ONCE, on the
// hub (/convert) or the calculator page. Keep it that way: do not add a shared
// paragraph here. No offer amounts are written in: they change weekly and come
// from the feed.
import LegalPage, { h2, p, li } from "../../components/LegalPage.js";
import JsonLd, { faqPage } from "../../components/JsonLd.js";
import { T } from "../../components/AccountShell.js";
import BonusBetCalc from "../../components/BonusBetCalc.js";
import PromoPitch from "../../components/PromoPitch.js";
import GuideLinks from "../../components/GuideLinks.js";
import { BookBonusValue } from "../../components/BonusValueTable.js";
import { OfferCard, useOffers, liveOffers } from "../promos.js";
import { BOOK_SLUGS, bookName, bonusTable, etTime } from "../../lib/promoPublic.js";
import { BOOK_TERMS, CHECKED } from "../../lib/bookTerms.js";
import { promoProps } from "../../lib/promoServer.js";
import { EXCHANGES, list } from "../../lib/coverage.js";

const a = { color: "var(--accent)" };

// The questions with an answer of this book's own.
export function bookQA(name, terms, row, table) {
  return [
    [`How much is a ${name} bonus bet worth?`, row?.overall
      ? `A $${table.amount} ${name} bonus bet is typically worth about $${row.overall.cash} profit on a game line at +200 to +500, converted correctly. That is the middle figure across ${row.overall.games} games over the next five days, as of ${etTime(table.builtAt)}.`
      : `Usually 60% to 75% of its face value in profit on a game line at +200 to +500, converted correctly. ${name} has too few games on the board right now for a figure of its own.`],
    [`When do ${name} bonus bets expire?`, terms.expiry],
    [`Is there a minimum odds rule for ${name} bonus bets?`, terms.odds],
  ];
}

export default function ConvertBook({ slug, venue, name, initial }) {
  const { data } = useOffers(initial);
  const offers = liveOffers(data), mine = offers.filter(o => o.book === venue);
  const c = data?.converter?.byBook?.[venue], table = bonusTable(data?.bonusValue);
  const terms = BOOK_TERMS[venue], QA = bookQA(name, terms, table?.rows.find(r => r.venue === venue), table);
  return (
    <LegalPage title={`How to convert a ${name} bonus bet`} active={null} effective={false}
      metaTitle={`How to convert a ${name} bonus bet into profit · MarketSlap`}
      description={`What a ${name} bonus bet is worth by sport right now, how long it lasts, its minimum odds, and how to hedge it for profit.`}
      head={<JsonLd data={faqPage(QA)} />}>
      <p style={p}>
        Put the {name} bonus bet on one side of a game and your own cash on the other side somewhere else. Converted correctly, you
        profit whichever side wins. {name} bonus bets last {terms.lasts}.
      </p>

      <h2 style={h2}>What a {name} bonus bet is worth now</h2>
      {table ? <BookBonusValue table={table} venue={venue} name={name} /> : <p style={p}>{QA[0][1]}</p>}

      <h2 style={h2}>When {name} bonus bets expire</h2>
      <p style={p}>{terms.expiry}</p>
      <h2 style={h2}>Minimum odds at {name}</h2>
      <p style={p}>{terms.odds}</p>
      {terms.note && <><h2 style={h2}>Before you convert at {name}</h2><p style={p}>{terms.note}</p></>}
      <p style={{ ...p, fontSize: 13, color: T.muted }}>
        Source{terms.sources.length > 1 ? "s" : ""}: {terms.sources.map((s, i) => <span key={s.label}>{i ? "; " : ""}{s.url ? <a href={s.url} rel="nofollow noopener" target="_blank" style={{ color: "inherit" }}>{s.label}</a> : s.label}</span>)}. Checked {CHECKED}.
        Terms differ by promo and state, so the ones on your own bonus bet decide.
      </p>

      <h2 style={h2}>How to convert it</h2>
      <ol style={{ paddingLeft: 20, margin: "0 0 10px" }}>
        <li style={li}><b>Pick a line at +200 to +500 at {name}.</b></li>
        <li style={li}><b>Find the best price on the other side</b> at another sportsbook or an exchange ({list(EXCHANGES)}).</li>
        <li style={li}><b>Put both prices in the calculator</b> to get the hedge and your profit.</li>
        <li style={li}><b>Place the hedge first, check it filled, then place the {name} bonus bet.</b></li>
      </ol>
      <p style={p}>The <a href="/convert" style={a}>full guide</a> covers why each step matters and what can go wrong. This is not risk-free.</p>
      <BonusBetCalc style={{ margin: "18px 0" }} />

      <h2 style={h2}>{name} promos running now</h2>
      {c && <p style={{ ...p, fontSize: 13.5, color: T.muted }}>
        In the converter now: {c.lines} {name} promo line{c.lines === 1 ? "" : "s"} with a hedge elsewhere. Pro and day-pass members see them.
      </p>}
      {mine.length > 0 && <>
        <div style={{ display: "grid", gap: 10, margin: "0 0 8px" }}>{mine.map(o => <OfferCard key={o.id || o.title} o={o} at={data.scannedAt} />)}</div>
        {etTime(data.offersAt) && <p style={{ ...p, fontSize: 13, color: T.muted }}>Read from {name}'s pages {etTime(data.offersAt)}.</p>}
      </>}
      {/* Only once the offers have loaded, and only when there are none. */}
      {data && !mine.length && <p style={{ ...p, color: T.muted }}>No public {name} offer on the last scan. Your account's own bonus bets, no-sweats, and boosts still convert; see <a href="/promos" style={a}>every book's offers</a>.</p>}

      <div style={{ height: 10 }} />
      <PromoPitch book={name} short />
      <GuideLinks except={slug} />
      <p style={{ ...p, fontSize: 13, color: T.muted }}>
        MarketSlap is not affiliated with {name} and is not paid by any sportsbook. Offers are the book's own and change often; the
        book's terms decide. 21+ only; bet only where it is legal for you.
      </p>
    </LegalPage>
  );
}

export async function getStaticPaths() {
  return { paths: Object.keys(BOOK_SLUGS).map(book => ({ params: { book } })), fallback: false };
}

export async function getStaticProps({ params }) {
  const venue = BOOK_SLUGS[params.book];
  if (!venue) return { notFound: true };
  return promoProps({ slug: params.book, venue, name: bookName(venue) });
}
