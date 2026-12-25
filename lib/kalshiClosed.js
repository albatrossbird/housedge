// A paired Kalshi market that has STOPPED TRADING, and how to tell.
//
// FOUND 2026-09-29: every leg on the site was ~3 minutes old except one
// economics leg at 1,077,696 seconds — 12.5 days. By the next morning
// there were three:
//
//   FEDHIKE-26DEC31            "Will the Fed hike by Dec 31, 2026?"
//   KXFEDDISSENT-26SEP-MICH    "Who will dissent at the Sept FOMC? — Bowman"
//   KXFEDDISSENT-26SEP-NEEL    "                                  — Kashkari"
//
// All three are `status: finalized` on Kalshi, all closed 2026-09-16 —
// the September FOMC. FEDHIKE is a `can_close_early` market: the Fed
// hiked, it closed that afternoon and settled YES, three and a half
// months before the Dec 31 its stored close_time still said. The card
// went on quoting the last live book (94/95) beside a Polymarket US
// price, and published `profitable: true` on it — a 6.7c "edge" against
// a market that no longer exists.
//
// NOTHING WAS BROKEN IN THE WAY THE ALARMS LOOK FOR. The refresh polls
// each series with `status=open`, a finalized market is not open, so it
// is not returned and its row is simply not written — correctly. It was
// counted in `kalshiPairedMissed`, the bucket documented as "settled
// fixtures and finalized long shots, expected". And /api/markets hid
// only SPORTS pairs past their game date; a non-sports market had no
// rule at all, so a closed one rendered for as long as it stayed paired.
//
// And it stays paired forever. The matcher reads every stored Kalshi row
// with an embedding, whatever its status, so it re-pairs the settled
// market on every daily run; /api/prune never deletes a paired row; so
// the row is always "seen", always protected, always rendered. Nothing
// in that loop ever asks the venue whether the market still trades.
//
// So the refresh ASKS, by ticker. Kalshi's /markets?tickers= answers in any
// status, one request for a hundred, with the same prices and sizes as the
// list. At first only the markets the open poll had missed were asked about.
// Since 2026-12-25 it is the ONLY Kalshi read (lib/refreshPrices.js), so one
// answer gives the price of a market that still trades and the end of one
// that stopped. Every id asked about lands in one place, so a market the read
// lost can never pass for one that ended:
//
//   open      — anything else: trading, paused, not open yet, or a status
//               we do not know. The status says which.
//   closed    — a status that ends it, or close_time already past. Its real
//               close_time is written back, and /api/markets hides any
//               pair whose Kalshi close_time is past. updated_at is NOT
//               touched: the price really is that old, and the age
//               shown anywhere must keep saying so.
//   notFound  — the lookup did not return it at all. Named, not
//               guessed at.

// Kalshi's market lifecycle (its API docs, read 2026-12-25): `initialized` is
// listed but not yet open, `active` trades, `inactive` is paused. These are the
// rest: on the way to settlement or there, and never quoted again. (`settled`
// is what it once called `finalized`.)
//
// A LIST OF ENDS, SO A STATUS IT DOES NOT KNOW IS NOT ONE. This is the only
// Kalshi read there is. Were an unknown status taken for an end, Kalshi
// renaming `active` would mark every card's market closed and empty the page;
// this way prices stand still and the run fails, naming the status.
const KALSHI_ENDED = new Set(["closed", "determined", "disputed", "amended", "finalized", "settled"]);

function parseTime(t) {
  if (t == null || t === "") return NaN;
  const n = typeof t === "number" ? t : Date.parse(t);
  return Number.isFinite(n) ? n : NaN;
}

// True when a stored Kalshi close_time is in the past. Unparseable or
// missing reads as NOT closed: absence of a close time is not evidence
// the market ended, and hiding on it would empty every row discovery
// stored without one.
export function kalshiCloseHasPassed(closeTime, now = Date.now()) {
  const t = parseTime(closeTime);
  return Number.isFinite(t) && t <= now;
}

