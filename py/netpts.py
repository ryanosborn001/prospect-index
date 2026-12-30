"""College net points: every point of a team's margin is credited to somebody. Our own version, not ESPN's numbers.

  python3 py/netpts.py 2016 2017 ... 2027          -> data/netpts_<season>.csv
  python3 py/netpts.py 2026 --through 2025-12-21   -> data/netpts_2026_early.csv
  python3 py/netpts.py 2024 --halves               -> prints split-half reliability only
  python3 py/netpts.py 2024 --box                  -> data/netpts_box/: same rules without the play-by-play, for comparison

Follows ESPN's public explainer and Dean Oliver's published rule for dividing credit ("Piece of Harmony"): the harder a job, the more credit
for doing it and the less blame for failing. With p the usual chance of success, the one doing the job gets 1 - p/2 of the credit
when it works and (1 + p)/2 of the blame when it doesn't; the four teammates on the floor get the rest.
A possession starts worth V, the average points per possession; each event moves that value and the change is divided:
  made shot       points - V. p = usual FG% of that kind of shot (rim, other two, three). If assisted, the passer first takes p/2 (an easier shot
                  means the pass did more), then shooter and spacers divide the rest
  missed shot     -V, less the usual chance of an offensive rebound for that kind of shot: shooter and teammates
  free throws     points made - 0.44 V per attempt, plus the rebound chance on misses: all the shooter's
  turnover        -V; rebounds: the swing in value; steals and blocks: the value taken away; fouls: usual cost of the free throws they led to
Opponents' makes and unblocked misses, turnovers without a steal and team rebounds are shared by the whole team.
Sharing is by minutes in every season, because ESPN has no substitutions before 2025: who was really on the floor is not known.
Skill parts: every credit is also filed under one skill. Offence = rim + mid + three + pass + tov + ft + oreb + oth_o; defence = steal + dfg + foul + dreb
+ oth_d. oth_o and oth_d hold the shared part (spacing, team play) and the schedule adjustment. Extra, already counted inside the shot parts: putback,
fast (shots within 8 seconds of a defensive rebound or steal) and corner (2026 on: earlier seasons have few shot locations).
  python3 py/netpts.py --site                      -> data/netpts_site.json, with percentiles among Division I players (10+ minutes per team game)
Counts come from the box score; the play-by-play gives each player's own mix of shot kinds, assisted makes, passes and fouls (the average
mix in the few games without plays). In every game the credits add up to the margin. Last, a constant per possession moves each
team from its raw margin to its schedule-adjusted one (the rating BPM uses in features.py), half on offence and half on defence.
"""
import bisect, csv, datetime as dt, glob, gzip, json, math, os, re, sys
from collections import defaultdict
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from features import CNT, P, RIM, box_line, one_team, ratings, season_scores

ZONES = ("rim", "mid", "three")
OFF = ["rim", "mid", "three", "pass", "tov", "ft", "oreb", "oth_o"]; DEF = ["steal", "dfg", "foul", "dreb", "oth_d"]; EXTRA = ["putback", "fast", "corner"]
DRAFT = {2016: "2016-06-23", 2017: "2017-06-22", 2018: "2018-06-21", 2019: "2019-06-20", 2020: "2020-06-25", 2021: "2021-06-24", 2022: "2022-06-23",
         2023: "2023-06-22", 2024: "2024-06-26", 2025: "2025-06-25", 2026: "2026-06-24"}      # as in R/score_model.R
NET_AGE = 0.6                   # how much net points grow with age against BPM's curve; see R/test_netpts.R
SHOTS = {"JumpShot", "LayUpShot", "DunkShot", "TipShot", "Three Point Jump Shot"}
good = lambda p: 1 - p / 2      # share of the credit for a job done
bad = lambda p: (1 + p) / 2     # share of the blame for a job failed


def zone(p):
    return "three" if p["pts"] == 3 or "three point" in (p["text"] + " " + p["type"]).lower() else "rim" if p["type"] in RIM else "mid"


def secs(c):
    m, x = c.split(":") if ":" in c else (0, c)
    return 60 * int(m) + float(x)


