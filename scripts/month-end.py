"""docs/research/month-end-plan.md: long 10-year Treasuries over the last three
trading days of the month, on the 7-10 year Treasury fund's closes.
  python3 scripts/month-end.py --test       # the arithmetic, on made-up prices
  python3 scripts/month-end.py --fetch      # public files into .me-cache (never committed)
  python3 scripts/month-end.py --plumbing   # prints no result from 2019-11 on
  python3 scripts/month-end.py --score      # one look, refused unless the plumbing holds"""
import bisect, csv, datetime as D, json, math, os, sys, time, urllib.request
from zoneinfo import ZoneInfo

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, '.me-cache')
NY = ZoneInfo('America/New_York')
FUNDS, YIELDS = ('IEF', 'IEI', 'TLT'), ('DTB3', 'DGS7', 'DGS10')
HOLD, COST = 3, .00025                              # trading days held; a round trip
FIRST, LAST, HALF, NEW = (2019, 11), (2026, 11), (2023, 5), (2025, 1)
PAPER = ((2002, 8), (2018, 12))                     # the paper's years that the fund covers
PAPER_MEAN = .0019                                  # its +0.25% on a 10-year zero, at the fund's duration of ~7.5
SPECIAL = {D.date(2004, 6, 11), D.date(2007, 1, 2), D.date(2012, 10, 29), D.date(2012, 10, 30), D.date(2018, 12, 5), D.date(2025, 1, 9)}


# ---- the exchange's calendar

