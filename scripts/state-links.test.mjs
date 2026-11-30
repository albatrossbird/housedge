// lib/stateLinks.js — sportsbook links for the viewer's state. The cases
// are the scanner's own examples (2026-11-29) plus the ways a rewrite could
// go wrong: twice, on the wrong book, or with no state chosen.
import { stateLink, validState, STATES } from "../lib/stateLinks.js";

let failed = 0;
const ok = (c, w, extra = "") => { if (c) console.log(`  ok  ${w}`); else { failed++; console.error(`FAIL ${w} ${extra}`); } };
const eq = (got, want, w) => ok(got === want, w, `\n    got  ${got}\n    want ${want}`);

console.log("betmgm");
eq(stateLink("betmgm", "https://sports.betmgm.com/en/sports/events/6:43640", "va"), "https://www.va.betmgm.com/en/sportsapp/sports/events/6:43640", "scanner's example");
eq(stateLink("betmgm", "https://sports.betmgm.com/en/sports?options=1-2-3", "nj"), "https://www.nj.betmgm.com/en/sportsapp/sports?options=1-2-3", "prop bet slip keeps its query");
eq(stateLink("betmgm", "https://www.nj.betmgm.com/en/sports/events/1", "va"), "https://www.va.betmgm.com/en/sportsapp/sports/events/1", "an old state host is replaced, not stacked");
eq(stateLink("betmgm", "https://www.va.betmgm.com/en/sportsapp/sports/events/1", "va"), "https://www.va.betmgm.com/en/sportsapp/sports/events/1", "sportsapp/ is never added twice");
eq(stateLink("betmgm", "https://sports.betmgm.com/en/sports/events/1", "VA"), "https://www.va.betmgm.com/en/sportsapp/sports/events/1", "state case does not matter");

console.log("caesars");
eq(stateLink("williamhill_us", "https://sportsbook.caesars.com/americanfootball/x/y", "oh"), "https://sportsbook.caesars.com/us/oh/bet/americanfootball/x/y", "scanner's example");
eq(stateLink("williamhill_us", "https://sportsbook.caesars.com/us/oh/bet/americanfootball/x/y", "va"), "https://sportsbook.caesars.com/us/oh/bet/americanfootball/x/y", "a link that already names a state is left alone");

console.log("bet365");
const slip = "https://www.bet365.com/dl/sportsbookredirect?bet=1&bs=123-456~5/4";
eq(stateLink("bet365", slip, "va"), "https://www.va.bet365.com/dl/sportsbookredirect?bet=1&bs=123-456~5/4", "state goes in the host, slip intact");
eq(stateLink("bet365", "https://www.nj.bet365.com/dl/x", "co"), "https://www.co.bet365.com/dl/x", "an old state host is replaced");

console.log("as sent");
eq(stateLink("betmgm", "https://sports.betmgm.com/en/sports/events/1", null), "https://sports.betmgm.com/en/sports/events/1", "no state chosen: as sent");
eq(stateLink("betmgm", "https://sports.betmgm.com/en/sports/events/1", "zz"), "https://sports.betmgm.com/en/sports/events/1", "a state we do not offer: as sent");
const fd = "https://sportsbook.fanduel.com/addToBetslip?marketId=42.1&selectionId=2";
eq(stateLink("fanduel", fd, "va"), fd, "FanDuel never takes a state");
eq(stateLink("draftkings", "https://sportsbook.draftkings.com/event/1?outcomes=2", "va"), "https://sportsbook.draftkings.com/event/1?outcomes=2", "DraftKings never takes a state");
eq(stateLink("fanduel", "https://sports.betmgm.com/en/sports/events/1", "va"), "https://sports.betmgm.com/en/sports/events/1", "a rule touches only its own book");
eq(stateLink("betmgm", "https://evil.example/betmgm.com/en/x", "va"), "https://evil.example/betmgm.com/en/x", "a link of another shape is left alone");
ok(stateLink("betmgm", null, "va") === null, "no link stays no link");
ok(validState("dc") === "dc" && validState("ca") === null && validState("hasOwnProperty") === null, "validState: offered states only");
ok(Object.keys(STATES).length === 25, "25 states, the board's list");

if (failed) { console.error(`\n${failed} failed`); process.exit(1); }
console.log("\nall passed");