// Split the ids asked about by what Kalshi says they are. `lookedUp` is the
// raw market objects from /markets?tickers=.
export function classifyPaired(ids, lookedUp, now = Date.now()) {
  const byTicker = new Map((lookedUp || []).filter(m => m && m.ticker).map(m => [String(m.ticker), m]));
  const closed = [];
  const open = [];
  const notFound = [];
  for (const id of ids) {
    const m = byTicker.get(String(id));
    if (!m) { notFound.push(String(id)); continue; }
    const status = String(m.status || "").toLowerCase();
    const closeMs = parseTime(m.close_time);
    const pastClose = Number.isFinite(closeMs) && closeMs <= now;
    if (KALSHI_ENDED.has(status) || pastClose) {
      // The close_time written back must be in the PAST, because that is
      // what /api/markets reads. Kalshi moves close_time to the actual
      // close on an early close (FEDHIKE: 2027-01-01 -> 2026-09-16), but
      // a terminal market still carrying a future close_time would stay
      // on screen if it were copied verbatim, so it is clamped to now.
      const closedAt = pastClose ? new Date(closeMs).toISOString() : new Date(now).toISOString();
      closed.push({
        id: String(id),
        status: status || null,
        result: m.result || null,
        closeTime: closedAt,
        write: { id: String(id), close_time: closedAt },
      });
    } else {
      open.push({ id: String(id), status: status || null, market: m });
    }
  }
  return { open, closed, notFound };
}

// One request per LOOKUP_CHUNK tickers. Tickers run to ~40 characters,
// so 100 is a ~4KB query string — clear of the URL lengths that killed
// `.in()` on 1,774 ids. Measured 2026-12-24 from a GitHub runner: 786 ids,
// all returned, 8 requests in 1.9s with one throttle.
const LOOKUP_CHUNK = 100;
const LOOKUP_ATTEMPTS = 5;

// Kalshi's batch lookup. Unknown tickers are simply omitted, so a short
// answer is read per id by classifyPaired rather than trusted as a
// count. A chunk that fails after retries is REPORTED, and its ids come
// back in `failedIds` so the caller can say which markets went unasked
// — never folded into "not found", which would be a claim about Kalshi
// made from our own failed request.
//
// A 429 waits what Kalshi asks for (Retry-After, at most 15s), or backs off
// 1.5/3/6/12s: a rate limiter does not relent in 400ms, and three quick
// retries are three more requests into it.
export async function lookupKalshiTickers(ids, { fetchImpl = fetch, sleep = ms => new Promise(r => setTimeout(r, ms)) } = {}) {
  const markets = [];
  const errors = [];
  const failedIds = [];
  for (let i = 0; i < ids.length; i += LOOKUP_CHUNK) {
    const chunk = ids.slice(i, i + LOOKUP_CHUNK);
    const url = "https://api.elections.kalshi.com/trade-api/v2/markets" +
      `?limit=${chunk.length}&tickers=${chunk.map(encodeURIComponent).join(",")}`;
    let body = null;
    let lastError = null;
    for (let attempt = 0; attempt < LOOKUP_ATTEMPTS && !body; attempt++) {
      let waitMs = 1500 * Math.pow(2, attempt);
      try {
        const r = await fetchImpl(url);
        if (r.ok) { body = await r.json(); break; }
        lastError = `HTTP ${r.status}`;
        // 429 and 5xx are worth another go; anything else is a real answer.
        if (r.status !== 429 && r.status < 500) break;
        const asked = Number(r.headers?.get?.("retry-after"));
        if (r.status === 429 && asked > 0) waitMs = Math.min(asked * 1000, 15000);
      } catch (err) {
        lastError = err.message;
      }
      if (attempt < LOOKUP_ATTEMPTS - 1) await sleep(waitMs);
    }
    if (!body) {
      errors.push(`tickers lookup (${chunk.length} ids): ${lastError || "no body"}`);
      failedIds.push(...chunk);
      continue;
    }
    markets.push(...(body.markets || []));
  }
  return { markets, errors, failedIds };
}
