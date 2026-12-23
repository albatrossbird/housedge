"""Part B of docs/research/options-income-plan.md: wheel, puts, covered calls
and put credit spreads on real end-of-day quotes, against holding the names.
  python3 scripts/options-sim.py run  DATA_DIR   # writes DATA_DIR/ret.pkl
  python3 scripts/options-sim.py fit  DATA_DIR   # 2019-03..2022-12, every setting
  python3 scripts/options-sim.py judge DATA_DIR  # 2023-01..2026-01, chosen settings only
DATA_DIR: oc.csv (chains), px.csv, split.csv, dividend.csv, tb3.csv, spin.csv, oex.txt"""
import bisect, csv, datetime as D, math, multiprocessing as mp, os, pickle, sys
from collections import defaultdict

FEE = .0065                      # $0.65 a contract, per share, per leg
FUNDS = ('SPY', 'QQQ', 'IWM')
RENAME = {'FB': 'META'}
ADD = ('RTX', 'DD')              # what UTX and DWDP became: scored apart, from after their break-ups
START = {'RTX': '2020-04-06', 'DD': '2019-06-03', 'FOX': '2019-03-20', 'FOXA': '2019-03-20', 'META': '2022-06-09'}
END = {'FB': '2022-06-08'}       # the ticker was reused by a fund in 2025
DROP = ('OEF', 'OEW', 'DWDP')    # two funds the list page mentions; DWDP broke up twice in its 4 months
BAD_PRICE = {('T', '2019-08-23'), ('T', '2019-09-17'), ('PFE', '2019-08-23'), ('PFE', '2019-09-17')}
BAD_SPLIT = {('AMZN', '2022-05-26'), ('GOOG', '2022-06-30'), ('GOOGL', '2022-06-30')}  # repeated, wrong date
DELTAS, DTES, EXITS = (.15, .30, .45), (14, 28, 45), ('hold', 'half', 'half+time')
MID = os.environ.get('FILL') == 'mid'      # sensitivity: every option filled halfway between bid and ask
GRID = [(r, d, t, x, f) for r in ('wheel', 'puts', 'calls', 'spread') for d in DELTAS for t in DTES for x in EXITS
        for f in (('all', 'trend') if r == 'wheel' else ('all',))]
FIT, JUDGE = ((2019, 3), (2022, 12)), ((2023, 1), (2026, 1))   # the plan said 2026-11: see its note on the cut-off download

N = lambda x: .5 * math.erfc(-x / 1.4142135623730951)

def bs(kind, S, K, T, v, r):
    if T <= 0 or v <= 0: return max(0., (K - S) if kind == 'P' else (S - K))
    s = v * math.sqrt(T); d1 = (math.log(S / K) + (r + v * v / 2) * T) / s; k = K * math.exp(-r * T)
    c = S * N(d1) - k * N(d1 - s)
    return c if kind == 'C' else c - S + k

