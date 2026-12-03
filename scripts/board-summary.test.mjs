// summarizeBoard: counts only, never a price, game, line or link (/api/board-summary).
import { summarizeBoard, sanitizeBoard } from "../lib/sportsBoard.js";
const b = sanitizeBoard({ scannedAt: new Date().toISOString(), rows: [{ venue: "fanduel", sport: "basketball_nba", event: "e1", evNet: 0.03, am: 120 }, { venue: "novig", sport: "basketball_nba", event: "e1", evNet: -0.01 }], arbs: [{ sport: "americanfootball_nfl", event: "e2", ret: 0.01, legs: [{ venue: "kalshi" }, { venue: "bet365" }] }] });
const s = summarizeBoard(b); console.log(s);
const keys = Object.keys(s).sort().join(); if (keys !== "ageSeconds,arbs,books,evPrices,games,scannedAt,sports") throw new Error("leaks " + keys);
if (s.arbs !== 1 || s.evPrices !== 1 || s.games !== 2 || s.books !== 4) throw new Error("bad counts");
console.log("ok");
