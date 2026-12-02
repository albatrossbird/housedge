#!/usr/bin/env python3
"""One minute a day of CME bitcoin option quotes from Databento: the data
for the CME volatility-selling test (docs/research/vrp-plan.md).

  python3 scripts/databento-snapshot.py --dir=databento [--from=2024-01-01] [--to=2026-11-28]
                                        [--minute=14:45] [--weekdays=fri] [--max-usd=1.00] [--dry]

Every day from 2024 was quoted at $10.57 (2026-12-01); the user approved
Fridays only (weekly expiries) at up to $5. 14:45 UTC is before the
Friday expiry (4pm London) in both summer and winter.

WHAT IT BUYS. cbbo-1m (best bid and offer, one-minute intervals) for every
BTC.OPT option and every BTC.FUT future, in ONE minute window each weekday
and Sunday (CME bitcoin does not trade Saturdays). Every minute of every
day was quoted at $1,164; one minute a day is about 1/1,440 of that.
Definitions (strike, expiry) are NOT bought: $2.67 for the range. The
option's symbol carries its strike and put/call, and the free symbology
lookup carries the last day each option was listed.

A cbbo-1m record prints only when the book or a trade changed in the
interval, so an option nobody re-quoted in that minute has no row. The
free check below prints how many records each sample day has against how
many options were listed, before anything is bought.

MONEY GUARDS (same as scripts/databento-fetch.py).
  - Databento's own metadata.get_cost quotes everything not already held,
    BEFORE any download. Over --max-usd, nothing is bought.
  - --dry quotes and buys nothing. The workflow defaults to it.
  - A download is never retried in the same run. A failure stops new
    downloads; a re-run buys only what is missing.
  - Held means a raw file exists. The workflow pulls the private bucket
    first and pushes after, so nothing is bought twice.

The key comes from DATABENTO_API_KEY (a repository secret) and is never
printed. Bought data stays private: never commit it, never make the
bucket public.
"""
import argparse
import os
import sys
import threading
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date, datetime, timedelta, timezone

DATASET = "GLBX.MDP3"
SCHEMA = "cbbo-1m"
# File root -> Databento parent symbol. The default is the first purchase
# (2026-12-01). The micro Friday weeklies (W1E-W5E) and micro monthlies (WM)
# are a --parents list; a code with nothing listed on a Friday is skipped.


WEEKDAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]


def days(start, end, weekdays="mon,tue,wed,thu,fri,sun"):
    keep = {WEEKDAYS.index(w.strip().lower()[:3]) for w in weekdays.split(",") if w.strip()}
    keep.discard(5)                             # Saturday: no CME bitcoin session
    d, e, out = date.fromisoformat(start), date.fromisoformat(end), []
    while d < e:
        if d.weekday() in keep:
            out.append(d)
        d += timedelta(days=1)
    return out


def window_ms(d, minute):
    h, m = (int(x) for x in minute.split(":"))
    s = int(datetime(d.year, d.month, d.day, h, m, tzinfo=timezone.utc).timestamp() * 1000)
    return s, s + 60_000


