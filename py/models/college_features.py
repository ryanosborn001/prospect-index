"""College feature tables for every college draft pick 2016-2026 and the 2027 board.

  python3 py/models/college_fetch.py careers ; python3 py/models/college_fetch.py scores 2013 2014 2015
  python3 py/models/college_pgames.py 2016 ... 2027
  python3 py/models/college_features.py       -> data/models/college_features.csv, college_features_early.csv, college_dictionary.csv

Full = the last season played before the draft (2027: to date). Early = the same season through 23 December only (team ratings too).
Reference lines (stat for a given age or height, team-mates, expected shooting) use college data only and are fitted on full seasons; the
early table uses the same lines, so early minus full differences are drift in the players' numbers, not in the yardstick.
Nothing here comes from the NBA; the one exception is `ht`, the height the current model uses (ESPN's NBA listing for past picks). Use ht_col.
"""
import csv, gzip, json, math, os, sys
from collections import defaultdict
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from college_common import *
sys.path.insert(0, P("py"))
from features import BPM_CF, CNT, OBPM_CF, ratings
from college_pgames import CTX, PB
from college_dict import D, AGE_ADJ, HT_ADJ, finish_dictionary
import datetime as dt

SMALL = bool(os.environ.get("PI_SMALL"))      # PI_SMALL=1 makes only the small-school players' files, from box scores (no play-by-play stats)
TODAY_ROWS = class_list() + (undrafted("small_school") if SMALL else undrafted() if os.environ.get("PI_UNDRAFTED") else [])      # PI_UNDRAFTED=1 also makes the undrafted players' files (several minutes, past seasons only, so the daily update leaves it out). They do not touch the reference lines
CAREER = json.load(open(os.path.join(CACHE, "careers.json")))
TEAMS = json.load(open(P("data", "teams.json")))
NUM = CNT + ["t_" + k for k in CNT] + ["o_" + k for k in CNT] + PB
RAW11 = ("pts", "fga", "fta", "tpm", "ast", "tov", "oreb", "dreb", "stl", "blk", "pf")
def dv(a, b): return a / b if a is not None and b is not None and b > 0 else None
def pc(a, b): return 100 * a / b if a is not None and b is not None and b > 0 else None
def sub(a, b): return a - b if a is not None and b is not None else None
def mean(v): v = [x for x in v if x is not None]; return sum(v) / len(v) if v else None


def ols(X, y, w=None, ridge=1e-6):
    """Weighted least squares with an intercept (added first). Small systems only."""
    k = len(X[0]) + 1; A = [[0.0] * (k + 1) for _ in range(k)]
    for i, r in enumerate(X):
        z = [1.0] + list(r); ww = w[i] if w else 1.0
        for a in range(k):
            for b in range(a, k): A[a][b] += ww * z[a] * z[b]
            A[a][k] += ww * z[a] * y[i]
    for a in range(k):
        for b in range(a): A[a][b] = A[b][a]
        if a: A[a][a] *= 1 + ridge
    for c in range(k):
        p = max(range(c, k), key=lambda r: abs(A[r][c])); A[c], A[p] = A[p], A[c]
        for r in range(k):
            if r != c:
                f = A[r][c] / A[c][c]
                for j in range(c, k + 1): A[r][j] -= f * A[c][j]
    return [A[i][k] / A[i][i] for i in range(k)]
def lin(b, x): return b[0] + sum(p * q for p, q in zip(b[1:], x))


# ---------------------------------------------------------------- one season
def load_scores(season):
    for f in (P("data", "hist", f"scores_{season}.json"), os.path.join(CACHE, f"scores_{season}.json")):
        if os.path.exists(f): return [g for g in json.load(open(f)) if g["d1"]]
    return None


def game_dates(season):
    """ESPN's own (US) game date; the raw files hold UTC, which moves night games to the next day."""
    f = P("data", f"games_{season}.json")
    if os.path.exists(f): return {k: v["date"] for k, v in json.load(open(f)).items()}
    return {g["id"]: g["date"] for g in json.load(open(P("data", "hist", f"scores_{season}.json")))}