def plays(d):
    """Per player: makes and misses by zone, assisted makes, assists by zone, free throws his fouls led to. Per league: rebound chances."""
    pl = defaultdict(lambda: defaultdict(float)); lg = defaultdict(float); miss = None; ps = d["plays"]; won = own = None      # won: ball taken by a team (team, half, clock); own: a player's offensive rebound
    for i, p in enumerate(ps):
        ty, a = p["type"], p["ath"]
        if ty in SHOTS and "free throw" not in p["text"].lower():
            z = zone(p); made = bool(p["score"]); lg[z + "_a"] += 1; lg[z + "_m"] += made; miss = None if made else (z, p["tm"])
            t = secs(p["clk"]); tags = []
            if p["type"] == "TipShot" or (own and a and own[0] == a[0] and own[1] == p["per"] and 0 <= own[2] - t <= 3): tags.append("putback")
            if won and won[0] == p["tm"] and won[1] == p["per"] and 0 <= won[2] - t <= 8: tags.append("fast")
            if z == "three" and p["x"] is not None and p["y"] is not None and abs(p["x"] - 25) >= 21 and p["y"] <= 5: tags.append("corner")
            won = own = None
            for g in tags if a else []: pl[a[0]][(g, z, "x" if not made else "a" if len(a) > 1 and "assist" in p["text"].lower() else "m")] += 1
            if a:
                pl[a[0]][z + ("_m" if made else "_x")] += 1
                if made and len(a) > 1 and "assist" in p["text"].lower():
                    pl[a[0]][z + "_astd"] += 1; pl[a[1]][z + "_ast"] += 1; lg[z + "_ast"] += 1
        elif ty == "MadeFreeThrow":
            miss = None if p["score"] else ("ft", p["tm"])
        elif ty == "Block Shot":
            if miss and miss[0] in ZONES: miss = ("blk", miss[1])
        elif ty in ("Offensive Rebound", "Defensive Rebound"):
            if miss and p["tm"]: lg[miss[0] + "_n"] += 1; lg[miss[0] + "_o"] += p["tm"] == miss[1]
            miss = None; won = (p["tm"], p["per"], secs(p["clk"])) if ty[0] == "D" else None; own = (a[0], p["per"], secs(p["clk"])) if a and ty[0] == "O" else None
        elif ty == "Steal":
            won = (p["tm"], p["per"], secs(p["clk"]))
        elif ty == "PersonalFoul" and p["tm"]:
            n = 0
            for q in ps[i + 1:i + 9]:
                if q["per"] != p["per"] or q["clk"] != p["clk"] or q["type"] in SHOTS: break
                if q["type"] == "PersonalFoul" and q["tm"] == p["tm"]: break
                if q["type"] == "MadeFreeThrow" and q["tm"] and q["tm"] != p["tm"] and "technical" not in q["text"].lower(): n += 1
            lg["pf_n"] += 1; lg["pf_ft"] += n
            if a: pl[a[0]]["pf_n"] += 1; pl[a[0]]["pf_ft"] += n
    return pl, lg


def load(season, teams, through):
    """Same games and clean-up as features.py; the plays are boiled down to counts as each file is read."""
    out, sc = [], []; L = defaultdict(float)
    for f in sorted(glob.glob(P("data", "raw", str(season), "*.json.gz")) + glob.glob(P("data", "models", "college_cache", "raw", str(season), "*.json.gz"))):
        d = json.load(gzip.open(f))
        if len(d["teams"]) != 2 or not all(t["id"] in teams for t in d["teams"]) or (through and (d["date"] or "")[:10] > through): continue
        sc.append({"teams": d["teams"], "neutral": d["neutral"]})
        one_team(d); tot = defaultdict(lambda: defaultdict(float)); lines = []
        for b in d["box"]:
            if b.get("dnp"): continue
            o = box_line(b["stats"])
            if o["min"] <= 0: continue
            lines.append((b["id"], b["name"], b["tm"], o))
            for k in CNT: tot[b["tm"]][k] += o[k]
        if len(tot) != 2: continue
        gmin = 200 + 25 * max(0, round((max(v["min"] for v in tot.values()) - 200) / 25))
        for tm, st in (d.get("tot") or {}).items():      # players ESPN leaves out count as one unlisted teammate
            if tm not in tot: continue
            o = box_line(st); o["min"] = gmin; o = {k: max(0.0, o[k] - tot[tm][k]) for k in CNT}
            if o["min"] < 5 or o["pts"] + o["fga"] <= 0: continue
            lines.append(("u" + tm, "Unlisted teammates", tm, o))
            for k in CNT: tot[tm][k] += o[k]
        pl, lg = plays(d)
        for k, v in lg.items(): L[k] += v
        out.append((d["id"], [t["id"] for t in d["teams"]], tot, lines, {k: dict(v) for k, v in pl.items()}))
    return out, sc, L


