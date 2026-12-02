#!/usr/bin/env python3
"""Quote, never buy: what CME options data would cost on Databento.

  python3 scripts/databento-quote.py --parents=BTC.OPT,MBT.OPT --schemas=ohlcv-1d,cbbo-1m --from=2024-01-01 --to=2026-11-28

For each parent symbol it resolves how many instruments exist (free) and asks
Databento's metadata.get_cost and get_record_count for each schema (free).
There is no download call in this file: nothing here can spend credit.
The key comes from DATABENTO_API_KEY (a repository secret) and is never printed.
"""
import argparse
import os
from datetime import date, timedelta
import sys

DATASET = "GLBX.MDP3"


def windows(a):
    """The whole range, or the --daily window on each day of it."""
    if not a.daily:
        return [(a.start, a.end)]
    lo, hi = a.daily.split("-")
    keep = {["mon", "tue", "wed", "thu", "fri", "sat", "sun"].index(w.strip()[:3].lower()) for w in a.weekdays.split(",") if w.strip()}
    d, end, out = date.fromisoformat(a.start), date.fromisoformat(a.end), []
    while d < end:
        if d.weekday() in keep:
            out.append((f"{d}T{lo}:00Z", f"{d}T{hi}:00Z"))
        d += timedelta(days=1)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--parents", default="BTC.OPT,MBT.OPT")
    ap.add_argument("--schemas", default="definition,ohlcv-1d,ohlcv-1h,cbbo-1m,tcbbo")
    ap.add_argument("--from", dest="start", default="2024-01-01")
    ap.add_argument("--to", dest="end", default="2026-11-28")
    ap.add_argument("--daily", default="", help="HH:MM-HH:MM (UTC): quote only this window on each day, summed")
    ap.add_argument("--weekdays", default="mon,tue,wed,thu,fri,sat,sun", help="with --daily: which days, e.g. fri")
    a = ap.parse_args()
    if not os.environ.get("DATABENTO_API_KEY"):
        print("::error::DATABENTO_API_KEY is not set")
        return 1
    import databento as db
    client = db.Historical()
    parents = [p.strip() for p in a.parents.split(",") if p.strip()]
    schemas = [s.strip() for s in a.schemas.split(",") if s.strip()]
    print(f"QUOTE ONLY (nothing is bought): {DATASET} {a.start} -> {a.end}{f', only {a.daily} UTC each day' if a.daily else ''}")
    total = 0.0
    for p in parents:
        try:
            r = client.symbology.resolve(dataset=DATASET, symbols=[p], stype_in="parent",
                                         stype_out="instrument_id", start_date=a.start, end_date=a.end)
            res = r.get("result", {}) if isinstance(r, dict) else getattr(r, "result", {})
            ids = sorted({x["s"] for v in res.values() for x in v}) if res else []
            print(f"\n{p}: {len(ids)} instruments resolved")
            if ids:   # a few raw symbols, looked up on the range's last day (CME reuses ids)
                last = (date.fromisoformat(a.end) - timedelta(days=1)).isoformat()
                rr = client.symbology.resolve(dataset=DATASET, symbols=ids[-200:], stype_in="instrument_id",
                                              stype_out="raw_symbol", start_date=a.start, end_date=a.end)
                rres = rr.get("result", {}) if isinstance(rr, dict) else getattr(rr, "result", {})
                ex = [x["s"] for v in rres.values() for x in v if x["d0"] <= last < x["d1"]][:4]
                print(f"  e.g. {ex}")
        except Exception as e:   # a wrong product code is a finding, not a crash
            print(f"\n{p}: symbology refused ({type(e).__name__}: {str(e)[:160]})")
            continue
        for s in schemas:
            try:
                cost = recs = 0
                for st, en in windows(a):
                    cost += client.metadata.get_cost(dataset=DATASET, symbols=[p], stype_in="parent", schema=s, start=st, end=en)
                    recs += client.metadata.get_record_count(dataset=DATASET, symbols=[p], stype_in="parent", schema=s, start=st, end=en)
                total += cost
                print(f"  {s:12s} ${cost:10.2f}   {recs:>14,} records")
            except Exception as e:
                print(f"  {s:12s} refused ({type(e).__name__}: {str(e)[:160]})")
    print(f"\nsum of every quote above: ${total:.2f} (each line is a separate choice, not a basket)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