class Season:
    """Season totals for everyone; single games kept only for the players we need."""
    def __init__(self, season, ids, through=None):
        self.season = season; dates = game_dates(season); self.A = defaultdict(lambda: defaultdict(float)); self.meta = {}
        self.TT = defaultdict(lambda: defaultdict(float)); self.G = defaultdict(list); seen = set(); sc = load_scores(season); own = {}
        rows = []
        for fn in ("pg", "pg_small") if SMALL and season <= 2025 else ("pg",):
          with gzip.open(os.path.join(CACHE, f"{fn}_{season}.csv.gz"), "rt", encoding="utf-8") as h:
            rd = csv.reader(h); H = next(rd); ix = {k: i for i, k in enumerate(H)}; num = [(k, ix[k]) for k in NUM]
            nz = [(k, i) for k, i in num]
            for r in rd:
                date = dates.get(r[0]) or r[1]
                if through and date > through: continue
                pid, tm, op = r[2], r[4], r[5]; x = self.A[pid]; self.meta[pid] = (r[3], tm)
                v = [(k, float(r[i])) for k, i in nz if r[i] != "0"]
                for k, a in v: x[k] += a
                mn = float(r[ix["min"]]); x["g"] += 1; x["gs"] += int(r[8]); x["_opp:" + op] += mn; x["_tm:" + tm] += mn
                if r[9] == "1": x["min_pbp"] += mn; x["fga_pbp"] += float(r[ix["fga"]])
                if (r[0], tm) not in seen:
                    seen.add((r[0], tm)); t = self.TT[tm]; d = dict(v); f = lambda p: d.get(p + "fga", 0) - d.get(p + "oreb", 0) + d.get(p + "tov", 0) + .44 * d.get(p + "fta", 0)
                    t["g"] += 1; t["min"] += d.get("t_min", 0); t["pts"] += d.get("t_pts", 0); t["mar"] += int(r[7]); t["poss"] += .5 * (f("t_") + f("o_")); t["win"] += int(r[7]) > 0
                    if sc is None and (r[6] == "1" or r[6] == "0"):
                        own.setdefault(r[0], {"h": tm, "a": op, "m": int(r[7]), "neutral": r[6] == "0"})
                if pid in ids:
                    d = dict(v); d.update(game=r[0], date=date, tm=tm, opp=op, loc=int(r[6]), margin=int(r[7]), pbp=r[9] == "1"); self.G[pid].append(d)
        if sc is None: sc = [{"h": g["h"], "a": g["a"], "hs": g["m"], "as": 0, "neutral": g["neutral"]} for g in own.values()]
        elif through: sc = [g for g in sc if g["date"] <= through]
        self.R, self.hca = ratings(sc); self.rank = {t: i + 1 for i, t in enumerate(sorted(self.R, key=lambda t: -self.R[t]))}
        self.B = {}; self.bpm()

    def sos(self, x): m = x["min"]; return dv(sum(v * self.R.get(k[5:], 0.0) for k, v in x.items() if k[:5] == "_opp:"), m)

    def bpm(self):
        """Same as py/features.py: BPM 2.0 form with a team adjustment."""
        lg = sum(t["pts"] for t in self.TT.values()) / max(1, sum(t["poss"] for t in self.TT.values())); S = defaultdict(lambda: [0.0] * 3)
        for pid, x in self.A.items():
            if x["min"] < 40: continue
            b = base(x)
            if not b["poss_on"]: continue
            t = b["_t"]; c = {k: 100 * x[k] / b["poss_on"] for k in RAW11}
            f = lambda cf: sum(((1 - t) * a + t * z) * c[k] for k, (a, z) in cf.items())
            tm = self.meta[pid][1]; self.B[pid] = [f(BPM_CF), f(OBPM_CF), tm, x["min"]]
            s5 = x["min"] / (self.TT[tm]["min"] / 5); S[tm][0] += self.B[pid][0] * s5; S[tm][1] += self.B[pid][1] * s5; S[tm][2] += s5
        self.adj = {}
        for tm, a in S.items():
            tt = self.TT[tm]; ppg = tt["poss"] / tt["g"]; n5 = max(a[2], 1e-9); net = self.R.get(tm, 0.0) * 100 / ppg
            self.adj[tm] = ((net - a[0]) / n5, (100 * tt["pts"] / tt["poss"] - 100 * lg + (net - 100 * tt["mar"] / tt["poss"]) / 2 - a[1]) / n5, ppg)   # adjustment shared by offence and defence
        for b in self.B.values(): b[0] += self.adj[b[2]][0]; b[1] += self.adj[b[2]][1]


def base(x):
    m = x["min"]; tmf = x["t_min"] / 5; share = dv(m, tmf)
    ps = lambda p: x[p + "fga"] - x[p + "oreb"] + x[p + "tov"] + .44 * x[p + "fta"]
    tp, op = ps("t_"), ps("o_")
    r = {"min_share": share, "poss_on": tp * share if share else 0, "poss_def": op * share if share else 0,
         "usg": pc((x["fga"] + .44 * x["fta"] + x["tov"]) * tmf, m * (x["t_fga"] + .44 * x["t_fta"] + x["t_tov"])),
         "ast_pct": pc(x["ast"], share * x["t_fgm"] - x["fgm"]) if share else None, "stl_pct": pc(x["stl"] * tmf, m * op),
         "blk_pct": pc(x["blk"] * tmf, m * (x["o_fga"] - x["o_tpa"])), "oreb_pct": pc(x["oreb"] * tmf, m * (x["t_oreb"] + x["o_dreb"])),
         "dreb_pct": pc(x["dreb"] * tmf, m * (x["t_dreb"] + x["o_oreb"]))}
    trb = ((r["oreb_pct"] or 0) + (r["dreb_pct"] or 0)) / 2
    r["pos_est"] = min(5.0, max(1.0, 2.1 + .115 * trb + .10 * (r["blk_pct"] or 0) - .06 * (r["ast_pct"] or 0))); r["_t"] = (r["pos_est"] - 1) / 4
    return r


# ---------------------------------------------------------------- reference lines, fitted once on full seasons
class Ref: pass
REF = Ref()


def zone_table(S):
    """Shooting by zone and situation for players on teams rated +5 or better, that season (the 3-point line moved in 2020)."""
    T = defaultdict(float)
    for pid, x in S.A.items():
        if S.R.get(S.meta[pid][1], 0) < 5: continue
        for z in ("rim", "mid", "three"):
            for c in CTX: T[z, c, "a"] += x[f"{z}_{c}_a"]; T[z, c, "m"] += x[f"{z}_{c}_m"]
            T[z, "a"] += x[z + "_a"]; T[z, "m"] += x[z + "_m"]
    return {**{(z, c): (T[z, c, "m"] + 20 * T[z, "m"] / T[z, "a"]) / (T[z, c, "a"] + 20) for z in ("rim", "mid", "three") for c in CTX},
            **{z: T[z, "m"] / T[z, "a"] for z in ("rim", "mid", "three")}}


