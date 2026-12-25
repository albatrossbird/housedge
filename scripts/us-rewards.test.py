#!/usr/bin/env python3
"""python3 scripts/us-rewards.test.py: the replay on hand-made days, no network and no market data."""
import datetime as dt, importlib.util, os
spec = importlib.util.spec_from_file_location("usr_", os.path.join(os.path.dirname(os.path.abspath(__file__)), "us-rewards.py"))
u = importlib.util.module_from_spec(spec); spec.loader.exec_module(u)
D, near = dt.date, lambda a, b, e=1e-9: abs(a - b) < e


def day(trades=(), quotes=None, pos=0, opening=True, back=False, base=(0.49, 0.51)):
    q = [base] * 1440
    for m, v in (quotes or {}).items():
        for i in range(m, 1440): q[i] = v
    return u.replay_day(pos, sorted(trades), q, opening, back)


# A quiet day: nothing fills, both sides earn every minute but the first (no quote seen yet).
pos, cash, share, filled, _ = day()
assert (pos, cash, filled) == (0, 0, 0) and near(share, 1439 / 1440)

# A sale at our bid fills the front of the queue only, for its own size.
t = [(600, 0.49, 50)]
assert day(t)[:2] == (50, -24.5) and day(t, back=True)[:2] == (0, 0)
# A sale through our bid fills both, at OUR price.
t = [(600, 0.47, 50)]
assert day(t)[:2] == (50, -24.5) == day(t, back=True)[:2]
# A purchase at our ask, and one inside the spread that is nobody's fill.
assert near(day([(600, 0.51, 50)])[1], 25.5) and day([(600, 0.50, 50)])[0] == 0

# The cap: 200 a side, then nothing until it is worked off; the other side keeps quoting.
pos, cash, share, filled, _ = day([(600, 0.49, 500), (900, 0.49, 500)])
assert pos == 200 and near(cash, -98) and filled == 200 and near(share, (10 + 1429 * 0.5) / 1440, 2e-3)
pos, cash, *_ = day([(600, 0.49, 500), (900, 0.51, 500), (960, 0.51, 500)])
assert pos == -200 and near(cash, -98 + 2 * 102)             # 200 out, then 200 short, never more

# The market jumps with no trade on the tape: a stale quote is taken in full, both counts.
for back in (False, True):
    pos, cash, _, filled, f = day(quotes={700: (0.20, 0.22)}, back=back)
    assert pos == 200 and near(cash, -98) and f[0][4] == "crossed" and f[0][0] == 700
    pos, cash, *_ = day(quotes={700: (0.80, 0.82)}, back=back)
    assert pos == -200 and near(cash, 102)
# A one-tick move does not cross us, and the quote follows it.
assert day(quotes={700: (0.48, 0.50)})[0] == 0
assert near(day([(701 * 60 + 5, 0.48, 10)], quotes={700: (0.48, 0.50)})[1], -4.8)
# In the minute of the move our quote is still the old one: a sale at 0.49 fills at 0.49.
assert near(day([(700 * 60 + 5, 0.49, 10)], quotes={700: (0.48, 0.50)})[1], -4.9)

# No opening quote on a wide spread, outside 10-90c, or on a market the rule left; a position still quotes its way out.
for kw in ({"base": (0.45, 0.51)}, {"base": (0.92, 0.94)}, {"opening": False}):
    assert day([(600, 0.05, 50), (660, 0.99, 50)], **kw)[0] == 0 and day(**kw)[2] == 0
    assert day([(660, 0.99, 50)], pos=30, **kw)[0] == 0      # sells the 30 it holds, never 50
    assert day([(660, 0.05, 50)], pos=-30, **kw)[0] == 0

# Getting out by the date rule: across the spread, with the fee.
assert near(u.close_out(100, [None, (0.40, 0.42)]), 40 - 100 * 0.0695 * 0.24)
assert near(u.close_out(-100, [(None, 0.42)]), -42 - 100 * 0.0695 * 0.42 * 0.58) and u.close_out(5, [(None, 0.42)]) is None

# Dates: the market's own name first, the report's maturity only without one.
assert u.event_date("nocufc-ufc-islmak-nextopp-2027-12-31-micmor", D(2028, 1, 14)) == D(2027, 12, 31)
assert u.event_date("tenyc-10yr-day-12-31-2026-gte5pt25", D(2027, 1, 10)) == D(2026, 12, 31)
assert u.event_date("ipcc-2026ipos-ramp", D(2027, 1, 14)) == D(2026, 12, 31)
assert u.event_date("stsc-hormuz-highw-2027-01-03-ge6", None) == D(2027, 1, 3)
k = u.event_key
assert k("nocufc-ufc-islmak-nextopp-2027-12-31-micmor") == k("nocufc-ufc-islmak-nextopp-2027-12-31-carpra") != k("nocufc-ufc-ilitop-nextopp-2027-12-31-armtsa")
assert k("apdc-petehegseth-2027-06-30") == k("apdc-petehegseth-2027-03-31") and k("ipcc-2026ipos-ramp") == k("ipcc-2026ipos-stripe")

