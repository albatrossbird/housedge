// /bonus-bet-value: what a $100 bonus bet is worth at each sportsbook, by
// sport, dated and rendered on the server. The figures are the scanner's
// bonusValue (lib/sportsBoard.js sanitizeBonusValue), rebuilt every scan. No
// game, line or price: a typical figure per book, which is why it is public.
import LegalPage, { h2, p } from "../components/LegalPage.js";
import { T } from "../components/AccountShell.js";
import PromoPitch from "../components/PromoPitch.js";
import GuideLinks from "../components/GuideLinks.js";
import { BonusValueTable } from "../components/BonusValueTable.js";
import { bonusTable, etTime } from "../lib/promoPublic.js";
import { promoProps } from "../lib/promoServer.js";
import { useOffers } from "./promos.js";

const a = { color: "var(--accent)" };

export default function BonusBetValue({ initial }) {
  const { data, err } = useOffers(initial);
  const bv = data?.bonusValue, table = bonusTable(bv);
  return (
    <LegalPage title="What a $100 bonus bet is worth at each sportsbook" active={null} effective={false}
      metaTitle="What a $100 Bonus Bet Is Worth at Each Sportsbook · MarketSlap"
      description="The typical profit from a $100 bonus bet at each US sportsbook, by sport, from the games over the next five days. Updated through the day.">
      <p style={p}>The typical profit from a $100 bonus bet on game lines at +200 to +500 over the next five days, converted correctly.</p>
      {table && <>
        <p style={{ ...p, fontSize: 13.5, color: T.muted }}>Updated {etTime(table.builtAt)}.</p>
        <BonusValueTable table={table} />
        <p style={{ ...p, fontSize: 13, color: T.muted }}>
          A sportsbook needs at least {bv.minGames} games to be listed, and a sport at least {bv.minBooks} sportsbooks. A dash means too few games right now.
        </p>
      </>}
      {!table && (data || err) && <p style={{ ...p, color: T.muted }}>There are too few games on the board for these figures right now. The <a href="/bonus-bet-calculator" style={a}>free calculator</a> works out any bonus bet from its odds.</p>}

      <h2 style={h2}>How it is worked out</h2>
      <p style={p}>
        For each game, we take the line at that sportsbook, from +200 to +500, that keeps the most of a bonus bet once the other side is
        hedged at a different sportsbook or an exchange, after fees. Then we take the middle figure across all of that sportsbook's
        games, so one unusual line does not move it. Player props are left out, and an exchange is only used if it has enough
        money at that price for the whole hedge.
      </p>
      <p style={p}>
        Your own bonus bet can come out higher or lower: it depends on the game, both prices when you bet, and your promo's terms. The
        hedge also needs your own cash, about $140 for a $100 bonus bet at +200 and about $420 at +500. Put your exact odds in
        the <a href="/bonus-bet-calculator" style={a}>free calculator</a>.
      </p>
      <p style={p}>
        It is not risk-free. A price can move between the two bets, a bet can be voided, or one side can fail to fill.
      </p>
      <div style={{ height: 8 }} />
      <PromoPitch />
      <GuideLinks title="How to convert one, by sportsbook" />
      <p style={{ ...p, fontSize: 13, color: T.muted }}>MarketSlap is not affiliated with these sportsbooks and is not paid by any of them. 21+ only; bet only where it is legal for you.</p>
    </LegalPage>
  );
}

export const getStaticProps = () => promoProps();