def moments(pairs):
    """Beta-binomial style: prior mean and the number of attempts at which half the difference from average is real."""
    N = sum(n for a, n in pairs); p = sum(a for a, n in pairs) / N; k = len(pairs)
    q = sum(n * (a / n - p) ** 2 for a, n in pairs); den = N - sum(n * n for _, n in pairs) / N
    v = max(1e-6, (q - (k - 1) * p * (1 - p)) / den); return p, p * (1 - p) / v


def shr(a, n, key):
    p, k = REF.K[key]; return 100 * ((a or 0) + p * k) / ((n or 0) + k)


def est_x(s, R):
    """Inputs for the box-totals BPM estimate, from season totals only (all that exists for earlier seasons)."""
    m = s["min"]; return [40 * (s.get(k) or 0) / m for k in RAW11] + [40 * (s.get("oreb") or 0) * (s.get("ast") or 0) / m / max(1, s.get("g") or 1), R]


RATING_CACHE = {}
def team_ratings(season):
    if season in SEASONS: return SEASONS[season].R
    if season not in RATING_CACHE:
        s = load_scores(season); RATING_CACHE[season] = ratings(s)[0] if s else {}
    return RATING_CACHE[season]


# ---------------------------------------------------------------- one player
GROWTH = {18: 2.07, 19: 1.69, 20: 1.35, 21: 1.06, 22: .80, 23: .57, 24: .38, 25: .22, 26: .08, 27: -.04}
def growth(a):
    lo, hi, g = min(a, 22), max(a, 22), 0.0; t = lo
    while t < hi - 1e-9: n = min(hi, math.floor(t) + 1); g += (n - t) * GROWTH[min(27, max(18, math.floor(t)))]; t = n
    return g if a <= 22 else -g


def totals(gs):
    x = defaultdict(float)
    for g in gs:
        for k in NUM:
            if k in g: x[k] += g[k]
        x["g"] += 1
    return x


def ts(x): return pc(x["pts"], 2 * (x["fga"] + .44 * x["fta"]))