# The rule's edges: 14 days out is in, 13 is out; a middle of 10c and 90c is in; a one-sided or missing book is out.
row = lambda mat: (mat, 0, 0)
day0, sym, q = D(2026, 11, 1), "gdpc-us-saa-q4-2026-11-15-gt1pt0", (0.49, 0.51)
assert u.in_universe(sym, row(D(2026, 11, 29)), day0, q) and not u.in_universe(sym, row(D(2026, 11, 29)), D(2026, 11, 2), q)
assert u.in_universe(sym, row(D(2026, 11, 29)), day0, (0.09, 0.11)) and not u.in_universe(sym, row(D(2026, 11, 29)), day0, (0.08, 0.10))
assert not u.in_universe(sym, row(D(2026, 11, 29)), day0, None) and not u.in_universe(sym, row(D(2026, 11, 29)), day0, (None, 0.5))
assert not u.in_universe(sym, row(D(2026, 11, 10)), day0, q)

# The site's points: Yes is the best ask, No is one minus the best bid, 0 and 1 mean nobody. A coarse point is known at its END.
raw = [{"timestamp": "0", "longPrice": 0.51, "shortPrice": 0.51}, {"timestamp": "10800", "longPrice": 1, "shortPrice": 0.4}, {"timestamp": "21600", "longPrice": 0.02, "shortPrice": 1}]
assert u.points(raw) == [(0, 0.49, 0.51), (10800, 0.6, None), (21600, None, 0.02)]
assert [x[0] for x in u.known_at(u.points(raw))] == [10800, 21600, 32400]
u.HIST["x"] = [(100, 0.4, 0.5), (200, 0.6, 0.7)]
assert u.standing("x", 99) is None and u.standing("x", 199) == (0.4, 0.5) and u.standing("x", 200) == (0.6, 0.7) and u.standing("x", 200 + 31 * 3600) is None

# A quiet day needs minute quotes only if the best prices crossed an earlier quote.
u.TRD[day0], t0 = {}, u.day_start(day0)
for later, want in (((0.49, 0.51), False), ((0.48, 0.50), False), ((0.47, 0.49), True), ((0.51, 0.53), True), ((0.50, 0.52), False)):
    u.HIST["y"] = [(t0 - 60, 0.49, 0.51), (t0 + 3600, *later)]
    assert u.needs_quotes("y", day0) is want, later
u.HIST["y"] = [(t0 - 60, 0.49, 0.51), (t0 + 7200, 0.49, 0.51), (t0 + 10800, 0.40, 0.45)]     # crossed later in the day
assert u.needs_quotes("y", day0) is True
u.HIST["y"] = [(t0 - 60, 0.49, 0.51), (t0 + 86400 * 3, 0.10, 0.12)]     # found out after the day: still checked
assert u.needs_quotes("y", day0) is True
u.TRD[day0] = {"y": [(5, 0.5, 1)]}; u.HIST["y"] = []
assert u.needs_quotes("y", day0) is True

# A quiet day pays only for the hours the rule would have had quotes up: 5c wide or less, middle between 10c and 90c.
u.HIST["z"] = [(t0 - 60, 0.49, 0.51), (t0 + 6 * 3600, 0.45, 0.55), (t0 + 12 * 3600, 0.50, 0.55), (t0 + 18 * 3600, None, 0.55)]
day_len = u.day_start(D(2026, 11, 2)) - t0
assert near(u.quiet_share("z", day0), 12 * 3600 / day_len)
u.HIST["z"] = [(t0 - 60, 0.05, 0.07), (t0 + 86400 * 2, 0.49, 0.51)]
assert u.quiet_share("z", day0) == 0 and u.quiet_share("nobody", day0) == 0

# What a holding is worth when one side of the book is empty.
assert near(u.value(5, (0.4, 0.5), 0.9), 0.45) and u.value(5, (None, 0.02), 0.9) == 0 and u.value(-5, (0.98, None), 0.9) == 1
assert u.value(5, (0.98, None), 0) == 0.98 and u.value(-5, (None, 0.02), 1) == 0.02 and u.value(5, None, 0.3) == 0.3

# Minute quotes: the last one before the minute ends, carried forward, none before the first.
m = u.by_minute([(65, 0.4, 0.5), (119, 0.41, 0.5), (120, 0.42, 0.5)], 4)
assert m == [None, (0.41, 0.5), (0.42, 0.5), (0.42, 0.5)]

assert [round(u.poisson_upper(x), 2) for x in (0, 1, 3)] == [3.0, 4.74, 7.75]
assert len(u.FAMILIES) == 95 and sum(u.WEIGHTS.values()) == 50 and not {"cpc", "cpceth", "cpcsol", "cpcxrp"} & set(u.FAMILIES)
assert set(u.WEIGHTS) <= set(u.FAMILIES) and (u.ANY_DAY | u.SEASON | u.DAILY) <= set(u.FAMILIES) and near(u.PAY, 2.55)
# 17:00 New York either side of the clock change, 25 hours apart
assert u.day_start(D(2026, 11, 2)) - u.day_start(D(2026, 11, 1)) == 25 * 3600
# The draw is a fifth of the events, the same one every time, and all of an event's markets go together.
ev = [f"x-{i}" for i in range(20000)]
assert 0.19 < sum(map(u.drawn, ev)) / 20000 < 0.21 and u.drawn("x-1") == u.drawn("x-1")
assert "aachc" not in u.FULL and "nocufc" in u.FULL and "tec" not in u.FULL

print("ok")