class Name:
    """days: sorted dates; px: closes; fac/div: per-day split factor and cash dividend;
    chains: {day index: {(kind, expiry ordinal): [(K, bid, ask, iv, |delta|)]}}"""
    def __init__(s, days, px, fac, div, rate, chains):
        s.days, s.px, s.fac, s.div, s.rate, s.chains = days, px, fac, div, rate, chains
        s.ord = [d.toordinal() for d in days]
        adj = [1.] * len(px)
        for i in range(len(px) - 1, 0, -1): adj[i - 1] = adj[i] / fac[i]
        a = [p * f for p, f in zip(px, adj)]
        s.trend = [i >= 199 and a[i] > sum(a[i - 199:i + 1]) / 200 for i in range(len(a))]
        s.last_q = []; q = None
        for i in range(len(days)):
            if i in chains: q = i
            s.last_q.append(q)

    def quote(s, q, kind, K, exp):
        for r in s.chains[q].get((kind, exp), ()):
            if abs(r[0] - K) < .006: return r
        return None

    def mark(s, i, kind, K, exp):
        """(mid, half spread) at day i's close, from the last chain's volatilities."""
        q = s.last_q[i]; ch = s.chains[q]
        if q == i:
            r = s.quote(q, kind, K, exp)
            if r and r[2] > 0: return (r[1] + r[2]) / 2, (r[2] - r[1]) / 2
        es = [e for k, e in ch if k == kind]
        if not es: return bs(kind, s.px[i], K, (exp - s.ord[i]) / 365, .3, s.rate[i]), .02
        rows = ch[(kind, min(es, key=lambda e: abs(e - exp)))]
        ks = [r[0] for r in rows]; j = bisect.bisect_left(ks, K)
        if j == 0: v = rows[0][3]
        elif j == len(ks): v = rows[-1][3]
        else:
            a, b = rows[j - 1], rows[j]; w = (K - a[0]) / (b[0] - a[0]); v = a[3] * (1 - w) + b[3] * w
        n = rows[min(range(len(rows)), key=lambda z: abs(ks[z] - K))]
        return bs(kind, s.px[i], K, (exp - s.ord[i]) / 365, v, s.rate[i]), max(.005, (n[2] - n[1]) / 2)

    def pick(s, q, kind, delta, dte):
        es = sorted(e for k, e in s.chains[q] if k == kind and e > s.ord[q])
        if not es: return None
        e = min(es, key=lambda e: abs(e - s.ord[q] - dte))
        rows = s.chains[q][(kind, e)]
        r = min(rows, key=lambda r: abs(r[4] - delta))
        if abs(r[4] - delta) > .10 or r[1] <= 0: return None
        return e, r, rows

    def run(s, rule, delta, dte, ex, filt):
        """{(year, month): NAV at the last close}, trades"""
        nav, trades = {}, 0
        start = min(s.chains); cash, sh, o = 1., 0., None
        if rule == 'calls': sh, cash = 1. / s.px[start], 0.
        for i in range(start, len(s.days)):
            S = s.px[i]
            if i > start:
                cash *= 1 + s.rate[i - 1] * (s.ord[i] - s.ord[i - 1]) / 365
                f = s.fac[i]
                if f != 1:
                    sh *= f
                    if o: o['K'] /= f; o['K2'] /= f; o['n'] *= f; o['cr'] /= f
                cash += sh * s.div[i]
            # expiry: settled on the last close at or before the expiry date
            if o and (i + 1 == len(s.days) or s.ord[i + 1] > o['exp']) and s.ord[i] <= o['exp']:
                if s.ord[i] >= o['exp'] - 4:
                    n, K = o['n'], o['K']
                    if o['kind'] == 'P' and S < K:
                        if rule == 'wheel': cash -= n * K; sh += n
                        else: cash -= n * (K - S) - (n * max(0., o['K2'] - S) if rule == 'spread' else 0.)
                    elif o['kind'] == 'C' and S > K:
                        cash += n * K; sh -= n
                        if rule == 'calls': sh, cash = cash / S + sh, 0.
                        elif abs(sh) < 1e-12: sh = 0.
                    o = None
            if i in s.chains:
                if o:
                    m, h = s.mark(i, o['kind'], o['K'], o['exp']); cost = m + h + FEE
                    if rule == 'spread':
                        m2, h2 = s.mark(i, 'P', o['K2'], o['exp']); cost += FEE - max(0., m2 - h2)
                    take = ex != 'hold' and cost <= .5 * o['cr']
                    late = ex == 'half+time' and s.ord[i] - o['t0'] >= o['dte'] / 2
                    if take or late: cash -= o['n'] * max(0., cost); o = None
                if not o:
                    kind = 'C' if rule == 'calls' or (rule == 'wheel' and sh > 0) else 'P'
                    ok = not (filt == 'trend' and kind == 'P' and not s.trend[i])
                    p = s.pick(i, kind, delta, dte) if ok else None
                    if p:
                        e, r, rows = p; K, K2, cr = r[0], 0., r[1] - FEE
                        if rule == 'spread':
                            low = [x for x in rows if x[0] < K and x[2] > 0]
                            x = min(low, key=lambda x: abs(x[4] - r[4] / 2)) if low else None
                            if x: K2 = x[0]; cr -= x[2] + FEE
                            n = .25 * cash / (K - K2 - cr) if x and 0 < cr < K - K2 else 0.
                        elif kind == 'P': n = cash / K
                        else:
                            if rule == 'calls': sh, cash = sh + cash / S, 0.
                            n = sh
                        if n > 0 and cr > 0:
                            cash += n * cr; trades += 1
                            o = dict(kind=kind, K=K, K2=K2, exp=e, cr=cr, n=n, t0=s.ord[i], dte=e - s.ord[i])
            d = s.days[i]
            if i + 1 == len(s.days) or s.days[i + 1].month != d.month:
                v = cash + sh * S
                if o:
                    v -= o['n'] * s.mark(i, o['kind'], o['K'], o['exp'])[0]
                    if rule == 'spread': v += o['n'] * s.mark(i, 'P', o['K2'], o['exp'])[0]
                nav[(d.year, d.month)] = v
        return nav, trades

    def hold(s):
        start = min(s.chains); v = 1.; nav = {}
        for i in range(start, len(s.days)):
            if i > start: v *= (s.px[i] * s.fac[i] + s.div[i] * s.fac[i]) / s.px[i - 1]
            if i + 1 == len(s.days) or s.days[i + 1].month != s.days[i].month: nav[(s.days[i].year, s.days[i].month)] = v
        return nav

