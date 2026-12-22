#!/usr/bin/env python3
"""Kalshi Mexico full-month inflation, priced from INEGI's first-half print: a
FORWARD paper record (plan: docs/research/mx-inflation-plan.md).

  python3 scripts/mx.py calibrate             # forecast error, government data only
  python3 scripts/mx.py paper --state=DIR     # one pass: enter, watch, settle
  python3 scripts/mx.py score --state=DIR     # the record so far
  python3 scripts/mx.py pull|push --state=DIR # the private copy (stream-archive/mx/)

Places no order and spends nothing. `paper` writes Kalshi prices into DIR,
which the workflow keeps in the PRIVATE bucket: never committed.
Research code never loads /etc/marketslap/env.
"""
import csv, io, math, os, re, subprocess, sys, tempfile, time, urllib.parse, urllib.request
from datetime import datetime, timezone
from statistics import mean
import pdl

pdl.PREFIX = "mx/"
pdl.STATE_FILES = ("entries.jsonl", "watch.jsonl", "settled.jsonl", "prints.jsonl")
CP155 = "https://www.banxico.org.mx/SieInternet/consultarDirectorioInternetAction.do?accion=consultarSeries"
BULLETIN = "https://www.inegi.org.mx/contenidos/saladeprensa/boletines/{y}/inpc/inpc_1q{y}_{m:02d}.pdf"

# Frozen by the plan (2026-12-22); do not tune on the record.
SERIES = {"KXMXCPIYOY": "SP8664", "KXMXCPICOREYOY": "SP74632"}
YEARS = 5                               # same-month second-half changes averaged
ERR_FROM, ERR_TO = (2012, 1), (2026, 11)
EDGE = 0.05
LATE_DAYS = 3
FIRST_MONTH = (2026, 12)                # nothing earlier is entered
MONTHS = "January February March April May June July August September October November December".split()
MESES = "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre".split()


def half_months(this_year):
    """{'SP8664': {(y, m, half): index}} from Banxico's table CP155."""
    form = [("idCuadro", "CP155"), ("sector", "8"), ("version", "3"), ("locale", "en"), ("anoInicial", "2005"),
            ("anoFinal", str(this_year)), ("tipoInformacion", "1,1"), ("formatoHorizontal", "false"),
            *[("series", s) for s in SERIES.values()], ("formatoCSV.x", "5"), ("formatoCSV.y", "5")]
    for i in range(4):
        try:
            req = urllib.request.Request(CP155, data=urllib.parse.urlencode(form).encode(), headers=pdl.UA)
            text = urllib.request.urlopen(req, timeout=60).read().decode("latin1")
            break
        except Exception as e:
            if i == 3:
                raise RuntimeError(f"Banxico CP155: {e}")
            time.sleep(3 * 2 ** i)
    out, cols = {s: {} for s in SERIES.values()}, None
    for r in csv.reader(io.StringIO(text)):
        if r and r[0] == "Date":
            cols = r[1:]
        elif cols and r and re.fullmatch(r"\d\d/\d\d/\d{4}", r[0]):
            m, d, y = map(int, r[0].split("/"))
            for s, v in zip(cols, r[1:]):
                try:
                    out[s][(y, m, 1 if d == 1 else 2)] = float(v)
                except ValueError:
                    pass                # N/E: not published
    if not cols or any(len(v) < 400 for v in out.values()):
        raise RuntimeError(f"Banxico CP155: unexpected table, columns {cols}, rows {[len(v) for v in out.values()]}")
    return out


def bulletin(y, m):
    """INEGI's first-half release: its date and the two annual rates, or None."""
    try:
        with urllib.request.urlopen(urllib.request.Request(BULLETIN.format(y=y, m=m), headers=pdl.UA), timeout=60) as r:
            raw = r.read()
    except Exception as e:
        print(f"no bulletin for {y}-{m:02d}: {e}")
        return None
    if not raw.startswith(b"%PDF"):
        return None
    with tempfile.NamedTemporaryFile(suffix=".pdf") as f:
        f.write(raw); f.flush()
        text = subprocess.run(["pdftotext", "-layout", f.name, "-"], capture_output=True, text=True, check=True).stdout
    return parse_bulletin(text, y, m)


def parse_bulletin(text, y, m):
    d = re.search(r"(\d{1,2}) de (\w+) de (\d{4})", text)
    if not d or d.group(2) not in MESES or not re.search(rf"primera quincena de {MESES[m - 1]} de {y}", text):
        return None
    def annual(label):   # Cuadro 1: three fortnightly rates, then three annual ones, this year last
        row = re.search(rf"^\s*{label}\s+((?:-?\d+\.\d+\s+){{5}}-?\d+\.\d+)", text, re.M)
        return float(row.group(1).split()[5]) if row else None
    return {"date": f"{d.group(3)}-{MESES.index(d.group(2)) + 1:02d}-{int(d.group(1)):02d}",
            "SP8664": annual("INPC"), "SP74632": annual("Subyacente")}


