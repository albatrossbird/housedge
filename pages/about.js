// About MarketSlap. Built on the scanner session's description of the board
// (2026-12-04), with what the site does not do taken out: no "lock in a
// profit", no low-limit flag (lib/sportsBoard.js does not pass propLimit),
// and the legal age as the state's rather than a flat 21 (Terms say 18+).
// Arbs and +EV sit side by side as equals.
import LegalPage, { h2, p, li } from "../components/LegalPage.js";
import { T, card } from "../components/AccountShell.js";
import { LEGAL } from "../lib/legal.js";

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
    <LegalPage title="About MarketSlap" active="about" effective={false} description="What MarketSlap shows: sports arbitrage and +EV prices across the sportsbooks and exchanges, after fees.">
      <h2 style={{ ...h2, marginTop: 0 }}>What you get</h2>
      <p style={p}>
        MarketSlap compares prices from the big US sportsbooks and the sports exchanges (Kalshi, Polymarket US, Novig and
        ProphetX), rescanned every 5 minutes with each venue's fees already taken off. It shows two kinds of bets, each with
        its stake worked out for you and a link that opens it at the venue.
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
          An arb, short for arbitrage, is when two venues disagree enough that you can bet both sides of the same line and be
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
            ["Flags", "mark prices to be careful with: longshots, a fair price drawn from only a few books, books that disagree widely, and stale quotes. \"Hide risky\" takes them out of the list."],
          ]}
        >
          A +EV (positive expected value) bet is priced better than the odds really are. We estimate the fair chance of each
          outcome from the sportsbooks' prices with their built-in margin (the vig) removed. A bet is +EV when it pays more
          than that fair chance says it should. EV% is what you would expect to make per dollar staked over many bets like it,
          after fees.
        </Kind>
      </div>

      <h2 style={h2}>Using the board</h2>
      <ul style={{ paddingLeft: 20, margin: "0 0 10px" }}>
        <li style={li}><b>Your books.</b> Turn on only the books you have accounts with. Pair shows arbs between one or two particular books.</li>
        <li style={li}><b>Filters.</b> Sport, kickoff time, and bet type: game lines, player props, halves and quarters.</li>
        <li style={li}><b>Bet links.</b> On most venues a tap opens the bet slip with the pick on it; on the rest it opens the game. Pick your state so links go to your state's site.</li>
        <li style={li}><b>Tracker.</b> Tracking a bet saves it with your stakes. Signed in, results come in from the final box scores, and you can mark any result yourself.</li>
        <li style={li}><b>Fees are built in.</b> Every price already has the venue's fee taken off: Kalshi's and Polymarket US's trading fees and ProphetX's commission on winnings. Novig charges nothing on pregame bets, and sportsbooks charge no fee.</li>
      </ul>

      <h2 style={h2}>Prediction markets</h2>
      <p style={p}>
        The <a href="/markets">Prediction markets</a> tab puts the same question on Kalshi and Polymarket side by side, after
        fees, for politics, economics, crypto and sports games.
      </p>

      <h2 style={h2}>Good to know</h2>
      <p style={p}>
        Prices change all the time, so check the price and the stake on the bet slip before you place a bet. MarketSlap is
        information, not advice, and no profit is guaranteed. MarketSlap is not affiliated with, endorsed by or operated by any
        venue shown. Only bet where sports betting is legal for you and you are of legal age (21 in most states). If gambling
        stops being fun, call <a href="tel:18004262537">1-800-GAMBLER</a>.
      </p>

      <h2 style={h2}>Who we are</h2>
      <p style={{ ...p, color: T.text }}>
        {LEGAL.entity}, a small independent company in Virginia. Questions and corrections:{" "}
        <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>.
      </p>
    </LegalPage>
  );
}