fill = lambda b, a: ((b + a) / 2,) * 2 if MID and b > 0 else (b, a)
PKL = 'ret-mid.pkl' if MID else 'ret.pkl'

def load(dd, only=None):
    """only: one name, for a worker; chains sit in DATA_DIR/oc/SYMBOL.csv"""
    iso = D.date.fromisoformat; ren = lambda y: RENAME.get(y, y)
    names = [x for x in open(f'{dd}/oex.txt').read().split() if x not in DROP] + list(ADD) + list(FUNDS)
    if only: names = [only]
    want = set(names) | {ren(y) for y in names}
    raw = defaultdict(dict)
    for r in csv.reader(open(f'{dd}/px.csv')):
        if len(r) > 5 and r[1] in want and r[0] >= '2018-01-01' and r[0][0] == '2' and r[5] and START.get(r[1], '') <= r[0] <= END.get(r[1], '9') and (r[1], r[0]) not in BAD_PRICE: raw[r[1]][iso(r[0])] = float(r[5])
    ch = defaultdict(lambda: defaultdict(lambda: defaultdict(list)))
    for w in sorted(want):
      if not os.path.exists(f'{dd}/oc/{w}.csv'): continue
      for r in csv.reader(open(f'{dd}/oc/{w}.csv')):
        if len(r) < 13 or r[0] == 'date' or not (r[5] and r[6] and r[7] and r[8]) or not START.get(r[1], '') <= r[0] <= END.get(r[1], '9'): continue
        ch[r[1]][iso(r[0])][(r[4][0], iso(r[2]).toordinal())].append((float(r[3]), *fill(float(r[5]), float(r[6])), float(r[7]), abs(float(r[8]))))
    fac, div = defaultdict(dict), defaultdict(dict)
    for r in list(csv.reader(open(f'{dd}/split.csv')))[1:]:
        a, b = float(r[2]), float(r[3])
        if a > 0 and b > 0 and (r[0], r[1]) not in BAD_SPLIT: fac[r[0]][iso(r[1])] = a / b
    for r in csv.reader(open(f'{dd}/spin.csv')):   # date, name, factor (spin-offs as a split of equal value)
        fac[r[1]][iso(r[0])] = float(r[2])
    for r in list(csv.reader(open(f'{dd}/dividend.csv')))[1:]:
        if '2018' <= r[1] <= END.get(r[0], '9'): div[r[0]][iso(r[1])] = float(r[2])
    tb = sorted((iso(r[0]), float(r[1]) / 100) for r in list(csv.reader(open(f'{dd}/tb3.csv')))[1:] if r[1] not in ('', '.'))
    td = [t[0] for t in tb]; out = {}; stale = set()   # stale_dates() found none on five liquid names, 2019-02..2026-02
    for y in names:
        z = ren(y); src = [y] + ([z] if z != y else [])
        p, c, f, dv = {}, {}, {}, {}
        for q in src:                                  # the old symbol, then the new one
            end = max(p) if p else D.date(1900, 1, 1)
            for tab, dst in ((raw[q], p), (fac[q], f), (div[q], dv)): dst.update({k: v for k, v in tab.items() if k > end})
            for k, v in ch[q].items():
                if k > end or q == y: c.setdefault(k, v)
        days = sorted(p)
        if not days or not c: print('no data', y); continue
        chains = {}
        for d, v in c.items():
            i = bisect.bisect_right(days, d) - 1 - (d in stale and d in p)
            if i >= 0 and (d - days[i]).days <= 3: chains[i] = {k: sorted(x) for k, x in v.items()}
        rate = [tb[max(0, bisect.bisect_right(td, d) - 1)][1] for d in days]
        F, V = [1.] * len(days), [0.] * len(days)       # an event on a day with no price lands on the next one
        for d, x in f.items():
            i = bisect.bisect_left(days, d)
            if 0 < i < len(days): F[i] *= x
        for d, x in dv.items():
            i = bisect.bisect_left(days, d)
            if 0 < i < len(days) and (days[i] - d).days < 5: V[i] += x
        out[z] = Name(days, [p[d] for d in days], F, V, rate, chains)
    return out

