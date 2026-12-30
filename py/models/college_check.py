"""Checks on the college tables: against py/features.py, against ESPN's own season totals, coverage, jumps between classes, ranges, duplicates.
  python3 py/models/college_check.py"""
import csv, json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from college_common import *
from collections import Counter, defaultdict
def rd(f): return [{k: (None if v == "" else v) for k, v in r.items()} for r in csv.DictReader(open(f))]
def fl(v):
    try: return float(v)
    except (TypeError, ValueError): return None
full = rd(os.path.join(OUT, "college_features.csv")); early = rd(os.path.join(OUT, "college_features_early.csv")); dic = rd(os.path.join(OUT, "college_dictionary.csv")); grp = {d["column"]: d["group"] for d in dic}
C = json.load(open(os.path.join(CACHE, "careers.json")))
print("rows by class", {y: (sum(r["draft"] == str(y) for r in full), sum(r["draft"] == str(y) and r["min"] is not None for r in full), sum(r["draft"] == str(y) for r in early), sum(r["draft"] == str(y) and r["min"] is not None for r in early), sum(r["draft"] == str(y) and (fl(r["min"]) or 0) >= 100 for r in early)) for y in range(2016, 2028)})
print("no stats:", [(r["name"], r["draft"]) for r in full if r["min"] is None]); print("early only missing:", [(r["name"], r["draft"]) for r in early if r["min"] is None])
for n, t in (("full", full), ("early", early)):
    c = Counter((r["id"], r["draft"]) for r in t); i = Counter(r["id"] for r in t); print(n, "duplicate keys", [k for k, v in c.items() if v > 1], "ids in two classes", [k for k, v in i.items() if v > 1])
# 1. same as py/features.py
print("\nAgainst data/features_<year>.csv (largest gap, share within 0.02)")
F = {y: {r["id"]: r for r in rd(P("data", f"features_{y}.csv"))} for y in range(2016, 2028)}
for k in list(next(iter(F[2024].values())))[4:]:
    if k not in grp: continue
    g = [(abs(fl(r[k]) - fl(F[int(r["season"])][r["id"]][k])), r["name"]) for r in full if r["id"] in F[int(r["season"])] and fl(r.get(k)) is not None and fl(F[int(r["season"])][r["id"]][k]) is not None]
    miss = sum(1 for r in full if r["id"] in F[int(r["season"])] and (fl(r.get(k)) is None) != (fl(F[int(r["season"])][r["id"]][k]) is None))
    if g and (max(g)[0] > .02 or miss): print("  ", k, round(max(g)[0], 3), max(g)[1], f"{sum(a <= .02 for a, _ in g) / len(g):.3f}", "one-sided blanks", miss)
# 2. ESPN season totals (they include non-Division I games)
print("\nAgainst ESPN season totals: ours / theirs")
rat = defaultdict(list)
for r in full:
    s = (C.get(r["id"]) or {}).get("seasons", {}).get(r["season"])
    if r["min"] and s and s["stats"].get("min"): rat[r["draft"]].append((fl(r["min"]) / s["stats"]["min"], fl(r["g"]) - s["stats"]["g"], r["name"]))
for y, v in rat.items(): print("  ", y, "median %.3f" % sorted(a for a, _, _ in v)[len(v) // 2], "low:", [(n, round(a, 2), g) for a, g, n in sorted(v)[:4]], "high:", [(n, round(a, 2), g) for a, g, n in sorted(v)[-2:]])
# 3. coverage and jumps
for n, t in (("FULL", full), ("EARLY", early)):
    print(f"\n{n}: columns with a class below 90% filled (players with 100+ minutes), or a class average far from the others")
    t = [r for r in t if (fl(r["min"]) or 0) >= 100]; Y = sorted({r["draft"] for r in t})
    for c in grp:
        if grp[c] in ("ID", "Sample size"): continue
        V = {y: [fl(r[c]) for r in t if r["draft"] == y] for y in Y}; cov = {y: sum(v is not None for v in V[y]) / len(V[y]) for y in Y}; W = {y: [v for v in V[y] if v is not None] for y in Y}
        low = {y: round(cov[y], 2) for y in Y if cov[y] < .9}; al = [v for y in Y for v in W[y]]
        mu = {y: sum(W[y]) / len(W[y]) if W[y] else None for y in Y}; sd = (sum((v - mu[y]) ** 2 for y in Y for v in W[y]) / max(1, len(al) - len(Y))) ** .5 or 1; jump = {}
        for y in Y:
            if n == "FULL" and y == "2027": continue
            o = [v for q in Y if q not in (y, "2027") for v in W[q]]
            if W[y] and o:
                d = (mu[y] - sum(o) / len(o)) / sd
                if abs(d) > .45 and abs(d) * len(W[y]) ** .5 > 3.3: jump[y] = round(d, 2)
        if (low and n == "FULL") or jump: print(f"  {c:18s} {grp[c][:14]:14s} low {low if n == 'FULL' else ''} jump(sd) {jump}")
# 4. ranges
print("\nRanges (full, 100+ minutes)")
t = [r for r in full if (fl(r["min"]) or 0) >= 100]
for c in grp:
    v = sorted((fl(r[c]), r["name"]) for r in t if fl(r[c]) is not None)
    if v and grp[c] not in ("ID", "Age adjusted", "Height adjusted"): print(f"  {c:18s} {v[0][0]:9.2f} {v[0][1][:18]:18s} {v[len(v)//2][0]:9.2f} {v[-1][0]:9.2f} {v[-1][1][:18]}")
