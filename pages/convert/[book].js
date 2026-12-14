// /convert/<book>: "How to convert a <Book> bonus bet", one static page per
// bettable sportsbook (lib/promoPublic.js BOOK_SLUGS). Each is the same
// guide with the book's name, the free calculator, that book's public offers
// running now and the converter's COUNT of its lines (both from
// /api/promo-offers, never a line of ours), and the converter pitch. Built
// for search: "how to convert a fanduel bonus bet". No book-specific offer
// amounts are written here: offers change weekly and come from the feed.
import LegalPage, { h2, p, li } from "../../components/LegalPage.js";
import JsonLd, { faqPage } from "../../components/JsonLd.js";
import { T } from "../../components/AccountShell.js";
import BonusBetCalc from "../../components/BonusBetCalc.js";
import { ConverterPitch } from "../bonus-bet-calculator.js";
import { OfferCard, useOffers, isLive } from "../promos.js";
import { BOOK_SLUGS, bookName } from "../../lib/promoPublic.js";
import { EXCHANGES, list } from "../../lib/coverage.js";

const pct = x => `${Math.round(x * 1000) / 10}%`;
const a = { color: "var(--accent)" };

const qa = name => [
  [`How much is a ${name} bonus bet worth?`,
    `Usually 60% to 75% of its face value in cash on a game line at +200 to +500, more at longer odds, which need far more cash to hedge. ${name} bonus bets do not return the stake, so a $100 bonus bet at +300 pays $300 if it wins. Hedge the other side elsewhere and you keep about $65 to $70 whichever way the game goes. At -110 it keeps under 50%.`],
  [`Can I withdraw ${name} bonus bets as cash?`,
    `Not directly: a bonus bet can only be wagered, and only its winnings are paid as withdrawable cash. Converting means placing the bonus bet on one side and your own cash on the other side at a different book or an exchange, so the winnings on whichever side wins become cash you can withdraw.`],
  [`When do ${name} bonus bets expire?`,
    `Check the promo's terms in your ${name} account; sportsbook bonus bets commonly expire about 7 days after they are issued, and some sooner. Convert them early in the week rather than on the last day, when the lines you want may have moved.`],
  ["Is converting a promo risk-free?",
    "No. A price can move between the two bets, a bet can be voided (a player who does not play, a postponed game), or one side can fail to fill. Converted correctly it profits whichever side wins, but each step has to go right. Books can also trim the promos they offer an account that only bets promos."],
];

export default function ConvertBook({ slug, venue, name }) {
  const { data } = useOffers();
  const offers = (data?.offers || []).filter(o => o.book === venue && isLive(o));
  const c = data?.converter?.byBook?.[venue];
  const QA = qa(name);
  return (
    <LegalPage title={`How to convert a ${name} bonus bet`} active={null} effective={false}
      metaTitle={`How to convert a ${name} bonus bet into cash · MarketSlap`}
      description={`Turn a ${name} bonus bet, no-sweat bet, or profit boost into cash: what it is worth, how much to hedge, where to hedge it, and the ${name} promos running now.`}
      head={<JsonLd data={faqPage(QA)} />}>
      <p style={p}>
        A {name} bonus bet is worth cash, usually 60% to 75% of its face value at +200 to +500, if you hedge the other side somewhere else. Here is
        how, with a calculator for your exact numbers and what {name} is running right now.
      </p>

      <h2 style={h2}>The four steps</h2>
      <ol style={{ paddingLeft: 20, margin: "0 0 10px" }}>
        <li style={li}><b>Pick a line at +200 to +500 at {name}.</b> Longer odds keep more of a bonus bet, because the stake you never get back is a smaller share of the payout. Check the promo's terms for minimum odds and eligible markets.</li>
        <li style={li}><b>Find the other side's best price elsewhere</b>: another sportsbook, or an exchange ({list(EXCHANGES)}), where the fee is small and the price is often tighter. The Pro converter does this part live, after fees.</li>
        <li style={li}><b>Size the hedge.</b> Put both prices into the calculator below. It gives the cash stake for the other side and what you keep whichever side wins.</li>
        <li style={li}><b>Place the hedge first, check it filled, then place the {name} bonus bet.</b> An exchange order can sit unfilled; a sportsbook bet is instant. Prices move, so do both within a minute or two.</li>
      </ol>

      <BonusBetCalc style={{ margin: "18px 0" }} />

      <h2 style={h2}>{name} promos running now</h2>
      {c && <p style={{ ...p, fontSize: 13.5, color: T.muted }}>
        In the converter now: {c.lines} {name} promo line{c.lines === 1 ? "" : "s"} with a hedge elsewhere
        {c.typicalBonus != null ? `; on a typical game, the best bonus-bet conversion there at +200 to +500 keeps ${pct(c.typicalBonus)} right now` : ""}. Pro and day-pass members see them.
      </p>}
      {offers.length
        ? <div style={{ display: "grid", gap: 10, margin: "0 0 18px" }}>{offers.map(o => <OfferCard key={o.id || o.title} o={o} />)}</div>
        : <p style={{ ...p, color: T.muted }}>No public {name} offer on the last scan. Your account's own bonus bets, no-sweats, and boosts still convert; see <a href="/promos" style={a}>every book's offers</a>.</p>}

      <ConverterPitch book={name} />
      {QA.map(([q, ans]) => <section key={q}><h2 style={h2}>{q}</h2><p style={p}>{ans}</p></section>)}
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
  return { props: { slug: params.book, venue, name: bookName(venue) } };
}