def poss_of(a, b): return 0.5 * ((a["fga"] - a["oreb"] + a["tov"] + .44 * a["fta"]) + (b["fga"] - b["oreb"] + b["tov"] + .44 * b["fta"]))


def values(G, L):
    """League averages, all from the season's own games"""
    T = defaultdict(float)
    for _, ids, tot, _, _ in G:
        for x, y in (ids, ids[::-1]):
            T["poss"] += poss_of(tot[x], tot[y])
            for k in CNT: T[k] += tot[x][k]
    x = {z: L[z + "_a"] - L[z + "_m"] for z in ZONES}; m2 = L["rim_m"] + L["mid_m"]; ast = sum(L[z + "_ast"] for z in ZONES)
    return {"V": T["pts"] / T["poss"], "orb": {z: L[z + "_o"] / L[z + "_n"] for z in ZONES + ("ft", "blk")}, "p": {z: L[z + "_m"] / L[z + "_a"] for z in ZONES},
            "ftp": T["ftm"] / T["fta"], "mix_m": {z: L[z + "_m"] / m2 for z in ("rim", "mid")}, "mix_x": {z: x[z] / (x["rim"] + x["mid"]) for z in ("rim", "mid")},
            "ast_mix": {z: L[z + "_ast"] / ast for z in ZONES}, "r": T["oreb"] / (T["oreb"] + T["dreb"]),
            "tov": T["tov"] / T["poss"], "stl": T["stl"] / T["poss"], "blk": T["blk"] / (T["fga"] - T["tpa"]), "pf": T["pf"] / T["poss"], "ft_per_pf": L["pf_ft"] / L["pf_n"]}


def credit(o, e, C, astd):
    """One player's credits in one game, by skill: his own, and what goes to the teammates on the floor with him. Also the full value of his shots."""
    V, orb, p = C["V"], C["orb"], C["p"]; e = e or {}; g = lambda k: e.get(k, 0.0); own = defaultdict(float); mates = defaultdict(float); shots = 0.0
    def give(key, v, share, to=None): own[key] += v * share; mates[to or key] += v * (1 - share)
    pts = {"rim": 2, "mid": 2, "three": 3}
    m2, x2 = o["fgm"] - o["tpm"], (o["fga"] - o["tpa"]) - (o["fgm"] - o["tpm"])
    n = g("rim_m") + g("mid_m"); mix = {z: g(z + "_m") / n for z in ("rim", "mid")} if n else C["mix_m"]
    for z, k in (("rim", m2 * mix["rim"]), ("mid", m2 * mix["mid"]), ("three", o["tpm"])):
        a = g(z + "_astd") / g(z + "_m") if g(z + "_m") else astd; shots += k * (pts[z] - V)
        give(z, k * (pts[z] - V) * (1 - a * p[z] / 2), good(p[z]), "oth_o")      # the passer's part is added on his own line
    n = g("rim_x") + g("mid_x"); mix = {z: g(z + "_x") / n for z in ("rim", "mid")} if n else C["mix_x"]
    for z, k in (("rim", x2 * mix["rim"]), ("mid", x2 * mix["mid"]), ("three", o["tpa"] - o["tpm"])): give(z, -k * V * (1 - orb[z]), bad(p[z]), "oth_o"); shots -= k * V * (1 - orb[z])
    n = sum(g(z + "_ast") for z in ZONES)
    own["pass"] += o["ast"] * sum((g(z + "_ast") / n if n else C["ast_mix"][z]) * (pts[z] - V) * p[z] / 2 for z in ZONES)
    own["ft"] += o["ftm"] - .44 * o["fta"] * V + .44 * (o["fta"] - o["ftm"]) * orb["ft"] * V
    give("tov", -o["tov"] * V, bad(1 - C["tov"]), "oth_o")
    give("oreb", o["oreb"] * V * (1 - C["r"]), good(C["r"]))
    give("dreb", o["dreb"] * V * C["r"], good(1 - C["r"]))
    give("steal", o["stl"] * V, good(C["stl"])); give("dfg", o["blk"] * V * (1 - orb["blk"]), good(C["blk"]))
    give("foul", -o["pf"] * (g("pf_ft") / g("pf_n") if g("pf_n") else C["ft_per_pf"]) * (C["ftp"] - .44 * V), bad(1 - C["pf"]))
    for (t, z, how), k in ((q, v) for q, v in e.items() if isinstance(q, tuple)):
        own[t] += k * (-V * (1 - orb[z]) * bad(p[z]) if how == "x" else (pts[z] - V) * (1 - p[z] / 2 * (how == "a")) * good(p[z]))
    return own, mates, shots


