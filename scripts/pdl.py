#!/usr/bin/env python3
"""Kalshi public-data ladders against a free-data forecast: a FORWARD paper
record (plan: docs/research/public-data-ladders-plan.md).

  python3 scripts/pdl.py calibrate            # forecast error on the free source data only
  python3 scripts/pdl.py paper --state=DIR    # one daily pass: snapshot, enter, settle
  python3 scripts/pdl.py score --state=DIR    # the record so far
  python3 scripts/pdl.py pull|push --state=DIR  # the private copy (stream-archive/pdl/)

`calibrate` reads only the government data (no Kalshi prices) and prints the
error of each forecast rule on history; the plan freezes the sigmas it found.
`paper` writes Kalshi prices into DIR, which the workflow keeps in the
PRIVATE stream-archive bucket: recorded Kalshi data is never committed.
Research code never loads /etc/marketslap/env.
"""
import calendar, json, math, os, re, sys, time, urllib.error, urllib.request, urllib.parse
from datetime import date, datetime, timedelta, timezone
from statistics import mean, median

KALSHI = "https://api.elections.kalshi.com/trade-api/v2"
WA_URL = "https://data.wa.gov/resource/cdk6-5kdf.json"
WA_META = "https://data.wa.gov/api/views/cdk6-5kdf.json"
ESMIS = "https://esmis.nal.usda.gov"
UA = {"User-Agent": "research-script"}

