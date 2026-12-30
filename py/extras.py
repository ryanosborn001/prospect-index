"""Extra lines for the profiles -> site/extras.js: last season's numbers, makes and attempts, and games against strong teams.
Strong = a top-75 team by the schedule-adjusted margin in features_2027.csv."""
import csv, json, os
from collections import defaultdict
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."); d = lambda *a: os.path.join(ROOT, *a)
rows = lambda f: list(csv.DictReader(open(d("data", f), encoding="utf-8")))
num = lambda x: float(x) if x not in ("", None, "NA") else None
KEYS = ["usg", "ts", "rim_pct", "mid_pct", "tp_pct", "ft_pct", "rim_rate", "mid_rate", "tpar", "tpa100", "ftr", "unast_pct", "dunk40", "ast_pct", "tov_pct", "oreb_pct", "dreb_pct", "stl_pct", "blk_pct", "pf40"]
ids = {r["id"] for r in rows("prospects_out.csv") if r["id"]}; TM = json.load(open(d("data", "teams.json"))); now, last = rows("features_2027.csv"), {r["id"]: r for r in rows("features_2026.csv")}
out = defaultdict(dict)
att = lambda r: {"tp": [round(num(r["tpa"]) * (num(r["tp_pct"]) or 0) / 100), round(num(r["tpa"]))], "ft": [round(num(r["fta"]) * (num(r["ft_pct"]) or 0) / 100), round(num(r["fta"]))]}
for r in now:
    if r["id"] in ids: out[r["id"]]["att"] = att(r)
for i in ids:
    r = last.get(i)
    if r and num(r["min"]) >= 100:
        out[i]["last"] = {"school": (TM.get(r["tm"]) or {}).get("short"), "g": int(r["g"]), "min": round(num(r["min"])), "bpm": round(num(r["bpm"]), 1), "s": {k: round(num(r[k]), 1) if num(r[k]) is not None else None for k in KEYS}}
rt = {r["tm"]: num(r["team_rtg"]) for r in now if num(r["team_rtg"]) is not None}; top = set(sorted(rt, key=lambda t: -rt[t])[:75])
T = defaultdict(lambda: defaultdict(float))
for r in rows("pgames_2027.csv"):
    if r["id"] not in ids or r["opp"] not in top or not (num(r["box_min"]) or 0): continue
    t = T[r["id"]]; t["g"] += 1; t["min"] += num(r["box_min"]); t["pts"] += num(r["box_pts"]) or 0
    for k in ("fga", "fta", "ast", "tov", "oreb", "dreb"): t[k] += num(r[k]) or 0
for i, t in T.items():
    if t["g"] >= 3 and t["min"] >= 40: out[i]["top"] = {"g": int(t["g"]), "min": round(t["min"]), "pts": round(40 * t["pts"] / t["min"], 1), "reb": round(40 * (t["oreb"] + t["dreb"]) / t["min"], 1), "ast": round(40 * t["ast"] / t["min"], 1), "tov": round(40 * t["tov"] / t["min"], 1), "ts": round(50 * t["pts"] / (t["fga"] + .44 * t["fta"]), 1) if t["fga"] + t["fta"] else None}
for r in now:
    if r["id"] in ids and "top" in out[r["id"]]: out[r["id"]]["all"] = {"g": int(r["g"]), "min": round(num(r["min"])), "pts": round(num(r["pts40"]), 1), "reb": round(num(r["reb40"]), 1), "ast": round(num(r["ast40"]), 1), "tov": round(num(r["tov40"]), 1), "ts": round(num(r["ts"]), 1)}
open(d("site", "extras.js"), "w", encoding="utf-8").write("window.EXTRA = " + json.dumps(out, separators=(",", ":"), ensure_ascii=False) + ";\n")
print(f"Extras: {len(out)} prospects, {sum('last' in v for v in out.values())} with last season, {sum('top' in v for v in out.values())} with 3+ games against top-75 teams")