def easter(y):
    a, b, c = y % 19, y // 100, y % 100
    h = (19 * a + b - b // 4 - (b - (b + 8) // 25 + 1) // 3 + 15) % 30
    q = (32 + 2 * (b % 4) + 2 * (c // 4) - h - c % 4) % 7
    m = (a + 11 * h + 22 * q) // 451
    k = h + q - 7 * m + 114
    return D.date(y, k // 31, k % 31 + 1)

def nth(y, m, wd, n):                               # the n-th weekday of a month; n = -1 is the last
    if n > 0:
        d = D.date(y, m, 1); return d + D.timedelta((wd - d.weekday()) % 7 + 7 * (n - 1))
    d = D.date(y + m // 12, m % 12 + 1, 1) - D.timedelta(1); return d - D.timedelta((d.weekday() - wd) % 7)

def holidays(y):
    """days the New York Stock Exchange is closed, one-off closures aside"""
    out = {nth(y, 1, 0, 3), nth(y, 2, 0, 3), easter(y) - D.timedelta(2), nth(y, 5, 0, -1), nth(y, 9, 0, 1), nth(y, 11, 3, 4)}
    for m, d in ((1, 1), (7, 4), (12, 25)) + (((6, 19),) if y >= 2022 else ()):
        x = D.date(y, m, d)
        if x.weekday() == 6: x += D.timedelta(1)
        elif x.weekday() == 5:
            if m == 1: continue                     # a Saturday New Year's Day is not made up on the 31st
            x -= D.timedelta(1)
        out.add(x)
    return out

def sessions(a, b):
    out, hol = [], {}
    while a <= b:
        if a.weekday() < 5 and a not in SPECIAL and a not in hol.setdefault(a.year, holidays(a.year)): out.append(a)
        a += D.timedelta(1)
    return out


# ---- files

def get(url, name):
    r = urllib.request.Request(url, headers={'User-Agent': 'curl/8.5' if 'stlouisfed' in url else 'Mozilla/5.0'})
    for k in range(4):
        try: b = urllib.request.urlopen(r, timeout=60).read(); break
        except Exception as e:
            if k == 3: raise
            print(name, e, 'retrying'); time.sleep(3 * 2 ** k)
    os.makedirs(CACHE, exist_ok=True); open(os.path.join(CACHE, name), 'wb').write(b); print(name, len(b), 'bytes')

def fetch():
    now = int(time.time())
    for s in FUNDS: get(f'https://query1.finance.yahoo.com/v8/finance/chart/{s}?period1=1000000000&period2={now}&interval=1d&events=div%2Csplit', f'{s}.json')
    for s in YIELDS: get(f'https://fred.stlouisfed.org/graph/fredgraph.csv?id={s}', f'{s}.csv')

def fund(s):
    """[(date, close, dividend, adjusted close)], finished sessions only"""
    r = json.load(open(os.path.join(CACHE, f'{s}.json')))['chart']['result'][0]
    day = lambda t: D.datetime.fromtimestamp(t, NY).date()
    div = {}
    for v in r.get('events', {}).get('dividends', {}).values(): div[day(v['date'])] = div.get(day(v['date']), 0) + v['amount']
    assert not r.get('events', {}).get('splits'), f'{s} split: handle it'
    today = D.datetime.now(NY).date(); out = {}
    for t, c, a in zip(r['timestamp'], r['indicators']['quote'][0]['close'], r['indicators']['adjclose'][0]['adjclose']):
        if c and a and day(t) < today: out[day(t)] = (c, div.get(day(t), 0.), a)
    return [(d, *out[d]) for d in sorted(out)]

def series(s):
    return [(D.date.fromisoformat(r[0]), float(r[1])) for r in list(csv.reader(open(os.path.join(CACHE, f'{s}.csv'))))[1:] if r[1] not in ('', '.')]


# ---- returns

def daily(rows, bills):
    """[(date, total return, financing)] from one close to the next; bills in percent a year, 360 days"""
    bd = [d for d, _ in bills]; out = []
    for (d0, c0, _, _), (d1, c1, v, _) in zip(rows, rows[1:]):
        r = bills[max(0, bisect.bisect_right(bd, d0) - 1)][1] / 100
        out.append((d1, (c1 + v) / c0 - 1, r * (d1 - d0).days / 360))
    return out

def excess(days):
    v = 1.
    for _, r, _ in days: v *= 1 + r
    return v - 1 - sum(f for _, _, f in days)

def by_month(days):
    m = {}
    for x in days: m.setdefault((x[0].year, x[0].month), []).append(x)
    return m

def windows(days, a, b, hold=HOLD):
    """{month: excess return over its last `hold` trading days}"""
    return {k: excess(v[-hold:]) for k, v in by_month(days).items() if a <= k <= b}

def blocks(days, a, b, hold=HOLD):
    """the rest of each month in blocks of `hold` days, counted back from the entry"""
    out = []
    for k, v in sorted(by_month(days).items()):
        if a <= k <= b:
            rest = v[:-hold]
            while len(rest) >= hold: out.append(excess(rest[-hold:])); rest = rest[:-hold]
    return out

def starts(days, a, b, hold=HOLD):
    """{month: excess return over the FIRST `hold` trading days of the next month}"""
    m = by_month(days); nxt = lambda k: (k[0] + k[1] // 12, k[1] % 12 + 1)
    return {k: excess(m[nxt(k)][:hold]) for k in m if a <= k <= b and len(m.get(nxt(k), ())) >= hold}

def ms(x):
    n = len(x); m = sum(x) / n; s = math.sqrt(sum((a - m) ** 2 for a in x) / (n - 1)); return n, m, s

def t1(x):
    n, m, s = ms(x); return m / s * math.sqrt(n)

def welch(x, y):
    (n, m, s), (k, w, u) = ms(x), ms(y); return (m - w) / math.sqrt(s * s / n + u * u / k)

def corr(x, y):
    n = len(x); mx, my = sum(x) / n, sum(y) / n
    return sum((a - mx) * (b - my) for a, b in zip(x, y)) / math.sqrt(sum((a - mx) ** 2 for a in x) * sum((b - my) ** 2 for b in y))


# ---- checks, then the score

def tail(days, hold=HOLD): return {d for v in by_month(days).values() for d, _, _ in v[-hold:]}

def plumbing():
    ok = True; bills = series('DTB3')
    for s in FUNDS:
        rows = fund(s); have = [r[0] for r in rows]; a = max(have[0], D.date(2002, 8, 1)); want = set(sessions(a, have[-1])); got = {d for d in have if d >= a}
        miss, extra = sorted(want - got), sorted(got - want)
        paid = {}
        for d, _, v, _ in rows:
            if v and a.year < d.year < have[-1].year: paid[d.year] = paid.get(d.year, 0) + 1
        gap = max(abs(c1 / (c0 - v) - a1 / a0) for (_, c0, _, a0), (_, c1, v, a1) in zip(rows, rows[1:]))   # the file's own way of adjusting for a dividend
        print(f'{s}: {a} to {have[-1]}, {len(got)} closes, missing {[str(d) for d in miss]}, not a session {[str(d) for d in extra]}, closes and dividends against the adjusted series: worst day {gap:.4%}; payouts a year {sorted(set(paid.values()))}')
        if s == 'IEF': ok &= not miss and not extra and gap <= .0001
    ief = daily(fund('IEF'), bills); y7, y10 = dict(series('DGS7')), dict(series('DGS10')); out = tail(ief); x, y = [], []
    for (d0, _, _), (d1, r, _) in zip(ief, ief[1:]):
        if d1 not in out and all(d in z for d in (d0, d1) for z in (y7, y10)): x.append(r); y.append((y7[d1] - y7[d0] + y10[d1] - y10[d0]) / 2)
    c = corr(x, y); (_, mx, _), (_, my, _) = ms(x), ms(y)
    b = sum((p - mx) * (q - my) for p, q in zip(x, y)) / sum((q - my) ** 2 for q in y)
    print(f'fund against yields on {len(x)} days outside month-end: correlation {c:.3f}, moves {-b:.2%} per point of yield (its duration)'); ok &= c <= -.9
    w = list(windows(ief, *PAPER).values()); n, m, s = ms(w); se = s / math.sqrt(n)
    print(f"the paper's years, {n} months: {m:+.3%} a window (sd {s:.3%}, t {t1(w):.2f}); the paper at this duration {PAPER_MEAN:+.2%}"); ok &= m > 0 and abs(m - PAPER_MEAN) <= 2 * se
    print('plumbing', 'holds' if ok else 'FAILS'); return ok

def row(name, x, cost=COST):
    x = [a - cost for a in x]; n, m, s = ms(x)
    print(f'  {name:44} {m:+.3%}  t {t1(x):+.2f}  sd {s:.2%}  won {sum(a > 0 for a in x) / n:.0%}  n {n}'); return m, t1(x), n

def score():
    if not plumbing(): sys.exit('not scored: the plumbing does not hold')
    bills = series('DTB3'); D3 = {s: daily(fund(s), bills) for s in FUNDS}; x = D3['IEF']
    W = windows(x, FIRST, LAST); B = blocks(x, FIRST, LAST); w = [W[k] for k in sorted(W)]
    print(f'\nTHE BAR (after {COST:.3%} a trade unless said)'); m, t, n = row('last three trading days', w)
    d = welch(w, B); print(f'  {"rest of the month, three-day blocks, no cost":44} {ms(B)[1]:+.3%}  n {len(B)};  difference {ms(w)[1] - ms(B)[1]:+.3%}, t {d:+.2f}')
    part = lambda f: [W[k] for k in sorted(W) if f(k)]
    h1, h2, new = (row(a, part(f)) for a, f in ((f'first half, to {HALF[0]}-{HALF[1] - 1:02}', lambda k: k < HALF), (f'second half, from {HALF[0]}-{HALF[1]:02}', lambda k: k >= HALF), ('2025-01 on, which no paper covers', lambda k: k >= NEW)))
    want = (LAST[0] - FIRST[0]) * 12 + LAST[1] - FIRST[1] + 1
    bar = [('1 mean after costs, t >= 2', t >= 2), ('2 beats the rest of the month, t >= 2', d >= 2), ('3 both halves and 2025 on positive', min(h1[0], h2[0], new[0]) > 0), (f'4 all {want} months', n == want)]
    for a, b in bar: print('  ', 'PASS' if b else 'FAIL', a)
    print('RESULT:', 'PASS' if all(b for _, b in bar) else 'FAIL')
    print('\nREFERENCE ONLY')
    for h in (1, 2, 5): row(f'last {h} day{"s" * (h > 1)}', list(windows(x, FIRST, LAST, h).values()))
    row('first three days of the next month, no cost', list(starts(x, FIRST, LAST).values()), 0)
    for s in ('IEI', 'TLT'): row(f'{s}, last three days, no cost', list(windows(D3[s], FIRST, LAST).values()), 0)
    y = dict(series('DGS10')); mo = by_month(x); ch = []
    for k in sorted(W):
        a, b = mo[k][-HOLD - 1][0], mo[k][-1][0]
        if a in y and b in y: ch.append((y[b] - y[a]) * 100)
    print(f'  10-year yield over the window: {ms(ch)[1]:+.2f}bp, t {t1(ch):+.2f}, n {len(ch)}')
    for a, f in (('before the index moved to 4 p.m. (to 2020-12)', lambda k: k <= (2020, 12)), ('after (from 2021-01)', lambda k: k > (2020, 12)), ('quarter-ends', lambda k: k[1] % 3 == 0), ('other months', lambda k: k[1] % 3), ('refunding months (Feb, May, Aug, Nov)', lambda k: k[1] % 3 == 2), ('other months', lambda k: k[1] % 3 != 2)): row(a, part(f))
    for c in (0, .0001, .0005): row(f'cost {c:.2%}', w, c)
    row('without the best month', sorted(w)[:-1]); row('from 2019-01', list(windows(x, (2019, 1), LAST).values()))
    for yr in range(FIRST[0], LAST[0] + 1):
        q = [a - COST for a in part(lambda k: k[0] == yr)]; print(f'  {yr}: {sum(q):+.2%} over {len(q)} trades')
    v = pk = 0.; dd = 0.
    for a in w: v += a - COST; pk = max(pk, v); dd = min(dd, v - pk)
    print(f'  total {v:+.2%} of the amount held; worst losing run {dd:.2%}; worst trade {min(w) - COST:+.2%}, best {max(w) - COST:+.2%}')


def test():
    assert easter(2024) == D.date(2024, 3, 31) and easter(2026) == D.date(2026, 4, 5) and easter(2008) == D.date(2008, 3, 23)
    assert nth(2026, 5, 0, -1) == D.date(2026, 5, 25) and nth(2026, 11, 3, 4) == D.date(2026, 11, 26) and nth(2026, 12, 0, -1) == D.date(2026, 12, 28)
    s = sessions(D.date(2021, 12, 23), D.date(2022, 1, 3)); assert [d.day for d in s] == [23, 27, 28, 29, 30, 31, 3], s   # no make-up for a Saturday New Year
    assert D.date(2024, 3, 29) in holidays(2024) and D.date(2022, 6, 20) in holidays(2022) and D.date(2021, 6, 18) not in holidays(2021)
    assert len(sessions(D.date(2025, 1, 1), D.date(2025, 12, 31))) == 250 and len(sessions(D.date(2020, 1, 1), D.date(2020, 12, 31))) == 253
    # flat prices except the last three sessions of each month, one dividend on a flat day, bills at 3.6%
    ds = sessions(D.date(2023, 1, 3), D.date(2023, 6, 30)); last = {}
    for d in ds: last.setdefault((d.year, d.month), []).append(d)
    hot = {d for v in last.values() for d in v[-3:]}; rows, c = [], 100.
    for d in ds:
        if d in hot: c *= 1.001
        v = .5 if d == D.date(2023, 3, 1) else 0.; c -= v; rows.append((d, c, v, 0.))
    x = daily(rows, [(D.date(2022, 1, 1), 3.6)]); W = windows(x, (2023, 1), (2023, 6)); B = blocks(x, (2023, 1), (2023, 6))
    fin = lambda a, b: .036 * (b - a).days / 360
    for k, v in last.items(): assert abs(W[k] - (1.001 ** 3 - 1 - fin(v[-4], v[-1]))) < 1e-12, k
    assert all(-.0007 <= b < 0 for b in B), 'a control block caught a month-end day'
    assert len(B) == sum((len(v) - 3) // 3 for v in last.values()) - (len(last[(2023, 1)]) - 3) // 3 + (len(last[(2023, 1)]) - 4) // 3
    assert abs(starts(x, (2023, 2), (2023, 2))[(2023, 2)] + fin(last[(2023, 2)][-1], last[(2023, 3)][2])) < 1e-12   # the dividend is part of the return
    assert abs(t1([1., 2, 3, 4]) - 3.872983) < 1e-5 and abs(welch([1., 2, 3], [2., 4, 6, 8]) + 2.121320) < 1e-5 and abs(corr([1., 2, 3], [3., 2, 1]) + 1) < 1e-12
    print('ok')

if __name__ == '__main__':
    a = sys.argv[1:] or ['--test']
    if '--test' in a: test()
    if '--fetch' in a: fetch()
    if '--plumbing' in a: sys.exit(0 if plumbing() else 1)
    if '--score' in a: score()