def iso(ms):
    return datetime.fromtimestamp(ms / 1000, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def raw_path(d, root, s, e):
    return os.path.join(d, "raw", f"{root}.{SCHEMA}.{s}-{e}.dbn.zst")


def with_retry(fn, tries=5):
    """Free calls only (quotes, counts, symbology). Never a download."""
    import time
    for i in range(tries):
        try:
            return fn()
        except Exception as err:                # a 504 from the gateway, a dropped connection
            if i == tries - 1:
                raise
            print(f"  free call failed ({type(err).__name__}), retrying")
            time.sleep(2 * 2 ** i)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", default="databento")
    ap.add_argument("--from", dest="start", default="2024-01-01")
    ap.add_argument("--to", dest="end", default="2026-11-28")
    ap.add_argument("--minute", default="14:45", help="UTC minute to buy each day (HH:MM)")
    ap.add_argument("--weekdays", default="mon,tue,wed,thu,fri,sun", help="which days of the week, e.g. fri")
    ap.add_argument("--max-usd", type=float, default=1.00)
    ap.add_argument("--workers", type=int, default=8)
    ap.add_argument("--parents", default="BTC.OPT,BTC.FUT", help="Databento parent symbols, comma list")
    ap.add_argument("--dry", action="store_true")
    a = ap.parse_args()
    PARENTS = {p.strip().replace(".", ""): p.strip() for p in a.parents.split(",") if p.strip()}
    key = os.environ.get("DATABENTO_API_KEY")
    if not key:
        print("::error::DATABENTO_API_KEY is not set")
        return 1
    import databento as db
    client = db.Historical(key)
    os.makedirs(os.path.join(a.dir, "raw"), exist_ok=True)

    D = days(a.start, a.end, a.weekdays)
    jobs = []
    for d in D:
        s, e = window_ms(d, a.minute)
        for root in PARENTS:
            if not os.path.exists(raw_path(a.dir, root, s, e)):
                jobs.append((root, s, e))
    print(f"{DATASET} {SCHEMA}: the minute from {a.minute} UTC on {len(D)} days ({a.weekdays}), "
          f"{a.start} -> {a.end}; {len(jobs)} of {len(D) * len(PARENTS)} pieces not held")

    # Free: how many options were listed on a few sample days, against how
    # many records that day's minute holds.
    print("\nCOVERAGE CHECK (free): options listed that day vs records in the minute")
    try:
        first = next(iter(PARENTS.values()))
        res = with_retry(lambda: client.symbology.resolve(dataset=DATASET, symbols=[first], stype_in="parent",
                                                          stype_out="instrument_id", start_date=a.start, end_date=a.end))
        res = res.get("result", {}) if isinstance(res, dict) else getattr(res, "result", {})
        spans = [(x["d0"], x["d1"]) for v in res.values() for x in v]
        for d in D[:: max(1, len(D) // 8)][:8]:
            ds = d.isoformat()
            listed = sum(1 for d0, d1 in spans if d0 <= ds < d1)
            s, e = window_ms(d, a.minute)
            n = with_retry(lambda: client.metadata.get_record_count(dataset=DATASET, symbols=[first], stype_in="parent",
                                                                    schema=SCHEMA, start=iso(s), end=iso(e)))
            print(f"  {ds} {d.strftime('%a')}: {listed:5d} listed, {n:5d} records in the minute")
    except Exception as err:
        print(f"  coverage check refused ({type(err).__name__}: {str(err)[:160]}); the quote below still decides")

    print(f"\nQUOTE (Databento's metadata.get_cost, before any download):")
    lock, total, per = threading.Lock(), [0.0], {r: 0.0 for r in PARENTS}

    empty = set()

    def quote(job):
        root, s, e = job
        try:
            c = with_retry(lambda: client.metadata.get_cost(dataset=DATASET, symbols=[PARENTS[root]], stype_in="parent",
                                                            schema=SCHEMA, start=iso(s), end=iso(e)), tries=3)
        except Exception as err:
            if "symbology_invalid_request" in str(err):   # nothing listed under this code that day
                with lock:
                    empty.add(job)
                return
            raise
        with lock:
            total[0] += c
            per[root] += c
    try:
        with ThreadPoolExecutor(max_workers=a.workers) as pool:
            for f in as_completed([pool.submit(quote, j) for j in jobs]):
                f.result()
    except Exception as err:
        print(f"::error::Databento refused the cost quote: {err}. Nothing was bought.")
        return 1
    for r in PARENTS:
        n_empty = sum(1 for j in empty if j[0] == r)
        print(f"  {PARENTS[r]:8s} ${per[r]:.4f}" + (f"   ({n_empty} Fridays with nothing listed, skipped)" if n_empty else ""))
    jobs = [j for j in jobs if j not in empty]
    print(f"  total ${total[0]:.4f}  (cap ${a.max_usd:.2f})")
    if a.dry:
        print("\ndry run: nothing bought.")
        return 0
    if total[0] > a.max_usd:
        print(f"::error::The quote is over the ${a.max_usd:.2f} cap. Nothing was bought.")
        return 1
    if not jobs:
        print("\nnothing to buy: every piece is already held")
        return 0

    local = threading.local()

    def buy(root, s, e):
        if not hasattr(local, "client"):
            local.client = db.Historical(key)
        final = raw_path(a.dir, root, s, e)
        part = final[:-len(".dbn.zst")] + ".part.dbn.zst"
        if os.path.exists(part):
            os.remove(part)
        local.client.timeseries.get_range(dataset=DATASET, start=iso(s), end=iso(e), symbols=[PARENTS[root]],
                                          stype_in="parent", schema=SCHEMA, path=part)
        os.replace(part, final)
        return os.path.getsize(final)

    print(f"\nbuying {len(jobs)} pieces, {a.workers} at a time")
    got, failed, n = 0, None, 0
    with ThreadPoolExecutor(max_workers=a.workers) as pool:
        futures = {pool.submit(buy, *j): j for j in jobs}
        for fut in as_completed(futures):
            root, s, e = futures[fut]
            if fut.cancelled():
                continue
            try:
                got += fut.result()
                n += 1
            except Exception as err:
                print(f"::error::{root} {iso(s)}: {err}")
                if failed is None:
                    failed = err
                    for f in futures:
                        f.cancel()
    print(f"\nbought {n} pieces, {got / 1e6:.1f} MB (quoted ${total[0]:.4f}; Databento bills the bytes sent)")
    if failed is not None:
        print("stopped on the error above; a re-run buys only what is missing")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
