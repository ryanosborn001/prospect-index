"""Box-score and play-by-play features for every player in a season, for the Projected RAPM model.

  python3 py/features.py 2016 2017 ... 2027     -> data/features_<season>.csv

Same formulas for past seasons (no substitution data) and this one, so everything is comparable:
team-share stats use the player's minutes share of his team's games (Basketball-Reference style).
Only games between two Division I teams count. Opponent strength comes from a margin rating of every
D-I team that season (home court and neutral sites accounted for, margins capped at 25).
"""
import csv, glob, gzip, json, os, sys
from collections import Counter, defaultdict

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
P = lambda *a: os.path.join(ROOT, *a)
RIM = {"LayUpShot", "DunkShot", "TipShot"}
BOX = {"minutes": "min", "points": "pts", "rebounds": "reb", "assists": "ast", "turnovers": "tov", "steals": "stl", "blocks": "blk",
       "offensiveRebounds": "oreb", "defensiveRebounds": "dreb", "fouls": "pf",
       "MIN": "min", "PTS": "pts", "REB": "reb", "AST": "ast", "TO": "tov", "STL": "stl", "BLK": "blk", "OREB": "oreb", "DREB": "dreb", "PF": "pf"}
PAIRS = {"fieldGoalsMade-fieldGoalsAttempted": ("fgm", "fga"), "threePointFieldGoalsMade-threePointFieldGoalsAttempted": ("tpm", "tpa"),
         "freeThrowsMade-freeThrowsAttempted": ("ftm", "fta"), "FG": ("fgm", "fga"), "3PT": ("tpm", "tpa"), "FT": ("ftm", "fta")}
CNT = ["min", "pts", "fgm", "fga", "tpm", "tpa", "ftm", "fta", "oreb", "dreb", "ast", "tov", "stl", "blk", "pf"]


# BPM 2.0 box-score coefficients (Daniel Myers / Basketball-Reference), point guard -> centre, per 100 team possessions
BPM_CF = {"pts": (0.860, 0.860), "fga": (-0.560, -0.780), "fta": (-0.246, -0.343), "tpm": (0.389, 0.389), "ast": (0.580, 1.034),
          "tov": (-0.964, -0.964), "oreb": (0.613, 0.181), "dreb": (0.116, 0.181), "stl": (1.369, 1.008), "blk": (1.327, 0.703), "pf": (-0.367, -0.367)}
OBPM_CF = {"pts": (0.605, 0.605), "fga": (-0.330, -0.472), "fta": (-0.145, -0.201), "tpm": (0.477, 0.477), "ast": (0.476, 0.476),
           "tov": (-0.579, -0.882), "oreb": (0.606, 0.422), "dreb": (-0.112, 0.103), "stl": (0.177, 0.294), "blk": (0.725, 0.097), "pf": (-0.439, -0.439)}


def num(x):
    try: return float(x)
    except (TypeError, ValueError): return 0.0


def box_line(st):
    o = {k: 0.0 for k in CNT}
    for k, v in st.items():
        if k in BOX: o[BOX[k]] = num(v)
        elif k in PAIRS and isinstance(v, str) and "-" in v:
            a, b = v.split("-")[:2]; o[PAIRS[k][0]] = num(a); o[PAIRS[k][1]] = num(b)
    return o


def one_team(d):
    """In a few games ESPN lists players under both teams: keep each once, on the team his plays belong to. Returns True if anything was dropped"""
    cnt = Counter(b["id"] for b in d["box"])
    if max(cnt.values(), default=0) < 2: return False
    votes = defaultdict(Counter)
    for p in d["plays"]:
        for a in p["ath"][:2]:      # the scorer, and the assister, who is credited to the same team
            if p["tm"]: votes[a][p["tm"]] += 1
    keep, done = [], set()
    for b in d["box"]:
        v = votes.get(b["id"])
        if cnt[b["id"]] > 1 and ((v and v.most_common(1)[0][0] != b["tm"]) or b["id"] in done): continue
        done.add(b["id"]); keep.append(b)
    d["box"] = keep; return True


