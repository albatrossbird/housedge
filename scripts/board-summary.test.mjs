// summarizeBoard: counts only, never a price, game, line or link (/api/board-summary).
import { summarizeBoard, sanitizeBoard } from "../lib/sportsBoard.js";
const b = sanitizeBoard({ scannedAt: new Date().toISOString(), rows: [{ venue: "fanduel", sport: "basketball_nba", event: "e1", evNet: 0.03, am: 120 }, { venue: "novig", sport: "basketball_nba", event: "e1", evNet: -0.01 }], ended: [{ sport: "icehockey_nhl", event: "e9", ret: 0.02, legs: [{ venue: "fanatics" }, { venue: "kalshi" }] }], evEnded: [{ venue: "prophetx", sport: "soccer_epl", event: "e8", evNet: 0.05 }, { venue: "betmgm", sport: "soccer_epl", event: "e8", ended: true, gone: true }], arbs: [{ sport: "americanfootball_nfl", event: "e2", ret: 0.01, legs: [{ venue: "kalshi" }, { venue: "bet365" }] },
  { sport: "basketball_nba", event: "e1", ret: 0.14, legs: [{ venue: "bet365" }, { venue: "novig" }] },
  { sport: "basketball_nba", event: "e1", ret: 0.02, room: 60, legs: [{ venue: "fanduel" }, { venue: "novig" }] }] });
const s = summarizeBoard(b); console.log(s);
const keys = Object.keys(s).sort().join(); if (keys !== "ageSeconds,arbs,books,evPrices,games,scannedAt,sports") throw new Error("leaks " + keys);
// The 14% arb (board v46 hides 10%+) and the $60-room arb (v56 hides under $100)
// are not counted, but their games and books are.
// Ended arbs count for nothing: not arbs, games, books or sports.
if (s.sports.includes("NHL")) throw new Error("ended counted");
// Ended +EV prices (board v61) count for nothing either.
if (s.sports.includes("Premier League")) throw new Error("evEnded counted");
if (s.arbs !== 1 || s.evPrices !== 1 || s.games !== 2 || s.books !== 4) throw new Error("bad counts");
console.log("ok");
