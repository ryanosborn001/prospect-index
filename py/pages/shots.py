"""Shot maps page -> data/scout/shots.json: every shot by every prospect this season, with where, made or missed, and assisted or not.

  python3 py/pages/shots.py

Read straight from data/raw/2027 (ESPN's play-by-play). Spots are whole feet from the rim. Free throws are left out.
Each shot is four characters: x, y, what it was, which game (see CODE below). The box score is kept beside it so gaps can be shown.
"""
import csv, glob, gzip, json, os, sys
from collections import defaultdict
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."); d = lambda *a: os.path.join(ROOT, *a)
OUT = d("data", "scout", "shots.json")
A0 = 40                     # CODE: character = chr(number + 40), skipping the backslash. x 0-50; y + 5; kind = zone * 8 + result * 1; game = place in his game list
RIM = {"LayUpShot", "DunkShot", "TipShot"}
ZONES = ["rim", "in10", "mid", "long", "corner", "above", "two?", "three?"]   # the last two: no location given


def ch(n):
    n += A0
    return chr(n + 1 if n >= 92 else n)


def fail(why):
    print("Shot maps: " + why + ". Old file kept."); sys.exit(1)


def zone(p):
    x, y, nowhere = p["x"], p["y"], p["x"] is None or p["y"] is None or (p["x"] == 25 and p["y"] == 0)
    if p["pts"] == 3:
        return 7 if nowhere else 4 if abs(x - 25) >= 21 and y <= 5 else 5
    if p["type"] in RIM: return 0
    if nowhere: return 6
    r = ((x - 25) ** 2 + y ** 2) ** .5
    return 1 if r <= 10 else 2 if r <= 16 else 3


def secs(clk):
    m, s = clk.split(":") if ":" in clk else (0, clk)
    return 60 * int(m) + float(s)


def result(p, plays, i):
    """0 missed, 1 made with no assist, 2 made and assisted, 3 made from his own offensive rebound (within 3 seconds) or a tip-in"""
    if not p["score"]: return 0
    if "assist" in p["text"].lower(): return 2
    if p["type"] == "TipShot": return 3
    t = secs(p["clk"])
    for q in reversed(plays[max(0, i - 4):i]):
        if q["type"] == "Offensive Rebound" and q["ath"][:1] == p["ath"][:1] and q["per"] == p["per"] and 0 <= secs(q["clk"]) - t <= 3: return 3
    return 1


def pair(s):
    a, _, b = str(s or "").partition("-")
    return (int(a), int(b)) if a.isdigit() and b.isdigit() else (0, 0)


def main():
    try:
        want = {r["id"] for r in csv.DictReader(open(d("data", "prospects_out.csv"), encoding="utf-8")) if r["id"]}
        day = {k: v["date"] for k, v in json.load(open(d("data", "games_2027.json"))).items()}
        teams = json.load(open(d("data", "teams.json"), encoding="utf-8"))
        rt = {r["tm"]: float(r["team_rtg"]) for r in csv.DictReader(open(d("data", "features_2027.csv"), encoding="utf-8")) if r["team_rtg"] not in ("", "NA")}
    except (OSError, KeyError, ValueError) as e: fail(f"could not read an input ({e})")
    top = set(sorted(rt, key=lambda t: -rt[t])[:75]); files = sorted(glob.glob(d("data", "raw", "2027", "*.json.gz")))
    if len(want) < 50 or len(top) < 75 or not files: fail("inputs look incomplete")
    base = [[[0] * 4 for _ in ZONES] for _ in range(2)]            # all of Division I: [every game, against top-75 teams][zone][result]
    G, bad, last = defaultdict(list), 0, ""
    for f in files:
        try: g = json.load(gzip.open(f, "rt", encoding="utf-8")); tms = [t["id"] for t in g["teams"]]; pl = g["plays"]; box = {b["id"]: b for b in g["box"]}
        except (OSError, EOFError, ValueError, KeyError): bad += 1; continue
        if len(tms) != 2 or any(t not in teams for t in tms): continue
        other, date, mine = {tms[0]: tms[1], tms[1]: tms[0]}, day.get(g["id"], g["date"][:10]), defaultdict(list); last = max(last, date)
        for i, p in enumerate(pl):
            if not p["shot"] or p["type"] == "MadeFreeThrow" or "free throw" in p["text"].lower() or p["tm"] not in other: continue
            z, r = zone(p), result(p, pl, i); base[0][z][r] += 1
            if other[p["tm"]] in top: base[1][z][r] += 1
            if p["ath"] and p["ath"][0] in want: mine[p["ath"][0]].append((p["x"], p["y"], z, r))
        for i in want & (set(box) | set(mine)):
            b = box.get(i); s = (b or {}).get("stats") or {}; q = mine.get(i, [])
            if (not s or b["dnp"]) and not q: continue
            fgm, fga = pair(s.get("fieldGoalsMade-fieldGoalsAttempted")); tpm, tpa = pair(s.get("threePointFieldGoalsMade-threePointFieldGoalsAttempted"))
            if b: G[i].append((date, other[b["tm"]], int(other[b["tm"]] in top), [fga, fgm, tpa, tpm], q))
    if bad > len(files) * .02: fail(f"{bad} of {len(files)} games could not be read")
    out, opps, shots, off = {}, {}, 0, []
    for i, L in G.items():
        L.sort(key=lambda g: g[:2]); s, games = [], []
        for n, (date, opp, t, bx, q) in enumerate(L):
            opps[opp] = teams[opp]["short"]; got = [len(q), sum(r > 0 for *_, r in q), sum(z in (4, 5, 7) for _, _, z, _ in q), sum(z in (4, 5, 7) and r > 0 for _, _, z, r in q)]
            games.append([date[5:], opp, t] + ([bx, got] if bx != got else []))
            if bx != got: off.append((i, date, opp, bx, got))
            for x, y, z, r in q: s.append(ch(min(50, max(0, x if x is not None else 25))) + ch(min(70, max(-5, y if y is not None else 0)) + 5) + ch(z * 8 + r) + ch(n)); shots += 1
        out[i] = {"g": games, "s": "".join(s)}
    try: old = sum(len(v["s"]) // 4 for v in json.load(open(OUT, encoding="utf-8"))["p"].values())
    except (OSError, KeyError, ValueError): old = 0
    if len(out) < 40 or shots < .9 * old: fail(f"only {shots} shots for {len(out)} prospects, {old} last time")
    os.makedirs(os.path.dirname(OUT), exist_ok=True); tmp = f"{OUT}.{os.getpid()}.tmp"
    with open(tmp, "w", encoding="utf-8") as o: json.dump({"through": last, "year": int(last[:4]), "base": base, "opp": opps, "p": out}, o, separators=(",", ":"), ensure_ascii=False)
    os.replace(tmp, OUT)
    print(f"Shot maps: {shots} shots by {len(out)} prospects through {last}; {os.path.getsize(OUT) // 1024} KB; {len(off)} player-games differ from the box score; {bad} games unreadable")
    for x in off: print("  differs", *x)


if __name__ == "__main__": main()