def stale_dates(ch, px):
    """Quote dates whose chains fit the PREVIOUS close, by put-call parity on liquid names."""
    vote = defaultdict(int)
    for y in ('SPY', 'AAPL', 'JPM', 'MSFT', 'XOM'):
        ds = sorted(px[y])
        for d, c in ch[y].items():
            if d not in px[y] or not c: continue
            e = min(x for _, x in c); C = {r[0]: (r[1] + r[2]) / 2 for r in c.get(('C', e), ())}
            f = [K + C[K] - (b + a) / 2 for K, b, a, *_ in c.get(('P', e), ()) if K in C and abs(C[K] - (b + a) / 2) < .04 * K]
            j = bisect.bisect_left(ds, d)
            if f and j:
                f = sum(f) / len(f); vote[d] += 1 if abs(px[y][ds[j - 1]] / f - 1) < abs(px[y][d] / f - 1) else -1
    return {d for d, v in vote.items() if v >= 2}

def job(a):
    y, dd = a; got = load(dd, y)
    if not got: return None
    y, n = next(iter(got.items())); q = {(n.days[i].year, n.days[i].month) for i in n.chains}
    def rets(nav):
        k = sorted(nav); return {b: nav[b] / nav[a] - 1 for a, b in zip(k, k[1:]) if b in q}
    return y, rets(n.hold()), {g: (rets(v), t) for g in GRID for v, t in [n.run(*g)]}

def stats(x):
    n = len(x); m = sum(x) / n; sd = math.sqrt(sum((a - m) ** 2 for a in x) / (n - 1)); v = pk = 1.; dd = 0.
    for a in x: v *= 1 + a; pk = max(pk, v); dd = min(dd, v / pk - 1)
    return v ** (12 / n) - 1, sd * 12 ** .5, dd, min(x), m / sd * n ** .5 if sd else 0.

