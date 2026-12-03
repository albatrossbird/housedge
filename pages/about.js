// About MarketSlap: what it is, how the scan works, and what we will not
// claim. A draft for the owner to edit; keep it true to what the code does.
import LegalPage, { h2, p } from "../components/LegalPage.js";
import { LEGAL } from "../lib/legal.js";

export default function About() {
  return (
    <LegalPage title="About MarketSlap" active="about" effective={false} description="What MarketSlap is and how it finds sports arbitrage and +EV prices.">
      <p style={p}>
        MarketSlap finds the best price on a bet. It reads the sports exchanges (Kalshi, Polymarket US, Novig and ProphetX) and the
        US sportsbooks every 5 minutes, lines up the same game, market and line on each, and prices every one after the venue's fees.
      </p>
      <h2 style={h2}>What you get</h2>
      <p style={p}>
        <b>Arbitrage:</b> both sides of a line on different venues, priced so that after fees backing both returns more than the
        total stake, with the stake for each side worked out for you. <b>+EV prices:</b> a price better than the fair price, which we
        work out from the sportsbooks with their margin removed. <b>Tracker:</b> one tap saves a bet, and results fill in from the
        final box score.
      </p>
      <p style={p}>
        The <a href="/markets">prediction markets</a> tab does the same for questions outside sports: politics, economics and crypto,
        with Kalshi and Polymarket priced side by side.
      </p>
      <h2 style={h2}>What we will not tell you</h2>
      <p style={p}>
        That any of this is easy money. Prices move between scans, exchanges can be taken before you get there, and sportsbooks limit
        accounts that win. We publish our own record on the board, losses included, and we label a pattern as promising until it has
        held up on data it was not found on.
      </p>
      <h2 style={h2}>Who we are</h2>
      <p style={p}>
        {LEGAL.entity}, a small independent company in Virginia. We are not affiliated with Kalshi, Polymarket or any sportsbook.
        Questions and corrections: <a href={`mailto:${LEGAL.email}`}>{LEGAL.email}</a>.
      </p>
    </LegalPage>
  );
}
