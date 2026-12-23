"""Part C of docs/research/options-income-plan.md: call debit spreads on the same
quotes, names, costs and periods as options-sim.py, which this file reuses.
  python3 scripts/options-debit.py run   DATA_DIR   # writes DATA_DIR/debit.pkl
  python3 scripts/options-debit.py fit   DATA_DIR   # 2019-03..2022-12, every setting
  python3 scripts/options-debit.py judge DATA_DIR   # 2023-01..2026-01, chosen settings only
  python3 scripts/options-debit.py names DATA_DIR   # the site's example stocks, after judge
FILL=mid fills every option halfway between bid and ask (the kindest case)."""
import importlib.util, multiprocessing as mp, os, pickle, sys

_s = importlib.util.spec_from_file_location('optsim', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'options-sim.py'))
m = importlib.util.module_from_spec(_s); _s.loader.exec_module(m)

RISK = .10                       # of the account, paid for each new spread
GRID = [('debit', lo, sh, t, x, f) for lo in (.50, .70) for sh in (.15, .30) for t in (28, 60)
        for x in ('hold', 'half', 'half+time') for f in ('all', 'trend')]
PKL = 'debit-mid.pkl' if m.MID else 'debit.pkl'
EXAMPLES = ('NVDA', 'ORCL', 'GOOG')
ALL = ((2019, 3), (2026, 1))

def run(s, lo, sh, dte, ex, filt):
    """{(year, month): NAV at the last close}, trades. s is an options-sim Name."""
    nav, trades, cash, o = {}, 0, 1., None
    start = min(s.chains)
    def value(i, side):          # side 0: marked at mid; 1: what closing pays after the spread and fees
        a, ha = s.mark(i, 'C', o['K'], o['exp']); b, hb = s.mark(i, 'C', o['K2'], o['exp'])
        return max(0., a - b - side * (ha + hb + 2 * m.FEE)) if side else max(0., a - b)
    for i in range(start, len(s.days)):
        S = s.px[i]
        if i > start:
            cash *= 1 + s.rate[i - 1] * (s.ord[i] - s.ord[i - 1]) / 365
            f = s.fac[i]
            if f != 1 and o: o['K'] /= f; o['K2'] /= f; o['pay'] /= f; o['n'] *= f
        if o and (i + 1 == len(s.days) or s.ord[i + 1] > o['exp']) and o['exp'] - 4 <= s.ord[i] <= o['exp']:
            cash += o['n'] * (max(0., S - o['K']) - max(0., S - o['K2'])); o = None
        if i in s.chains:
            if o:
                v = value(i, 1)
                take = ex != 'hold' and v >= o['pay'] + .5 * (o['K2'] - o['K'] - o['pay'])
                late = ex == 'half+time' and s.ord[i] - o['t0'] >= o['dte'] / 2
                if take or late: cash += o['n'] * v; o = None
            if not o and (filt != 'trend' or s.trend[i]):
                p = s.pick(i, 'C', lo, dte)
                if p:
                    e, r, rows = p
                    up = [x for x in rows if x[0] > r[0] and x[1] > 0 and abs(x[4] - sh) <= .10]
                    if up:
                        x = min(up, key=lambda x: abs(x[4] - sh)); pay = r[2] - x[1] + 2 * m.FEE
                        if 0 < pay < x[0] - r[0]:
                            n = RISK * cash / pay; cash -= n * pay; trades += 1
                            o = dict(K=r[0], K2=x[0], exp=e, pay=pay, n=n, t0=s.ord[i], dte=e - s.ord[i])
        d = s.days[i]
        if i + 1 == len(s.days) or s.days[i + 1].month != d.month:
            nav[(d.year, d.month)] = cash + (o['n'] * value(i, 0) if o else 0.)
    return nav, trades

def job(a):
    y, dd = a; got = m.load(dd, y)
    if not got: return None
    y, n = next(iter(got.items())); q = {(n.days[i].year, n.days[i].month) for i in n.chains}
    def rets(nav):
        k = sorted(nav); return {b: nav[b] / nav[a] - 1 for a, b in zip(k, k[1:]) if b in q}
    return y, rets(n.hold()), {g: (rets(v), t) for g in GRID for v, t in [run(n, *g[1:])]}

