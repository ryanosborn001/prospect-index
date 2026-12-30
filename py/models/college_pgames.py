"""Every player-game of a season as one row of counts: box score plus everything the play-by-play gives without lineups.

  python3 py/models/college_pgames.py 2016 ... 2027     -> data/models/college_cache/pg_<season>.csv.gz

Same rules for every year. Box handling copies py/features.py (D-I v D-I only, unlisted teammates counted from ESPN's team totals).
Clock notes: ESPN stamps a defensive rebound at the shot's own time in 2016-19 and a few seconds later from 2025 (a mix between), so a
possession that starts with a rebound is timed from the MISSED SHOT, which is stamped the same way in every year.
"""
import csv, glob, gzip, json, os, sys
from collections import Counter, defaultdict
from multiprocessing import Pool
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from college_common import CACHE, P
sys.path.insert(0, P("py"))
from features import CNT, RIM, box_line, one_team
CTX = ["tr", "late", "pb", "oth"]           # transition, late clock, putback, everything else
PB = [f"{z}_{k}" for z in ("rim", "mid", "three") for k in ("a", "m", "astd")] + [f"{k}_{x}" for k in ("dunk", "lay", "tip") for x in "am"] \
    + [f"{z}_{c}_{x}" for z in ("rim", "mid", "three") for c in CTX for x in "am"] + ["npb_un2", "npb_unrim", "un3"] \
    + ["timed", "sec_sum", "blkd", "blkd_rim", "and1", "trips", "trip_fta", "a_rim", "a_mid", "a_three", "a_dunk", "a_tr", "tov_p", "tov_live", "stl_p",
       "stl_score", "blk_rim", "blk_mid", "blk_three", "cl_fga", "cl_fta", "cl_pts", "cl_ast", "cl_tov", "garb_fga", "pb_pts", "ftm_p", "fta_p",
       "xy2", "xy2_d", "xy3", "xy3_d", "xy3_deep", "xy3_corner", "xyj", "xyj_long", "xyj_short"]
HEAD = ["game", "date", "id", "name", "tm", "opp", "loc", "margin", "starter", "pbp"] + CNT + ["t_" + k for k in CNT] + ["o_" + k for k in CNT] + PB


def secs(per, clk):
    m, s = clk.split(":") if ":" in clk else ("0", clk)
    rem = int(m or 0) * 60 + float(s or 0)
    return (per - 1) * 1200 + 1200 - rem if per <= 2 else 2400 + (per - 3) * 300 + 300 - rem