def ratings(games):
    """Margin rating per team: margin = r_home - r_away + hca (0 at neutral sites), capped at +-25."""
    r = defaultdict(float); hca = 3.0
    G = [(g["h"], g["a"], max(-25, min(25, g["hs"] - g["as"])), g["neutral"]) for g in games]
    by = defaultdict(list)
    for i, (h, a, m, n) in enumerate(G): by[h].append(i); by[a].append(i)
    for _ in range(60):
        for t, ix in by.items():
            s = 0.0
            for i in ix:
                h, a, m, n = G[i]; adj = 0 if n else hca
                s += (m - adj + r[a]) if t == h else (-(m - adj) + r[h])
            r[t] = s / len(ix)
        mu = sum(r.values()) / len(r)
        for t in r: r[t] -= mu
        res = [m - (r[h] - r[a]) for h, a, m, n in G if not n]
        hca = sum(res) / len(res) if res else 3.0
    return dict(r), hca


def season_scores(season, teams, raw_games):
    f = P("data", "hist", f"scores_{season}.json")
    if os.path.exists(f):
        return [g for g in json.load(open(f)) if g["d1"]]
    out = []  # this season and last: every D-I game is downloaded, so take scores from the games
    for d in raw_games:
        t = {("h" if x["home"] else "a"): x for x in d["teams"]}
        if "h" in t and "a" in t and t["h"].get("score") and t["a"].get("score"):
            out.append({"h": t["h"]["id"], "a": t["a"]["id"], "hs": int(t["h"]["score"]), "as": int(t["a"]["score"]), "neutral": d["neutral"]})
    return out