# Frozen by the plan (2026-12-10) from `calibrate`; do not tune on the record.
WA_SERIES = {"KXWAUSEDTM": "TOYOTA", "KXWAUSEDF": "FORD", "KXWAUSEDHMC": "HONDA"}
TURKEY_SERIES = "KXTURKEYS"
SIGMA = {("wa", 1): 0.070, ("wa", 2): 0.075, ("turkey", 1): 0.050, ("turkey", 2): 0.055}
EDGE = 0.05            # model probability minus (ask + fee), per contract
SEEN_BEFORE_PLAN = {"KXWAUSEDTM-26NOV", "KXWAUSEDF-26NOV", "KXWAUSEDHMC-26NOV", "KXTURKEYS-01NOV26"}
MON = {m: i + 1 for i, m in enumerate("JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split())}
MONTHS = "January February March April May June July August September October November December".split()


def get(url, tries=4, throttled=25):
    i = 0
    while True:
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                return r.read()
        except Exception as e:  # blips: back off, then give up loudly
            if getattr(e, "code", None) == 429 and throttled > 0:   # the budget is per address: wait as told
                throttled -= 1
                try:
                    wait = float(e.headers.get("x-ratelimit-reset") or e.headers.get("retry-after") or 1)
                except ValueError:
                    wait = 1
                time.sleep(min(max(wait, 0.2), 10) + 0.1)
                continue
            if i == tries - 1:
                raise RuntimeError(f"GET {url}: {e}")
            time.sleep(2 * 2 ** i)
            i += 1


def jget(url):
    return json.loads(get(url))


def ym_add(ym, k):
    y, m = ym
    m += k
    while m > 12: y, m = y + 1, m - 12
    while m < 1: y, m = y - 1, m + 12
    return (y, m)


def ym_diff(a, b):  # months from b to a
    return (a[0] - b[0]) * 12 + a[1] - b[1]


def _nth(y, m, wd, n):
    days = [d for d in range(1, calendar.monthrange(y, m)[1] + 1) if date(y, m, d).weekday() == wd]
    return date(y, m, days[n])


def us_holidays(y):
    """Federal holidays (observed) plus the day after Thanksgiving."""
    h = [date(y, 1, 1), _nth(y, 1, 0, 2), _nth(y, 2, 0, 2), _nth(y, 5, 0, -1), date(y, 7, 4),
         _nth(y, 9, 0, 0), date(y, 11, 11), _nth(y, 11, 3, 3), _nth(y, 11, 3, 3) + timedelta(1), date(y, 12, 25)]
    if y >= 2022:
        h.append(date(y, 6, 19))
    out = set()
    for d in h:
        out.add(d - timedelta(1) if d.weekday() == 5 else d + timedelta(1) if d.weekday() == 6 else d)
    return out


def bdays(ym):
    y, m = ym
    hol = us_holidays(y)
    return sum(1 for d in range(1, calendar.monthrange(y, m)[1] + 1)
               if date(y, m, d).weekday() < 5 and date(y, m, d) not in hol)


def per_bday(d, ym):
    return d[ym] / bdays(ym)


# ---------------------------------------------------------------- Washington
def wa_monthly():
    q = urllib.parse.urlencode({
        "$select": "start_of_month,make,sum(vehicle_record_count) as n",
        "$where": "transaction_type='Transfer Title' AND make in(%s)" % ",".join(f"'{m}'" for m in WA_SERIES.values()),
        "$group": "start_of_month,make", "$order": "start_of_month", "$limit": "50000"})
    out = {}
    for r in jget(f"{WA_URL}?{q}"):
        ym = (int(r["start_of_month"][:4]), int(r["start_of_month"][5:7]))
        out.setdefault(r["make"], {})[ym] = int(float(r["n"]))
    return out


def wa_forecast(series, target, latest):
    """Latest month's count per business day, x the median of the same
    calendar step per business day over the last three years (revised
    history), x the target month's business days. `latest` is {ym: count}."""
    L = max(latest)
    h = ym_diff(target, L)
    if h not in (1, 2):
        return None
    ratios = [per_bday(latest, ym_add(target, -12 * k)) / per_bday(latest, ym_add(L, -12 * k))
              for k in (1, 2, 3) if ym_add(target, -12 * k) in latest and ym_add(L, -12 * k) in latest]
    if len(ratios) < 3:
        return None
    return {"forecast": per_bday(latest, L) * median(ratios) * bdays(target), "h": h,
            "basis": f"{L[0]}-{L[1]:02d}", "family": "wa"}


# ---------------------------------------------------------------- turkeys
def psla_parse(text):
    """(month, year-ago, prior-month, current) turkeys slaughtered, 1,000 head."""
    i = text.find("Poultry Slaughtered, Total Live Weight")
    if i < 0:
        return None
    block = text[i:i + 4000]
    m = re.search(r"(January|February|March|April|May|June|July|August|September|October|November|December) (\d{4}) as % of", block)
    t = re.search(r"Turkeys[\s\S]*?Total \.+:\s*([\d,]+)\s+([\d,]+)\s+([\d,]+)", block)
    if not m or not t:
        return None
    ym = (int(m.group(2)), MONTHS.index(m.group(1)) + 1)
    a, b, c = (int(x.replace(",", "")) for x in t.groups())
    return ym, a, b, c


def turkey_history(cache):
    """first[M] = first published; rev[M] = latest revision seen."""
    os.makedirs(cache, exist_ok=True)
    files = set()
    for p in range(0, 14):
        html = get(f"{ESMIS}/publication/poultry-slaughter?page={p}").decode("utf8", "replace")
        files |= set(re.findall(r'release-files/[^"]*psla\d{4}\.txt', html))
    first, rev = {}, {}
    for f in files:
        path = os.path.join(cache, os.path.basename(f))
        if not os.path.exists(path):
            open(path, "wb").write(get(f"{ESMIS}/sites/default/{f}"))
        r = psla_parse(open(path, encoding="utf8", errors="replace").read())
        if not r:
            continue
        ym, yago, prior, cur = r
        first[ym] = cur
    # Revisions, applied in release order so the latest print wins.
    for ym in sorted(first):
        rev.setdefault(ym, first[ym])
    for f in sorted(files, key=lambda f: (f[-6:-4], f[-8:-6])):
        r = psla_parse(open(os.path.join(cache, os.path.basename(f)), encoding="utf8", errors="replace").read())
        if r:
            ym, yago, prior, cur = r
            rev[ym_add(ym, -12)], rev[ym_add(ym, -1)] = yago, prior
    return first, rev


def turkey_forecast(target, first, rev, asof_latest=None):
    """Year-ago month (revised) per business day x the mean year-on-year
    ratio per business day of the latest three published months (first
    print over year-ago revised), x the target month's business days."""
    L = asof_latest or max(first)
    h = ym_diff(target, L)
    if h not in (1, 2):
        return None
    yoy = []
    for k in range(3):
        m = ym_add(L, -k)
        if m in first and ym_add(m, -12) in rev:
            yoy.append(per_bday(first, m) / per_bday(rev, ym_add(m, -12)))
    if len(yoy) < 3 or ym_add(target, -12) not in rev:
        return None
    base = per_bday(rev, ym_add(target, -12)) * bdays(target)
    return {"forecast": base * mean(yoy), "h": h, "basis": f"{L[0]}-{L[1]:02d}", "family": "turkey"}


# ---------------------------------------------------------------- calibrate
def calibrate(cache):
    out = {}
    wa = wa_monthly()
    for series, make in WA_SERIES.items():
        d = wa[make]
        for h in (1, 2):
            errs = []
            for t in sorted(d):
                if t < (2020, 1) or (2020, 3) <= t <= (2020, 8):  # Covid lockdown months excluded
                    continue
                hist = {k: v for k, v in d.items() if k <= ym_add(t, -h)}
                f = wa_forecast(series, t, hist) if hist else None
                if f:
                    errs.append(math.log(d[t] / f["forecast"]))
            out[(series, h)] = errs
    first, rev = turkey_history(os.path.join(cache, "psla"))
    for h in (1, 2):
        errs = []
        for t in sorted(first):
            L = ym_add(t, -h)
            if L not in first:
                continue
            f = turkey_forecast(t, {k: v for k, v in first.items() if k <= L}, rev, asof_latest=L)
            if f:
                errs.append(math.log(first[t] / f["forecast"]))
        out[("turkey", h)] = errs
    for k, e in out.items():
        rms = math.sqrt(mean(x * x for x in e)) if e else float("nan")
        q = sorted(abs(x) for x in e)
        p90 = q[int(0.9 * (len(q) - 1))] if q else float("nan")
        print(f"{k[0]:<12} h={k[1]}  n={len(e):3d}  bias={mean(e):+.4f}  rms={rms:.4f}  |err| p90={p90:.4f}")
    return out


# ---------------------------------------------------------------- paper
def phi(x):
    return 0.5 * (1 + math.erf(x / math.sqrt(2)))


def prob_above(forecast, sigma, k, strict=True):
    return 1 - phi((math.log(k) - math.log(forecast)) / sigma)


def fee(p):  # Kalshi quadratic taker fee, multiplier 1, one contract, direct-account precision
    return math.ceil(0.07 * p * (1 - p) * 10000 - 1e-9) / 10000


def event_month(ev):
    m = re.search(r"-(\d\d)([A-Z]{3})$", ev)            # KXWAUSEDTM-26NOV
    if m:
        return (2000 + int(m.group(1)), MON[m.group(2)])
    m = re.search(r"-\d\d([A-Z]{3})(\d\d)$", ev)          # KXTURKEYS-01NOV26
    return (2000 + int(m.group(2)), MON[m.group(1)]) if m else None


def book(ticker):
    d = jget(f"{KALSHI}/markets/{ticker}/orderbook")
    ob = d.get("orderbook_fp", d.get("orderbook"))
    if not isinstance(ob, dict):   # a format change must fail the run, not read as an empty book
        raise RuntimeError(f"orderbook {ticker}: unexpected response {str(d)[:200]}")
    def best(side):
        lv = ob.get(f"{side}_dollars") or []
        lv = [(float(p), float(s)) for p, s in lv]
        return max(lv) if lv else None
    yb, nb = best("yes"), best("no")
    return {"yes_ask": round(1 - nb[0], 4) if nb else None, "yes_ask_size": nb[1] if nb else 0,
            "no_ask": round(1 - yb[0], 4) if yb else None, "no_ask_size": yb[1] if yb else 0,
            "yes_bid": yb[0] if yb else None, "no_bid": nb[0] if nb else None}


def load_jsonl(path):
    return [json.loads(l) for l in open(path)] if os.path.exists(path) else []


def append_jsonl(path, rows):
    with open(path, "a") as f:
        for r in rows:
            f.write(json.dumps(r, sort_keys=True) + "\n")


def paper(state, cache):
    os.makedirs(state, exist_ok=True)
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    E, S = os.path.join(state, "entries.jsonl"), os.path.join(state, "settled.jsonl")
    entered = {r["event"] for r in load_jsonl(E)}
    settled = {r["ticker"] for r in load_jsonl(S)}

    # 1. Snapshot what each source says today (revisions are measured from these).
    wa = wa_monthly()
    meta = jget(WA_META)
    append_jsonl(os.path.join(state, "wa_snapshots.jsonl"), [{
        "at": now, "rowsUpdatedAt": meta.get("rowsUpdatedAt"),
        "counts": {mk: {f"{y}-{m:02d}": n for (y, m), n in d.items() if (y, m) >= (2025, 1)} for mk, d in wa.items()}}])
    first, rev = turkey_history(os.path.join(cache, "psla"))
    append_jsonl(os.path.join(state, "turkey_snapshots.jsonl"), [{
        "at": now, "first": {f"{y}-{m:02d}": v for (y, m), v in first.items() if (y, m) >= (2025, 1)}}])

    # 2. Enter each open event once, the first day its forecast exists.
    new = []
    for series in list(WA_SERIES) + [TURKEY_SERIES]:
        ms = jget(f"{KALSHI}/markets?series_ticker={series}&status=open&limit=200").get("markets", [])
        time.sleep(0.5)
        for ev in sorted({m["event_ticker"] for m in ms}):
            if ev in entered:
                continue
            target = event_month(ev)
            if series in WA_SERIES:
                d = wa[WA_SERIES[series]]
                if target in d:   # already published: that is a race, not a forecast
                    continue
                f = wa_forecast(series, target, d)
            else:
                if target in first:
                    continue
                f = turkey_forecast(target, first, rev)
            if not f:
                print(f"{ev}: no forecast yet (target {target})")
                continue
            sigma = SIGMA[(f["family"], f["h"])]
            for m in sorted((m for m in ms if m["event_ticker"] == ev), key=lambda m: m["ticker"]):
                k = m.get("floor_strike")
                if m.get("strike_type") != "greater" or k is None:
                    continue
                kk = float(k) * 1000 if series == TURKEY_SERIES else float(k)   # turkeys: millions -> 1,000 head
                p = prob_above(f["forecast"], sigma, kk)
                b = book(m["ticker"]); time.sleep(0.3)
                side = None
                if b["yes_ask"] is not None and p - b["yes_ask"] - fee(b["yes_ask"]) >= EDGE:
                    side, price = "yes", b["yes_ask"]
                elif b["no_ask"] is not None and (1 - p) - b["no_ask"] - fee(b["no_ask"]) >= EDGE:
                    side, price = "no", b["no_ask"]
                new.append({"at": now, "event": ev, "ticker": m["ticker"], "strike": kk, "model_p": round(p, 4),
                            "forecast": round(f["forecast"], 1), "h": f["h"], "basis": f["basis"], "sigma": sigma,
                            "book": b, "side": side, "price": price if side else None,
                            "fee": fee(price) if side else None,
                            "scored": ev not in SEEN_BEFORE_PLAN})
            print(f"{ev}: forecast {f['forecast']:.0f} (h={f['h']}, from {f['basis']}), "
                  f"{sum(1 for r in new if r['event'] == ev and r['side'])} paper trades")
    append_jsonl(E, new)

    # 3. Settle.
    done = []
    for r in load_jsonl(E):
        if r["ticker"] in settled:
            continue
        m = jget(f"{KALSHI}/markets/{r['ticker']}").get("market", {})
        time.sleep(0.3)
        if m.get("result") in ("yes", "no"):
            done.append({"at": now, "ticker": r["ticker"], "event": r["event"], "result": m["result"]})
            settled.add(r["ticker"])
    append_jsonl(S, done)
    print(f"entered {len(new)} strikes, settled {len(done)}")


# ---------------------------------------------------------------- storage
BUCKET, PREFIX = "stream-archive", "pdl/"
STATE_FILES = ("entries.jsonl", "settled.jsonl", "wa_snapshots.jsonl", "turkey_snapshots.jsonl")


def _sb(path, data=None, extra=None):
    url, key = os.environ.get("SUPABASE_URL"), os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
    if not url or not key:
        sys.exit("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required: the bucket is private")
    h = {"apikey": key, **(extra or {})}
    if not key.startswith("sb_"):   # a legacy JWT also goes in Authorization (lib/supabaseHeaders.js)
        h["Authorization"] = f"Bearer {key}"
    req = urllib.request.Request(f"{url}/storage/v1/{path}", data=data, headers=h, method="POST" if data is not None else "GET")
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()


def remote_sizes():
    st, body = _sb(f"object/list/{BUCKET}", json.dumps({"prefix": PREFIX, "limit": 100}).encode(),
                   {"Content-Type": "application/json"})
    if st != 200:
        sys.exit(f"list {PREFIX}: {st} {body[:200]!r}")
    return {e["name"]: (e.get("metadata") or {}).get("size") for e in json.loads(body) if e.get("id")}


def sync(mode, state):
    os.makedirs(state, exist_ok=True)
    remote = remote_sizes()
    if mode == "pull":
        for name in remote:
            st, body = _sb(f"object/authenticated/{BUCKET}/{PREFIX}{name}")
            if st != 200:
                sys.exit(f"download {name}: {st}")
            open(os.path.join(state, name), "wb").write(body)
        print(f"pulled {len(remote)} files")
        return
    for name in STATE_FILES:
        path = os.path.join(state, name)
        if not os.path.exists(path):
            continue
        st, body = _sb(f"object/{BUCKET}/{PREFIX}{name}", open(path, "rb").read(),
                       {"Content-Type": "text/plain", "x-upsert": "true"})
        if st not in (200, 201):
            sys.exit(f"upload {name}: {st} {body[:200]!r}")
    after = remote_sizes()
    bad = [n for n in STATE_FILES if os.path.exists(os.path.join(state, n))
           and after.get(n) != os.path.getsize(os.path.join(state, n))]
    if bad:
        sys.exit(f"not in Storage at full size after upload: {bad}")
    print(f"pushed; Storage holds {sorted(after)}")


def score(state):
    res = {r["ticker"]: r["result"] for r in load_jsonl(os.path.join(state, "settled.jsonl"))}
    by_ev = {}
    for scored in (True, False):
        pnl = {}
        for r in load_jsonl(os.path.join(state, "entries.jsonl")):
            if not r["side"] or r["scored"] != scored or r["ticker"] not in res:
                continue
            won = res[r["ticker"]] == r["side"]
            pnl.setdefault(r["event"], []).append((1.0 if won else 0.0) - r["price"] - r["fee"])
        trades = [x for v in pnl.values() for x in v]
        ev_means = [mean(v) for v in pnl.values()]
        t = (mean(ev_means) / (math.sqrt(sum((x - mean(ev_means)) ** 2 for x in ev_means) / (len(ev_means) - 1)) / math.sqrt(len(ev_means)))
             if len(ev_means) > 2 and len(set(ev_means)) > 1 else float("nan"))
        label = "scored" if scored else "seen before the plan (not scored)"
        print(f"{label}: {len(pnl)} events, {len(trades)} trades, "
              f"{(100 * mean(trades)) if trades else float('nan'):+.2f}c a contract, event-clustered t {t:.2f}")


if __name__ == "__main__":
    mode = sys.argv[1] if len(sys.argv) > 1 else ""
    opt = {a.split("=")[0][2:]: a.split("=", 1)[1] for a in sys.argv[2:] if a.startswith("--") and "=" in a}
    cache = opt.get("cache", ".pdl-cache")
    if mode == "calibrate":
        calibrate(cache)
    elif mode == "paper":
        paper(opt.get("state", "pdl-state"), cache)
    elif mode in ("pull", "push"):
        sync(mode, opt.get("state", "pdl-state"))
    elif mode == "score":
        score(opt.get("state", "pdl-state"))
    else:
        print(__doc__); sys.exit(2)