def season_table(G, C, R, keep=lambda i: True, box=False):
    A = defaultdict(lambda: defaultdict(float)); TT = defaultdict(lambda: defaultdict(float)); meta = {}; worst = 0.0; V, r = C["V"], C["r"]
    for i, (gid, ids, tot, lines, pl) in enumerate(G):
        if not keep(i): continue
        cr = {}
        for tm in ids:
            a = tot[tm]; astd = min(1.0, a["ast"] / a["fgm"]) if a["fgm"] else 0.0
            cr[tm] = [(l, *credit(l[3], None if box else pl.get(l[0]), C, astd)) for l in lines if l[2] == tm]
        for tm, opp in (ids, ids[::-1]):
            a, b, M = tot[tm], tot[opp], tot[tm]["min"]; poss = poss_of(a, b); add = 0.0
            given = {k: sum(c[1][k] + c[2][k] for c in cr[tm]) for k in OFF + DEF}
            # what the whole team shares: opponents' shooting, turnovers without a steal, rebounds the other side got, and the rest
            left = {"oreb": -b["dreb"] * V * r, "steal": b["tov"] * V - given["steal"], "dfg": -sum(c[3] for c in cr[opp]) - given["dfg"], "dreb": -b["oreb"] * V * (1 - r)}
            left["oth_o"] = a["pts"] - V * poss - sum(given[k] for k in OFF) - left["oreb"]
            left["oth_d"] = V * poss - b["pts"] - sum(given[k] for k in DEF) - left["steal"] - left["dfg"] - left["dreb"]
            S = {k: sum(c[2][k] / (M - c[0][3]["min"]) for c in cr[tm]) for k in OFF + DEF}
            for (pid, name, _, o), own, mates, _ in cr[tm]:
                x = A[pid]; meta[pid] = (name, tm); mi = o["min"]; q = poss * 5 * mi / M
                for k in OFF + DEF: v = own[k] + mi * (S[k] - mates[k] / (M - mi)) + left.get(k, 0.0) * mi / M; x[k] += v; add += v
                for k in EXTRA: x[k] += own[k]
                x["poss"] += q; x["min"] += mi; x["g"] += 1; x["p@" + tm] += q
            worst = max(worst, abs(add - (a["pts"] - b["pts"])))
            t = TT[tm]; t["g"] += 1; t["poss"] += poss; t["m"] += a["pts"] - b["pts"]
    gap = {tm: (R.get(tm, 0.0) * 100 / (t["poss"] / t["g"]) - 100 * t["m"] / t["poss"]) / 5 for tm, t in TT.items()}   # per 100, per player
    rows = []
    for pid, x in A.items():
        k = 100 / x["poss"]; adj = sum(v * gap[key[2:]] for key, v in x.items() if key.startswith("p@")) / x["poss"]
        sk = {q: x[q] * k + (adj / 2 if q in ("oth_o", "oth_d") else 0) for q in OFF + DEF + EXTRA}; on, dn = sum(sk[q] for q in OFF), sum(sk[q] for q in DEF)
        rows.append({"id": pid, "name": meta[pid][0], "tm": meta[pid][1], "g": int(x["g"]), "min": round(x["min"], 1), "poss": round(x["poss"], 1), "tg": int(TT[meta[pid][1]]["g"]),
                     "onet": round(on, 3), "dnet": round(dn, 3), "net": round(on + dn, 3), "tot": round((on + dn) / k, 2), "adj": round(adj, 3), **{q: round(v, 3) for q, v in sk.items()}})
    return rows, TT, worst


def cor(u, v):
    n = len(u); mu, mv = sum(u) / n, sum(v) / n
    return sum((x - mu) * (y - mv) for x, y in zip(u, v)) / (sum((x - mu) ** 2 for x in u) * sum((y - mv) ** 2 for y in v)) ** .5


