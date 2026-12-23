"""Part A of docs/research/options-income-plan.md: published option-writing
indexes against holding the S&P 500 with dividends.
  python3 scripts/options-index.py CACHE_DIR
Reads public files only (exchange index files, S&P total return, T-bills)."""
import csv, datetime as D, json, math, os, sys, urllib.request

HAIR = {'PUT': .005, 'PUTY': .005, 'WPUT': .01, 'BXM': .005, 'BXY': .005, 'BXMD': .005,
        'BXMW': .01, 'BXMC': .005, 'CMBO': .005, 'CLL': .005, 'CNDR': .01, 'BFLY': .01}
LAST = (2026, 11)
FED, STATE, LT = .24, .0575, .15
T1256 = .6 * LT + .4 * FED + STATE
THOLD = LT + STATE

def get(url, path):
    if not os.path.exists(path):
        r = urllib.request.Request(url, headers={'User-Agent': 'curl/8.5' if 'stlouisfed' in url else 'Mozilla/5.0'})
        open(path, 'wb').write(urllib.request.urlopen(r, timeout=40).read())
    return path

def month_ends(rows):
    m = {}
    for d, v in sorted(rows):
        if (d.year, d.month) <= LAST: m[(d.year, d.month)] = v
    return m

def rets(m):
    k = sorted(m); out = {}
    for a, b in zip(k, k[1:]):
        if (b[0] * 12 + b[1]) - (a[0] * 12 + a[1]) == 1: out[b] = m[b] / m[a] - 1
    return out

def stats(r):
    n = len(r); g = math.prod(1 + x for x in r); mu = sum(r) / n
    vol = math.sqrt(sum((x - mu) ** 2 for x in r) / (n - 1) * 12)
    v = pk = 1.; dd = 0.
    for x in r:
        v *= 1 + x; pk = max(pk, v); dd = min(dd, v / pk - 1)
    return dict(n=n, cagr=g ** (12 / n) - 1, vol=vol, dd=dd, worst=min(r))

def alpha(y, x):
    n = len(y); mx = sum(x) / n; my = sum(y) / n
    sxx = sum((a - mx) ** 2 for a in x)
    b = sum((a - mx) * (c - my) for a, c in zip(x, y)) / sxx; a0 = my - b * mx
    s2 = sum((c - a0 - b * a) ** 2 for a, c in zip(x, y)) / (n - 2)
    return a0 * 12, b, a0 / math.sqrt(s2 * (1 / n + mx * mx / sxx))

def taxed_yearly(r, keys):
    v = 1.; start = 1.; carry = 0.
    for i, k in enumerate(keys):
        v *= 1 + r[k]
        if k[1] == 12 or i == len(keys) - 1:
            gain = v - start + carry
            if gain > 0: v -= T1256 * gain; carry = 0.
            else: carry = gain
            start = v
    return v ** (12 / len(keys)) - 1

def taxed_hold(tr, pr, keys):
    v = basis = 1.
    for k in keys:
        div = v * (tr[k] - pr[k]); v = v * (1 + pr[k]) + div * (1 - THOLD); basis += div * (1 - THOLD)
    v -= THOLD * (v - basis)
    return v ** (12 / len(keys)) - 1

def main(cache):
    os.makedirs(cache, exist_ok=True)
    def idx(s):
        p = get(f'https://cdn-api.cboe.com/api/global/us_indices/daily_prices/{s}_History.csv', f'{cache}/{s}.csv')
        return month_ends([(D.datetime.strptime(r[0], '%m/%d/%Y').date(), float(r[-1])) for r in list(csv.reader(open(p)))[1:] if len(r) > 1 and r[-1]])
    j = json.load(open(get('https://query1.finance.yahoo.com/v8/finance/chart/%5ESP500TR?period1=0&period2=1798000000&interval=1d', f'{cache}/sptr.json')))['chart']['result'][0]
    spx = rets(month_ends([(D.datetime.fromtimestamp(t, D.timezone.utc).date(), c) for t, c in zip(j['timestamp'], j['indicators']['quote'][0]['close']) if c]))
    price = rets(idx('SPX'))
    tb = month_ends([(D.date.fromisoformat(r[0]), float(r[1]) / 100) for r in list(csv.reader(open(get('https://fred.stlouisfed.org/graph/fredgraph.csv?id=DTB3', f'{cache}/tb3.csv'))))[1:] if r[1] not in ('', '.')])
    prev = lambda k: (k[0] - 1, 12) if k[1] == 1 else (k[0], k[1] - 1)
    rf = {k: tb[prev(k)] / 12 for k in spx if prev(k) in tb}
    R = {s: rets(idx(s)) for s in HAIR}
    periods = [('1988-99', (1988, 2), (1999, 12)), ('2000-09', (2000, 1), (2009, 12)), ('2010-19', (2010, 1), (2019, 12)), ('2020-', (2020, 1), LAST), ('SINCE 2010', (2010, 1), LAST)]
    for name, a, b in periods:
        print(f'\n== {name}: yearly after cost (gross), same-date S&P | vol | worst drawdown | worst month | alpha beta t')
        ks = [k for k in sorted(spx) if a <= k <= b]; s = stats([spx[k] for k in ks])
        print(f"S&P TR  {s['cagr']:7.2%}                    vol {s['vol']:.1%} dd {s['dd']:.1%} worst {s['worst']:.1%} n={s['n']}")
        for q, h in HAIR.items():
            kk = [k for k in ks if k in R[q]]
            if len(kk) < 36: continue
            net = {k: R[q][k] - h / 12 for k in kk}
            g, m, sp = stats([R[q][k] for k in kk]), stats(list(net.values())), stats([spx[k] for k in kk])
            al, be, t = alpha([net[k] - rf[k] for k in kk], [spx[k] - rf[k] for k in kk])
            f = 'BEATS' if m['cagr'] > sp['cagr'] else ('alpha' if t >= 2 else '')
            print(f"{q:5} {m['cagr']:7.2%} ({g['cagr']:6.2%}) S&P {sp['cagr']:6.2%} | {m['vol']:5.1%} vs {sp['vol']:.1%} | {m['dd']:6.1%} vs {sp['dd']:.1%} | {m['worst']:6.1%} | a {al:+.2%} b {be:.2f} t {t:+.2f} n={m['n']} {f}")
            if name == 'SINCE 2010':
                print(f"      after tax {taxed_yearly(net, kk):.2%} vs holding {taxed_hold(spx, price, kk):.2%}; worst drawdown $5k/$10k/$25k: " + ' / '.join(f"${-m['dd'] * x:,.0f}" for x in (5000, 10000, 25000)))

if __name__ == '__main__': main(sys.argv[1])
