"""Parse downloaded games into lineup chances and per-player game counts.

  python3 py/parse.py 2027

Writes data/chances_<season>.csv (one row per chance, with the ten players on court) and
data/pgames_<season>.csv (one row per player-game: his own counts and his team's and
opponents' counts while he was on court), plus a short check report.

Chances: a possession starts when a team first acts on offence (shot, free throw, turnover)
after the other team had the ball, or takes a defensive rebound; an offensive rebound starts a
new chance inside the same possession. A chance is a "shot chance" if it has a field-goal or
(non-technical) free-throw attempt.
"""
import csv, gzip, json, os, re, sys, glob
from collections import defaultdict

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
SHOT_TYPES = {"JumpShot", "LayUpShot", "DunkShot", "TipShot"}
RIM_TYPES = {"LayUpShot", "DunkShot", "TipShot"}
IGNORE = {"Jumpball", "OfficialTVTimeOut", "ShortTimeOut", "RegularTimeOut", "End Game",
          "Coach's Challenge (Overturned)", "Coach's Challenge (Upheld)", "Coach's Challenge (Stands)"}
FT_RE = re.compile(r"free throw (\d) of (\d)")
FOOT_RE = re.compile(r"(\d+)-foot")


def secs_elapsed(per, clk):
    mm, ss = clk.split(":") if ":" in clk else ("0", clk)
    rem = int(mm) * 60 + float(ss)
    return (per - 1) * 1200 + 1200 - rem if per <= 2 else 2400 + (per - 3) * 300 + 300 - rem


def is_made(p):
    t = p["text"]
    return bool(p.get("score")) or "makes" in t or " made " in t


def shot_zone(p):
    if p["pts"] == 3 or "three point" in p["text"].lower():
        return "three"
    m = FOOT_RE.search(p["text"])
    if m:
        dist = int(m.group(1))
    elif p["x"] is not None and p["y"] is not None and 0 <= p["x"] <= 50 and 0 <= p["y"] <= 94:
        dist = ((p["x"] - 25) ** 2 + p["y"] ** 2) ** 0.5
    else:
        dist = None
    if p["type"] in RIM_TYPES or (dist is not None and dist <= 2 and FOOT_RE.search(p["text"])):
        return "rim"      # layups, dunks, tip-ins (as Torvik counts rim shots); coordinates are too rough to use alone
    return "mid"


STAT_KEYS = ["secs", "pts", "fga", "fgm", "rim_a", "rim_m", "mid_a", "mid_m", "three_a", "three_m", "fta", "ftm",
             "ast", "tov", "stl", "blk", "oreb", "dreb", "pf",
             "t_fga", "t_fgm", "t_fta", "t_tov", "t_oreb", "t_dreb", "o_oreb", "o_dreb", "o_2pa", "o_fga", "poss_o", "poss_d"]