def player(S, pid, info):
    x = S.A[pid]; r = {}; m = x["min"]; b = base(x); tm = S.meta[pid][1]; po, pd = b["poss_on"], b["poss_def"]; per = lambda a: dv(100 * a, po)
    r.update({k: v for k, v in b.items() if k != "_t"}); G = sorted(S.G[pid], key=lambda g: (g["date"], g["game"])); tt = S.TT[tm]
    fgm2, fga2 = x["fgm"] - x["tpm"], x["fga"] - x["tpa"]; tsa = x["fga"] + .44 * x["fta"]
    r.update(g=x["g"], min=m, mpg=m / x["g"], fga=x["fga"], fta=x["fta"], tpa=x["tpa"], fga2=fga2, ast=x["ast"], tov=x["tov"], pf=x["pf"], stocks=x["stl"] + x["blk"], tsa=tsa)
    pa = x["rim_a"] + x["mid_a"] + x["three_a"]; pm = x["rim_m"] + x["mid_m"] + x["three_m"]; ok = pa > 0; f100 = per(x["fga"])
    rp = lambda n: n / pa * f100 if ok and f100 is not None else None      # play-by-play count per 100, scaled to box attempts
    r.update(rim_a=x["rim_a"], mid_a=x["mid_a"], pbp_fga=pa, pbp_fgm=pm, pbp_min_share=dv(x["min_pbp"], m), pbp_shot_cov=dv(pa, x["fga_pbp"]))
    # --- the existing set
    r.update(ts=ts(x), tov_pct=pc(x["tov"], tsa + x["tov"]), ftr=pc(x["fta"], x["fga"]), tpar=pc(x["tpa"], x["fga"]), rim_rate=pc(x["rim_a"], pa), mid_rate=pc(x["mid_a"], pa),
             rim_pct=pc(x["rim_m"], x["rim_a"]), mid_pct=pc(x["mid_m"], x["mid_a"]), tp_pct=pc(x["tpm"], x["tpa"]), ft_pct=pc(x["ftm"], x["fta"]), tpa100=per(x["tpa"]),
             unast_pct=100 - pc(x["rim_astd"] + x["mid_astd"] + x["three_astd"], pm) if pm else None, dunk40=40 * x["dunk_m"] / m, sos=S.sos(x), team_rtg=S.R.get(tm))
    for k, a in (("pts40", x["pts"]), ("reb40", x["oreb"] + x["dreb"]), ("ast40", x["ast"]), ("stl40", x["stl"]), ("blk40", x["blk"]), ("pf40", x["pf"]), ("tov40", x["tov"])): r[k] = 40 * a / m
    if pid in S.B: r["bpm"], r["obpm"] = S.B[pid][0], S.B[pid][1]; r["dbpm"] = r["bpm"] - r["obpm"]
    # --- scoring
    ZT = REF.Z[S.season]; un2, un3 = x["npb_un2"], x["un3"]; u_pts = 2 * un2 + 3 * un3
    r.update(pts100=per(x["pts"]), fga100=f100, efg=pc(x["fgm"] + .5 * x["tpm"], x["fga"]), fg2_pct=pc(fgm2, fga2), pps=dv(x["pts"] - x["ftm"], x["fga"]), fta100=per(x["fta"]), tpm100=per(x["tpm"]),
             self_pts100=rp(u_pts) + per(x["ftm"]) if ok and f100 is not None else None, self_fg_pts100=rp(u_pts), un3_100=rp(un3), unrim_100=rp(x["npb_unrim"]), self_share=pc(u_pts, 2 * (x["rim_m"] + x["mid_m"]) + 3 * x["three_m"]),
             rim_astd=pc(x["rim_astd"], x["rim_m"]), mid_astd=pc(x["mid_astd"], x["mid_m"]), three_astd=pc(x["three_astd"], x["three_m"]), rim_m=x["rim_m"], mid_m=x["mid_m"], three_m=x["three_m"],
             rim100=rp(x["rim_a"]), mid100=rp(x["mid_a"]), dunk_a100=rp(x["dunk_a"]), dunk_share=pc(x["dunk_a"], x["rim_a"]), dunk_rate=pc(x["dunk_a"], pa), lay_pct=pc(x["lay_m"], x["lay_a"]), lay_a=x["lay_a"],
             nonrim2_pct=pc(x["mid_m"], x["mid_a"]), putback_rate=pc(sum(x[z + "_pb_a"] for z in ("rim", "mid")), pa), blkd_pct=pc(x["blkd"], x["rim_a"] + x["mid_a"]), blkd_rim_pct=pc(x["blkd_rim"], x["rim_a"]),
             trips100=x["trips"] / x["fta_p"] * per(x["fta"]) if x["fta_p"] and per(x["fta"]) is not None else (0.0 if ok else None), and1_pct=pc(x["and1"], x["trips"]), trips=x["trips"],
             tr_rate=pc(sum(x[z + "_tr_a"] for z in ("rim", "mid", "three")), pa), late_rate=pc(sum(x[z + "_late_a"] for z in ("rim", "mid", "three")), pa), shot_sec=dv(x["sec_sum"], x["timed"]), timed=x["timed"],
             late_a=sum(x[z + "_late_a"] for z in ("rim", "mid", "three")), tr_a=sum(x[z + "_tr_a"] for z in ("rim", "mid", "three")))
    r["half_eff"] = None
    val = {"rim": 2, "mid": 2, "three": 3}
    for c, n in (("tr", "tr_pps"), ("late", "late_pps")): r[n] = dv(sum(val[z] * x[f"{z}_{c}_m"] for z in val), sum(x[f"{z}_{c}_a"] for z in val))
    hc = sum(x[f"{z}_{c}_a"] for z in val for c in ("late", "oth")); r["hc_a"] = hc; r["half_eff"] = dv(sum(val[z] * x[f"{z}_{c}_m"] for z in val for c in ("late", "oth")), hc)
    if ok:
        r["exp_pps"] = sum(val[z] * ZT[z] * x[z + "_a"] for z in val) / pa
        r["smoe"] = sum(val[z] * (x[f"{z}_{c}_m"] - ZT[z, c] * x[f"{z}_{c}_a"]) for z in val for c in CTX) / pa
        r["smoe_sh"] = sum(val[z] * x[z + "_a"] / pa * (x[z + "_m"] - sum(ZT[z, c] * x[f"{z}_{c}_a"] for c in CTX)) / (x[z + "_a"] + REF.K[z][1]) for z in val if x[z + "_a"])
        r["smoe100"] = r["smoe"] * f100
        r["garb_share"] = pc(x["garb_fga"], pa); r["cl_shot_share"] = pc(x["cl_fga"], pa)
    r["rim_sh"], r["mid_sh"], r["tp_sh"], r["ft_sh"] = shr(x["rim_m"], x["rim_a"], "rim"), shr(x["mid_m"], x["mid_a"], "mid"), shr(x["tpm"], x["tpa"], "three"), shr(x["ftm"], x["fta"], "ft")
    if r["tpa100"] is not None:
        r["tp_true"] = lin(REF.TRUE3, [r["tp_sh"], r["ft_sh"], math.log1p(r["tpa100"])]); r["tpa_x_ft"] = r["tpa100"] * r["ft_sh"] / 100; r["tpm_true100"] = r["tpa100"] * r["tp_true"] / 100
    if r["ts"] is not None and r["usg"] is not None: r["ts_over_usg"] = r["ts"] - lin(REF.TSU, [r["usg"], r["usg"] ** 2])
    if r["ts"] is not None: r["pts_over_exp100"] = 2 * (r["ts"] - REF.TS) / 100 * per(tsa)
    r["rim_pressure"] = r["rim100"] + r["trips100"] if r.get("rim100") is not None and r["trips100"] is not None else None
    # --- playmaking
    aa = x["a_rim"] + x["a_mid"] + x["a_three"]; a100 = per(x["ast"]); touch = tsa + x["tov"] + x["ast"]
    r.update(ast100=a100, ast_tov=dv(x["ast"], x["tov"]) if x["tov"] else None, ast_tov_sh=(x["ast"] + 11) / (x["tov"] + 10), ast_usg=dv(r["ast_pct"], r["usg"]), pbp_ast=aa, ast_rim_share=pc(x["a_rim"], aa), ast_three_share=pc(x["a_three"], aa),
             ast_rim100=x["a_rim"] / aa * a100 if aa and a100 is not None else (0.0 if ok else None), ast_three100=x["a_three"] / aa * a100 if aa and a100 is not None else (0.0 if ok else None), ast_dunk_share=pc(x["a_dunk"], aa), ast_tr_share=pc(x["a_tr"], aa),
             pbp_tov=x["tov_p"], live_tov_share=pc(x["tov_live"], x["tov_p"]), live_tov100=x["tov_live"] / x["tov_p"] * per(x["tov"]) if x["tov_p"] and per(x["tov"]) is not None else None, tov100=per(x["tov"]), tov_touch=pc(x["tov"], touch), touches=touch, touches100=per(touch))
    if po:
        prof = (2 / (1 + math.exp(-per(x["tpa"]))) - 1) * (r["tp_sh"] / 100); pt = per(x["pts"]) + per(x["tov"])
        r["box_creation"] = max(0.0, a100 * .1843 + pt * .0969 - 2.3021 * prof + .0582 * (a100 * pt * prof) - 1.1942)
        r["off_load"] = (a100 - .38 * r["box_creation"]) * .75 + f100 + .44 * per(x["fta"]) + r["box_creation"] + per(x["tov"]); r["ctov"] = pc(per(x["tov"]), r["off_load"])
    # --- defence and activity
    st = x["stl"] + x["blk"]; pdf = lambda a: dv(100 * a, pd); bk = x["blk_rim"] + x["blk_mid"] + x["blk_three"]
    r.update(poss_def=pd, stl100=pdf(x["stl"]), blk100=pdf(x["blk"]), stocks100=pdf(st), stocks_pf=(st + 1.5) / (x["pf"] + 2), stl_pf=(x["stl"] + .7) / (x["pf"] + 2), pf100=pdf(x["pf"]), treb_pct=pc((x["oreb"] + x["dreb"]) * (x["t_min"] / 5), m * (x["t_oreb"] + x["t_dreb"] + x["o_oreb"] + x["o_dreb"])),
             oreb_share=pc(x["oreb"], x["oreb"] + x["dreb"]), reb=x["oreb"] + x["dreb"], stl_blk=math.sqrt(max(0, (r["stl_pct"] or 0) * (r["blk_pct"] or 0))), blk_jump_share=pc(x["blk_mid"] + x["blk_three"], bk), pbp_blk=bk,
             stl_score_pct=pc(x["stl_score"], x["stl_p"]), pbp_stl=x["stl_p"])
    # --- context: every game as a BPM (his season's position and team adjustment, opponent strength relative to his own schedule)
    if "bpm" in r:
        adj, _, ppg = S.adj[S.B[pid][2]]; t = b["_t"]; W = {k: (1 - t) * a + t * z for k, (a, z) in BPM_CF.items()}; sos = r["sos"] or 0
        for g in G:
            q = defaultdict(float, g); gb = base(q); g["mn"] = q["min"]; g["po"] = gb["poss_on"]; g["R"] = S.R.get(g["opp"], 0.0); g["rk"] = S.rank.get(g["opp"], 400)
            g["raw"] = sum(W[k] * q[k] for k in RAW11); g["const"] = adj + (g["R"] - sos) * 100 / ppg / 5
            g["bpm"] = 100 * g["raw"] / g["po"] + g["const"] if g["po"] > 0 else 0.0
            g["gs"] = q["pts"] + .4 * q["fgm"] - .7 * q["fga"] - .4 * (q["fta"] - q["ftm"]) + .7 * q["oreb"] + .3 * q["dreb"] + q["stl"] + .7 * q["ast"] + .7 * q["blk"] - .4 * q["pf"] - q["tov"]
        def split(gs):
            w = sum(g["po"] for g in gs); return (sum(100 * g["raw"] + g["const"] * g["po"] for g in gs) / w if w > 0 else None, sum(g["mn"] for g in gs))
        for n, f in (("top50", lambda g: g["rk"] <= 50), ("top100", lambda g: g["rk"] <= 100), ("weak", lambda g: g["rk"] > 150), ("close", lambda g: abs(g["margin"]) <= 8), ("away", lambda g: g["loc"] < 1)):
            v, mn = split([g for g in G if f(g)]); r["bpm_" + n], r["min_" + n] = (v if mn >= 40 else None), mn
        for n in ("top50", "top100", "close"): r[n + "_drop_sh"] = (r["bpm_" + n] - r["bpm"]) * r["min_" + n] / (r["min_" + n] + 400) if r["bpm_" + n] is not None else None
        q = totals([g for g in G if g["rk"] <= 100]); r["ts_top100"] = ts(q) if q["fga"] + .44 * q["fta"] >= 20 else None; r["tsa_top100"] = q["fga"] + .44 * q["fta"]
        real = [g for g in G if g["mn"] >= 10]; r["g10"] = len(real)
        if len(real) >= 5:
            v = sorted((g["bpm"] for g in real), reverse=True); n4 = max(1, round(len(v) / 4)); mu = mean(v); s = sorted((g["gs"] for g in real), reverse=True)
            r.update(best_q=mean(v[:n4]), worst_q=mean(v[-n4:]), game_sd=(sum((a - mu) ** 2 for a in v) / (len(v) - 1)) ** .5, good_game_pct=pc(sum(a >= 5 for a in v), len(v)), gs_avg=mean(s), gs_best_q=mean(s[:n4]), gs_worst_q=mean(s[-n4:]))
            r["gs_cv"] = (sum((a - r["gs_avg"]) ** 2 for a in s) / (len(s) - 1)) ** .5 / max(3.0, r["gs_avg"])
        # --- within the season
        if len(G) >= 6 and m >= 100:
            cut, run = 0, 0.0
            while cut < len(G) - 1 and run < m / 2: run += G[cut]["mn"]; cut += 1
            e, l = G[:cut], G[cut:]
            if len(e) >= 3 and len(l) >= 3 and split(l)[1] >= 40:
                a, z = totals(e), totals(l); A2, Z2 = base(a), base(z); r["min_late"] = split(l)[1]
                r.update(late_bpm=split(l)[0], imp_bpm=split(l)[0] - split(e)[0], imp_ts=sub(ts(z), ts(a)), imp_usg=sub(Z2["usg"], A2["usg"]), imp_ast=sub(Z2["ast_pct"], A2["ast_pct"]), imp_mpg=split(l)[1] / len(l) - split(e)[1] / len(e))
                r["imp_bpm_sh"] = r["imp_bpm"] * m / (m + 1000)
    r.update(pts_share=pc(x["pts"], x["t_pts"]), reb_share=pc(r["reb"], x["t_oreb"] + x["t_dreb"]), ast_share=pc(x["ast"], x["t_ast"]), stock_share=pc(st, x["t_stl"] + x["t_blk"]), team_ppp=dv(100 * tt["pts"], tt["poss"]),
             g_share=dv(x["g"], tt["g"]), start_pct=pc(x["gs"], x["g"]), team_win=pc(tt["win"], tt["g"]), team_rank=S.rank.get(tm), min_team_pct=pc(m, tt["min"] / 5), pace=dv(tt["poss"], tt["g"]))
    mates = [(v[0], v[3]) for p, v in S.B.items() if v[2] == tm and p != pid and not p.startswith("u") and v[3] >= .25 * tt["min"] / 5]
    r["best_mate_bpm"] = max((a for a, _ in mates), default=None); r["mates_bpm"] = dv(sum(a * w for a, w in mates), sum(w for _, w in mates))
    if "bpm" in r: r["bpm_over_mates"] = sub(r["bpm"], r["mates_bpm"])
    cu = x["cl_fga"] + .44 * x["cl_fta"]; r["cl_tsa"] = cu; r["cl_ts"] = pc(x["cl_pts"], 2 * cu) if cu >= 5 else None
    r["cl_ts_drop_sh"] = (r["cl_ts"] - r["ts"]) * cu / (cu + 60) if r["cl_ts"] is not None and r["ts"] is not None else None
    # --- shot location, only where ESPN has coordinates
    r.update(xy_share=pc(x["xy2"] + x["xy3"], pa), xy_two=x["xy2"], xy_three=x["xy3"], xy_mid=x["xyj"], dist2=dv(x["xy2_d"], x["xy2"]) if x["xy2"] >= 15 else None, dist3=dv(x["xy3_d"], x["xy3"]) if x["xy3"] >= 15 else None, deep3_share=pc(x["xy3_deep"], x["xy3"]) if x["xy3"] >= 15 else None,
             corner3_share=pc(x["xy3_corner"], x["xy3"]) if x["xy3"] >= 15 else None, long2_share=pc(x["xyj_long"], x["xyj"]) if x["xyj"] >= 15 else None, floater_share=pc(x["xyj_short"], x["xyj"]) if x["xyj"] >= 15 else None)
    # --- earlier seasons (all games against anyone, from ESPN's season totals) against this one
    now = {k: x[k] for k in CNT}; now["g"] = x["g"]; C = (CAREER.get(pid) or {}).get("seasons", {})
    prior = {int(s): v for s, v in C.items() if int(s) < S.season and (v["stats"].get("min") or 0) > 0}; r["n_seasons"] = len(prior) + 1; r["has_prior"] = int(bool(prior)); r["n_schools"] = len({t for s, v in prior.items() for t in v["teams"]} | {tm})
    est = lambda s, R: lin(REF.EST, est_x(s, R)) if s["min"] >= 100 and R is not None else None
    r["est_bpm"] = est(now, S.R.get(tm)); car = [(r["est_bpm"], m)]
    for s in sorted(prior): v = prior[s]; v["est"] = est(v["stats"], next((team_ratings(s).get(t) for t in v["teams"] if t in team_ratings(s)), None)); car.append((v["est"], v["stats"]["min"]))
    allm = m + sum(v["stats"]["min"] for v in prior.values()); r["career_min"] = allm
    car = [(a, w) for a, w in car if a is not None]; r["career_est_bpm"] = dv(sum(a * w for a, w in car), sum(w for _, w in car))
    ct = {k: x[k] + sum(v["stats"].get(k) or 0 for v in prior.values()) for k in CNT}
    r.update(career_tpa=ct["tpa"], career_fta=ct["fta"], career_tp_pct=pc(ct["tpm"], ct["tpa"]), career_ft_pct=pc(ct["ftm"], ct["fta"]), career_ts=ts(ct), career_tp_sh=shr(ct["tpm"], ct["tpa"], "three"), career_ft_sh=shr(ct["ftm"], ct["fta"], "ft"), career_stocks40=dv(40 * (ct["stl"] + ct["blk"]), allm), career_ast_tov=dv(ct["ast"], ct["tov"]))
    if prior:
        fs = min(prior); r["first_est_bpm"] = prior[fs]["est"]; L = prior[max(prior)]; q = defaultdict(float, {k: (a or 0) for k, a in L["stats"].items()}); r["prev_min"] = q["min"]; r["prev_est_bpm"] = L["est"]; r["prev_gap"] = S.season - max(prior); r["transfer"] = int(tm not in L["teams"])
        if q["min"] >= 100 and m >= 100:
            p4 = lambda y, a: 40 * a / y["min"]
            r.update(yoy_est_bpm=sub(r["est_bpm"], L["est"]), yoy_ts=sub(ts(x), ts(q)), yoy_pts40=p4(x, x["pts"]) - p4(q, q["pts"]), yoy_use40=p4(x, tsa + x["tov"]) - p4(q, q["fga"] + .44 * q["fta"] + q["tov"]), yoy_ast40=p4(x, x["ast"]) - p4(q, q["ast"]),
                     yoy_reb40=p4(x, r["reb"]) - p4(q, q["oreb"] + q["dreb"]), yoy_stocks40=p4(x, st) - p4(q, q["stl"] + q["blk"]), yoy_tpa40=p4(x, x["tpa"]) - p4(q, q["tpa"]), yoy_tp_sh=r["tp_sh"] - shr(q["tpm"], q["tpa"], "three"), yoy_ft_sh=r["ft_sh"] - shr(q["ftm"], q["fta"], "ft"), yoy_mpg=m / x["g"] - q["min"] / max(1, q["g"]))
    else: r["transfer"] = 0
    return r


