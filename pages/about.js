// About MarketSlap. Built on the scanner session's description of the board
// (2026-12-04), with what the site does not do taken out: no "lock in a
// profit" for arbs (the promo converter's "converted correctly, you profit
// whichever side wins" is the owner's line, 2026-12-12), propLimit is never passed (lowLimit, a yes/no, is),
// and a flat 21+ age (2026-12-09: 21 is the age at most sportsbooks and the
// age the ad platforms are targeted at).
// Arbs, +EV, and the promo converter (Pro, board v46, 2026-12-10) sit side by
// side as equals, and Prediction markets has the same shape (cards), so the
// two parts of the site read as one.
import LegalPage, { h2, p, li } from "../components/LegalPage.js";
import { T, card } from "../components/AccountShell.js";
import { LEGAL, HELP } from "../lib/legal.js";

const ul = { paddingLeft: 18, margin: "8px 0 0" };
const small = { ...li, fontSize: 14, lineHeight: 1.55 };

function Kind({ title, children, points }) {
  return (
    <section style={{ ...card, padding: "18px 18px 16px" }}>
      <h3 style={{ font: "800 19px/1.25 var(--display)", margin: "0 0 8px" }}>{title}</h3>
      <p style={{ ...p, fontSize: 14.5, lineHeight: 1.6 }}>{children}</p>
      <ul style={ul}>
        {points.map(([b, t]) => <li key={b} style={small}><b>{b}</b> {t}</li>)}
      </ul>
    </section>
  );
}