def month(p, y, m):
    return (p[(y, m, 1)] + p[(y, m, 2)]) / 2


def forecast(p, y, m):
    g = mean(p[(y - j, m, 2)] / p[(y - j, m, 1)] for j in range(1, YEARS + 1))
    return 100 * (p[(y, m, 1)] * (1 + g) / 2 / month(p, y - 1, m) - 1)


def errors(p):
    out, (y, m) = [], ERR_FROM
    while (y, m) <= ERR_TO:
        out.append(100 * (month(p, y, m) / month(p, y - 1, m) - 1) - forecast(p, y, m))
        y, m = pdl.ym_add((y, m), 1)
    return out


def chance(f, errs, k):
    """P(published rate, two decimals, is above k)."""
    return (sum(round(f + e, 2) > k + 1e-9 for e in errs) + 0.5) / (len(errs) + 1)


def pick(p, b):
    """(side, price) by the plan's rule, or (None, None)."""
    if b["yes_ask"] is not None and p - b["yes_ask"] - pdl.fee(b["yes_ask"]) >= EDGE:
        return "yes", b["yes_ask"]
    if b["no_ask"] is not None and (1 - p) - b["no_ask"] - pdl.fee(b["no_ask"]) >= EDGE:
        return "no", b["no_ask"]
    return None, None


def target_of(m):
    r = re.search(r"for (\w+) (\d{4}) is above", m.get("rules_primary") or "")
    return (int(r.group(2)), MONTHS.index(r.group(1)) + 1) if r and r.group(1) in MONTHS else None


def paper(state):
    os.makedirs(state, exist_ok=True)
    path = lambda n: os.path.join(state, n)
    now = datetime.now(timezone.utc)
    at = now.isoformat(timespec="seconds")
    entries = pdl.load_jsonl(path("entries.jsonl"))
    entered = {r["event"] for r in entries}
    data, bulletins, new, watch = half_months(now.year), {}, [], []
    errs = {s: errors(data[s]) for s in SERIES.values()}

    for series, sp in SERIES.items():
        ms = pdl.jget(f"{pdl.KALSHI}/markets?series_ticker={series}&status=open&limit=200").get("markets", [])
        time.sleep(1)
        for ev in sorted({m["event_ticker"] for m in ms}):
            mine = sorted((m for m in ms if m["event_ticker"] == ev), key=lambda m: float(m["floor_strike"]))
            t = target_of(mine[0])
            if not t or any(target_of(m) != t or m.get("strike_type") != "greater" for m in mine):
                raise RuntimeError(f"{ev}: terms not understood")   # never guess what a market asks
            if t < FIRST_MONTH:
                continue
            y, m0 = t
            p = dict(data[sp])
            if (y, m0, 2) in p:
                print(f"{ev}: full month already published"); continue
            if t not in bulletins and (now.year, now.month) >= t:
                bulletins[t] = bulletin(y, m0)
            b0 = bulletins.get(t)
            source = "banxico"
            if (y, m0, 1) not in p:
                if not b0 or b0[sp] is None:
                    print(f"{ev}: first half of {y}-{m0:02d} not published yet"); continue
                p[(y, m0, 1)] = p[(y - 1, m0, 1)] * (1 + b0[sp] / 100)
                source = "bulletin"
            printed = b0["date"] if b0 else None
            late = ((now.date() - datetime.strptime(printed, "%Y-%m-%d").date()).days > LATE_DAYS if printed
                    else (now.year, now.month) != t or now.day > 27)
            f = forecast(p, y, m0)
            for m in mine:
                k = float(m["floor_strike"])
                pr = chance(f, errs[sp], k)
                b = pdl.book(m["ticker"]); time.sleep(0.6)
                row = {"at": at, "event": ev, "ticker": m["ticker"], "strike": k, "model_p": round(pr, 4), "book": b}
                if ev in entered or late:
                    watch.append(row); continue
                side, price = pick(pr, b)
                new.append({**row, "month": f"{y}-{m0:02d}", "forecast": round(f, 3), "half_source": source,
                            "first_half": p[(y, m0, 1)], "printed": printed, "side": side, "price": price,
                            "fee": pdl.fee(price) if side else None,
                            "size": b[f"{side}_ask_size"] if side else None})
            got = [r for r in new if r["event"] == ev]
            print(f"{ev}: forecast {f:.3f}% ({source}, printed {printed}); " +
                  (f"entered, {sum(1 for r in got if r['side'])} paper trades on {len(got)} strikes" if got
                   else "watched" if ev in entered else f"TOO LATE to enter (printed {printed})"))
    pdl.append_jsonl(path("entries.jsonl"), new)
    pdl.append_jsonl(path("watch.jsonl"), watch)
    pdl.append_jsonl(path("prints.jsonl"), [{"at": at, "last": {s: [list(max(v)), v[max(v)]] for s, v in data.items()},
                                            "bulletins": {f"{y}-{m:02d}": b for (y, m), b in bulletins.items()}}])
    settled, done = {r["ticker"] for r in pdl.load_jsonl(path("settled.jsonl"))}, []
    for r in entries:
        if r["ticker"] in settled:
            continue
        m = pdl.jget(f"{pdl.KALSHI}/markets/{r['ticker']}").get("market", {})
        time.sleep(0.6)
        if m.get("result") in ("yes", "no"):
            y, m0 = map(int, r["month"].split("-"))
            p = data[SERIES[r["event"].split("-")[0]]]
            official = round(100 * (month(p, y, m0) / month(p, y - 1, m0) - 1), 2) if (y, m0, 2) in p else None
            if official is not None and (official > r["strike"] + 1e-9) != (m["result"] == "yes"):
                print(f"WARNING {r['ticker']} settled {m['result']} but the official rate is {official}")
            done.append({"at": at, "ticker": r["ticker"], "event": r["event"], "result": m["result"],
                         "kalshi_value": m.get("expiration_value"), "official": official})
    pdl.append_jsonl(path("settled.jsonl"), done)
    print(f"entered {len(new)} strikes, watched {len(watch)}, settled {len(done)}")


