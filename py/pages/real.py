"""What's real: each prospect's college stats next to a forecast that allows for how few attempts they rest on.

  python3 py/pages/real.py         data/scout/real.json, from this season's and last season's player-games (part of the daily update)
  python3 py/pages/real.py --fit   data/scout/real_fit.csv, the fixed numbers and their tests (past seasons only, so once is enough)

forecast = (made + W * made last season + K * average) / (attempts + W * attempts last season + K)
average  = rest-of-season level of rotation players of his height on the 75 best teams, 2025-26. This beat the Division I average and the
           plain top-75 average on 2025-26 and on the 2016-2025 draftees; adding team strength, or a bonus for being a prospect, added nothing steady.
K        = the attempts at which half of the gap from average holds, fitted from 23 December to the rest of 2025-26 on the same players.
W        = what an attempt last season is worth. Fitted on 2025-26 to 2026-27, then checked on returning players in 2025-26.
3P%      = its own formula (shrunk 3P%, FT% and 3PA per 100). Last season's threes are left out: they helped one season and hurt the other.
range    = 80% range for his true level. Checked by adding the luck in the later attempts and counting how many later results fell inside.
Big board rank is not used anywhere."""
import csv, gzip, json, math, os, sys
from collections import defaultdict
ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")); d = lambda *a: os.path.join(ROOT, "data", *a)
FIT, OUT = d("scout", "real_fit.csv"), d("scout", "real.json"); Q80 = 1.2816
CF = {"pts": (.860, .860), "fga": (-.560, -.780), "fta": (-.246, -.343), "tpm": (.389, .389), "ast": (.580, 1.034), "tov": (-.964, -.964),
      "oreb": (.613, .181), "dreb": (.116, .181), "stl": (1.369, 1.008), "blk": (1.327, .703), "pf": (-.367, -.367)}  # BPM_CF in py/features.py
W = {"ts": .55, "ft": .5, "rim": .5, "two": .6, "mid": .5, "usg": .05, "tpr": .1, "rimr": .12, "ftr": .5, "ast": .15, "tov": .6, "orb": .35, "drb": .35, "stl": .4, "blk": .4, "pf": .15, "bpm": .6, "tp": 0}
STATS = ["bpm", "ts", "two", "rim", "mid", "tp", "ft", "usg", "ast", "tov", "tpr", "rimr", "ftr", "orb", "drb", "stl", "blk", "pf"]
NEED = "min pts fgm fga tpm tpa ftm fta oreb dreb ast tov stl blk pf t_min t_fgm t_fga t_fta t_oreb t_dreb t_tov o_fga o_tpa o_oreb o_dreb o_tov o_fta rim_a rim_m mid_a mid_m three_a".split()
B3 = (.215, .372, 200, .342, .114, .0206)  # 3P%: start, weight on his own shrunk 3P%, its attempts, its average, FT%, log of 3PA per 100


def num(s):
    try: return float(s)
    except (TypeError, ValueError): return None


def inches(s):
    try: a, b = s.split("-"); return 12 * int(a) + float(b)
    except (AttributeError, ValueError): return None


def games(season, ids=None):
    """One dict per player-game, streamed. ids = only these players."""
    with gzip.open(d("models", "college_cache", f"pg_{season}.csv.gz"), "rt", encoding="utf-8") as f:
        rd = csv.reader(f); h = next(rd); ix = [(k, h.index(k)) for k in NEED]; tx = [(k, h.index(k)) for k in ("game", "date", "id", "tm", "opp", "loc", "margin")]; at = h.index("id")
        for r in rd:
            if ids is not None and r[at] not in ids: continue
            g = {k: float(r[i] or 0) for k, i in ix}
            if g["min"] > 0 and g["t_min"] > 0: g.update((k, r[i]) for k, i in tx); yield g


def poss(g):
    """Team possessions and opponent possessions while he was on court."""
    s = g["min"] / (g["t_min"] / 5); a = g["t_fga"] - g["t_oreb"] + g["t_tov"] + .44 * g["t_fta"]; b = g["o_fga"] - g["o_oreb"] + g["o_tov"] + .44 * g["o_fta"]
    return s * (a + b) / 2, s * a, s * b


