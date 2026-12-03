// Counts from the sports board's last scan, for the signed-out landing page:
// arbs, +EV prices, games, books, sports, and when it was scanned. Nothing
// a reader could bet from (no game, line, price or link), so it stays
// outside the account wall and is cached like the public board.
import { fetchBoard, summarizeBoard } from "../../lib/sportsBoard.js";

export default async function handler(req, res) {
  const { board, status, error } = await fetchBoard();
  if (!board) return res.status(status).json({ error });
  res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=240");
  return res.status(200).json(summarizeBoard(board));
}
