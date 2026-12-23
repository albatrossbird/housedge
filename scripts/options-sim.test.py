"""Hand-worked cases for scripts/options-sim.py. No network."""
import datetime as D, importlib.util, os
s = importlib.util.spec_from_file_location('m', os.path.join(os.path.dirname(__file__), 'options-sim.py')); m = importlib.util.module_from_spec(s); s.loader.exec_module(m)
near = lambda a, b, e=1e-9: abs(a - b) < e or (_ for _ in ()).throw(AssertionError((a, b)))
assert len(m.GRID) == 135
near(m.bs('C', 100, 100, 1, .2, .05), 10.4506, 1e-3); near(m.bs('P', 100, 100, 1, .2, .05), 5.5735, 1e-3)

d0 = D.date(2024, 1, 5)                                     # a Friday
days = [d0 + D.timedelta(i) for i in range(0, 60) if (d0 + D.timedelta(i)).weekday() < 5]
exp = (d0 + D.timedelta(14)).toordinal(); e2 = (d0 + D.timedelta(28)).toordinal(); ie = days.index(d0 + D.timedelta(14)); i2 = days.index(d0 + D.timedelta(28))
def name(px, chains, fac=None, div=None):
    n = len(days); return m.Name(days, px, fac or [1.] * n, div or [0.] * n, [0.] * n, chains)
P = [(90., .5, .6, .3, .15), (95., 1., 1.1, .3, .30), (100., 2.5, 2.6, .3, .5)]
F = m.FEE
def last(nav): return nav[max(nav)]

# worthless put: keep the credit on cash/K contracts
px = [100.] * len(days); n = name(px, {0: {('P', exp): P}})
near(last(n.run('puts', .30, 14, 'hold', 'all')[0]), 1 + (1 - F) / 95)
# put finishing at 90: loses 5 less the credit
px = [100.] * len(days); px[ie:] = [90.] * (len(days) - ie); n = name(px, {0: {('P', exp): P}})
near(last(n.run('puts', .30, 14, 'hold', 'all')[0]), 1 + (1 - F - 5) / 95)
# credit spread, short 95 / long 90: full loss is a quarter of the account
near(last(n.run('spread', .30, 14, 'hold', 'all')[0]), .75)
# wheel: assigned at 95, sells the 95 call for 2 at 90, called away at 99 -> back to cash at 95
px[i2:] = [99.] * (len(days) - i2); C = [(95., 2., 2.2, .3, .30)]
n = name(px, {0: {('P', exp): P}, ie: {('C', e2): C}}); nav, t = n.run('wheel', .30, 14, 'hold', 'all')
near(last(nav), 1 + (1 - F + 2 - F) / 95); assert t == 2
# covered call: 100 -> 99.. capped at 95 from 90, plus credit, then holds shares bought back at 99
n = name([90.] * i2 + [99.] * (len(days) - i2), {0: {('C', e2): C}})
near(last(n.run('calls', .30, 28, 'hold', 'all')[0]), (95 + 2 - F) / 90)
# half the credit reached on a later quote: buys back at the ask, then sells the next one the same day
Q = [(95., .3, .4, .3, .10), (99., 1., 1.1, .3, .30)]
n = name([100.] * len(days), {0: {('P', exp): P}, 5: {('P', exp): Q}}); nav, t = n.run('puts', .30, 14, 'half', 'all')
c = 1 + (1 - F - .4 - F) / 95; near(last(nav), c + c / 99 * (1 - F)); assert t == 2
# a 2:1 split changes nothing; a dividend is paid on shares only
px = [100.] * 3 + [50.] * (len(days) - 3); f = [1.] * len(days); f[3] = 2.
n = name(px, {0: {('P', exp): P}}, f); near(last(n.run('puts', .30, 14, 'hold', 'all')[0]), 1 + (1 - F) / 95); near(last(n.hold()), 1)
dv = [0.] * len(days); dv[4] = 1.; n = name([100.] * len(days), {0: {('P', exp): P, ('C', e2): [(110., 1., 1.1, .3, .3)]}}, None, dv)
near(last(n.hold()), 1.01); near(last(n.run('calls', .30, 28, 'hold', 'all')[0]), 1 + (1 + 1 - F) / 100)
# no strike within 0.10 of the target, or a zero bid: no trade
n = name([100.] * len(days), {0: {('P', exp): [(95., 0., .1, .3, .30)]}}); assert n.run('puts', .30, 14, 'hold', 'all')[1] == 0
n = name([100.] * len(days), {0: {('P', exp): [(95., 1., 1.1, .3, .60)]}}); assert n.run('puts', .30, 14, 'hold', 'all')[1] == 0
# trend filter: no 200 days of history means no put
n = name([100.] * len(days), {0: {('P', exp): P}}); assert n.run('wheel', .30, 14, 'hold', 'trend')[1] == 0
print('options-sim: ok')
