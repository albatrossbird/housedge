// /responsible-gambling: where to get help, how to stay in control, and the
// age rule. Google's certification for comparison sites and Meta's gambling
// authorization both look for a page like this on the advertised site.
// Helpline facts live in lib/legal.js (HELP) so the footer and this page
// cannot disagree.
import LegalPage, { h2, p, li } from "../components/LegalPage.js";
import { T } from "../components/AccountShell.js";
import { HELP, LEGAL } from "../lib/legal.js";

const box = {
  background: T.accentSoft, border: `1px solid ${T.border}`, borderRadius: 16,
  padding: "16px 18px", margin: "6px 0 18px",
};
const big = { font: "800 24px/1.2 var(--display)", margin: "4px 0 6px", letterSpacing: "-0.01em" };
const a = { color: "var(--accent)" };

export default function ResponsibleGambling() {
  return (
    <LegalPage title="Responsible gambling" active={null} effective={false} metaTitle={`Responsible gambling: help, limits, and ${HELP.phone} · MarketSlap`}
      description={`Help with problem gambling: call or text ${HELP.phone}, free, 24/7. How to set limits and self-exclude. MarketSlap is ${HELP.minAge}+ only.`}>
      <p style={p}>
        MarketSlap shows prices. It does not take bets or hold money. But everything on it is about betting, so this page is about
        keeping it a choice you control.
      </p>

      <div style={box}>
        <p style={{ ...p, margin: 0, fontWeight: 650 }}>Need help now?</p>
        <p style={big}><a href={HELP.tel} style={{ color: "inherit", textDecoration: "none" }}>Call or text <span style={{ whiteSpace: "nowrap" }}>{HELP.phone}</span></a></p>
        <p style={{ ...p, margin: 0 }}>
          The {HELP.name}: <span style={{ whiteSpace: "nowrap" }}>{HELP.digits}</span>, free, 24 hours a day, every day.{" "}
          You can also <a href={HELP.chat} style={a}>chat online</a> or find <a href={HELP.byState} style={a}>help in your state</a>.
          If you or someone else is in crisis, call or text 988, or call 911.
        </p>
      </div>

      <h2 style={h2}>{HELP.minAge} and over only</h2>
      <p style={p}>
        You must be {HELP.minAge} or older to use MarketSlap. Most states set {HELP.minAge} as the age for sports betting, and the
        sportsbooks and exchanges we list have their own age and location rules. Only bet where it is legal for you.
      </p>

      <h2 style={h2}>Signs it is becoming a problem</h2>
      <ul style={{ paddingLeft: 20, margin: "0 0 10px" }}>
        <li style={li}>Betting more, or for longer, than you planned.</li>
        <li style={li}>Chasing losses: betting again to win back what you lost.</li>
        <li style={li}>Betting with money meant for rent, bills, or food, or borrowing to bet.</li>
        <li style={li}>Hiding how much you bet from the people close to you.</li>
        <li style={li}>Feeling restless or irritable when you try to cut back.</li>
        <li style={li}>Betting getting in the way of work, school, sleep, or relationships.</li>
      </ul>
      <p style={p}>If any of these sound familiar, the helpline above is a good first call. You don't need to be sure it's a problem to ask.</p>

      <h2 style={h2}>Staying in control</h2>
      <ul style={{ paddingLeft: 20, margin: "0 0 10px" }}>
        <li style={li}>Set a budget you can afford to lose before you start, and keep betting money apart from everything else.</li>
        <li style={li}>Use the limits your sportsbook or exchange offers: deposit, wager, and time limits, and cool-off periods.</li>
        <li style={li}>No strategy removes risk. An arb can go wrong when one side doesn't fill, a bet is voided, or a price moves, and our
          own record shows +EV picks on the exchanges have lost after fees. Never bet expecting a sure thing.</li>
        <li style={li}>Take breaks. Nothing on the board is a reason to bet right now.</li>
      </ul>

      <h2 style={h2}>Self-exclusion</h2>
      <p style={p}>
        Every licensed sportsbook lets you close or pause your own account. Many states also run a self-exclusion list that covers
        every licensed operator in the state at once; your state's gaming regulator runs it, and <a href={HELP.byState} style={a}>help
        in your state</a> lists the local services. Apps that block gambling sites on your phone and computer can help too.
      </p>
      <p style={p}>
        To close your MarketSlap account and stop any subscription, email <a href={`mailto:${LEGAL.email}`} style={a}>{LEGAL.email}</a>{" "}
        ({LEGAL.email}) and we'll do it.
      </p>

      <h2 style={h2}>For family and friends</h2>
      <p style={p}>
        The helpline is for people affected by someone else's gambling too. NCPG also lists <a href={HELP.peer} style={a}>peer support
        groups</a>, including groups for family members.
      </p>

      <h2 style={h2}>What we do</h2>
      <ul style={{ paddingLeft: 20, margin: "0 0 10px" }}>
        <li style={li}>We never promise profits, and we publish what our picks have actually done, losses included.</li>
        <li style={li}>MarketSlap is for people {HELP.minAge} and over, and our ads are aimed only at adults {HELP.minAge} and over.</li>
        <li style={li}>We don't take bets, hold money, or get paid by any sportsbook.</li>
      </ul>
    </LegalPage>
  );
}
