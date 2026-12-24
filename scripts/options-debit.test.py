"""Hand-worked cases for scripts/options-debit.py. No network."""
import datetime as D, importlib.util, os
s = importlib.util.spec_from_file_location('d', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'options-debit.py')); d = importlib.util.module_from_spec(s); s.loader.exec_module(d)
near = lambda a, b, e=1e-9: abs(a - b) < e or (_ for _ in ()).throw(AssertionError((a, b)))
assert len(d.GRID) == 48
F, R = d.m.FEE, d.RISK
d0 = D.date(2024, 1, 5); days = [d0 + D.timedelta(i) for i in range(60) if (d0 + D.timedelta(i)).weekday() < 5]
exp = (d0 + D.timedelta(28)).toordinal(); ie = days.index(d0 + D.timedelta(28)); L = len(days)
name = lambda px, ch, fac=None: d.m.Name(days, px, fac or [1.] * L, [0.] * L, [0.] * L, ch)
last = lambda nav: nav[max(nav)]
C = [(100., 3.0, 3.2, .3, .50), (105., 1.2, 1.4, .3, .30), (110., .4, .5, .3, .15)]
pay = 3.2 - 1.2 + 2 * F                                  # buy at the ask, sell at the bid, two fees
go = lambda n, *a: d.run(n, *a)

# finishes below both strikes: the 10% paid is gone, nothing else
nav, t = go(name([99.] * L, {0: {('C', exp): C}}), .5, .3, 28, 'hold', 'all'); near(last(nav), 1 - R); assert t == 1
# finishes above both: the full five-dollar width
up = [100.] * ie + [120.] * (L - ie); near(last(go(name(up, {0: {('C', exp): C}}), .5, .3, 28, 'hold', 'all')[0]), 1 - R + R / pay * 5)
# finishes between: 103 pays 3
mid = [100.] * ie + [103.] * (L - ie); near(last(go(name(mid, {0: {('C', exp): C}}), .5, .3, 28, 'hold', 'all')[0]), 1 - R + R / pay * 3)
# the 0.15 short leg is the 110 call
p2 = 3.2 - .4 + 2 * F; near(last(go(name(up, {0: {('C', exp): C}}), .5, .15, 28, 'hold', 'all')[0]), 1 - R + R / p2 * 10)
# half the most it can make, seen on a later quote: closed at bid less ask less fees, then a new one is opened
Q = [(100., 9.0, 9.2, .3, .90), (105., 4.4, 4.5, .3, .75), (110., 1.9, 2., .3, .52), (115., .8, .9, .3, .30)]
got = 9.0 - 4.5 - 2 * F; assert got >= pay + .5 * (5 - pay)
nav, t = go(name([100.] * 5 + [110.] * (L - 5), {0: {('C', exp): C}, 5: {('C', exp): Q}}), .5, .3, 28, 'half', 'all')
c = 1 - R + R / pay * got; assert t == 2; near(last(nav), c * (1 - R))        # the second one ends at its lower strike
# hold ignores that quote
near(last(go(name([100.] * 5 + [110.] * (L - 5), {0: {('C', exp): C}, 5: {('C', exp): Q}}), .5, .3, 28, 'hold', 'all')[0]), 1 - R + R / pay * 5)
# half the time gone closes a flat one at the market
W = [(100., 2., 2.2, .3, .50), (105., .5, .6, .3, .20)]; i15 = next(i for i, x in enumerate(days) if (x - d0).days >= 14)
nav, t = go(name([100.] * L, {0: {('C', exp): C}, i15: {('C', exp): W}}), .5, .3, 28, 'half+time', 'all')
c = 1 - R + R / pay * (2. - .6 - 2 * F); assert t == 2; near(last(nav), c * (1 - R))
# a 2:1 split changes nothing
sp = [100.] * 3 + [50.] * (ie - 3) + [60.] * (L - ie); f = [1.] * L; f[3] = 2.
near(last(go(name(sp, {0: {('C', exp): C}}, f), .5, .3, 28, 'hold', 'all')[0]), 1 - R + R / pay * 5)
# no trade: a zero bid on the short leg, no short leg within 0.10, a price above the width, or no 200-day average yet
Z = lambda rows: go(name([100.] * L, {0: {('C', exp): rows}}), .5, .3, 28, 'hold', 'all')[1]
assert Z([C[0], (105., 0., .1, .3, .30)]) == 0 and Z([C[0], C[2]]) == 0 and Z([(100., 7., 7.5, .3, .5), (105., 1.2, 1.4, .3, .3)]) == 0
assert go(name([100.] * L, {0: {('C', exp): C}}), .5, .3, 28, 'hold', 'trend')[1] == 0
print('options-debit: ok')
