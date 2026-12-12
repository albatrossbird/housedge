// summarizeBoard: counts only, never a price, game, line or link (/api/board-summary).
import { summarizeBoard, sanitizeBoard } from "../lib/sportsBoard.js";
const b = sanitizeBoard({ scannedAt: new Date().toISOString(), rows: [{ venue: "fanduel", sport: "basketball_nba", event: "e1", evNet: 0.03, am: 120 }, { venue: "novig", sport: "basketball_nba", event: "e1", evNet: -0.01 }], ended: [{ sport: "icehockey_nhl", event: "e9", ret: 0.02, legs: [{ venue: "fanatics" }, { venue: "kalshi" }] }], arbs: [{ sport: "americanfootball_nfl", event: "e2", ret: 0.01, legs: [{ venue: "kalshi" }, { venue: "bet365" }] },
  { sport: "basketball_nba", event: "e1", ret: 0.14, legs: [{ venue: "bet365" }, { venue: "novig" }] }] });
const s = summarizeBoard(b); console.log(s);
const keys = Object.keys(s).sort().join(); if (keys !== "ageSeconds,arbs,books,evPrices,games,scannedAt,sports") throw new Error("leaks " + keys);
// The 14% arb is not counted (board v46 hides 10%+), but its game and books are.
// Ended arbs count for nothing: not arbs, games, books or sports.
if (s.sports.includes("NHL")) throw new Error("ended counted");
if (s.arbs !== 1 || s.evPrices !== 1 || s.games !== 2 || s.books !== 4) throw new Error("bad counts");
console.log("ok");
