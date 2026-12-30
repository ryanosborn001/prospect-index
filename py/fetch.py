"""Download Division I men's college play-by-play from ESPN's public site API.

  python3 py/fetch.py 2027            # this season (2026-27), up to yesterday
  python3 py/fetch.py 2026            # last season (2025-26)

Saves one slim, gzipped JSON per completed game (plays + box score) in data/raw/<season>/,
the D-I team list and current rosters in data/. Already-downloaded games are skipped.
Only games where both teams are Division I are kept.
"""
import gzip, json, os, sys, time, datetime as dt, urllib.request
from concurrent.futures import ThreadPoolExecutor

BASE = "https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball"
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
UA = {"User-Agent": "prospect-board/1.0"}


def get(url, tries=4):
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
                return json.load(r)
        except Exception as e:
            if k == tries - 1:
                raise
            time.sleep(2 * (k + 1))


def d1_teams():
    f = os.path.join(ROOT, "data", "teams.json")
    t = get(f"{BASE}/teams?groups=50&limit=500")["sports"][0]["leagues"][0]["teams"]
    teams = {x["team"]["id"]: {"name": x["team"]["displayName"], "short": x["team"].get("shortDisplayName"),
                               "loc": x["team"].get("location"), "abbr": x["team"].get("abbreviation")} for x in t}
    json.dump(teams, open(f, "w"))
    return teams


def rosters(teams):
    out = {}
    def one(tid):
        try:
            r = get(f"{BASE}/teams/{tid}/roster")
        except Exception:
            return tid, []
        return tid, [{"id": a["id"], "name": a["fullName"], "ht": a.get("height"), "htd": a.get("displayHeight"),
                      "wt": a.get("weight"), "cls": (a.get("experience") or {}).get("years"),
                      "pos": (a.get("position") or {}).get("abbreviation"),
                      "country": (a.get("birthPlace") or {}).get("country")} for a in r.get("athletes", [])]
    with ThreadPoolExecutor(8) as ex:
        for tid, ath in ex.map(one, teams):
            out[tid] = ath
    json.dump(out, open(os.path.join(ROOT, "data", "rosters.json"), "w"))
    return out


def slim(d):
    comp = d["header"]["competitions"][0]
    teams = [{"id": c["team"]["id"], "home": c["homeAway"] == "home", "score": c.get("score")} for c in comp["competitors"]]
    plays = [{"i": p.get("sequenceNumber"), "per": p["period"]["number"], "clk": p["clock"]["displayValue"],
              "type": p["type"]["text"], "text": p.get("text", ""), "tm": (p.get("team") or {}).get("id"),
              "ath": [q["athlete"]["id"] for q in p.get("participants", []) if q.get("athlete")],
              "pts": p.get("scoreValue", 0), "score": p.get("scoringPlay", False), "shot": p.get("shootingPlay", False),
              "x": (p.get("coordinate") or {}).get("x"), "y": (p.get("coordinate") or {}).get("y"),
              "hs": p.get("homeScore"), "as": p.get("awayScore")} for p in d.get("plays", [])]
    box = []
    for t in d.get("boxscore", {}).get("players", []):
        if not t.get("statistics"):
            continue
        st = t["statistics"][0]
        for a in st["athletes"]:
            if not (a.get("athlete") or {}).get("id"): continue  # team lines and unidentified players
            box.append({"tm": t["team"]["id"], "id": a["athlete"]["id"], "name": a["athlete"]["displayName"],
                        "starter": a.get("starter", False), "dnp": a.get("didNotPlay", False),
                        "stats": dict(zip(st.get("keys") or st.get("labels", []), a.get("stats", [])))})
    return {"id": d["header"]["id"], "date": comp.get("date"), "neutral": comp.get("neutralSite", False),
            "teams": teams, "plays": plays, "box": box}


def season_dates(season):
    start = dt.date(season - 1, 11, 1)
    end = min(dt.date(season, 4, 10), dt.date.today() - dt.timedelta(days=1))
    d = start
    while d <= end:
        yield d
        d += dt.timedelta(days=1)


def main(season):
    teams = d1_teams()
    if season >= 2027:
        rosters(teams)
    raw = os.path.join(ROOT, "data", "raw", str(season))
    os.makedirs(raw, exist_ok=True)
    idx_f = os.path.join(ROOT, "data", f"games_{season}.json")
    idx = json.load(open(idx_f)) if os.path.exists(idx_f) else {}

    def day(d):
        try:
            sb = get(f"{BASE}/scoreboard?dates={d:%Y%m%d}&groups=50&limit=500")
        except Exception:
            return []
        out = []
        for e in sb.get("events", []):
            c = e["competitions"][0]
            ids = [x["team"]["id"] for x in c["competitors"]]
            if e["status"]["type"].get("completed") and all(i in teams for i in ids):
                out.append({"id": e["id"], "date": f"{d:%Y-%m-%d}"})
        return out

    days = [d for d in season_dates(season) if f"{d:%Y-%m-%d}" not in {g["date"] for g in idx.values()} or d >= dt.date.today() - dt.timedelta(days=3)]
    with ThreadPoolExecutor(6) as ex:
        for games in ex.map(day, days):
            for g in games:
                idx[g["id"]] = g
    json.dump(idx, open(idx_f, "w"))
    # ESPN sometimes adds the play-by-play late: ask again for a week
    recent = f"{dt.date.today() - dt.timedelta(days=8):%Y-%m-%d}"
    def empty(g):
        with gzip.open(os.path.join(raw, g + ".json.gz"), "rt") as f: return not json.load(f)["plays"]
    todo = [g for g in idx if not os.path.exists(os.path.join(raw, g + ".json.gz")) or season >= 2027 and idx[g]["date"] >= recent and empty(g)]
    print(f"{season}: {len(idx)} D-I vs D-I games, {len(todo)} to download", flush=True)

    def game(gid):
        try:
            d = slim(get(f"{BASE}/summary?event={gid}"))
        except Exception as e:
            return gid, str(e)
        with gzip.open(os.path.join(raw, gid + ".json.gz"), "wt") as f:
            json.dump(d, f)
        return gid, None

    fails = 0
    with ThreadPoolExecutor(6) as ex:
        for k, (gid, err) in enumerate(ex.map(game, todo), 1):
            fails += err is not None
            if k % 250 == 0:
                print(f"  {k}/{len(todo)}", flush=True)
    print(f"{season}: done, {fails} failed", flush=True)


if __name__ == "__main__":
    main(int(sys.argv[1]))
