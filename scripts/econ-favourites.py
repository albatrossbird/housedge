"""Kalshi inflation and GDP favourites, bought only where a free nowcast agrees.
docs/research/econ-favourites-plan.md fixes every choice below before the data.

  python3 -I scripts/econ-favourites.py --plumbing   checks only, no price used
  python3 -I scripts/econ-favourites.py --fetch      download the hourly candles
  python3 -I scripts/econ-favourites.py --score

Public reads only (Kalshi markets and hourly candles, the Cleveland Fed's
nowcast chart files, the Atlanta Fed's GDPNow workbook). Cached under
.ef-cache/ (gitignored): recorded Kalshi data is never committed.
Needs openpyxl for the GDPNow workbook.
"""
import json, math, os, re, sys, time, urllib.request, urllib.error, urllib.parse
from datetime import datetime, timezone, timedelta, date
from zoneinfo import ZoneInfo

ARGS = set(sys.argv[1:])
CACHE = ".ef-cache"
os.makedirs(os.path.join(CACHE, "candles"), exist_ok=True)
KB = "https://api.elections.kalshi.com/trade-api/v2"
UA = {"User-Agent": "research-script/1.0"}
NY = ZoneInfo("America/New_York")
QTY, H = 10, 3600
CLEV = "https://www.clevelandfed.org/-/media/files/webcharts/inflationnowcasting/nowcast_%s.json?sc_lang=en"
GDPNOW = "https://www.atlantafed.org/-/media/Project/Atlanta/FRBA/Documents/research-and-data/data/gdpnow/GDPTrackingModelDataAndForecasts.xlsx"

# series -> (nowcast source, measure, family)
SERIES = {
    "KXCPI": ("month", "cpi", "CPI m/m"),
    "KXCPICORE": ("month", "core", "core CPI m/m"),
    "KXCPIYOY": ("year", "cpi", "CPI y/y"),
    "KXCPICOREYOY": ("year", "core", "core CPI y/y"),
    "KXPCECORE": ("month", "corepce", "PCE"),
    "KXPCEHEAD": ("month", "pce", "PCE"),
    "KXGDP": ("gdp", "gdp", "GDP"),
}
MIN_ERRORS = {"gdp": 12}
MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august",
          "september", "october", "november", "december"]

_next = [0.0]
def get(url, raw=False):
    for i in range(40):
        w = _next[0] - time.time()
        if w > 0: time.sleep(w)
        _next[0] = max(time.time(), _next[0]) + 0.3
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90) as r:
                b = r.read()
                return b if raw else json.loads(b)
        except urllib.error.HTTPError as e:
            if e.code == 404: return None
            if e.code == 429:   # Kalshi says when the bucket refills; candles cost 50 of 600
                try: time.sleep(float(e.headers.get("x-ratelimit-reset") or 3) + 0.1)
                except ValueError: time.sleep(3)
                continue
            if e.code >= 500:
                time.sleep(2 * 2 ** i); continue
            raise
        except (urllib.error.URLError, TimeoutError, ConnectionError, OSError):
            time.sleep(2 ** i)
    raise RuntimeError(f"GET {url[:120]}: still failing")

def cached(name, fn):
    f = os.path.join(CACHE, name)
    if os.path.exists(f):
        with open(f) as h: return json.load(h)
    v = fn()
    with open(f + ".tmp", "w") as h: json.dump(v, h)
    os.replace(f + ".tmp", f)
    return v

def ts(s): return int(datetime.fromisoformat(s.replace("Z", "+00:00")).timestamp())

# ---------- Kalshi ----------

def markets(series):
    def fetch():
        out = []
        for path in ("/markets", "/historical/markets"):
            cur = ""
            for _ in range(40):
                r = get(f"{KB}{path}?series_ticker={series}&limit=1000" + (f"&cursor={cur}" if cur else "")) or {}
                out += r.get("markets", [])
                cur = r.get("cursor")
                if not cur or not r.get("markets"): break
        return out
    seen, keep = set(), []
    for m in cached(f"markets-{series}.json", fetch):
        if m["ticker"] in seen: continue
        seen.add(m["ticker"]); keep.append(m)
    return keep