def pbp(d, team_of):
    S = defaultdict(lambda: defaultdict(float)); ids = [t["id"] for t in d["teams"]]; oth = {ids[0]: ids[1], ids[1]: ids[0]}
    pl = [p for p in d["plays"] if p["type"] != "Substitution"]
    sc = {i: 0 for i in ids}           # running score from the plays themselves
    off = t0 = src = None; oreb = None; miss_t = None; stealer = None; trip = None
    def end_trip():
        nonlocal trip
        if trip:
            S[trip[0]]["trips"] += 1; S[trip[0]]["trip_fta"] += trip[2]
            if trip[3] and trip[2] == 1: S[trip[0]]["and1"] += 1
        trip = None
    last_make = (None, None)
    # some games put every shot at one spot: ignore their coordinates
    loc = Counter((p["x"], p["y"]) for p in pl if p["shot"] and p["x"] is not None and "free throw" not in p["text"].lower()); nl = sum(loc.values())
    bad_xy = nl > 0 and loc.most_common(1)[0][1] > .3 * nl
    for i, p in enumerate(pl):
        ty, tm, ath = p["type"], p["tm"], p["ath"]
        if ty == "End Period": end_trip(); off = t0 = src = oreb = None; stealer = None; continue
        try: t = secs(p["per"], p["clk"])
        except ValueError: continue
        if tm not in oth: continue
        a = ath[0] if ath else None; txt = p["text"].lower(); mar = sc[tm] - sc[oth[tm]]
        clutch = (p["per"] > 2 or (p["per"] == 2 and t >= 2100)) and abs(mar) <= 6
        if "free throw" in txt or ty in ("MadeFreeThrow", "MissedFreeThrow"):
            made = bool(p["score"])
            if a:
                s = S[a]; s["fta_p"] += 1; s["ftm_p"] += made
                if clutch: s["cl_fta"] += 1; s["cl_pts"] += made
                if "technical" not in txt:
                    if trip and trip[0] == a and trip[1] == t: trip[2] += 1
                    else: end_trip(); trip = [a, t, 1, last_make == (a, t)]
            sc[tm] += made
            if "technical" not in txt:
                if made: off, t0, src, oreb = oth[tm], t, "made", None
                miss_t = t
            continue
        if ty not in ("PersonalFoul", "Dead Ball Rebound") and "Rebound" not in ty: end_trip()
        if p["shot"] or ty in ("JumpShot", "LayUpShot", "DunkShot", "TipShot", "Three Point Jump Shot"):
            made = bool(p["score"]); three = p["pts"] == 3 or "three point" in txt or ty == "Three Point Jump Shot"
            z = "three" if three else "rim" if ty in RIM else "mid"; pts = 3 if three else 2
            dt = t - t0 if off == tm and t0 is not None else None
            putb = z != "three" and (ty == "TipShot" or (oreb is not None and oreb[0] == a and a and t - oreb[1] <= 6))
            if putb: ctx = "pb"
            elif oreb is None and dt is not None and ((src == "miss" and dt <= 10) or (src == "stl" and dt <= 7)): ctx = "tr"
            elif oreb is None and dt is not None and dt >= 24: ctx = "late"
            else: ctx = "oth"
            asst = made and len(ath) > 1 and "assist" in txt
            if a:
                s = S[a]; s[z + "_a"] += 1; s[z + "_m"] += made; s[f"{z}_{ctx}_a"] += 1; s[f"{z}_{ctx}_m"] += made
                k = {"DunkShot": "dunk", "LayUpShot": "lay", "TipShot": "tip"}.get(ty)
                if k and not three: s[k + "_a"] += 1; s[k + "_m"] += made
                if made:
                    if asst: s[z + "_astd"] += 1
                    elif three: s["un3"] += 1
                    elif not putb: s["npb_un2"] += 1; s["npb_unrim"] += z == "rim"
                    if putb: s["pb_pts"] += pts
                if dt is not None and oreb is None and 0 <= dt <= 45: s["timed"] += 1; s["sec_sum"] += dt
                if clutch: s["cl_fga"] += 1; s["cl_pts"] += pts * made
                if p["per"] >= 2 and abs(mar) >= 20: s["garb_fga"] += 1
                if made and stealer and stealer[0] == a and t - stealer[1] <= 7: s["stl_score"] += 1
                if not made and not three:
                    for q in pl[i + 1:i + 3]:
                        if q["type"] == "Block Shot" and q["tm"] == oth[tm] and q["clk"] == p["clk"]: s["blkd"] += 1; s["blkd_rim"] += z == "rim"; break
                x, y = p["x"], p["y"]
                if not bad_xy and x is not None and y is not None and (x, y) != (25, 0) and -5 <= x <= 55 and -10 <= y <= 47:
                    dist = ((x - 25) ** 2 + y ** 2) ** .5
                    if three:
                        if dist >= 18: s["xy3"] += 1; s["xy3_d"] += dist; s["xy3_deep"] += dist >= 25; s["xy3_corner"] += y <= 6
                    else:
                        s["xy2"] += 1; s["xy2_d"] += dist
                        if z == "mid": s["xyj"] += 1; s["xyj_long"] += dist >= 14; s["xyj_short"] += dist < 10
            if asst:
                q = S[ath[1]]; q["a_" + z] += 1; q["a_dunk"] += ty == "DunkShot"; q["a_tr"] += ctx == "tr"
                if clutch: q["cl_ast"] += 1
            if made: sc[tm] += pts; off, t0, src, oreb = oth[tm], t, "made", None; last_make = (a, t)
            else: miss_t = t; off = tm if off is None else off
            stealer = None if not made and not stealer else stealer
        elif "Turnover" in ty:
            live = any(q["type"] == "Steal" and q["tm"] == oth[tm] and q["clk"] == p["clk"] for q in pl[max(0, i - 1):i + 3]) or any(q["type"] == "Steal" and q["tm"] == oth[tm] for q in pl[i + 1:i + 2])
            if a:
                s = S[a]; s["tov_p"] += 1; s["tov_live"] += live
                if clutch: s["cl_tov"] += 1
            off, t0, src, oreb = oth[tm], t, ("stl" if live else "dead"), None
        elif ty == "Steal":
            if a: S[a]["stl_p"] += 1; stealer = (a, t)
        elif ty == "Block Shot":
            b = next((q for q in reversed(pl[max(0, i - 2):i]) if q["shot"] and not q["score"] and q["tm"] == oth[tm]), None)
            if a and b: S[a]["blk_three" if b["pts"] == 3 or "three point" in b["text"].lower() else "blk_rim" if b["type"] in RIM else "blk_mid"] += 1
        elif ty == "Offensive Rebound":
            if a: oreb = (a, miss_t if miss_t is not None else t)
            elif oreb is None and off == tm: oreb = ("team", t)
            off = tm
        elif ty == "Defensive Rebound":
            off, t0, src, oreb = tm, (miss_t if miss_t is not None else t), "miss", None
    end_trip()
    return S


