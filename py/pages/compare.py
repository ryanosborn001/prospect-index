"""Draft room page -> data/scout/compare.json.
How many chances sit behind each college rate (shots, plays, possessions), plus what the page needs to tell a real gap from luck:
  k    chances at which half of what you see is the player and half is luck (fitted on 2025-26, December against the rest of the season)
  mu   average on the 75 best Division I teams this season, weighted by chances
  sd   how far players on those teams really differ, once luck is taken out: sqrt(mean of w*(x-mu)^2), w = n/(n+k)
The figures shown on the page come from the site's own files, so they match the profiles."""
import csv, json, math, os, sys
from collections import defaultdict
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."); d = lambda *a: os.path.join(ROOT, *a)
OUT = d("data", "scout", "compare.json")
# stat on the site: chances needed (k)
K = {"ts": 233, "ftr": 54, "rim_pct": 66, "mid_pct": 131, "tp_pct": 330, "ft_pct": 26, "ast_pct": 27, "tov_pct": 107, "stl_pct": 529, "blk_pct": 68, "oreb_pct": 51, "dreb_pct": 71, "pf40": 188, "bpm": 275}
num = lambda x: float(x) if x not in ("", None, "NA") else 0.0
COLS = ("fga", "fta", "ast", "tov", "fgm", "t_fgm", "rim_a", "mid_a", "three_a", "o_2pa", "t_oreb", "t_dreb", "o_oreb", "o_dreb", "poss_o", "poss_d")


def chances(t):
    """chances behind each rate, from a player's summed counts (team counts are while he is on court)"""
    ts = t["fga"] + .44 * t["fta"]
    return {"ts": ts, "ftr": t["fga"], "rim_pct": t["rim_a"], "mid_pct": t["mid_a"], "tp_pct": t["three_a"], "ft_pct": t["fta"], "ast_pct": max(0, t["t_fgm"] - t["fgm"]), "tov_pct": ts + t["tov"],
            "stl_pct": t["poss_d"], "blk_pct": t["o_2pa"], "oreb_pct": t["t_oreb"] + t["o_dreb"], "dreb_pct": t["t_dreb"] + t["o_oreb"], "pf40": t["poss_d"], "bpm": (t["poss_o"] + t["poss_d"]) / 2}


def main():
    ids = {r["id"] for r in csv.DictReader(open(d("data", "prospects_out.csv"), encoding="utf-8")) if r["id"]}
    feat = {r["id"]: r for r in csv.DictReader(open(d("data", "features_2027.csv"), encoding="utf-8"))}
    rt = {r["tm"]: num(r["team_rtg"]) for r in feat.values() if r["team_rtg"] not in ("", "NA")}; top = set(sorted(rt, key=lambda t: -rt[t])[:75])
    S = defaultdict(lambda: dict.fromkeys(COLS, 0.0)); T = defaultdict(lambda: [0, 0.0]); G = defaultdict(int); last = ""
    with open(d("data", "pgames_2027.csv"), encoding="utf-8") as f:
        for r in csv.DictReader(f):
            i = r["id"]; q = feat.get(i)
            if not q or i not in ids and (q["tm"] not in top or num(q["min"]) < 100): continue
            s = S[i]
            for c in COLS: s[c] += num(r[c])
            if num(r["box_min"]) > 0:
                G[i] += 1; last = max(last, r["date"])
                if r["opp"] in top: T[i][0] += 1; T[i][1] += num(r["box_min"])
    pool = [i for i in S if feat[i]["tm"] in top and num(feat[i]["min"]) >= 100]
    if len(pool) < 300 or len(ids) < 40: sys.exit(f"compare: only {len(pool)} players on strong teams and {len(ids)} prospects, keeping the old file")
    N = {i: chances(s) for i, s in S.items()}; rule = {}
    for k, kk in K.items():
        v = [(num(feat[i][k]), N[i][k]) for i in pool if feat[i].get(k) not in ("", None, "NA") and N[i][k] > 0]
        mu = sum(x * n for x, n in v) / sum(n for _, n in v); sd = math.sqrt(sum(n / (n + kk) * (x - mu) ** 2 for x, n in v) / len(v))
        rule[k] = {"k": kk, "mu": round(mu, 3), "sd": round(sd, 3)}
    for i in ids & S.keys():  # shot counts exactly as the profiles have them
        r = feat[i]; n = N[i]; n["tp_pct"], n["ft_pct"], n["ftr"], n["rim_pct"] = (num(r[c]) for c in ("tpa", "fta", "fga", "rim_a"))
        n["mid_pct"] = num(r["mid_rate"]) * (num(r["rim_a"]) / num(r["rim_rate"]) if num(r["rim_rate"]) else num(r["fga"]) / 100); n["ts"] = n["ftr"] + .44 * n["ft_pct"]
    made = lambda i, k: [round(round(N[i][k]) * num(feat[i][k]) / 100), round(N[i][k])]
    P = {i: {"n": {k: round(v) for k, v in N[i].items()}, "rim": made(i, "rim_pct"), "mid": made(i, "mid_pct"), "g": G[i], "top": [T[i][0], round(T[i][1])]} for i in sorted(ids) if i in S}
    os.makedirs(os.path.dirname(OUT), exist_ok=True); tmp = f"{OUT}.{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8") as f: json.dump({"through": last, "pool": len(pool), "rule": rule, "p": P}, f, separators=(",", ":"))
    os.replace(tmp, OUT); print(f"compare: {len(P)} prospects, rule from {len(pool)} players on the top 75 teams, through {last}, {os.path.getsize(OUT) // 1024} KB")


if __name__ == "__main__": main()
