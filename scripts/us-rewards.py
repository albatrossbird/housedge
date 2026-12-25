#!/usr/bin/env python3
"""Resting quotes for Polymarket US's liquidity rewards: what would the fills have cost?

Plan, bar and stop rule: docs/research/us-rewards-plan.md, committed before any
price was read. Public files only: no key, no orders. Downloads stay in
.us-rewards-cache/ (gitignored), never committed.

  --fetch      market reports and trades for the window, paid families only
  --history    one coarse quote history per candidate market (16 requests a second)
  --universe   which markets on which days, and how many days need minute quotes
  --quotes     minute quotes for those market-days (16 requests a second)
  --plumbing   checks on the data; prints no profit or loss
  --score      Part A against the bar
"""
import bisect, collections, csv, datetime as dt, gzip, io, json, math, os, pickle, random, re, subprocess, sys
import threading, time, urllib.error, urllib.parse, urllib.request, zlib
import concurrent.futures as cf
from zoneinfo import ZoneInfo

ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".us-rewards-cache")
FILES = "https://www.polymarketexchange.com/files"
GATE = "https://gateway.polymarket.us/v1"
UA = "research-script/1.0"

# Frozen 2026-12-25, before any price path was read (the plan's "The rule" and "Which markets count").
FAMILIES = ("aaagaspc aachc agpcmlb aidcus aimc aimrc aimsclmad alrdc apdc aqc arankc arcf asscmlb astatc atc bpchc cbpac "
            "ccdoc ccpc ccrc cpic cranc cusdc dccc dipcc eggpc enwc ewc fausd fcrcadd fcrcjb fivyc fptc ftsc gbapc gdpc gfrc "
            "gsc hpizlw hucmc iarc ipcc kpic lawec mlaec mowc nclphc nfpc nocc nocufc nphc opdc paccc pandc patc phc pic pintc "
            "pmmsc pntcbk pntcf pnwpc prdc pvwc rahec raincli rdc rncpc rotc rvcus rvcusd rxcpc sbacd sbhacd sbhscd snapc "
            "snowcli spotrc stsc tac tec tempcli tenyc thryc tpdoc tpoyc trc twoyc unmbc unrtc urc usgcc usgubewc usmayewc "
            "ussewc").split()
WEIGHTS = dict(nocufc=33, kpic=7, arankc=2, gfrc=2, asscmlb=2, lawec=1, agpcmlb=1, aachc=1, apdc=1)  # the 04:52 pick
FULL = set(WEIGHTS) - {"aachc"}  # read in full; every other family by a random fifth of its events (amendment 2)
PAY = 0.5 * 255 / 50          # dollars a market-day: half of what the books read
S = 200                       # contracts a side
MAX_SPREAD, LO, HI = 0.05, 0.10, 0.90
AWAY = 14                     # days
TAKER = 0.0695                # x p x (1 - p) a contract, the API rate
START, SPLIT, END = dt.date(2026, 10, 1), dt.date(2026, 11, 13), dt.date(2026, 12, 24)
EARLY = dt.date(2026, 7, 1)   # scored beside, does not count
EPS = 1e-9

NY = ZoneInfo("America/New_York")

ANY_DAY = set("nocufc pntcbk pntcf apdc opdc iarc pintc lawec usgcc ipcc aimc prdc alrdc gsc mowc pandc cranc nphc fcrcjb fcrcadd "
              "dipcc pic bpchc nocc asscmlb agpcmlb sbacd sbhacd phc arcf aidcus ccdoc nclphc".split())
SEASON = set("aachc tec astatc ftsc arankc aqc fptc atc".split())
DAILY = set("aaagaspc stsc aimrc aimsclmad rotc pnwpc twoyc tenyc fivyc thryc pmmsc gbapc spotrc dccc raincli snowcli tempcli "
            "cusdc fausd".split())


def kind(f):
    return "any day" if f in ANY_DAY else "season" if f in SEASON else "moves daily" if f in DAILY else "set date"


def fam(s):
    return s.split("-", 1)[0]


def pdate(x):
    try:
        return dt.date.fromisoformat(x)
    except ValueError:
        return None


def event_date(sym, maturity):
    """The date in the market's own name; without one, the report's maturity less 14 days."""
    ds = [d for d in map(pdate, re.findall(r"20\d\d-\d\d-\d\d", sym)) if d]
    if ds:
        return ds[-1]
    m = re.search(r"(?<!\d)(\d\d)-(\d\d)-(20\d\d)", sym)
    d = pdate(f"{m[3]}-{m[1]}-{m[2]}") if m else None
    return d or (maturity - dt.timedelta(14) if maturity else None)