def main(season):
    teams = json.load(open(P("data", "teams.json"))); n = rows = skipped = fixed = 0; os.makedirs(CACHE, exist_ok=True)
    with gzip.open(os.path.join(CACHE, f"pg_{season}.csv.gz"), "wt", newline="", compresslevel=4) as h:
        w = csv.writer(h); w.writerow(HEAD)
        for f in sorted(glob.glob(P("data", "raw", str(season), "*.json.gz")) + glob.glob(os.path.join(CACHE, "raw", str(season), "*.json.gz"))):
            d = json.load(gzip.open(f))
            if len(d["teams"]) != 2 or not all(t["id"] in teams for t in d["teams"]): continue
            tot = defaultdict(lambda: defaultdict(float)); lines = []
            fixed += one_team(d)
            for b in d["box"]:
                if b.get("dnp"): continue
                o = box_line(b["stats"])
                if o["min"] <= 0: continue
                lines.append((b, o))
                for k in CNT: tot[b["tm"]][k] += o[k]
            if len(tot) != 2: skipped += 1; continue
            gmin = 200 + 25 * max(0, round((max(v["min"] for v in tot.values()) - 200) / 25))
            for tm, st in (d.get("tot") or {}).items():
                if tm not in tot: continue
                o = box_line(st); o["min"] = gmin; o = {k: max(0.0, o[k] - tot[tm][k]) for k in CNT}
                if o["min"] < 5 or o["pts"] + o["fga"] <= 0: continue
                lines.append(({"id": "u" + tm, "name": "Unlisted teammates", "tm": tm}, o))
                for k in CNT: tot[tm][k] += o[k]
            ids = [t["id"] for t in d["teams"]]; S = pbp(d, None); n += 1
            sc = {t["id"]: int(t.get("score") or 0) for t in d["teams"]}; loc = {t["id"]: 0 if d["neutral"] else 1 if t["home"] else -1 for t in d["teams"]}
            has = int(sum(1 for p in d["plays"] if p["shot"]) >= 60)
            for b, o in lines:
                tm = b["tm"]; op = ids[1] if ids[0] == tm else ids[0]; s = S.get(b["id"], {}) if has else {}
                g = lambda v: int(v) if v == int(v) else round(v, 1)
                w.writerow([d["id"], (d["date"] or "")[:10], b["id"], b["name"], tm, op, loc[tm], sc[tm] - sc[op], int(bool(b.get("starter"))), has]
                           + [g(o[k]) for k in CNT] + [g(tot[tm][k]) for k in CNT] + [g(tot[op][k]) for k in CNT] + [g(s.get(k, 0)) for k in PB]); rows += 1
    return f"{season}: {n} games ({skipped} without a full box, {fixed} with players listed twice), {rows} player-games"


if __name__ == "__main__":
    with Pool(3) as p:
        for r in p.imap_unordered(main, [int(a) for a in sys.argv[1:]]): print(r, flush=True)