def alpha(y, x):
    n = len(y); mx, my = sum(x) / n, sum(y) / n; sxx = sum((a - mx) ** 2 for a in x)
    b = sum((a - mx) * (c - my) for a, c in zip(x, y)) / sxx; a = my - b * mx
    s2 = sum((c - a - b * d) ** 2 for d, c in zip(x, y)) / (n - 2)
    return a * 12, b, a / math.sqrt(s2 * (1 / n + mx * mx / sxx))

def book(res, group, g, per):
    """monthly equal-weight returns of a setting and of holding the same names"""
    ys = [y for y in res['hold'] if (y in FUNDS) == (group == 'funds')]; a, b, k = [], [], []
    ms = sorted({m for y in ys for m in res['hold'][y] if per[0] <= m <= per[1]})
    for m in ms:
        z = [y for y in ys if m in res['hold'][y] and m in res['rule'][y][g][0]]
        if z: a.append(sum(res['rule'][y][g][0][m] for y in z) / len(z)); b.append(sum(res['hold'][y][m] for y in z) / len(z)); k.append(m)
    return a, b, k

def line(res, group, g, per):
    a, b, k = book(res, group, g, per); rf = [res['rf'][m] for m in k]
    s, h = stats(a), stats(b); d = stats([x - y for x, y in zip(a, b)])[4]
    al = alpha([x - r for x, r in zip(a, rf)], [x - r for x, r in zip(b, rf)])
    return dict(g=g, n=len(k), ret=s[0], hold=h[0], vol=s[1], hvol=h[1], dd=s[2], hdd=h[2], worst=s[3], hworst=h[3], td=d, alpha=al[0], beta=al[1], ta=al[2],
                trades=sum(res['rule'][y][g][1] for y in res['rule'] if (y in FUNDS) == (group == 'funds')))

def show(r):
    g = r['g']; return (f"{g[0]:6} {g[1]:.2f} {g[2]:2}d {g[3]:9} {g[4]:5} | {r['ret']:7.2%} vs {r['hold']:.2%} t {r['td']:+.2f} | vol {r['vol']:.1%}/{r['hvol']:.1%} | "
                        f"dd {r['dd']:.1%}/{r['hdd']:.1%} | worst {r['worst']:.1%}/{r['hworst']:.1%} | a {r['alpha']:+.1%} b {r['beta']:.2f} t {r['ta']:+.2f} | n {r['n']}")

def chosen(res):
    for grp in ('stocks', 'funds'):
        for rule in ('wheel', 'puts', 'calls', 'spread'):
            L = [line(res, grp, g, FIT) for g in GRID if g[0] == rule]
            yield grp, rule, L, max(L, key=lambda r: r['ret'] - r['hold']), max(L, key=lambda r: r['ta'])

def main(mode, dd):
    if mode == 'run':
        ys = [x for x in open(f'{dd}/oex.txt').read().split() if x not in DROP] + list(ADD) + list(FUNDS)
        with mp.get_context('fork').Pool(4) as p: R = [r for r in p.map(job, [(y, dd) for y in ys], chunksize=1) if r]
        print(len(R), 'names'); a = load(dd, 'SPY')['SPY']; rf = {(d.year, d.month): r / 12 for d, r in zip(a.days, a.rate)}
        pickle.dump(dict(hold={y: h for y, h, _ in R}, rule={y: x for y, _, x in R}, rf=rf), open(f'{dd}/{PKL}', 'wb')); return
    res = pickle.load(open(f'{dd}/{PKL}', 'rb'))
    for grp, rule, L, a, b in chosen(res):
        print(f'\n== {grp} / {rule}')
        if mode == 'fit':
            for r in sorted(L, key=lambda r: r['hold'] - r['ret']): print(show(r), '<- best return' if r is a else '', '<- best alpha t' if r is b else '')
        else:
            for r in ([a] if a is b else [a, b]): print(show(line(res, grp, r['g'], JUDGE)))

if __name__ == '__main__': main(sys.argv[1], sys.argv[2])
