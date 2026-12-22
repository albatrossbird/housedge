#!/usr/bin/env python3
"""python3 scripts/mx.test.py: the arithmetic and the parsing, no network."""
import math, mx

# Halves: +1% from first to second half every month, level +4% a year.
p = {}
for y in range(2005, 2027):
    for m in range(1, 13):
        lv = 100 * 1.04 ** (y - 2005)
        p[(y, m, 1)], p[(y, m, 2)] = lv, lv * 1.01
assert abs(mx.forecast(p, 2026, 12) - 4) < 1e-9
del p[(2026, 12, 2)]                       # the second half must not be read
assert abs(mx.forecast(p, 2026, 12) - 4) < 1e-9
assert len(mx.errors(p)) == 179 and max(map(abs, mx.errors(p))) < 1e-9

# "Above 3.8" on a published two-decimal rate: 3.80 is NO, 3.81 is YES.
assert mx.chance(3.804, [0.0], 3.8) == 0.25 and mx.chance(3.806, [0.0], 3.8) == 0.75
assert abs(mx.chance(3.9, [-0.2] * 40 + [0.0] * 60, 3.8) - 60.5 / 101) < 1e-12

bk = lambda y, n: {"yes_ask": y, "no_ask": n, "yes_ask_size": 1, "no_ask_size": 1}
assert mx.pick(0.70, bk(0.60, 0.45)) == ("yes", 0.60)
assert mx.pick(0.66, bk(0.60, 0.45)) == (None, None)      # 6c less a 1.68c fee is under 5c
assert mx.pick(0.30, bk(0.60, 0.45)) == ("no", 0.45)
assert mx.pick(0.99, bk(None, 0.30)) == (None, None)      # no ask, no trade

assert mx.target_of({"rules_primary": "If Mexico’s full-month annual headline inflation rate for December 2026 is above 4.3%, then"}) == (2026, 12)
assert mx.target_of({"rules_primary": "something else"}) is None

text = """   Primera quincena
     24 de noviembre de 2026
 En la primera quincena de noviembre de 2026, el INPC
 INPC                                       0.37    0.47     0.54    4.56       3.61     3.96     0.367    0.466
  Subyacente                                0.04    0.04 -0.10       3.58       4.32     3.68     0.034    0.030
"""
assert mx.parse_bulletin(text, 2026, 11) == {"date": "2026-11-24", "SP8664": 3.96, "SP74632": 3.68}
assert mx.parse_bulletin(text, 2026, 12) is None          # last month's release is not this month's

m, t = mx.cluster_t({"a": [0.1, 0.1], "b": [0.2], "c": [-0.1]})
assert abs(m - 0.075) < 1e-12 and math.isfinite(t)
print("mx: ok")