def parse_game(g):
    teams = [t["id"] for t in g["teams"]]
    if len(teams) != 2 or not g["plays"] or not g["box"]:
        return None
    home = {t["id"]: (0 if g["neutral"] else (1 if t["home"] else -1)) for t in g["teams"]}
    other = {teams[0]: teams[1], teams[1]: teams[0]}
    team_of = {b["id"]: b["tm"] for b in g["box"]}
    on = {t: set(b["id"] for b in g["box"] if b["tm"] == t and b["starter"]) for t in teams}
    S = defaultdict(lambda: defaultdict(float))
    last_seen = defaultdict(int)
    chances, issues = [], {"fixes": 0, "plays": 0}
    st = {"off": None, "poss": 0, "ch": None, "last_miss": None, "hs": 0, "as": 0}
    prev_t = 0.0
    home_id = [t for t in teams if home[t] == 1]

    def margin_garbage(per, clk):
        rem = 2400 - secs_elapsed(per, clk) if per <= 2 else 0
        m = abs((st["hs"] or 0) - (st["as"] or 0))
        return per == 2 and (m >= 30 or (m >= 20 and rem <= 300))

    def close():
        if st["ch"] is not None:
            chances.append(st["ch"])
            st["ch"] = None

    def new_chance(team, p, new_poss):
        close()
        if new_poss or st["off"] != team:
            st["poss"] += 1
            st["off"] = team
            for q in on[team]:
                S[q]["poss_o"] += 1
            for q in on[other[team]]:
                S[q]["poss_d"] += 1
        o = sorted(on[team]); d = sorted(on[other[team]])
        st["ch"] = {"game": g["id"], "poss": st["poss"], "off": team, "def": other[team], "home": home[team],
                    "o": o, "d": d, "pts": 0, "shot": 0, "garbage": int(margin_garbage(p["per"], p["clk"]))}

    def ensure_on(team, pid, i):
        if pid in on[team]:
            return
        issues["fixes"] += 1
        on[team].add(pid)
        if len(on[team]) > 5:
            drop = min((q for q in on[team] if q != pid), key=lambda q: last_seen[q])
            on[team].discard(drop)

    for i, p in enumerate(g["plays"]):
        t = secs_elapsed(p["per"], p["clk"])
        dt = max(0.0, t - prev_t); prev_t = t
        for tm in teams:
            for q in on[tm]:
                S[q]["secs"] += dt
        if p.get("hs") is not None:
            st["hs"], st["as"] = p["hs"], p["as"]
        typ, tm, ath = p["type"], p["tm"], p["ath"]
        if typ == "Substitution":
            if ath and tm in on:
                if "subbing out" in p["text"]:
                    on[tm].discard(ath[0])
                elif "subbing in" in p["text"]:
                    on[tm].add(ath[0])
            continue
        if typ in IGNORE:
            continue
        if typ == "End Period":
            close(); st["off"] = None
            continue
        issues["plays"] += 1
        actor = ath[0] if ath else None
        if actor and tm in on and team_of.get(actor) == tm and typ not in ("Technical Foul",):
            ensure_on(tm, actor, i)
            last_seen[actor] = i
        if tm not in on:
            continue
        opp = other[tm]
        if typ in SHOT_TYPES:
            if st["off"] != tm or st["ch"] is None:
                new_chance(tm, p, st["off"] != tm)
            made = is_made(p)
            z = shot_zone(p)
            ch = st["ch"]; ch["shot"] = 1
            if made:
                ch["pts"] += p["pts"]
            if actor:
                s = S[actor]; s["fga"] += 1; s[z + "_a"] += 1
                if made:
                    s["fgm"] += 1; s[z + "_m"] += 1; s["pts"] += p["pts"]
            for q in on[tm]:
                S[q]["t_fga"] += 1; S[q]["t_fgm"] += made
            for q in on[opp]:
                S[q]["o_fga"] += 1
                if z != "three":
                    S[q]["o_2pa"] += 1
            if made and len(ath) > 1 and "assist" in p["text"].lower():
                S[ath[1]]["ast"] += 1
            st["last_miss"] = None if made else ("fg", tm)
        elif typ == "MadeFreeThrow":
            if "technical" in p["text"].lower():
                if actor and is_made(p):
                    S[actor]["pts"] += 1; S[actor]["fta"] += 1; S[actor]["ftm"] += 1
                continue
            if st["off"] != tm or st["ch"] is None:
                new_chance(tm, p, st["off"] != tm)
            made = is_made(p)
            m = FT_RE.search(p["text"]); last = (not m) or m.group(1) == m.group(2)
            ch = st["ch"]; ch["shot"] = 1; ch["pts"] += 1 if made else 0
            if actor:
                S[actor]["fta"] += 1; S[actor]["ftm"] += made; S[actor]["pts"] += made
            for q in on[tm]:
                S[q]["t_fta"] += 1
            st["last_miss"] = ("ft", tm) if (not made and last) else None
        elif "Turnover" in typ:
            if st["off"] != tm or st["ch"] is None:
                new_chance(tm, p, st["off"] != tm)
            if actor:
                S[actor]["tov"] += 1
            for q in on[tm]:
                S[q]["t_tov"] += 1
            st["last_miss"] = None
        elif typ == "Steal":
            if actor:
                S[actor]["stl"] += 1
        elif typ == "Block Shot":
            if actor:
                S[actor]["blk"] += 1
        elif typ == "PersonalFoul":
            if actor:
                S[actor]["pf"] += 1
        elif typ in ("Offensive Rebound", "Defensive Rebound", "Dead Ball Rebound"):
            if typ == "Dead Ball Rebound":
                if st["last_miss"] is None:
                    continue           # after a missed first free throw: not a real rebound
                kind = "off" if tm == st["last_miss"][1] else "def"
            else:
                kind = "off" if typ == "Offensive Rebound" else "def"
            shooter = tm if kind == "off" else opp
            if kind == "off":
                if actor:
                    S[actor]["oreb"] += 1
                for q in on[tm]:
                    S[q]["t_oreb"] += 1
                for q in on[opp]:
                    S[q]["o_oreb"] += 1
                if st["off"] == tm:
                    new_chance(tm, p, False)
            else:
                if actor:
                    S[actor]["dreb"] += 1
                for q in on[tm]:
                    S[q]["t_dreb"] += 1
                for q in on[opp]:
                    S[q]["o_dreb"] += 1
                close(); st["off"] = None
                st["pending_def"] = tm
            st["last_miss"] = None
        # a defensive rebound hands the ball over: the next chance starts when that team acts
    close()
    return chances, S, issues