def counts(g):
    """stat -> (count, chances). Same definitions as py/features.py."""
    s = g["min"] / (g["t_min"] / 5); sc = g["fga"] + .44 * g["fta"]; op = poss(g)[2]
    return {"ts": (g["pts"] / 2, sc), "usg": (sc + g["tov"], s * (g["t_fga"] + .44 * g["t_fta"] + g["t_tov"])), "tp": (g["tpm"], g["tpa"]), "ft": (g["ftm"], g["fta"]), "rim": (g["rim_m"], g["rim_a"]),
            "two": (g["fgm"] - g["tpm"], g["fga"] - g["tpa"]), "mid": (g["mid_m"], g["mid_a"]), "tpr": (g["tpa"], g["fga"]), "ftr": (g["fta"], g["fga"]), "rimr": (g["rim_a"], g["rim_a"] + g["mid_a"] + g["three_a"]),
            "ast": (g["ast"], s * g["t_fgm"] - g["fgm"]), "tov": (g["tov"], sc + g["tov"]), "orb": (g["oreb"], s * (g["t_oreb"] + g["o_dreb"])), "drb": (g["dreb"], s * (g["t_dreb"] + g["o_oreb"])),
            "stl": (g["stl"], op), "blk": (g["blk"], s * (g["o_fga"] - g["o_tpa"])), "pf": (g["pf"], g["min"] / 40)}


def var(k, f): return 1.0 if k == "bpm" else max(f, .002) if k in ("ftr", "pf") else max(f * (1 - f), .0005)
def hx(ht): return (max(72, min(85, ht or 78)) - 78) / 3   # in steps of 3 inches from 6-6; the few taller or shorter count as 7-1 or 6-0
def line(b, ht): h = hx(ht); return b[0] + b[1] * h + b[2] * h * h


def three(m, n, fm, fa, per100):
    a, b, k, mu, cf, cv = B3; return a + b * n / (n + k) * (m / n - mu) + cf * (fm + 15 * .726) / (fa + 15) + cv * math.log(min(15, per100))