def strike_of(m):
    """A plain 'above X' threshold, or None. Older markets carry no strike
    fields, so the ticker's -T<value> is read and checked against the label."""
    st = m.get("strike_type")
    if st not in (None, "greater"): return None
    g = re.search(r"-T(N|-)?(\d*\.?\d+)$", m["ticker"])  # TN0.3 and T-0.3 are -0.3; T.5 is 0.5
    lab = re.search(r"Above\s+(-?\d*\.?\d+)", m.get("yes_sub_title") or "")
    if not g or not lab: return None
    k = float(g.group(2)) * (-1 if g.group(1) else 1)
    if abs(k - float(lab.group(1))) > 1e-4: return None
    if m.get("floor_strike") is not None and abs(float(m["floor_strike"]) - k) > 1e-4: return None
    return k

def price(o):
    if not isinstance(o, dict): return None
    for key in ("close_dollars", "close"):  # live endpoint; historical archive (dollars, as a string)
        if o.get(key) is not None:
            try: return float(o[key])
            except ValueError: return None
    return None

def hourly(series, m):
    t = m["ticker"]
    def fetch():
        e = ts(m["close_time"]); s = max(ts(m["open_time"]), e - 60 * 24 * H)
        tq = urllib.parse.quote(t)                     # one old ticker carries a space
        paths = [f"{KB}/series/{series}/markets/{tq}/candlesticks", f"{KB}/historical/markets/{tq}/candlesticks"]
        if time.time() - e > 90 * 24 * H: paths.reverse()
        for p in paths:
            d = get(f"{p}?start_ts={s}&end_ts={e}&period_interval=60")
            if d and d.get("candlesticks"):
                return [[k["end_period_ts"], price(k.get("yes_bid")), price(k.get("yes_ask"))] for k in d["candlesticks"]]
        return []
    return cached(os.path.join("candles", f"{t}.json"), fetch)

def quote_at(series, m, d):
    """Last candle ending at or before d, carried forward; two-sided only."""
    c = [k for k in hourly(series, m) if k[0] <= d]
    if not c: return None
    _, b, a = c[-1]
    if b is None or a is None or b <= 0 or a >= 1 or b > a: return None
    return b, a

def fee(p, n=QTY):
    if p <= 0 or p >= 1: return 0.0
    return math.ceil(round(n * 0.07 * p * (1 - p) / 0.0001, 6)) * 0.0001

# ---------- nowcasts ----------

def cleveland(kind):
    """{measure: {(year, month): {"now": [(date, value)], "actual": v, "release": date}}}"""
    f = os.path.join(CACHE, f"nowcast_{kind}.json")
    if not os.path.exists(f):
        with open(f, "wb") as h: h.write(get(CLEV % kind, raw=True))
    names = {"CPI Inflation": "cpi", "Core CPI Inflation": "core", "PCE Inflation": "pce", "Core PCE Inflation": "corepce"}
    out = {v: {} for v in names.values()}
    with open(f) as h: blocks = json.load(h)
    for b in blocks:
        y, mo = (int(x) for x in b["chart"]["subcaption"].split("-"))
        labels = [c["label"] for c in b["categories"][0]["category"] if not c.get("vline")]
        dates, prev = [], None
        for lab in labels:
            mm, dd = (int(x) for x in lab.split("/"))
            if prev is None:
                first = date(y, mo, 1)
                cands = [date(yy, mm, dd) for yy in (y - 1, y, y + 1)]
                d = min(cands, key=lambda c: abs((c - first).days))
            else:
                d = date(prev.year + (1 if mm < prev.month else 0), mm, dd)
            dates.append(d); prev = d
        for s in b["dataset"]:
            nm = s["seriesname"]
            actual = nm.startswith("Actual ")
            key = names.get(nm[7:] if actual else nm)
            if key is None and actual: key = names.get(nm[7:] + " Inflation")
            if key is None: continue
            vals = [(dates[i], float(p["value"])) for i, p in enumerate(s["data"]) if i < len(dates) and p.get("value") not in (None, "")]
            rec = out[key].setdefault((y, mo), {"now": [], "actual": None, "release": None})
            if actual:
                if vals: rec["release"], rec["actual"] = vals[0]
            else:
                rec["now"] = vals
    return out