def body(info):
    b = (CAREER.get(info["id"]) or {}).get("bio", {}); ro = ROSTER.get(info["id"], {}) if info["draft"] == THIS else {}; r = {}
    age = info["age"]
    if info.get("und") and b.get("dob"): info["dob"] = b["dob"]
    if info["dob"]: age = (dt.date.fromisoformat(DRAFT_DATE[info["draft"]]) - dt.date.fromisoformat(info["dob"])).days / 365.25
    ht = b.get("ht") or ro.get("ht"); wt = b.get("wt") or ro.get("wt"); ht = ht if ht and ht > 60 else None; wt = wt if wt and wt > 120 else None
    cls = b.get("cls") or info["cls"] or ro.get("cls")
    r.update(age=age, ht=info["ht"] or ht, ht_col=ht or info["ht"], wt=wt, cls=cls, age_exact=int(bool(info["dob"])))
    if wt and r["ht_col"]: r["bmi"] = 703 * wt / r["ht_col"] ** 2
    return r


def write(path, rows, cols):
    with open(path, "w", newline="") as f:
        w = csv.writer(f); w.writerow(cols)
        for r in rows: w.writerow(["" if r.get(c) is None else (f"{r[c]:.5g}" if isinstance(r[c], float) and abs(r[c]) < 1e5 else r[c]) for c in cols])


