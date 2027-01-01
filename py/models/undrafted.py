"""College players who were never drafted, for the Score's training -> data/models/undrafted.csv (id, name, season)
One row each: his last season of 500+ minutes, 2016 to 2025, on a team we have full games for (the teams that had a pick). Players still in college or on this year's board are left out.
Then: python py/models/college_fetch.py careers ; python py/models/college_features.py ; Rscript R/models/undrafted.R"""
import csv, json, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from college_common import P, class_list, FIX
names = lambda s: " ".join(w for w in "".join(c for c in s.lower() if c.isalpha() or c == " ").split() if w not in ("jr", "sr", "ii", "iii", "iv"))
D = [p for y in range(2013, 2027) for p in json.load(open(P("data", f"draft_{y}.json"), encoding="utf-8"))["picks"]]
out = {str(p.get("id")) for p in D} | {v[0] for v in FIX.values()} | {r["id"] for r in csv.DictReader(open(P("data", "prospects_out.csv"), encoding="utf-8"))}; dn = {names(p["name"]) for p in D}
for y in (2026, 2027): out |= {r["id"] for r in csv.DictReader(open(P("data", f"features_{y}.csv"), encoding="utf-8"))}
L = {}
for y in range(2016, 2026):
    for r in csv.DictReader(open(P("data", f"features_{y}.csv"), encoding="utf-8")):
        if float(r["min"]) >= 500 and r["id"] not in out and names(r["name"]) not in dn and r["id"].isdigit(): L[r["id"]] = (r["id"], r["name"], y)
with open(P("data", "models", "undrafted.csv"), "w", newline="", encoding="utf-8") as f: w = csv.writer(f); w.writerow(["id", "name", "season"]); w.writerows(sorted(L.values(), key=lambda r: (r[2], r[1])))
print(len(L), "undrafted players")