def gdpnow():
    import openpyxl
    f = os.path.join(CACHE, "gdpnow.xlsx")
    if not os.path.exists(f):
        with open(f, "wb") as h: h.write(get(GDPNOW, raw=True))
    wb = openpyxl.load_workbook(f, read_only=True, data_only=True)
    out = {}
    for name in ("TrackingDeepArchives", "TrackingArchives"):
        rows = wb[name].iter_rows(values_only=True)
        hdr = [str(c).strip() if c is not None else "" for c in next(rows)]
        ix = {k: hdr.index(k) for k in ("Forecast Date", "GDP Nowcast", "Advance Estimate From BEA", "Publication Date of Advance Estimate")}
        qi = next(i for i, c in enumerate(hdr) if c.startswith("Quarter being forecast"))
        for r in rows:
            fd, q, now = r[ix["Forecast Date"]], r[qi], r[ix["GDP Nowcast"]]
            if not isinstance(fd, datetime) or not isinstance(q, datetime) or not isinstance(now, (int, float)): continue
            rec = out.setdefault((q.year, (q.month - 1) // 3 + 1), {"now": [], "actual": None, "release": None})
            rec["now"].append((fd.date(), float(now)))
            adv, pub = r[ix["Advance Estimate From BEA"]], r[ix["Publication Date of Advance Estimate"]]
            if isinstance(adv, (int, float)) and isinstance(pub, datetime):
                rec["actual"], rec["release"] = float(adv), pub.date()
    for rec in out.values(): rec["now"].sort()
    return {"gdp": out}

def now_at(rec, last_day):
    v = [x for d, x in rec["now"] if d <= last_day]
    return v[-1] if v else None

def chance_yes(periods, target, strike, decision_day, min_n):
    """(chance of YES, n) from past errors at the same lead, or (None, reason)."""
    rec = periods.get(target)
    if not rec or not rec["release"]: return None, "no release date"
    cutoff = decision_day - timedelta(days=1)       # the last nowcast published before the decision
    x = now_at(rec, cutoff)
    if x is None: return None, "no nowcast at the lead"
    lead = (rec["release"] - cutoff).days
    errs = []
    for p, r in periods.items():
        if p == target or r["actual"] is None or r["release"] is None or r["release"] >= decision_day: continue
        n0 = now_at(r, r["release"] - timedelta(days=lead))
        if n0 is not None: errs.append(r["actual"] - n0)
    if len(errs) < min_n: return None, "too few earlier errors"
    k = sum(1 for e in errs if math.floor((x + e) * 10 + 0.5) / 10 > strike + 1e-9)
    return (k + 0.5) / (len(errs) + 1), len(errs)

# ---------- events ----------

def title_period(title):
    t = (title or "").lower()
    q = re.search(r"\bq([1-4])\s+(20\d\d)", t)
    if q: return ("q", int(q.group(2)), int(q.group(1)))
    for i, mn in enumerate(MONTHS):
        if re.search(rf"\b{mn}\b", t): return ("m", None, i + 1)
    return None

def load():
    """Settled markets grouped into mapped events, plus the plumbing tallies."""
    src = {"month": cleveland("month"), "year": cleveland("year"), "gdp": gdpnow()}
    events, tally = [], {"skipped strike type": 0, "unmapped events": [], "title mismatch": [], "bad ladders": []}
    for S, (kind, measure, fam) in SERIES.items():
        periods = src[kind][measure]
        evs = {}
        for m in markets(S):
            if m.get("result") not in ("yes", "no"): continue
            k = strike_of(m)
            if k is None: tally["skipped strike type"] += 1; continue
            m["_k"] = k
            evs.setdefault(m["event_ticker"], []).append(m)
        for ev, mm in evs.items():
            close = max(ts(m["close_time"]) for m in mm)
            cday = datetime.fromtimestamp(close, tz=timezone.utc).date()
            hits = [p for p, r in periods.items() if r["release"] and abs((r["release"] - cday).days) <= 1]
            if len(hits) != 1: tally["unmapped events"].append(f"{ev} (close {cday})"); continue
            target = hits[0]
            tp = title_period(mm[0].get("title"))
            if tp and ((tp[0] == "q" and (tp[1], tp[2]) != target) or (tp[0] == "m" and kind != "gdp" and tp[2] != target[1])):
                tally["title mismatch"].append(f"{ev} title {tp} vs {target}"); continue
            lad = sorted((m["_k"], m["result"]) for m in mm)
            ys = [k for k, r in lad if r == "yes"]; ns = [k for k, r in lad if r == "no"]
            if ys and ns and max(ys) >= min(ns): tally["bad ladders"].append(ev); continue
            events.append({"series": S, "kind": kind, "fam": fam, "ev": ev, "markets": mm, "close": close,
                           "target": target, "release": periods[target]["release"], "periods": periods})
    events.sort(key=lambda e: (e["release"], e["ev"]))
    return events, tally

def decision_day(e, hours):
    return datetime.fromtimestamp(e["close"] - hours * H, tz=NY).date()

# ---------- scoring ----------

def cstats(tr):
    """Mean per contract and a t clustered on release date."""
    n = len(tr)
    if n == 0: return 0, float("nan"), float("nan"), 0
    g = {}
    for x in tr: g.setdefault(x["rel"], []).append(x["pnl"])
    m = sum(x["pnl"] for x in tr) / n
    C = len(g)
    if C < 2: return n, m, float("nan"), C
    var = C / (C - 1) * sum((sum(v) - len(v) * m) ** 2 for v in g.values()) / n ** 2
    return n, m, (m / math.sqrt(var) if var > 0 else float("nan")), C

def halves(tr):
    rels = sorted({x["rel"] for x in tr})
    cut = set(rels[: len(rels) // 2])
    a = [x["pnl"] for x in tr if x["rel"] in cut]; b = [x["pnl"] for x in tr if x["rel"] not in cut]
    return (sum(a) / len(a) if a else float("nan")), (sum(b) / len(b) if b else float("nan"))

def line(name, tr):
    n, m, t, C = cstats(tr)
    if n == 0:
        print(f"{name}: 0 trades"); return None
    h1, h2 = halves(tr)
    wins = sum(1 for x in tr if x["won"])
    px = sum(x["px"] for x in tr) / n
    mp = [x["p"] for x in tr if x["p"] is not None]
    mptxt = f", nowcast chance {sum(mp)/len(mp)*100:.1f}%" if mp else ""
    print(f"{name}: {n} trades on {C} release dates, mean {m*100:+.2f}c a contract after fees, t {t:+.2f}, halves {h1*100:+.2f}c / {h2*100:+.2f}c, won {wins}/{n} ({wins/n*100:.1f}%) at an average price {px*100:.1f}c{mptxt}")
    return n, m, t, C, h1, h2

def band(events, hours=24, lo=0.80, hi=0.99):
    """Every favourite in the band at the decision, with the nowcast's chance for it (or None)."""
    out, nomodel = [], {}
    for e in events:
        d = e["close"] - hours * H
        dd = decision_day(e, hours)
        for m in e["markets"]:
            q = quote_at(e["series"], m, d)
            if not q: continue
            b, a = q
            mid = (a + b) / 2
            if mid == 0.5: continue
            yes = mid > 0.5
            px = a if yes else 1 - b
            p, why = chance_yes(e["periods"], e["target"], m["_k"], dd, MIN_ERRORS.get(e["kind"], 24))
            if p is None: nomodel[why] = nomodel.get(why, 0) + 1
            won = (m["result"] == "yes") == yes
            rec = {"rel": e["release"], "fam": e["fam"], "kind": e["kind"], "px": px, "won": won, "mid": mid, "yes": yes,
                   "p": None if p is None else (p if yes else 1 - p), "pyes": p, "y": m["result"] == "yes",
                   "pnl": (1.0 if won else 0.0) - px - fee(px) / QTY, "inband": lo - 1e-9 <= px <= hi + 1e-9}
            out.append(rec)
    return out, nomodel

def main():
    events, tally = load()
    nm = sum(len(e["markets"]) for e in events)
    print(f"mapped settled events: {len(events)} ({nm} markets); stop if under 150")
    by = {}
    for e in events: by[e["series"]] = by.get(e["series"], 0) + 1
    print("  by series:", by)
    print(f"  markets skipped for strike type: {tally['skipped strike type']}")
    for k in ("unmapped events", "title mismatch", "bad ladders"):
        print(f"  {k}: {len(tally[k])} {tally[k]}")
    rel = sorted({e["release"] for e in events})
    print(f"  release dates: {len(rel)}, {rel[0]} .. {rel[-1]}")
    why = {}
    for e in events:
        p, w = chance_yes(e["periods"], e["target"], e["markets"][0]["_k"], decision_day(e, 24), MIN_ERRORS.get(e["kind"], 24))
        if p is None: why[w] = why.get(w, 0) + 1
    print(f"  events with no nowcast chance at the 24h decision: {why}")
    if len(events) < 150: sys.exit("fewer than 150 events: stop")
    if "--plumbing" in ARGS: return

    if "--fetch" in ARGS:
        todo = [(e["series"], m) for e in events for m in e["markets"]]
        for i, (S, m) in enumerate(todo):
            hourly(S, m)
            if i % 200 == 0: print(f"  candles {i}/{len(todo)}", flush=True)
        print("candles done"); return
    if "--score" not in ARGS: return

    allb, nomodel = band(events)
    two = len(allb)
    inb = [x for x in allb if x["inband"]]
    mod = [x for x in inb if x["p"] is not None]
    print(f"\ntwo-sided markets at the 24h decision: {two}; favourites at 80-99c: {len(inb)}; with a nowcast chance: {len(mod)}; no chance: {nomodel}")
    filt = [x for x in mod if x["p"] - x["px"] >= 0.03 - 1e-9]
    rest = [x for x in mod if x["p"] - x["px"] < 0.03 - 1e-9]
    print("\n== primary cell ==")
    r = line("filtered (nowcast 3c+ above the ask)", filt)
    rr = line("rest of the band", rest)
    if r and rr:
        n, m, t, C, h1, h2 = r
        ok = [n >= 80 and C >= 30, m > 0 and t >= 2, h1 > 0 and h2 > 0, m > rr[1]]
        print(f"bar: trades/dates {'ok' if ok[0] else 'FAIL'}; mean>0 and t>=2 {'ok' if ok[1] else 'FAIL'}; both halves {'ok' if ok[2] else 'FAIL'}; above the rest {'ok' if ok[3] else 'FAIL'} -> {'PASS' if all(ok) else 'FAIL'}")
        # gap between filtered and rest, clustered on release date
        both = [dict(x, f=1) for x in filt] + [dict(x, f=0) for x in rest]
        gap = r[1] - rr[1]
        g = {}
        for x in both:
            u = x["pnl"] - (r[1] if x["f"] else rr[1])
            a = g.setdefault(x["rel"], [0.0, 0.0]); a[x["f"]] += u
        C2 = len(g)
        var = C2 / (C2 - 1) * (sum(v[1] ** 2 for v in g.values()) / len(filt) ** 2 + sum(v[0] ** 2 for v in g.values()) / len(rest) ** 2
                               - 2 * sum(v[0] * v[1] for v in g.values()) / (len(filt) * len(rest)))
        print(f"gap filtered minus rest: {gap*100:+.2f}c, t {gap/math.sqrt(var):+.2f}")

    print("\n== reference only ==")
    line("whole band, no filter (with a nowcast chance)", mod)
    line("whole band, no filter (every favourite)", inb)
    line("mirror (nowcast 3c+ below the ask)", [x for x in mod if x["px"] - x["p"] >= 0.03 - 1e-9])
    line("filter 0c", [x for x in mod if x["p"] - x["px"] >= -1e-9])
    line("filter 5c", [x for x in mod if x["p"] - x["px"] >= 0.05 - 1e-9])
    for lo, hi in ((0.70, 0.99), (0.90, 0.99)):
        b2, _ = band(events, 24, lo, hi)
        line(f"band {int(lo*100)}-99c, filter 3c", [x for x in b2 if x["inband"] and x["p"] is not None and x["p"] - x["px"] >= 0.03 - 1e-9])
    for hrs, nm in ((2, "2 hours before"), (72, "3 days before")):
        b2, _ = band(events, hrs)
        line(f"decision {nm}, filter 3c", [x for x in b2 if x["inband"] and x["p"] is not None and x["p"] - x["px"] >= 0.03 - 1e-9])
        line(f"decision {nm}, whole band", [x for x in b2 if x["inband"] and x["p"] is not None])
    for fam in ("CPI m/m", "core CPI m/m", "CPI y/y", "core CPI y/y", "PCE", "GDP"):
        line(f"{fam}: filtered", [x for x in filt if x["fam"] == fam])
        line(f"{fam}: whole band", [x for x in mod if x["fam"] == fam])
    line("inflation alone: filtered", [x for x in filt if x["kind"] != "gdp"])
    line("GDP alone: filtered", [x for x in filt if x["kind"] == "gdp"])
    wm = [x for x in allb if x["pyes"] is not None]
    if wm:
        bm = sum((x["pyes"] - x["y"]) ** 2 for x in wm) / len(wm)
        bk = sum((x["mid"] - x["y"]) ** 2 for x in wm) / len(wm)
        print(f"Brier on {len(wm)} two-sided markets: nowcast chance {bm:.4f}, Kalshi mid {bk:.4f}")
    if mod:
        print(f"in the band: nowcast chance {sum(x['p'] for x in mod)/len(mod)*100:.1f}%, price {sum(x['px'] for x in mod)/len(mod)*100:.1f}c, won {sum(x['won'] for x in mod)/len(mod)*100:.1f}%")

main()