def show(r):
    g = r['g']; return (f"long {g[1]:.2f} short {g[2]:.2f} {g[3]:2}d {g[4]:9} {g[5]:5} | {r['ret']:7.2%} vs {r['hold']:.2%} t {r['td']:+.2f} | vol {r['vol']:.1%}/{r['hvol']:.1%} | "
                        f"dd {r['dd']:.1%}/{r['hdd']:.1%} | worst {r['worst']:.1%} | a {r['alpha']:+.1%} b {r['beta']:.2f} t {r['ta']:+.2f} | n {r['n']} trades {r['trades']}")

def chosen(res):
    for grp in ('stocks', 'funds'):
        L = [m.line(res, grp, g, m.FIT) for g in GRID]
        yield grp, L, max(L, key=lambda r: r['ret'] - r['hold']), max(L, key=lambda r: r['ta'])

def levered(res, grp, g, per, beta):
    """holding `beta` times the same names, the extra borrowed at bills plus 1%"""
    _, b, k = m.book(res, grp, g, per)
    return m.stats([beta * x - (beta - 1) * (res['rf'][z] + .01 / 12) if beta > 1 else beta * x + (1 - beta) * res['rf'][z] for x, z in zip(b, k)])

def main(mode, dd):
    if mode == 'run':
        ys = [x for x in open(f'{dd}/oex.txt').read().split() if x not in m.DROP] + list(m.ADD) + ['SPY']
        with mp.get_context('fork').Pool(4) as p: R = [r for r in p.map(job, [(y, dd) for y in ys], chunksize=1) if r]
        a = m.load(dd, 'SPY')['SPY']; rf = {(d.year, d.month): r / 12 for d, r in zip(a.days, a.rate)}
        pickle.dump(dict(hold={y: h for y, h, _ in R}, rule={y: x for y, _, x in R}, rf=rf), open(f'{dd}/{PKL}', 'wb')); print(len(R), 'names'); return
    res = pickle.load(open(f'{dd}/{PKL}', 'rb'))
    if mode in ('fit', 'judge'):
        for grp, L, a, b in chosen(res):
            print(f'\n== {grp} / debit')
            if mode == 'fit':
                for r in sorted(L, key=lambda r: r['hold'] - r['ret']): print(show(r), '<- best return' if r is a else '', '<- best alpha t' if r is b else '')
            else:
                for r in ([a] if a is b else [a, b]):
                    for nm, per in (('judged', m.JUDGE), ('whole', ALL)):
                        q = m.line(res, grp, r['g'], per); v = levered(res, grp, r['g'], per, q['beta'])
                        print(f'{nm:6}', show(q)); print(f"       holding {q['beta']:.2f}x the same names: {v[0]:.2%}, drawdown {v[2]:.1%}")
        return
    # the site's example stocks, at settings chosen on the 100 stocks
    old = pickle.load(open(f"{dd}/{'ret-mid.pkl' if m.MID else 'ret.pkl'}", 'rb')); pick = {}
    for grp, rule, L, a, b in m.chosen(old):
        if grp == 'stocks': pick[rule] = (old, a['g'])
    for grp, L, a, b in chosen(res):
        if grp == 'stocks': pick['debit'] = (res, a['g'])
    ms = sorted(z for z in old['hold']['SPY'] if ALL[0] <= z <= ALL[1])
    avg = lambda f: [sum(f(y)[z] for y in EXAMPLES if z in f(y)) / sum(z in f(y) for y in EXAMPLES) for z in ms]
    rows = [('hold SPY', [old['hold']['SPY'][z] for z in ms]), ('hold the three', avg(lambda y: old['hold'][y]))]
    rows += [(f'{k} {g[1:]}', avg(lambda y: src['rule'][y][g][0])) for k, (src, g) in pick.items()]
    for nm, x in rows:
        q = m.stats(x); print(f'{nm:42} {q[0]:7.2%} a year | drawdown {q[2]:.1%} | worst month {q[3]:.1%}')
    for y in EXAMPLES:
        print(y, 'hold {:.1%}'.format(m.stats([old['hold'][y][z] for z in ms if z in old['hold'][y]])[0]),
              ' '.join('{} {:.1%}'.format(k, m.stats([src['rule'][y][g][0][z] for z in ms if z in src['rule'][y][g][0]])[0]) for k, (src, g) in pick.items()))

if __name__ == '__main__': main(sys.argv[1], sys.argv[2])