def event_key(sym):
    """Markets that answer one question move together. Several dates of one question are one event."""
    m = re.match(r"^(.*?)-(20\d\d-\d\d-\d\d|\d\d-\d\d-20\d\d)(?:-(.*))?$", sym)
    if m:
        return f"{m[1]}-{m[2]}" if m[3] else m[1]
    return sym.rsplit("-", 1)[0]


DRAWN = {}


def drawn(event):
    """A fifth of the events, by a hash of the event's name: nothing about prices or results can decide it."""
    if event not in DRAWN:
        DRAWN[event] = zlib.crc32(("draw-1225:" + event).encode()) % 5 == 0
    return DRAWN[event]


# ---------------------------------------------------------------- the replay of one market-day

def replay_day(pos, trades, quotes, opening, back, size=S, minutes=1440):
    """One market, one day. trades: [(second, price, qty)] by time. quotes: {minute: (bid, ask)} at each minute's END, or a list.
    Returns (position, cash, reward share, contracts filled, fills). Buying costs cash, selling brings it."""
    cash = share = filled = 0.0
    fills = []
    bym = collections.defaultdict(list)
    for sec, p, q in trades:
        bym[int(sec // 60)].append((p, q))
    prev = None
    for m in range(minutes):
        now = quotes[m]
        if prev is not None:
            b, a = prev
            two = b is not None and a is not None and a > b + EPS
            ok = opening and two and a - b <= MAX_SPREAD + EPS and LO - EPS <= (a + b) / 2 <= HI + EPS
            buy = min(size, size - pos) if ok else max(0, -pos)
            sell = min(size, size + pos) if ok else max(0, pos)
            if b is None or b <= 0:
                buy = 0
            if a is None or a >= 1:
                sell = 0
            if ok:
                share += (buy + sell) / (2 * size)
            if m in bym or (now is not None and now != prev):
                for p, q in bym.get(m, ()):
                    if buy > EPS and (p < b - EPS if back else p <= b + EPS):
                        k = min(buy, q); buy -= k; pos += k; cash -= k * b; filled += k; fills.append((m, "buy", b, k, "trade"))
                    elif sell > EPS and (p > a + EPS if back else p >= a - EPS):
                        k = min(sell, q); sell -= k; pos -= k; cash += k * a; filled += k; fills.append((m, "sell", a, k, "trade"))
                if now is not None:
                    nb, na = now
                    if buy > EPS and na is not None and na <= b + EPS:
                        pos += buy; cash -= buy * b; filled += buy; fills.append((m, "buy", b, buy, "crossed")); buy = 0
                    if sell > EPS and nb is not None and nb >= a - EPS:
                        pos -= sell; cash += sell * a; filled += sell; fills.append((m, "sell", a, sell, "crossed")); sell = 0
        if now is not None:
            prev = now
    return pos, cash, share / minutes, filled, fills


def close_out(pos, quotes):
    """Cross the spread at the first minute that has the side we need, with the taker fee. None if there is no such minute."""
    for q in quotes:
        if q is None:
            continue
        b, a = q
        p = b if pos > 0 else a
        if p is not None and 0 < p < 1:
            return pos * p - abs(pos) * TAKER * p * (1 - p)
    return None


# ---------------------------------------------------------------- files

def days_between(a, b):
    return [a + dt.timedelta(i) for i in range((b - a).days + 1)]


def day_start(day):
    """17:00 New York the evening before, in Unix seconds."""
    return int(dt.datetime.combine(day - dt.timedelta(1), dt.time(17), tzinfo=NY).timestamp())


def path(kind_, day):
    os.makedirs(os.path.join(ROOT, kind_), exist_ok=True)
    return os.path.join(ROOT, kind_, day.strftime("%Y%m%d") + ".pkl.gz")


def save(p, x):
    with gzip.open(p + ".tmp", "wb", 3) as f:
        pickle.dump(x, f, 5)
    os.replace(p + ".tmp", p)


def load(p):
    with gzip.open(p, "rb") as f:
        return pickle.load(f)


def num(x):
    try:
        return float(x)
    except ValueError:
        return None


def stream(url, pattern):
    """The file, filtered by grep before Python sees it. Raises if the download broke, so a cut file cannot look complete."""
    c = subprocess.Popen(["curl", "-sS", "-f", "--retry", "4", "--retry-delay", "3", "-A", UA, url], stdout=subprocess.PIPE)
    g = subprocess.Popen(["grep", "-E", pattern], stdin=c.stdout, stdout=subprocess.PIPE, env={**os.environ, "LC_ALL": "C"})
    c.stdout.close()
    for line in io.TextIOWrapper(g.stdout, encoding="utf-8", errors="replace"):
        yield line
    g.wait()
    if c.wait() != 0:
        raise RuntimeError(f"download failed ({c.returncode}): {url}")


ALT = "|".join(FAMILIES)


def fetch_report(day):
    p = path("report", day)
    if os.path.exists(p):
        return 0
    rows = {}
    for a in csv.reader(stream(f"{FILES}/daily-market-report/{day:%Y%m%d}-daily-market-report.csv", f"^[^,]*,[^,]*,({ALT})-")):
        if len(a) != 21:
            raise RuntimeError(f"{day}: a row with {len(a)} columns: {a[:4]}")
        # maturity, open interest, volume; then the price columns, which are NOT used: offers are all zero, settlements stale
        rows[a[2]] = (pdate(a[3][:10]), num(a[7]), num(a[8]), *[num(x) for x in a[14:21]])
    save(p, rows)
    return len(rows)


def fetch_trades(day):
    p = path("trades", day)
    if os.path.exists(p):
        return 0
    out, n = collections.defaultdict(list), 0
    base, memo = day_start(day), {}
    for line in stream(f"{FILES}/time-and-sales/{day:%Y%m%d}-time-and-sales.csv", f"^[^,]*,({ALT})-"):
        t, s, px, q = line.rstrip("\n").split(",")
        k = t[:10], t[-6:]                                   # the date and its own offset: right on the day the clocks change
        if k not in memo:
            memo[k] = dt.datetime.fromisoformat(k[0] + "T00:00:00" + k[1]).timestamp() - base
        frac = re.match(r"\.\d+", t[19:])
        sec = memo[k] + int(t[11:13]) * 3600 + int(t[14:16]) * 60 + int(t[17:19]) + (float(frac[0]) if frac else 0)
        out[s].append((sec, float(px), float(q))); n += 1
    for l in out.values():
        l.sort()
    save(p, dict(out))
    return n


def run_fetch():
    ds = days_between(EARLY - dt.timedelta(1), END)
    with cf.ThreadPoolExecutor(3) as ex:
        for d, n in zip(ds, ex.map(fetch_report, ds)):
            if n and d.day in (1, 15):
                print("report", d, n, "rows", flush=True)
    with cf.ThreadPoolExecutor(3) as ex:
        for d, n in zip(ds[1:], ex.map(fetch_trades, ds[1:])):
            if n and d.day in (1, 15):
                print("trades", d, n, "rows", flush=True)
    print("done", len(ds), "days", flush=True)


# ---------------------------------------------------------------- which markets, which days

REP, TRD, KEEP = {}, {}, set()                               # KEEP: once the universes are known, only their trades stay in memory


def report(day):
    if day not in REP:
        REP[day] = load(path("report", day))
    return REP[day]


def trades(day):
    if day not in TRD:
        t = load(path("trades", day))
        TRD[day] = {s: l for s, l in t.items() if s in KEEP} if KEEP else t
    return TRD[day]


def dates_ok(sym, row, day):
    ev = event_date(sym, row[0])
    return ev is not None and row[0] is not None and (ev - day).days >= AWAY and (row[0] - day).days >= AWAY


def last_listed():
    """{market: the last day it was in a report}. A gap before that day is a hole in the reports, not an ending."""
    if not LAST:
        for d in days_between(EARLY - dt.timedelta(1), END):
            for s in report(d):
                LAST[s] = d
    return LAST


LAST, HIST = {}, {}


def candidates():
    """Every market that passes the family and date rules on some day. No price in it."""
    return sorted({s for d in days_between(EARLY, END) for s, r in report(d - dt.timedelta(1)).items() if dates_ok(s, r, d)})


def histories():
    if not HIST and os.path.exists(os.path.join(ROOT, "history.pkl.gz")):
        HIST.update(load(os.path.join(ROOT, "history.pkl.gz")))
    return HIST


def standing(sym, t, oldest=30 * 3600):
    """(bid, ask) at the last point of the market's history at or before t, or None if there is none that fresh."""
    h = histories().get(sym) or []
    i = bisect.bisect_right(h, t, key=lambda x: x[0]) - 1
    return h[i][1:] if i >= 0 and t - h[i][0] <= oldest else None


def in_universe(sym, row, day, quote):
    """row: the report of the day before. quote: what stood when the day began."""
    return (quote is not None and None not in quote and LO - EPS <= (quote[0] + quote[1]) / 2 <= HI + EPS and dates_ok(sym, row, day))


def universe(day):
    t = day_start(day)
    return {s for s, r in report(day - dt.timedelta(1)).items()
            if (fam(s) in FULL or drawn(event_key(s))) and dates_ok(s, r, day) and in_universe(s, r, day, standing(s, t))}


ALL = {}


def universes(a, b=END):
    """{day: its markets}. The whole window is worked out once, prices only as they stood when each day began."""
    if not ALL:
        for d in days_between(EARLY, END):
            ALL[d] = universe(d)
        KEEP.update(*ALL.values())
    return {d: ALL[d] for d in days_between(a, b)}


def quotable(q):
    return (q is not None and None not in q and EPS < q[1] - q[0] <= MAX_SPREAD + EPS and LO - EPS <= (q[0] + q[1]) / 2 <= HI + EPS)


def quiet_share(sym, day):
    """On a day nothing could fill us: the part of it in which the rule would have had quotes up, from the coarse history."""
    a, b, h = day_start(day), day_start(day + dt.timedelta(1)), histories().get(sym) or []
    i, up = max(0, bisect.bisect_right(h, a, key=lambda x: x[0]) - 1), 0.0
    for k in range(i, len(h)):
        lo, hi = max(a, h[k][0]), min(b, h[k + 1][0] if k + 1 < len(h) else h[k][0] + 86400)
        if lo >= b:
            break
        if hi > lo and quotable(h[k][1:]):
            up += hi - lo
    return up / (b - a)


def needs_quotes(sym, day):
    """A fill needs a trade, or best prices that crossed an earlier quote. Without either the day cannot fill us. The families the bar
    rests on are read by the minute every day: a price that jumped and came back between two coarse points would not show."""
    if fam(sym) in FULL or trades(day).get(sym):
        return True
    a, b, h = day_start(day), day_start(day + dt.timedelta(1)), histories().get(sym) or []
    i = max(0, bisect.bisect_right(h, a, key=lambda x: x[0]) - 1)
    hi_bid = lo_ask = None
    for t, bid, ask in h[i:]:
        if hi_bid is not None and ask is not None and ask <= hi_bid + EPS or lo_ask is not None and bid is not None and bid >= lo_ask - EPS:
            return True
        if t > b:                                            # the first point after the day is compared, then we stop
            break
        hi_bid = max(x for x in (hi_bid, bid) if x is not None) if (hi_bid, bid) != (None, None) else None
        lo_ask = min(x for x in (lo_ask, ask) if x is not None) if (lo_ask, ask) != (None, None) else None
    return False


# ---------------------------------------------------------------- minute quotes

LOCK, NEXT = threading.Lock(), [0.0]


def pace(rate=16):                                           # the public limit is 20 a second
    with LOCK:
        t = max(time.time(), NEXT[0]); NEXT[0] = t + 1 / rate
    time.sleep(max(0, t - time.time()))


def ask_gateway(route, **q):
    for i in range(6):
        pace()
        try:
            u = f"{GATE}/{route}?{urllib.parse.urlencode(q)}"
            return json.load(urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": UA}), timeout=30))
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503, 504):
                raise
            time.sleep(2 + 3 * i)
        except (urllib.error.URLError, TimeoutError, ConnectionError, json.JSONDecodeError):
            time.sleep(1 + i)
    raise RuntimeError(f"no answer: {route} {q}")


def points(h):
    """[(Unix second, bid, ask)]. The site gives Yes = best ask and No = 1 - best bid; 0 and 1 mean nobody is there."""
    out = []
    for x in sorted(h, key=lambda x: int(x["timestamp"])):
        a, nb = x.get("longPrice"), x.get("shortPrice")
        out.append((int(x["timestamp"]), round(1 - nb, 4) if nb is not None and 0 < nb < 1 else None, round(a, 4) if a is not None and 0 < a < 1 else None))
    return out


def known_at(h):
    """A coarse point carries the START of its 3 hours (or its day) and the price at the END (70 of 70 checked). Move each to when
    it could be known."""
    step = lambda i: min(86400, h[i + 1][0] - h[i][0] if i + 1 < len(h) else h[i][0] - h[i - 1][0] if i else 10800)
    return [(h[i][0] + step(i), *h[i][1:]) for i in range(len(h))]


def changes(h, lo):
    """Only the points where something changed, and the last one: it says when the market stopped quoting."""
    return [(t - lo, b, a) for i, (t, b, a) in enumerate(h) if i in (0, len(h) - 1) or h[i - 1][1:] != (b, a)]


def get_history(sym, day):
    """[(second of the day, bid, ask)], changes and the last point. 24 hours is the longest window it serves. A minute's point also
    shows its end, which is what by_minute() wants: the point of minute m is what stands when minute m+1 begins."""
    lo = day_start(day)
    h = points(ask_gateway("price-history", **{"symbol": sym, "timestamp.startTimestamp": lo,
                                              "timestamp.endTimestamp": min(day_start(day + dt.timedelta(1)), lo + 86400), "fidelity": 1})["history"])
    return changes(h, lo)


def run_history():
    st = histories(); want = [s for s in candidates() if s not in st]; t0 = time.time()
    print("candidates", len(want) + len(st), "to ask", len(want), flush=True)
    with cf.ThreadPoolExecutor(12) as ex:
        for i, (s, h) in enumerate(zip(want, ex.map(lambda s: known_at(points(ask_gateway("price-history", symbol=s, fixedInterval="INTERVAL_ALL", fidelity=180)["history"])), want)), 1):
            st[s] = h
            if i % 2000 == 0 or i == len(want):
                save(os.path.join(ROOT, "history.pkl.gz"), st); print(i, round(time.time() - t0), "s", flush=True)


def outcome(sym):
    """What a finished market paid on Yes, from the exchange's own record. None if it has not settled."""
    if sym not in OUT:
        ms = ask_gateway("markets", slug=sym, closed="true").get("markets") or []
        side = [x for m in ms if m.get("status") == "MARKET_STATUS_RESOLVED" for x in m.get("marketSides", []) if x.get("long")]
        OUT[sym] = float(side[0]["price"]) if side else None
        save(os.path.join(ROOT, "outcomes.pkl.gz"), OUT)
    return OUT[sym]


OUT = load(os.path.join(ROOT, "outcomes.pkl.gz")) if os.path.exists(os.path.join(ROOT, "outcomes.pkl.gz")) else {}


def by_minute(hist, minutes=1440):
    """The quote standing at the end of each minute, carried forward. None before the first one of the day, and nobody on either side
    once the points stop: they come every minute while a market is open, so five without one means it closed."""
    out, i, cur = [None] * minutes, 0, None
    for m in range(minutes):
        while i < len(hist) and hist[i][0] < (m + 1) * 60:
            cur = (hist[i][1], hist[i][2]); i += 1
        out[m] = (None, None) if hist and m * 60 > hist[-1][0] + 300 else cur
    return out


QUO = {}


def quotes_store(day):
    if day not in QUO:
        p = path("quotes", day)
        QUO[day] = load(p) if os.path.exists(p) else {}
    return QUO[day]


def fill_quotes(day, syms):
    st = quotes_store(day)
    want = [s for s in syms if s not in st]
    if want:
        with cf.ThreadPoolExecutor(12) as ex:
            for s, h in zip(want, ex.map(lambda s: get_history(s, day), want)):
                st[s] = h
        save(path("quotes", day), st)
    return len(want)


DIRTY = set()


def quotes_of(day, sym):
    """One market-day, asked for only if it is not on disk. flush() writes what was added."""
    st = quotes_store(day)
    if sym not in st:
        st[sym] = get_history(sym, day); DIRTY.add(day)
    return st[sym]


def flush():
    for d in sorted(DIRTY):
        save(path("quotes", d), quotes_store(d))
    DIRTY.clear()


def run_universe():
    tot = collections.Counter()
    uni = universes(EARLY)
    print("markets ever in the universe", len(KEEP), flush=True)
    for d, u in uni.items():
        need = sum(needs_quotes(s, d) for s in u)
        k = "early" if d < START else "first half" if d < SPLIT else "second half"
        tot[k, "market-days"] += len(u); tot[k, "need quotes"] += need
        for s in u:
            tot[k, "in the pick's families"] += fam(s) in WEIGHTS
            if fam(s) == "nocufc": tot[k, "next-opponent"] += 1
        if d.day in (1, 11, 21):
            print(d, "markets", len(u), "need quotes", need, "events", len({event_key(s) for s in u}), "next-opponent", sum(fam(s) == "nocufc" for s in u))
    for k in sorted(tot):
        print(*k, tot[k])
    seen, late = set(), 0
    for d, u in universes(START).items():
        seen |= u
        late += sum(d <= last_listed()[s] and s not in u and needs_quotes(s, d) for s in seen)
    print("at most", late, "more days on which only a held position is worked (from 10-01)")


def run_quotes(first=EARLY):
    """The days in the universe that can fill a quote. Days on which only a held position is worked are asked for by the replay."""
    n, t0 = 0, time.time()
    for d, u in universes(first).items():
        n += fill_quotes(d, sorted(s for s in u if needs_quotes(s, d) or d > last_listed()[s]))
        if d.day in (1, 8, 15, 22):
            print(d, "asked so far", n, round(time.time() - t0), "s", flush=True)
    print("done", n, flush=True)


def run_plumbing():
    """Does the data hang together? Counts only: no fill, no profit."""
    c, where, lastq, uni = collections.Counter(), collections.Counter(), {}, universes(START)
    for d, u in uni.items():
        st = quotes_store(d)
        for s in u:
            c["market-days"] += 1
            tr = trades(d).get(s, [])
            c["traded"] += bool(tr)
            if not needs_quotes(s, d):
                continue
            c["need quotes"] += 1
            if s not in st:
                c["not asked yet"] += 1; continue
            if not st[s]:
                c["asked, none on file"] += 1; c["asked, none on file, traded"] += bool(tr); continue
            c["one side empty at the day's end"] += None in st[s][-1][1:]
            q = by_minute(st[s])
            c["minutes"] += 1440; c["minutes quotable"] += sum(quotable(x) for x in q); c["minutes before the first quote"] += sum(x is None for x in q)
            for sec, p, k in tr:
                x = q[int(sec // 60) - 1] if 60 <= sec < 86400 else None
                if x is None or None in x: where["no two-sided quote"] += 1; continue
                b, a = x
                where["at the bid" if abs(p - b) < EPS else "at the ask" if abs(p - a) < EPS else "between" if b < p < a else "outside"] += 1
    n = sum(where.values())
    print({k: c[k] for k in sorted(c)}); print("trades against the quote of the minute before:", {k: f"{v / max(1, n):.1%}" for k, v in where.items()}, n)
    ended = [s for s in {s for u in uni.values() for s in u} if last_listed()[s] < END]
    got = {s: outcome(s) for s in ended}
    print("left the report before 12-24:", len(ended), "| outcome on file:", sum(v is not None for v in got.values()),
          "| paid neither 0 nor 1:", sum(v not in (0, 1, None) for v in got.values()), "| none:", [s for s, v in got.items() if v is None][:12])


# ---------------------------------------------------------------- the whole window for one market

def value(pos, quote, before):
    """A price for what we hold: the middle, or what is left of the book against us when one side is empty."""
    if quote is None:
        return before
    b, a = quote
    if b is not None and a is not None:
        return (a + b) / 2
    return (b if b is not None else 0.0) if pos > 0 else (a if a is not None else 1.0)


def run_market(sym, first, back, uni, out, notes):
    """Every day from its first in the window. Appends (market, day, profit, reward share, contracts filled, quoted that day)."""
    pos, mark, row, gone = 0.0, None, None, last_listed()[sym]
    for d in days_between(first, END):
        inu, r = sym in uni[d], report(d).get(sym)
        row = r or row or report(d - dt.timedelta(1)).get(sym)
        if pos == 0 and not inu:
            continue
        ending = d > gone                                    # it ended on this day or the evening before: no report lists it again
        cash = share = filled = 0.0
        start_value, end_quote = pos * mark if pos else 0.0, None
        if pos != 0 and not ending and not dates_ok(sym, row, d):
            got = close_out(pos, by_minute(quotes_of(d, sym)))
            if got is not None:
                cash, pos = got, 0.0
                notes["closed by the date rule"] += 1
        elif ending or needs_quotes(sym, d):
            h = quotes_of(d, sym)
            if h:
                pos, cash, share, filled, _ = replay_day(pos, trades(d).get(sym, []), by_minute(h), inu, back)
                end_quote = h[-1][1:]
                notes["days a market ended with quotes up"] += ending and inu
            elif inu and trades(d).get(sym):                 # traded, but no quotes on file: the worse side, in full
                notes["no quotes on file"] += 1
                px = [p for _, p, _ in trades(d)[sym]]
                cash, share = -S * max(max(px) - px[-1], px[-1] - min(px)), (2 * S - abs(pos)) / (2 * S)
            elif ending:
                inu = False                                  # over before the day began: nothing was quoted
        elif inu:
            share = quiet_share(sym, d) * (2 * S - abs(pos)) / (2 * S)
        if ending:                                           # what we hold is paid at the exchange's own outcome
            if pos:
                mark = outcome(sym)
                notes["ended holding"] += 1
                if mark is None:
                    notes["ended with no outcome on file"] += 1; notes.setdefault("unclear", []).append((sym, str(d), pos)); mark = 0.0 if pos > 0 else 1.0
            if pos or start_value or inu:
                out.append((sym, d, cash + pos * (mark or 0) - start_value, share, filled, inu))
            return
        mark = value(pos, end_quote or standing(sym, day_start(d + dt.timedelta(1)), 86400 * 9), mark)
        if d == END and pos:                                 # what is left is marked where we could get out
            h = quotes_of(d, sym)
            out_at = h[-1][1 if pos > 0 else 2] if h else None
            if out_at is None:                               # nobody there: settled and still listed, or worth the worst
                out_at = outcome(sym)
                notes["held at the end with no way out"] += out_at is None
            mark = out_at if out_at is not None else 0.0 if pos > 0 else 1.0
        out.append((sym, d, cash + pos * (mark or 0) - start_value, share, filled, inu))


def poisson_upper(k, conf=0.95):
    lo, hi = 0.0, 10.0 + 4 * k
    for _ in range(80):
        m = (lo + hi) / 2
        c = sum(math.exp(-m + i * math.log(m) - math.lgamma(i + 1)) for i in range(k + 1)) if m > 0 else 1
        lo, hi = (m, hi) if c > 1 - conf else (lo, m)
    return hi


def family_sums(rows, cluster):
    """{family: {cluster: [profit, market-days]}}"""
    f = collections.defaultdict(lambda: collections.defaultdict(lambda: [0.0, 0]))
    for sym, d, pnl, share, _, inu in rows:
        c = f[fam(sym)][cluster(sym, d)]
        c[0] += pnl + PAY * share; c[1] += inu
    return f


def weighted(fs, everything, usable, draw=None):
    """The mix the rule would hold today: each family's own average, or everyone's for a thin family."""
    tot = 0.0
    for f, w in WEIGHTS.items():
        src = fs[f] if f in usable and f in fs and sum(c[1] for c in fs[f].values()) else everything
        keys = list(src)
        if draw:
            keys = draw.choices(keys, k=len(keys))
        p = sum(src[k][0] for k in keys); n = sum(src[k][1] for k in keys)
        tot += w * (p / n if n else 0.0)
    return tot / sum(WEIGHTS.values())


def score_rows(rows, label, boots=2000, usable=None):
    ev = family_sums(rows, lambda s, d: event_key(s)); dy = family_sums(rows, lambda s, d: d)
    if usable is None:
        usable = {f for f in WEIGHTS if f in ev and sum(c[1] for c in ev[f].values()) >= 100 and len(ev[f]) >= 3}
    fair = [r for r in rows if drawn(event_key(r[0]))]      # everyone's average: every family by the same draw
    alle = {(f, k): c for f, l in family_sums(fair, lambda s, d: event_key(s)).items() for k, c in l.items()}
    alld = {}
    for l in family_sums(fair, lambda s, d: d).values():
        for k, c in l.items():
            x = alld.setdefault(k, [0.0, 0]); x[0] += c[0]; x[1] += c[1]
    m = weighted(ev, alle, usable); rng = random.Random(20261225)
    def se(fs, everything):
        b = [weighted(fs, everything, usable, rng) for _ in range(boots)]
        mu = sum(b) / len(b)
        return math.sqrt(sum((x - mu) ** 2 for x in b) / (len(b) - 1))
    s1, s2 = se(ev, alle), se(dy, alld)
    print(f"  {label:34} net ${m:+.2f} a market-day | t {m / s1:+.2f} by event, {m / s2:+.2f} by day | 50 markets ${50 * m:+.0f} a day")
    return m, min(m / s1, m / s2), usable


# ---------------------------------------------------------------- commands

def simulate(a, b, back, uni=None):
    ds = days_between(a, b)
    uni = uni or universes(a)
    first = {}
    for d in ds:
        for s in uni[d]:
            first.setdefault(s, d)
    out, notes = [], collections.defaultdict(int)
    for s, d in sorted(first.items()):
        run_market(s, d, back, uni, out, notes)
    flush()
    return [r for r in out if r[1] <= b], notes


def ended_while_quoted(rows):
    """{family: {event: profit over the last three days}} for markets that ended within 14 days of being quoted."""
    last, pl = {}, collections.defaultdict(dict)
    for sym, d, pnl, share, _, inu in rows:
        if inu: last[sym] = max(d, last.get(sym, d))
        pl[sym][d] = pl[sym].get(d, 0) + pnl
    out = collections.defaultdict(lambda: collections.defaultdict(float))
    for sym, d in last.items():
        gone = last_listed()[sym]
        if gone < END and (gone - d).days < AWAY and outcome(sym) is not None:
            out[fam(sym)][event_key(sym)] += sum(p for x, p in pl[sym].items() if (d - x).days < 3 or x > d)
    return out


def run_score():
    uni = universes(START)
    verdicts = []
    for back in (False, True):
        name = "BACK of the queue" if back else "FRONT of the queue"
        rows, notes = simulate(START, END, back, uni)
        md = sum(r[5] for r in rows)
        print(f"\n== {name}: {len({r[0] for r in rows}):,} markets, {md:,} market-days, "
              f"{sum(r[4] for r in rows):,.0f} contracts filled, notes {dict((k, v) for k, v in notes.items() if k != 'unclear')}")
        for u in notes.get("unclear", [])[:10]: print("   unclear end:", u)
        m, t, usable = score_rows(rows, "the mix held today")
        h1 = score_rows([r for r in rows if r[1] < SPLIT], "first half (to 11-12)", usable=usable)[0]
        h2 = score_rows([r for r in rows if r[1] >= SPLIT], "second half (from 11-13)", usable=usable)[0]
        print("  families standing on their own history:", ", ".join(sorted(usable)), "| on everyone's:", ", ".join(sorted(set(WEIGHTS) - usable)) or "none")
        ended = ended_while_quoted(rows); W = sum(WEIGHTS.values()); stress = 0.0
        fmd = collections.Counter()
        for r in rows: fmd[fam(r[0])] += r[5]
        everyone = [x for f in ended for e, x in ended[f].items() if drawn(e)]
        per_event = -sum(everyone) / len(everyone) if everyone else 0.0
        for grp in (["nocufc"], [f for f in WEIGHTS if f != "nocufc"]):
            k = sum(len(ended.get(f, {})) for f in grp); up = poisson_upper(k)
            loss = sum(WEIGHTS[f] / W * -sum(ended.get(f, {}).values()) / fmd[f] for f in grp if fmd[f])
            if k == 0:
                loss_ = sum(WEIGHTS[f] / W * per_event / fmd[f] for f in grp if fmd[f]) * up / max(1, len(grp))
                extra = loss_
            else:
                extra = max(0.0, loss) * (up / k - 1)
            stress += extra
            print(f"  endings while quoted, {'next opponent' if grp == ['nocufc'] else 'the other families'}: {k} events, upper 95% {up:.1f}, "
                  f"loss ${loss:.2f} a market-day, extra under stress ${extra:.2f}")
        print(f"  under stress: net ${m - stress:+.2f} a market-day")
        checks = {"t >= 2": m > 0 and t >= 2, "both halves": h1 > 0 and h2 > 0, "stress": m - stress > 0, "$50 a day": 50 * m >= 50}
        verdicts.append(checks)
        print("  bar:", {k: "PASS" if v else "FAIL" for k, v in checks.items()})
        for label, key in (("kind", lambda s: kind(fam(s))), ("family", fam)):
            g = collections.defaultdict(lambda: [0.0, 0, 0.0, 0.0, set()])
            for s, d, pnl, sh, fl, inu in rows:
                if label == "kind" and not drawn(event_key(s)): continue
                x = g[key(s)]; x[0] += pnl; x[1] += inu; x[2] += sh; x[3] += fl; x[4].add(event_key(s))
            print(f"  fills alone by {label}, dollars a market-day:")
            for k, x in sorted(g.items(), key=lambda kv: -kv[1][1])[:30]:
                if x[1]: print(f"     {k:12} {x[0] / x[1]:+7.2f} on {x[1]:6,} days, {len(x[4]):4} events, posted {x[2] / x[1]:.0%}, {x[3] / x[1]:.0f} contracts a day")
        bye, byd = collections.Counter(), collections.Counter()
        for s, d, pnl, *_ in rows: bye[event_key(s)] += pnl; byd[d] += pnl
        print("  worst events:", [(e, round(v)) for e, v in bye.most_common()[:-7:-1]]); print("  best events:", [(e, round(v)) for e, v in bye.most_common(4)])
        print("  worst days:", [(str(e), round(v)) for e, v in byd.most_common()[:-5:-1]])
    print("\nPART A:", "PASS" if all(all(v.values()) for v in verdicts) else "FAIL")
    print("\nBeside it, not counted: 2026-07-01 to 09-30")
    for back in (False, True):
        rows, _ = simulate(EARLY, START - dt.timedelta(1), back)
        if sum(r[5] for r in rows) >= 500: score_rows(rows, "back" if back else "front")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "--help"
    {"--fetch": run_fetch, "--history": run_history, "--universe": run_universe, "--quotes": run_quotes, "--plumbing": run_plumbing, "--score": run_score}.get(cmd, lambda: print(__doc__))()