# ---------------------------------------------------------------- today's numbers
def main():
    fit = {r["k"]: {k: num(v) for k, v in r.items() if k != "k"} for r in csv.DictReader(open(FIT, encoding="utf-8"))}
    if set(fit) != set(STATS) or any(v is None for r in fit.values() for v in r.values()): sys.exit("real_fit.csv is missing or broken: run python3 py/pages/real.py --fit")
    B = {p["id"]: p for p in csv.DictReader(open(d("prospects_out.csv"), encoding="utf-8")) if p["college"] == "1" and p["id"] not in ("", "NA") and num(p["min"]) is not None}
    if len(B) < 40: sys.exit(f"only {len(B)} prospects with stats, keeping the old file")
    S, G, through = {2026: {}, 2027: {}}, {2026: {}, 2027: {}}, ""
    for y in S:  # season totals first, then the stats, so every number matches the board's
        T = defaultdict(lambda: defaultdict(float))
        for g in games(y, B):
            t = T[g["id"]]; t["g"] += 1
            for k in NEED: t[k] += g[k]
            if y == 2027: through = max(through, g["date"])
        for i, t in T.items(): G[y][i] = [int(t["g"]), t["min"], poss(t)[0]]; S[y][i] = {k: list(v) for k, v in counts(t).items()}
    if len(G[2027]) < .8 * len(B): sys.exit(f"only {len(G[2027])} of {len(B)} prospects found in pg_2027, keeping the old file")
    last_bpm = {r["id"]: num(r["bpm"]) for r in csv.DictReader(open(d("features_2026.csv"), encoding="utf-8")) if r["id"] in B}
    pl, per = {}, defaultdict(list)
    for i, p in B.items():
        if i not in G[2027]: continue
        g, mn, ps = G[2027][i]; ht = inches(p["height_show"]); now, old = S[2027][i], S[2026].get(i, {}); row = {}
        if num(p["bpm"]) is not None: now["bpm"] = [num(p["bpm"]) * ps / 100, ps / 100]
        if last_bpm.get(i) is not None and i in G[2026]: q = G[2026][i][2]; old["bpm"] = [last_bpm[i] * q / 100, q / 100]
        for k in STATS:
            c = fit[k]; m, n = now.get(k, (0, 0)); lm, ln = old.get(k, (0, 0)); avg = line((c["b0"], c["b1"], c["b2"]), ht); w = W[k]; per[k].append(max(n, 0) / g)
            if n <= 0: row[k] = [None, 0, None, None, None, r4(avg), *([r4(lm), r4(ln)] if ln > 0 else [None, 0])]; continue
            if k == "tp":
                f = three(m, n, *now["ft"], 100 * n / ps) if n >= 5 and ps > 0 else None; s = c["a"]
            else:
                f = (m + w * lm + c["K"] * avg) / (n + w * max(ln, 0) + c["K"]); s = math.sqrt(var(k, f) * c["a"] / (n + w * max(ln, 0) + c["K"]))
            lo, hi = (None, None) if f is None else (f - Q80 * s, f + Q80 * s)
            if f is not None and k != "bpm": lo = max(0, lo); hi = hi if k in ("ftr", "pf") else min(1, hi)
            row[k] = [r4(m), r4(n), r4(f), r4(lo), r4(hi), r4(avg), *([r4(lm), r4(ln)] if ln > 0 else [None, 0])]
        pl[i] = {"g": g, "min": round(mn), "p": round(ps), "lg": G[2026][i][0] if i in G[2026] else 0, "s": [row[k] for k in STATS]}
    med = lambda v: sorted(v)[len(v) // 2]
    meta = {"through": through, "cols": ["m", "n", "f", "lo", "hi", "avg", "lm", "ln"], "stats": {k: {"K": r4(fit[k]["K"]), "w": W[k], "pg": r4(med(per[k])), "e": [r4(fit[k][x]) for x in ("e_raw", "e_avg", "e_f")], "t": [r4(fit[k][x]) for x in ("t_raw", "t_avg", "t_f")],
            "r": [r4(fit[k][x]) for x in ("r_now", "r_both")], "cov": round(fit[k]["cov"]), "covt": round(fit[k]["cov_t"])} for k in STATS}, "nd": int(fit["ts"]["nd"]), "nt": int(fit["ts"]["nt"]), "nr": int(fit["ts"]["nr"])}
    save(OUT, json.dumps({"meta": meta, "order": STATS, "pl": pl}, separators=(",", ":"), allow_nan=False)); print(f"What's real: {len(pl)} players to {through}, {os.path.getsize(OUT) // 1024} KB")


def r4(v): return None if v is None else float(f"{v:.4g}") if abs(v) < 100 else round(v, 1)


def save(path, text):
    t = f"{path}.{os.getpid()}.tmp"
    with open(t, "w", encoding="utf-8") as f: f.write(text)
    os.replace(t, path)


# ---------------------------------------------------------------- the fixed numbers: 23 December against the rest of the same season
def halves(season, cut):
    """player -> his two parts of the season: minutes, possessions and, per stat, (count, chances, game-to-game squared error)."""
    pe, rt = {}, {}
    for f in csv.DictReader(open(d(f"features_{season}.csv"), encoding="utf-8")): pe[f["id"]] = num(f["pos_est"]) or 3; rt.setdefault(f["tm"], num(f["team_rtg"]))
    L, T = defaultdict(list), {}
    for g in games(season):
        h = int(g["date"] > cut); P = poss(g)[0]; w = (pe.get(g["id"], 3) - 1) / 4; bv = sum(((1 - w) * a + w * b) * g[k] for k, (a, b) in CF.items())
        t = T.setdefault((g["game"], g["tm"]), [h, 0.0, float(g["margin"] or 0) - 3 * float(g["loc"] or 0) + rt[g["opp"]] if rt.get(g["opp"]) is not None else None, P / (g["min"] / (g["t_min"] / 5))]); t[1] += bv
        if not g["id"].startswith("u"): L[g["id"]].append((h, g["tm"], g["min"], P, bv, counts(g)))
    ta = defaultdict(lambda: [0.0, 0])
    for (_, tm), (h, bv, adj, pt) in T.items():
        if adj is not None and pt > 0: a = ta[tm, h]; a[0] += (adj - bv) * 20 / pt; a[1] += 1
    O = {}
    for i, R in L.items():
        tms = defaultdict(float); mn, ps, x = [0, 0], [0, 0], [defaultdict(list), defaultdict(list)]
        for h, tm, m, P, bv, c in R:
            tms[tm] += m; mn[h] += m; ps[h] += P; a = ta.get((tm, h), (0, 0))
            if P > 0: c["bpm"] = (bv + (a[0] / a[1] if a[1] else 0) * P / 100, P / 100)
            for k, v in c.items(): x[h][k].append(v)
        s = []
        for y in x:
            e = {}
            for k, v in y.items():
                m, n = sum(a for a, _ in v), sum(b for _, b in v)
                if n > 0: e[k] = (m, n, sum((a - m / n * b) ** 2 for a, b in v) * len(v) / max(1, len(v) - 1))
            s.append(e)
        O[i] = {"tm": max(tms, key=tms.get), "min": mn, "p": ps, "s": s}
    return O


def lowest(f, a, b):
    g = .618034; c, e = b - g * (b - a), a + g * (b - a); fc, fe = f(c), f(e)
    for _ in range(40):
        if fc < fe: b, e, fe = e, c, fc; c = b - g * (b - a); fc = f(c)
        else: a, c, fc = c, e, fe; e = a + g * (b - a); fe = f(e)
    return (a + b) / 2


def wls(X, Y, w):
    n = len(X[0]); A = [[sum(q * x[i] * x[j] for x, q in zip(X, w)) for j in range(n)] + [sum(q * x[i] * y for x, y, q in zip(X, Y, w))] for i in range(n)]
    for i in range(n):
        for r in range(n):
            if r != i: f = A[r][i] / A[i][i]; A[r] = [u - f * v for u, v in zip(A[r], A[i])]
    return [A[i][n] / A[i][i] for i in range(n)]


def fit():
    HT = {p["id"]: p["ht"] for t in json.load(open(d("rosters.json"), encoding="utf-8")).values() for p in t if (p.get("ht") or 0) > 60}; DR = {}
    for y in range(2016, 2027):
        for p in json.load(open(d(f"draft_{y}.json"), encoding="utf-8"))["picks"]:
            if p["college"] and p.get("id"):
                if y < 2026: DR[p["id"]] = y
                if (p.get("ht") or 0) > 60: HT[p["id"]] = p["ht"]
    early = {}
    for f in csv.DictReader(open(d("features_2026_early.csv"), encoding="utf-8")): early.setdefault(f["tm"], num(f["team_rtg"]))
    best = set(sorted(early, key=early.get)[-75:]); ok = lambda p: min(p["min"]) >= 100
    H = halves(2026, "2025-12-23"); top = {i: p for i, p in H.items() if p["tm"] in best and ok(p) and i in HT}; dr = {}; old = {}
    for y in range(2016, 2026):
        X = halves(y, f"{y - 1}-12-23"); dr.update((i, X[i]) for i, v in DR.items() if v == y and i in X and ok(X[i]))
        if y == 2025: old = {i: {k: [sum(s[k][j] for s in p["s"] if k in s) for j in (0, 1)] for k in STATS} for i, p in X.items() if sum(p["min"]) >= 300}
    ret = {i: p for i, p in H.items() if ok(p) and i in old}
    pairs = lambda P, k: [(i, p, *p["s"][0][k], *p["s"][1][k]) for i, p in P.items() if k in p["s"][0] and k in p["s"][1]]
    err = lambda Z, f: math.sqrt(sum(z[6] * (z[5] / z[6] - f(z)) ** 2 for z in Z) / sum(z[6] for z in Z)); rows = []
    for k in STATS:
        T, D, R = pairs(top, k), pairs(dr, k), pairs(ret, k); b = wls([[1, hx(HT[z[0]]), hx(HT[z[0]]) ** 2] for z in T], [z[5] / z[6] for z in T], [z[6] for z in T]); avg = lambda z: line(b, HT.get(z[0]))
        K = math.exp(lowest(lambda l: err(T, lambda z: (z[2] + math.exp(l) * avg(z)) / (z[3] + math.exp(l))), -2, 9)); f = lambda z, w=0: (z[2] + w * old[z[0]][k][0] + K * avg(z) if w else z[2] + K * avg(z)) / (z[3] + (w * old[z[0]][k][1] if w else 0) + K)
        luck = sum(z[4] + z[7] for z in T) / sum(var(k, f(z)) * (z[3] + z[6]) for z in T)   # game-to-game spread per chance, against a coin flip's
        if k == "tp":
            few = lambda Z: [z for z in Z if z[3] >= 5 and z[6] >= 10]; T, D, R = few(T), few(D), few(R)
            f = lambda z, w=0: three(z[2], z[3], *z[1]["s"][0].get("ft", (0, 0))[:2], 100 * z[3] / z[1]["p"][0])
            a = max(math.sqrt(max(0, sum(z[6] * ((z[5] / z[6] - f(z)) ** 2 - luck * .23 / z[6]) for z in Z) / sum(z[6] for z in Z))) for Z in (T, D)); sd = lambda z: a   # the wider of the two groups
        else:
            a = max(0, sum(z[6] * ((z[5] / z[6] - f(z)) ** 2 - var(k, f(z)) * luck / z[6]) for z in T) / sum(z[6] * var(k, f(z)) / (z[3] + K) for z in T)); sd = lambda z: math.sqrt(var(k, f(z)) * a / (z[3] + K))
        cov = lambda Z: 100 * sum(abs(z[5] / z[6] - f(z)) <= Q80 * math.sqrt(sd(z) ** 2 + var(k, f(z)) * luck / z[6]) for z in Z) / len(Z); raw = lambda z: z[2] / z[3]; w = W[k]
        rows.append({"k": k, "K": K, "b0": b[0], "b1": b[1], "b2": b[2], "a": a, "luck": luck, "e_raw": err(D, raw), "e_avg": err(D, avg), "e_f": err(D, f), "t_raw": err(T, raw), "t_avg": err(T, avg), "t_f": err(T, f),
                     "r_now": err(R, f), "r_both": err(R, lambda z: f(z, w)), "cov": cov(D), "cov_t": cov(T), "nd": len(dr), "nt": len(top), "nr": len(ret)})
        print(k, " ".join(f"{x}={v:.4g}" for x, v in rows[-1].items() if x != "k"))
    save(FIT, "\n".join([",".join(rows[0])] + [",".join(str(v if x == "k" else round(v, 6)) for x, v in r.items()) for r in rows]) + "\n")


if __name__ == "__main__": fit() if "--fit" in sys.argv else main()