def main(season, through=None, halves=False, box=False):
    teams = json.load(open(P("data", "teams.json")))
    G, sc, L = load(season, teams, through)
    R, _ = ratings(season_scores(season, teams, sc)); C = values(G, L)
    if halves:      # odd and even games of each team's schedule, in date order (game files are in ESPN id order)
        a, b = ({r["id"]: r for r in season_table(G, C, R, lambda i: i % 2 == h)[0] if r["min"] >= 250} for h in (0, 1)); ids = sorted(set(a) & set(b))
        print(season, "split halves, 250+ minutes in each:", len(ids), {k: round(cor([a[i][k] for i in ids], [b[i][k] for i in ids]), 2) for k in ("onet", "dnet", "net")}); return
    rows, TT, worst = season_table(G, C, R, box=box)
    s = defaultdict(float)      # check: teammates' values add up to the schedule-adjusted margin (transfers' other teams aside)
    for r in rows: s[r["tm"]] += r["tot"]
    off = sorted(abs(100 * s[t] / x["poss"] - R.get(t, 0.0) * 100 / (x["poss"] / x["g"])) for t, x in TT.items() if x["g"] >= 5)
    rows = [r for r in rows if r["min"] >= 40 and not r["id"].startswith("u")]
    os.makedirs(P("data", "netpts_box"), exist_ok=True)
    with open(P("data", *(["netpts_box"] if box else []), f"netpts_{season}{'_early' if through else ''}.csv"), "w", newline="") as h:
        w = csv.DictWriter(h, fieldnames=["id", "season", "name", "tm", "g", "min", "poss", "tg", "onet", "dnet", "net", "tot", "adj"] + OFF + DEF + EXTRA); w.writeheader()
        w.writerows({**r, "season": season, "corner": r["corner"] if season >= 2026 and not box else ""} for r in rows)
    f = lambda d: " ".join(f"{k} {v:.2f}" for k, v in d.items())
    print(f"{season}: {len(G)} games ({sum(1 for g in G if not g[4])} without plays), {len(rows)} players | V {C['V']:.3f} | FG% {f(C['p'])} | off. rebound chance {f(C['orb'])} | FT per foul {C['ft_per_pf']:.2f} | "
          f"game sums off by at most {worst:.4f}, team sums by {off[-1]:.3f} per 100 (median {off[len(off) // 2]:.4f})")


def growth(a):
    """BPM's aging curve from draft-night age to 22, as in R/score_model.R"""
    step = {18: 2.07, 19: 1.69, 20: 1.35, 21: 1.06, 22: .80, 23: .57, 24: .38, 25: .22, 26: .08, 27: -.04}; lo, hi, g = min(a, 22), max(a, 22), 0.0
    while lo < hi - 1e-9: n = min(hi, int(lo) + 1); g += (n - lo) * step[min(27, max(18, int(lo)))]; lo = n
    return g if a <= 22 else -g