def box_only(g, date, pw):
    """A game with a box score but no play-by-play: each player's own line, with the on-court counts left at 0."""
    if len(g["teams"]) != 2 or not g["box"]: return
    ids = [t["id"] for t in g["teams"]]; hm = {t["id"]: (0 if g["neutral"] else (1 if t["home"] else -1)) for t in g["teams"]}
    for b in g["box"]:
        x = b["stats"]
        if b.get("dnp") or b["tm"] not in ids or not str(x.get("minutes") or "").isdigit() or int(x["minutes"]) == 0: continue
        two = lambda k: [int(v) if v.isdigit() else 0 for v in str(x.get(k) or "0-0").split("-")]; one = lambda k: int(x[k]) if str(x.get(k) or "").isdigit() else 0
        (fgm, fga), (tpm, tpa), (ftm, fta) = two("fieldGoalsMade-fieldGoalsAttempted"), two("threePointFieldGoalsMade-threePointFieldGoalsAttempted"), two("freeThrowsMade-freeThrowsAttempted")
        s = {"secs": 60 * int(x["minutes"]), "pts": one("points"), "fga": fga, "fgm": fgm, "three_a": tpa, "three_m": tpm, "fta": fta, "ftm": ftm, "ast": one("assists"), "tov": one("turnovers"),
             "stl": one("steals"), "blk": one("blocks"), "oreb": one("offensiveRebounds"), "dreb": one("defensiveRebounds"), "pf": one("fouls")}
        pw.writerow([g["id"], date, b["id"], b["name"], b["tm"], ids[1 - ids.index(b["tm"])], hm[b["tm"]], x["minutes"], one("points")] + [round(float(s.get(k, 0)), 1) for k in STAT_KEYS])


def main(season):
    raw = sorted(glob.glob(os.path.join(ROOT, "data", "raw", str(season), "*.json.gz")))
    idx = json.load(open(os.path.join(ROOT, "data", f"games_{season}.json")))
    cf = open(os.path.join(ROOT, "data", f"chances_{season}.csv"), "w", newline="")
    pf = open(os.path.join(ROOT, "data", f"pgames_{season}.csv"), "w", newline="")
    cw = csv.writer(cf); pw = csv.writer(pf)
    cw.writerow(["game", "date", "poss", "off", "def", "home"] + [f"o{k}" for k in range(1, 6)] + [f"d{k}" for k in range(1, 6)] + ["pts", "shot", "garbage"])
    pw.writerow(["game", "date", "id", "name", "tm", "opp", "home", "box_min", "box_pts"] + STAT_KEYS)
    n = bad5 = 0; fixes = plays = 0; pts_ok = 0
    for f in raw:
        g = json.load(gzip.open(f, "rt"))
        r = parse_game(g)
        if r is None:
            box_only(g, idx.get(g["id"], {}).get("date", (g.get("date") or "")[:10]), pw)
            continue
        chances, S, iss = r
        date = idx.get(g["id"], {}).get("date", (g.get("date") or "")[:10])
        n += 1; fixes += iss["fixes"]; plays += iss["plays"]
        ok5 = True
        for c in chances:
            if len(c["o"]) != 5 or len(c["d"]) != 5:
                ok5 = False; continue
            cw.writerow([c["game"], date, c["poss"], c["off"], c["def"], c["home"]] + c["o"] + c["d"] + [c["pts"], c["shot"], c["garbage"]])
        bad5 += not ok5
        tot = defaultdict(int)
        for c in chances:
            tot[c["off"]] += c["pts"]
        score = {t["id"]: int(t["score"] or 0) for t in g["teams"]}
        pts_ok += all(abs(tot[t] - score[t]) <= 2 for t in score)
        hm = {t["id"]: (0 if g["neutral"] else (1 if t["home"] else -1)) for t in g["teams"]}
        oth = {g["teams"][0]["id"]: g["teams"][1]["id"], g["teams"][1]["id"]: g["teams"][0]["id"]}
        for b in g["box"]:
            s = S.get(b["id"])
            if not s or b.get("dnp"):
                continue
            mn = b["stats"].get("minutes") or b["stats"].get("MIN")
            pt = b["stats"].get("points") or b["stats"].get("PTS")
            pw.writerow([g["id"], date, b["id"], b["name"], b["tm"], oth.get(b["tm"]), hm.get(b["tm"]), mn, pt] + [round(s.get(k, 0), 1) for k in STAT_KEYS])
    cf.close(); pf.close()
    rep = f"{season}: {n} games | games with 5 a side on every chance: {100 * (1 - bad5 / max(n, 1)):.1f}% (others lose only the odd chance) | lineup fixes {fixes} over {plays} plays | chance points match final score (within 2) in {100 * pts_ok / max(n, 1):.1f}% of games"
    print(rep)
    open(os.path.join(ROOT, "data", f"parse_{season}.txt"), "w").write(rep + "\n")


if __name__ == "__main__":
    main(int(sys.argv[1]))