export default function About() {
  return (
    <LegalPage title="About MarketSlap" active="about" effective={false} metaTitle="About MarketSlap: sports arbitrage, +EV prices, and a promo converter, after fees" description="What MarketSlap shows: sports arbitrage, +EV prices, and a promo converter across the sportsbooks and exchanges, after fees.">
      <p style={{ ...p, fontSize: 16.5, lineHeight: 1.6 }}>
        MarketSlap compares the same market across venues, with each venue's fees taken off. It has two parts: <b>Sports</b>, across the sportsbooks and sports exchanges, and <b>Prediction
        markets</b>, across Kalshi and Polymarket.
      </p>

      <h2 style={h2}>Sports</h2>
      <p style={p}>
        Prices from the big US sportsbooks and the sports exchanges (Kalshi, Polymarket US, Novig, and ProphetX), rescanned
        every 3 minutes. It shows two kinds of bets, each with its stake worked out for you and a link that opens it at the
        venue, and a promo converter that turns sportsbook promos into cash.
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(300px, 100%), 1fr))", gap: 12, margin: "14px 0 8px", alignItems: "start" }}>
        <Kind
          title="Arbs"
          points={[
            ["Bet the exchange side first.", "An exchange price is someone else's resting order and can go before you get to it. Check it filled at the price shown and for the full amount, then bet the sportsbook side. If it filled for less, lower the other stake to match."],
            ["Big returns deserve a second look.", "A player prop over 3% often means the player is out. Sportsbooks refund a player who doesn't play, but some exchanges settle at fair value, so the arb is no longer even."],
            ["Sportsbooks push back.", "A book can void a price it calls an obvious error, and books limit accounts that win."],
          ]}
        >
          An arb is when two venues disagree enough that you can bet both sides of the same line and be
          paid the same whichever side wins. One book has the Over at +120, another the Under at +105, and the stakes are split
          so both outcomes pay the same amount. The return is the profit as a share of your total stake, after fees. Most are
          small, often under 1%.
        </Kind>
        <Kind
          title="+EV bets"
          points={[
            ["A long-run edge, not a sure thing.", "Any single bet can lose. The edge only shows up over many bets, so stake size matters."],
            ["The record is published.", "The board's Learn tab shows how these prices have done by venue, losses included: exchange picks have lost after fees."],
            ["Kelly sizing", "sets each stake from its edge and your bankroll. Most bettors use a fraction, a quarter Kelly being common, because the fair odds are only an estimate. A flat amount on every pick works too."],
            ["Flags", "mark prices to be careful with: longshots, a fair price drawn from only a few books, books that disagree widely, stale quotes, and player props with a low betting limit. \"Hide risky\" takes them out of the list."],
          ]}
        >
          A +EV (positive expected value) bet is priced better than the odds really are. We estimate the fair chance of each
          outcome from the sportsbooks' prices with their built-in margin (the vig) removed. A bet is +EV when it pays more
          than that fair chance says it should. EV% is what you would expect to make per dollar staked over many bets like it,
          after fees.
        </Kind>
        <Kind
          title="Promo converter"
          points={[
            ["Part of Pro.", "Free accounts see how many promo lines there are right now and the best conversion on offer."],
            ["Bonus bets keep more at longer odds.", "A bonus bet's stake is not paid back, so what you keep rises with the odds. The converter shows the share you keep on each line."],
            ["Check the promo's terms.", "Minimum odds, eligible markets, and expiry differ by book. Set the odds filter to match before you pick a line."],
            ["Running now", "lists the public promos at DraftKings and Bally Bet. Your own bonus bets, no-sweats, and boost tokens are in your account at each book."],
            ["Track it.", "A tracked promo is graded like an arb: a losing bonus bet costs nothing, and a losing no-sweat costs the stake less what the refund is worth."],
          ]}
        >
          Turns a sportsbook promo into profit. You place the promo bet at your book and hedge the other side at an exchange
          or another book, so that, converted correctly, you profit whichever side wins. It works out both stakes for bonus
          bets, no-sweats, profit boosts, and cash bets with a playthrough, after fees, with a link to each side.
        </Kind>
      </div>

      <h3 style={{ font: "750 16px/1.3 var(--display)", margin: "18px 0 8px" }}>Using Sports</h3>
      <ul style={{ paddingLeft: 20, margin: "0 0 10px" }}>
        <li style={li}><b>Your books.</b> Turn on only the books you have accounts with. Pair shows arbs between one or two particular books.</li>
        <li style={li}><b>Filters.</b> Sport, start time, and bet type: game lines, player props, halves, quarters, and periods.</li>
        <li style={li}><b>Bet links.</b> On most venues a tap opens the bet slip with the pick on it; on the rest it opens the game. Pick your state so links go to your state's site.</li>
        <li style={li}><b>Tracker.</b> Tracking a bet saves it with your stakes. Signed in, results come in from the final box scores, and you can mark any result yourself.</li>
        <li style={li}><b>Fees are built in.</b> Every price already has the venue's fee taken off: Kalshi's and Polymarket US's trading fees and ProphetX's commission on winnings. Novig charges nothing on pregame bets, and sportsbooks charge no fee.</li>
      </ul>

      <h2 style={h2}>Prediction markets</h2>
      <p style={p}>
        Questions on politics, economics, crypto, and sports games, on Kalshi, Polymarket US, and Polymarket's global site,
        free with an account.
      </p>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(300px, 100%), 1fr))", gap: 12, margin: "14px 0 8px", alignItems: "start" }}>
        <Kind
          title="Matched markets"
          points={[
            ["Read the rules.", "Two markets can read alike and still settle differently. Each card shows the resolution rules, so check they match before you trade both."],
            ["US or global.", "Polymarket US and Polymarket's global site are separate exchanges, and a US account can only trade the US one. Each price says which it is."],
            ["Size matters.", "A gap is only worth what you can fill. The card shows how many contracts are on offer at that price."],
          ]}
        >
          The same question on each venue, matched and priced side by side after fees. Sports games are matched exactly by
          game; politics, economics, and crypto are matched by meaning, then checked line by line (the number, the date, the
          region) and left out when anything disagrees. Each card shows the price gap and what it costs to own both sides,
          and flags when that comes to under $1.
        </Kind>
        <Kind
          title="Today on the markets"
          points={[
            ["Biggest moves", "are markets whose price moved most over about a day, with at least $5,000 traded, leaving out markets about to settle."],
            ["Most traded", "ranks markets by money traded over about a day. Each venue reports volume its own way, so venues are never added together."],
            ["Search", "covers the Kalshi and Polymarket markets we store, matched or not. \"Only on Kalshi\" is an answer too."],
          ]}
        >
          What happened across Kalshi, Polymarket US, and Polymarket's global site over the last day, updated every 15
          minutes. When a market moved on more than one venue, it shows once, with each venue's price beside it.
        </Kind>
      </div>

      <h2 style={h2}>Good to know</h2>
      <p style={p}>
        Prices change all the time, so check the price and the stake on the bet slip before you place a bet. MarketSlap is
        information, not advice, and no profit is guaranteed. MarketSlap is not affiliated with, endorsed by, or operated by any
        venue shown. MarketSlap is for people {HELP.minAge} and over; only bet where sports betting is legal for you. If gambling
        stops being fun, call or text <a href={HELP.tel} style={{ whiteSpace: "nowrap" }}>{HELP.phone}</a> <span style={{ whiteSpace: "nowrap" }}>({HELP.digits})</span>, or see{" "}
        <a href="/responsible-gambling">responsible gambling</a>.
      </p>

      <h2 style={h2}>Who we are</h2>
      <p style={{ ...p, color: T.text }}>
        {LEGAL.entity}, a small independent company in Virginia. Questions and corrections:{" "}
        <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>.
      </p>
    </LegalPage>
  );
}