def cluster_t(groups):
    """Mean per trade and its t, clustered: groups is {month: [profit, ...]}."""
    x = [v for g in groups.values() for v in g]
    if not x:
        return float("nan"), float("nan")
    m, c = sum(x) / len(x), len(groups)
    if c < 3:
        return m, float("nan")
    var = c / (c - 1) * sum((sum(g) - len(g) * m) ** 2 for g in groups.values()) / len(x) ** 2
    return m, m / math.sqrt(var) if var > 0 else float("nan")


def score(state):
    res = {r["ticker"]: r["result"] for r in pdl.load_jsonl(os.path.join(state, "settled.jsonl"))}
    rows = [r for r in pdl.load_jsonl(os.path.join(state, "entries.jsonl")) if r["ticker"] in res]
    for name, pre in (("all", ""), ("headline", "KXMXCPIYOY-"), ("core", "KXMXCPICOREYOY-")):
        g, dollars = {}, 0.0
        for r in rows:
            if r["side"] and r["event"].startswith(pre):
                x = (res[r["ticker"]] == r["side"]) - r["price"] - r["fee"]
                g.setdefault(r["month"], []).append(x); dollars += r["price"] * (r["size"] or 0)
        m, t = cluster_t(g)
        print(f"{name}: {len(g)} months, {sum(map(len, g.values()))} trades, {100 * m:+.2f}c a contract after fees, "
              f"month-clustered t {t:.2f}, ${dollars:,.0f} on offer at entry")
    two = [r for r in rows if r["book"]["yes_ask"] is not None and r["book"]["yes_bid"] is not None]
    if two:
        y = [res[r["ticker"]] == "yes" for r in two]
        print(f"reference, Brier on {len(two)} strikes: ours {mean((r['model_p'] - a) ** 2 for r, a in zip(two, y)):.4f}, "
              f"Kalshi mid {mean(((r['book']['yes_ask'] + r['book']['yes_bid']) / 2 - a) ** 2 for r, a in zip(two, y)):.4f}")


def calibrate():
    d = half_months(datetime.now(timezone.utc).year)
    for name, s in SERIES.items():
        e = errors(d[s])
        print(f"{name}: {len(e)} months, rms {math.sqrt(mean(x * x for x in e)):.3f}, bias {mean(e):+.3f}, "
              f"worst {max(map(abs, e)):.2f}, last half-month {max(d[s])}")


if __name__ == "__main__":
    mode = sys.argv[1] if len(sys.argv) > 1 else ""
    state = next((a.split("=", 1)[1] for a in sys.argv[2:] if a.startswith("--state=")), "mx-state")
    if mode == "calibrate": calibrate()
    elif mode == "paper": paper(state)
    elif mode in ("pull", "push"): pdl.sync(mode, state)
    elif mode == "score": score(state)
    else: print(__doc__); sys.exit(2)