def main():
    global SEASONS, ROSTER
    ROSTER = {a["id"]: a for t in json.load(open(P("data", "rosters.json"))).values() for a in t}
    need = defaultdict(set)
    for i in TODAY_ROWS:
        if i["id"]: need[i["season"]].add(i["id"])
    SEASONS = {}
    for s in sorted(need): SEASONS[s] = Season(s, need[s]); print("full", s, len(SEASONS[s].A), "players", flush=True)
    # ---- reference lines
    pool = [(s, p, x) for s, S in SEASONS.items() if s < THIS for p, x in S.A.items() if not p.startswith("u") and x["min"] >= 300 and p in S.B]
    good = [(s, p, x) for s, p, x in pool if SEASONS[s].R.get(SEASONS[s].meta[p][1], 0) >= 5]
    REF.Z = {s: zone_table(S) for s, S in SEASONS.items()}
    REF.K = {n: moments([(x[a], x[b]) for _, _, x in good if x[b] >= 10]) for n, a, b in (("rim", "rim_m", "rim_a"), ("mid", "mid_m", "mid_a"), ("three", "tpm", "tpa"), ("ft", "ftm", "fta"))}
    u = [(base(x)["usg"], ts(x), x["fga"]) for _, _, x in good if x["fga"] >= 50]; REF.TSU = ols([[a, a * a] for a, _, _ in u], [t for _, t, _ in u], [w for *_, w in u])
    REF.TS = sum(x["pts"] for *_, x in good) / sum(2 * (x["fga"] + .44 * x["fta"]) for *_, x in good) * 100
    e = [(est_x(x, SEASONS[s].R[SEASONS[s].meta[p][1]]), SEASONS[s].B[p][0], x["min"]) for s, p, x in pool]; REF.EST = ols([a for a, _, _ in e], [b for _, b, _ in e], [w for *_, w in e])
    mu = sum(b * w for _, b, w in e) / sum(w for *_, w in e); r2 = 1 - sum(w * (b - lin(REF.EST, a)) ** 2 for a, b, w in e) / sum(w * (b - mu) ** 2 for _, b, w in e)
    T3 = []
    for s in range(YEARS[0], 2027):
        for p, x in SEASONS[s].A.items():
            y = SEASONS[s + 1].A.get(p) if p in SEASONS[s + 1].A else None
            if y and x["min"] >= 200 and y["tpa"] >= 20: T3.append(([shr(x["tpm"], x["tpa"], "three"), shr(x["ftm"], x["fta"], "ft"), math.log1p(100 * x["tpa"] / max(1, base(x)["poss_on"]))], 100 * y["tpm"] / y["tpa"], y["tpa"]))
    REF.TRUE3 = ols([a for a, _, _ in T3], [b for _, b, _ in T3], [w for *_, w in T3])
    print("shrink (mean, attempts):", {k: (round(a, 3), round(b)) for k, (a, b) in REF.K.items()}, "| TS line", [round(v, 3) for v in REF.TSU], "| est BPM R2 %.3f" % r2, "| next-year 3P%:", [round(v, 3) for v in REF.TRUE3], len(T3), flush=True)

    def build(get):
        out = []
        for i in TODAY_ROWS:
            S = get(i["season"]); r = {"id": i["id"] or f"none-{i['draft']}", "draft": i["draft"], "season": i["season"], "name": i["name"], "und": i.get("und", 0)}; r.update(body(i))
            if S and i["id"] in S.A and S.A[i["id"]]["min"] > 0: r.update(player(S, i["id"], i)); r["tm"] = S.meta[i["id"]][1]; r["team"] = (TEAMS.get(r["tm"]) or {}).get("short")
            out.append(r)
        return out
    full = build(SEASONS.get)
    # ---- typical value for an age, a class and a height, among draftees' full seasons (weighted by minutes)
    dr = [r for r in full if r["draft"] < THIS and not r["und"] and (r.get("min") or 0) >= 300]; wt = lambda r: r["min"] / (r["min"] + 250)
    fitl = lambda k, v: (lambda q: ols([[r[v]] for r in q], [r[k] for r in q], [wt(r) for r in q]))([r for r in dr if r.get(k) is not None and r.get(v) is not None])
    AG = {k: fitl(k, "age") for k in AGE_ADJ}; HT = {k: fitl(k, "ht_col") for k in HT_ADJ}; WL = fitl("wt", "ht_col")
    ca = {c: mean([r["age"] for r in dr if r["cls"] == c]) for c in (1, 2, 3, 4)}
    zk = ("ast_pct", "stl_pct", "blk_pct", "oreb_pct", "dreb_pct", "tp_true", "tpa100", "ft_sh", "rim_sh", "usg", "ts", "tov_pct", "pf100", "self_pts100", "dunk40"); Z = {}
    for k in zk:
        v = [(r[k], wt(r)) for r in dr if r.get(k) is not None]; W = sum(w for _, w in v); a = sum(x * w for x, w in v) / W; Z[k] = (a, (sum(w * (x - a) ** 2 for x, w in v) / W) ** .5)

    def second(rows):
        for r in rows:
            r["age_vs_class"] = sub(r["age"], ca.get(min(4, r["cls"]))) if r.get("cls") else None
            r["wt_ht"] = sub(r.get("wt"), lin(WL, [r["ht_col"]])) if r.get("ht_col") else None; r["is_fr"] = int(r["cls"] == 1) if r.get("cls") else None
            if r.get("min") is None: continue
            if r.get("cls"): r["extra_years"] = r["cls"] - r["n_seasons"]
            for k in AGE_ADJ: r[k + "_age"] = sub(r.get(k), lin(AG[k], [r["age"]])) if r["age"] else None
            for k in HT_ADJ: r[k + "_ht"] = sub(r.get(k), lin(HT[k], [r["ht_col"]])) if r["ht_col"] else None
            z = {k: (r[k] - Z[k][0]) / Z[k][1] if r.get(k) is not None else None for k in zk}
            if any(z[k] is None for k in ("usg", "ts", "ast_pct", "tov_pct", "tp_true")): continue
            sp = lambda v: v * r["min"] / (r["min"] + 250)
            r["versatility"] = sum(z[k] > 0 for k in ("ast_pct", "stl_pct", "blk_pct", "oreb_pct", "dreb_pct", "tp_true", "ts", "usg")) + (z["tov_pct"] < 0) + (z["pf100"] < 0)
            r["n_elite"] = sum(z[k] > 1 for k in ("ast_pct", "stl_pct", "blk_pct", "oreb_pct", "dreb_pct", "tp_true", "ts", "usg")); r["weakest_z"] = sp(min(z[k] for k in ("ast_pct", "stl_pct", "blk_pct", "dreb_pct", "tp_true", "ts", "usg")))
            r["feel"] = sp((z["ast_pct"] + z["stl_pct"] - z["tov_pct"] - z["pf100"]) / 4); r["shoot_idx"] = sp((z["tp_true"] + z["tpa100"] + z["ft_sh"]) / 3)
            r["athletic"] = sp((z["stl_pct"] + z["blk_pct"] + z["oreb_pct"] + z["dunk40"] + z["rim_sh"]) / 5); r["three_d"] = sp(min(z["tp_true"], (z["stl_pct"] + z["blk_pct"]) / 2)); r["pass_shoot_dribble"] = sp(min(z["ast_pct"], z["tp_true"], z["self_pts100"])) if z["self_pts100"] is not None else None
            if r["age"] and r.get("bpm") is not None:
                y = 22 - r["age"]; f = r["min"] / (r["min"] + 250); r["bpm_aa"] = r["bpm"] + growth(r["age"]); r["bpm_x_young"] = r["bpm"] * f * y; r["usg_x_young"] = (r["usg"] - Z["usg"][0]) * f * y; r["stocks_x_young"] = sub(r["stocks100"], 0) * f * y; r["min_x_young"] = r["mpg"] * y
                r["est_bpm_career_aa"] = r["career_est_bpm"] + growth(r["age"]) if r.get("career_est_bpm") is not None else None
                r["usg_x_ts"] = f * (r["usg"] - Z["usg"][0]) * (r["ts"] - Z["ts"][0]); r["bpm_x_sos"] = r["bpm"] * f * ((r["sos"] or 0) + 10) / 10
        return rows
    second(full); cols = finish_dictionary(os.path.join(OUT, f"college_dictionary{TAG}.csv"))
    miss = sorted({k for r in full for k in r} - set(cols) - {"und"}); dead = [c for c in cols if all(r.get(c) is None for r in full)]
    if miss or dead: print("NOT IN DICTIONARY:", miss, "| NEVER FILLED:", dead)
    UF = "college_small" if SMALL else "college_undrafted"; SMALL or write(os.path.join(OUT, f"college_features{TAG}.csv"), [r for r in full if not r["und"]], cols); U = [r for r in full if r["und"]]; U and write(os.path.join(OUT, UF + ".csv"), U, cols); print("full table:", len(full), "rows,", len(cols), "columns", flush=True)
    E = {}
    for s in sorted(need):
        if s < THIS: E[s] = Season(s, need[s], f"{s - 1}-12-23"); print("early", s, len(E[s].A), flush=True)
    early = [r for r in second(build(E.get)) if r["draft"] < THIS]
    SMALL or write(os.path.join(OUT, f"college_features{TAG}_early.csv"), [r for r in early if not r["und"]], cols); U and write(os.path.join(OUT, UF + "_early.csv"), [r for r in early if r["und"]], cols); print("early table:", len(early), "rows", flush=True)


if __name__ == "__main__": main()