def main(season, through=None):
    teams = json.load(open(P("data", "teams.json")))
    files = glob.glob(P("data", "raw", str(season), "*.json.gz")) + glob.glob(P("data", "models", "college_cache", "raw", str(season), "*.json.gz"))   # the second folder: games added later (Melton's 2016-17 USC season)
    games = [json.load(gzip.open(f)) for f in files]
    games = [d for d in games if len(d["teams"]) == 2 and all(t["id"] in teams for t in d["teams"]) and (not through or (d["date"] or "")[:10] <= through)]
    R, hca = ratings(season_scores(season, teams, games))
    A = defaultdict(lambda: defaultdict(float)); meta = {}
    TT = defaultdict(lambda: defaultdict(float))
    for d in games:
        one_team(d); tm_tot = defaultdict(lambda: defaultdict(float)); lines = []
        for b in d["box"]:
            if b.get("dnp"): continue
            o = box_line(b["stats"])
            if o["min"] <= 0: continue
            lines.append((b, o))
            for k in CNT: tm_tot[b["tm"]][k] += o[k]
        ids = [t["id"] for t in d["teams"]]
        if len(tm_tot) != 2: continue
        # players ESPN leaves out of a past box score count as one unlisted teammate (py/fix_box.py saved the team totals)
        gmin = 200 + 25 * max(0, round((max(v["min"] for v in tm_tot.values()) - 200) / 25))
        for tm, st in (d.get("tot") or {}).items():
            if tm not in tm_tot: continue
            o = box_line(st); o["min"] = gmin; o = {k: max(0.0, o[k] - tm_tot[tm][k]) for k in CNT}
            if o["min"] < 5 or o["pts"] + o["fga"] <= 0: continue
            lines.append(({"id": "u" + tm, "name": "Unlisted teammates", "tm": tm}, o))
            for k in CNT: tm_tot[tm][k] += o[k]
        for tm in ids:
            opp = ids[1] if ids[0] == tm else ids[0]; a, b = tm_tot[tm], tm_tot[opp]
            TT[tm]["g"] += 1; TT[tm]["min"] += a["min"]; TT[tm]["pts"] += a["pts"]; TT[tm]["opts"] += b["pts"]
            TT[tm]["poss"] += 0.5 * ((a["fga"] - a["oreb"] + a["tov"] + .44 * a["fta"]) + (b["fga"] - b["oreb"] + b["tov"] + .44 * b["fta"]))
        # shots from the play-by-play
        sh = defaultdict(lambda: defaultdict(float))
        for p in d["plays"]:
            if not p["shot"] or not p["ath"] or "free throw" in p["text"].lower() or p["type"] in ("MadeFreeThrow", "MissedFreeThrow"): continue
            a = p["ath"][0]; made = bool(p["score"])
            z = "three" if p["pts"] == 3 or "three point" in (p["text"] + " " + p["type"]).lower() else "rim" if p["type"] in RIM else "mid"
            s = sh[a]; s[z + "_a"] += 1; s[z + "_m"] += made
            if made and len(p["ath"]) > 1 and "assist" in p["text"].lower(): s["astd"] += 1; s[z + "_astd"] += 1
            if p["type"] == "DunkShot": s["dunk_a"] += 1; s["dunk_m"] += made
        for b, o in lines:
            tm = b["tm"]; opp = ids[1] if ids[0] == tm else ids[0]
            x = A[b["id"]]; meta[b["id"]] = (b["name"], tm)
            x["g"] += 1
            for k in CNT: x[k] += o[k]; x["t_" + k] += tm_tot[tm][k]; x["o_" + k] += tm_tot[opp][k]
            for k, v in sh.get(b["id"], {}).items(): x[k] += v
            x["sos_w"] += o["min"] * R.get(opp, 0.0); x["tm_w"] += o["min"] * R.get(tm, 0.0)
    dv = lambda a, b: a / b if b > 0 else None
    rows = []
    for pid, x in A.items():
        m = x["min"]
        if m < 40: continue
        tmf = dv(x["t_min"], 5); share = dv(m, tmf)
        poss = lambda p: x[p + "fga"] - x[p + "oreb"] + x[p + "tov"] + 0.44 * x[p + "fta"]
        tposs, oposs = poss("t_"), poss("o_")
        pa = x["rim_a"] + x["mid_a"] + x["three_a"]
        r = {"id": pid, "name": meta[pid][0], "tm": meta[pid][1], "season": season, "g": int(x["g"]), "min": round(m, 1),
             "mpg": dv(m, x["g"]), "min_share": share,
             "usg": 100 * dv((x["fga"] + .44 * x["fta"] + x["tov"]) * tmf, m * (x["t_fga"] + .44 * x["t_fta"] + x["t_tov"])),
             "ts": 100 * dv(x["pts"], 2 * (x["fga"] + .44 * x["fta"])) if x["fga"] + x["fta"] > 0 else None,
             "ast_pct": 100 * dv(x["ast"], share * x["t_fgm"] - x["fgm"]) if share and share * x["t_fgm"] - x["fgm"] > 0 else None,
             "tov_pct": 100 * dv(x["tov"], x["fga"] + .44 * x["fta"] + x["tov"]) if x["fga"] + x["fta"] + x["tov"] > 0 else None,
             "ftr": 100 * dv(x["fta"], x["fga"]) if x["fga"] else None, "tpar": 100 * dv(x["tpa"], x["fga"]) if x["fga"] else None,
             "stl_pct": 100 * dv(x["stl"] * tmf, m * oposs), "blk_pct": 100 * dv(x["blk"] * tmf, m * (x["o_fga"] - x["o_tpa"])),
             "oreb_pct": 100 * dv(x["oreb"] * tmf, m * (x["t_oreb"] + x["o_dreb"])), "dreb_pct": 100 * dv(x["dreb"] * tmf, m * (x["t_dreb"] + x["o_oreb"])),
             "rim_rate": 100 * dv(x["rim_a"], pa) if pa else None, "rim_pct": 100 * dv(x["rim_m"], x["rim_a"]) if x["rim_a"] else None,
             "mid_rate": 100 * dv(x["mid_a"], pa) if pa else None, "mid_pct": 100 * dv(x["mid_m"], x["mid_a"]) if x["mid_a"] else None,
             "tp_pct": 100 * dv(x["tpm"], x["tpa"]) if x["tpa"] else None, "ft_pct": 100 * dv(x["ftm"], x["fta"]) if x["fta"] else None,
             "tpa100": 100 * dv(x["tpa"], tposs * share) if share else None,
             "unast_pct": 100 * (1 - dv(x["astd"], x["rim_m"] + x["mid_m"] + x["three_m"])) if x["rim_m"] + x["mid_m"] + x["three_m"] else None,
             "dunk40": 40 * dv(x["dunk_m"], m),
             "pts40": 40 * x["pts"] / m, "reb40": 40 * (x["oreb"] + x["dreb"]) / m, "ast40": 40 * x["ast"] / m, "stl40": 40 * x["stl"] / m,
             "blk40": 40 * x["blk"] / m, "pf40": 40 * x["pf"] / m, "tov40": 40 * x["tov"] / m,
             "fta": x["fta"], "tpa": x["tpa"], "fga": x["fga"], "rim_a": x["rim_a"],
             "sos": dv(x["sos_w"], m), "team_rtg": dv(x["tm_w"], m)}
        # BPM 2.0 form: box stats per 100 team possessions on court, coefficients blended between point guard (1)
        # and centre (5) by an estimated position; team adjustment below
        onp = tposs * share if share else 0
        if onp > 0:
            c = {k: 100 * x[k] / onp for k in ("pts", "fga", "fta", "tpm", "ast", "tov", "oreb", "dreb", "stl", "blk", "pf")}
            trb = ((r["oreb_pct"] or 0) + (r["dreb_pct"] or 0)) / 2
            pos = min(5.0, max(1.0, 2.1 + 0.115 * trb + 0.10 * (r["blk_pct"] or 0) - 0.06 * (r["ast_pct"] or 0)))
            t = (pos - 1) / 4
            def lin(cf): return sum(((1 - t) * a + t * b) * c[k] for k, (a, b) in cf.items())
            r["bpm_raw"] = lin(BPM_CF); r["obpm_raw"] = lin(OBPM_CF); r["pos_est"] = round(pos, 2)
        rows.append({k: (round(v, 4) if isinstance(v, float) else v) for k, v in r.items()})
    # team adjustment: minutes-weighted BPM of each team's players adds up to its schedule-adjusted margin per 100
    # (OBPM to its points per 100 vs the D-I average, plus half of the adjustment). What the adjustment adds or takes away, for opponents and
    # for the 25-point cap, is shared evenly by offence and defence: until 25 Dec 2026 all of it landed on DBPM. A constant per team, as in BPM
    lg_ppp = sum(t["pts"] for t in TT.values()) / max(1, sum(t["poss"] for t in TT.values()))
    raw_sum = defaultdict(lambda: [0.0, 0.0, 0.0])
    for r in rows:
        if "bpm_raw" in r and r["tm"] in TT:
            sh5 = r["min"] / (TT[r["tm"]]["min"] / 5); a = raw_sum[r["tm"]]; a[0] += r["bpm_raw"] * sh5; a[1] += r["obpm_raw"] * sh5; a[2] += sh5
    for r in rows:
        tt = TT.get(r["tm"])
        if "bpm_raw" not in r or not tt or tt["poss"] <= 0: continue
        ppg = tt["poss"] / tt["g"]; net = R.get(r["tm"], 0.0) * 100 / ppg
        off = 100 * tt["pts"] / tt["poss"] - 100 * lg_ppp + (net - 100 * (tt["pts"] - tt["opts"]) / tt["poss"]) / 2
        a = raw_sum[r["tm"]]; n5 = max(a[2], 1e-9)
        r["bpm"] = round(r["bpm_raw"] + (net - a[0]) / n5, 3)
        r["obpm"] = round(r["obpm_raw"] + (off - a[1]) / n5, 3)
        r["dbpm"] = round(r["bpm"] - r["obpm"], 3)
    rows = [{k: v for k, v in r.items() if k not in ("bpm_raw", "obpm_raw")} for r in rows]
    rows = [r for r in rows if not r["id"].startswith("u")]
    cols = list(dict.fromkeys(k for r in rows for k in r))
    with open(P("data", f"features_{season}{'_early' if through else ''}.csv"), "w") as f:
        w = csv.DictWriter(f, fieldnames=cols); w.writeheader(); w.writerows(rows)
    print(f"{season}: {len(games)} games, {len(rows)} players, {len(R)} rated teams, home court {hca:+.1f}")


if __name__ == "__main__":
    a = sys.argv[1:]
    if "--through" in a:  # python3 py/features.py 2026 --through 2025-12-21  -> features_2026_early.csv
        main(int(a[0]), a[a.index("--through") + 1])
    else:
        for s in a: main(int(s))