def site(season=2027):
    rd = lambda f: {r["id"]: r for r in csv.DictReader(open(f, encoding="utf-8"))}
    num = lambda x: float(x) if x not in (None, "", "NA") else None
    N, F = rd(P("data", f"netpts_{season}.csv")), rd(P("data", f"features_{season}.csv")); keys = OFF + DEF + EXTRA
    pool = [i for i, r in N.items() if float(r["min"]) >= 10 * float(r["tg"])]
    get = {**{k: (lambda i, k=k: num(N[i][k])) for k in keys + ["net", "onet", "dnet"]}, "usg": lambda i: num(F[i]["usg"]), "self": lambda i: num(F[i]["unast_pct"])}
    ref = {k: sorted(v for v in (f(i) for i in pool) if v is not None) for k, f in get.items()}
    def pct(k, v):
        if v is None: return None
        r = ref[k]; return min(99, max(1, round(100 * (bisect.bisect_left(r, v) + bisect.bisect_right(r, v)) / 2 / len(r))))
    # uniqueness: average distance to the ten nearest Division I players over the skill parts, usage and self-created share, each in standard deviations
    U = [k for k in OFF + DEF if not k.startswith("oth")] + ["usg", "self"]; ms = {k: (sum(ref[k]) / len(ref[k]), (sum((x - sum(ref[k]) / len(ref[k])) ** 2 for x in ref[k]) / len(ref[k])) ** .5) for k in U}
    vec = lambda i: tuple(0.0 if get[k](i) is None else (get[k](i) - ms[k][0]) / ms[k][1] for k in U); X = {i: vec(i) for i in pool}
    def alone(i): v = vec(i); return sum(sorted(math.dist(v, x) for j, x in X.items() if j != i)[:10]) / 10
    ref["uniq"] = sorted(alone(i) for i in pool)
    r2 = lambda v: None if v is None else round(v, 2) + 0.0
    main5 = lambda r, age: {**{k: r2(num(r[k])) for k in ("onet", "dnet", "net")}, "net_aa": r2(float(r["net"]) + NET_AGE * growth(age)) if age is not None else None, "tot": r2(num(r["tot"]))}
    out = {}
    for b in csv.DictReader(open(P("data", "prospects_out.csv"), encoding="utf-8")):
        i = b["id"]
        if i not in N: continue
        ok = float(N[i]["min"]) >= 100      # no percentiles on less than 100 minutes
        out[i] = {**main5(N[i], num(b["age"])), "skills": {k: [r2(get[k](i)), pct(k, get[k](i)) if ok else None] for k in keys},
                  "pct": {**{k: pct(k, get[k](i)) if ok else None for k in ("net", "onet", "dnet", "usg", "self")}, "uniq": pct("uniq", alone(i)) if ok else None}, "pos": r2(num(F[i].get("pos_est")))}
    # past draftees: values only, no percentiles (before 2026 only the games of teams with a draftee are on file, not all of Division I)
    past = {}; S = json.loads(re.sub(r"^window\.SCORE = |;\s*$", "", open(P("site", "score.js"), encoding="utf-8").read())); dob = {}; T = {}
    for y in range(2016, season):
        T[y] = rd(P("data", f"netpts_{y}.csv"))
        for q in json.load(open(P("data", f"draft_{y}.json")))["picks"]: dob[y, q["overall"]] = (q.get("id"), q.get("dob"))
    for a in S["past"]:
        r = T[a.get("season", a["draft"])].get(a["id"])
        if not r: continue
        age = a.get("age"); i, bd = dob.get((a["draft"], a["pick"]), (None, None))
        if i == a["id"] and bd: age = (dt.date.fromisoformat(DRAFT[a["draft"]]) - dt.date.fromisoformat(bd[:10])).days / 365.25
        past[a["id"]] = {**main5(r, age), "skills": {k: [r2(num(r[k])), None] for k in keys if num(r[k]) is not None}}
    games = json.load(open(P("data", f"games_{season}.json")))
    J = {"asof": max(g["date"] for i, g in games.items() if os.path.exists(P("data", "raw", str(season), i + ".json.gz"))), "players": out, "past": past,
         "avg": {k: r2(sum(ref[k]) / len(ref[k])) for k in ["onet", "dnet", "net"] + keys}, "pool": {"n": len(pool), "min_per_team_game": 10}, "adds": {"onet": OFF, "dnet": DEF}, "overlap": EXTRA}
    json.dump(J, open(P("data", "netpts_site.json"), "w"), separators=(",", ":"))
    # the same for the site, values and percentiles as plain lists: onet, dnet, net, net_aa, tot | pct of onet, dnet, net, usage, self-created, uniqueness | position | skills in KS order
    KS = ["rim", "mid", "three", "corner", "fast", "pass", "tov", "ft", "putback", "oreb", "dreb", "steal", "foul", "dfg"]
    pack = lambda x: [[x[k] for k in ("onet", "dnet", "net", "net_aa", "tot")], [(x.get("pct") or {}).get(k) for k in ("onet", "dnet", "net", "usg", "self", "uniq")], x.get("pos"), [x["skills"][k][0] if k in x["skills"] else None for k in KS], [x["skills"][k][1] if k in x["skills"] else None for k in KS]]
    W = {"asof": J["asof"], "pool": J["pool"], "k": KS, "p27": {i: pack(x) for i, x in out.items()}, "past": {i: pack(x) for i, x in past.items()}}
    open(P("site", "netpts.js"), "w").write("window.NETPTS = " + json.dumps(W, separators=(",", ":")) + ";\n")
    print(f"netpts_site.json: {len(out)} prospects, {len(past)} past picks, percentiles among {len(pool)} players, games to {J['asof']}")


if __name__ == "__main__":
    a = sys.argv[1:]
    if "--site" in a: site()
    elif "--through" in a: main(int(a[0]), a[a.index("--through") + 1])
    else:
        for s in a:
            if s.isdigit(): main(int(s), halves="--halves" in a, box="--box" in a)
