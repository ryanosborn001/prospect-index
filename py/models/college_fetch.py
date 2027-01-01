"""Earlier college seasons, listed college height/weight and old team scores from ESPN's public JSON APIs (max 6 at once).

  python3 py/models/college_fetch.py careers      -> data/models/college_cache/careers.json   (resumable)
  python3 py/models/college_fetch.py games 2017 30          (USC 2016-17, for De'Anthony Melton)
  python3 py/models/college_fetch.py scores 2013 2014 2015  -> data/models/college_cache/scores_<season>.json

careers.json: id -> {bio:{ht,wt,dob,cls}, seasons:{season:{teams:[ids], stats:{...totals}}}}. Only the league
"mens-college-basketball" is read, so nothing from the NBA can get in.
"""
import json, os, sys, time, urllib.error, urllib.request, datetime as dt
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from college_common import CACHE, P, class_list, undrafted
UA = {"User-Agent": "Mozilla/5.0 (compatible; stats-script)"}
CORE = "http://sports.core.api.espn.com/v2/sports/basketball/leagues/mens-college-basketball"
SITE = "https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball"
KEEP = {"gamesPlayed": "g", "gamesStarted": "gs", "minutes": "min", "points": "pts", "fieldGoalsMade": "fgm", "fieldGoalsAttempted": "fga",
        "threePointFieldGoalsMade": "tpm", "threePointFieldGoalsAttempted": "tpa", "freeThrowsMade": "ftm", "freeThrowsAttempted": "fta",
        "offensiveRebounds": "oreb", "defensiveRebounds": "dreb", "assists": "ast", "turnovers": "tov", "steals": "stl", "blocks": "blk", "fouls": "pf"}


def get(url, tries=4):
    for k in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r: return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code == 404: return None
            if k == tries - 1: raise
        except Exception:
            if k == tries - 1: raise
        time.sleep(2 * (k + 1))


def career(pid):
    out = {"bio": {}, "seasons": {}}
    a = get(f"{CORE}/athletes/{pid}")
    if a:
        out["bio"] = {"ht": a.get("height"), "wt": a.get("weight"), "dob": (a.get("dateOfBirth") or "")[:10] or None,
                      "cls": (a.get("experience") or {}).get("years"), "name": a.get("fullName")}
    log = get(f"{CORE}/athletes/{pid}/statisticslog") or {}
    for e in log.get("entries", []):
        s = e["season"]["$ref"].split("/seasons/")[1].split("?")[0].split("/")[0]
        teams, tot = [], None
        for x in e["statistics"]:
            if x["type"] == "total": tot = x["statistics"]["$ref"]
            elif x["type"] == "team": teams.append(x["team"]["$ref"].split("/teams/")[1].split("?")[0])
        st = {}
        d = get(tot.replace("https://", "http://")) if tot else None
        for c in ((d or {}).get("splits") or {}).get("categories", []):
            for v in c["stats"]:
                if v["name"] in KEEP: st[KEEP[v["name"]]] = v.get("value")
        out["seasons"][s] = {"teams": teams, "stats": st}
    return out


def careers():
    f = os.path.join(CACHE, "careers.json"); C = json.load(open(f)) if os.path.exists(f) else {}
    todo = sorted({r["id"] for r in class_list() + undrafted() + undrafted("small_school") if r["id"] and r["id"].isdigit()} - set(C)); t0 = time.time()
    print(len(todo), "players to fetch", flush=True)
    with ThreadPoolExecutor(6) as ex:
        for i in range(0, len(todo), 60):
            if time.time() - t0 > 540: print("time up, run again"); break
            for pid, r in zip(todo[i:i + 60], ex.map(lambda p: (career(p)), todo[i:i + 60])): C[pid] = r
            json.dump(C, open(f, "w")); print(len(C), round(time.time() - t0), flush=True)


def scores(season):
    teams = json.load(open(P("data", "teams.json"))); d = dt.date(season - 1, 11, 1); days = []
    while d <= dt.date(season, 4, 10): days.append(d); d += dt.timedelta(days=1)
    def day(d):
        out = []
        for e in (get(f"{SITE}/scoreboard?dates={d:%Y%m%d}&groups=50&limit=500") or {}).get("events", []):
            c = e["competitions"][0]; t = {x["homeAway"]: x for x in c["competitors"]}
            if not e["status"]["type"].get("completed") or "home" not in t or "away" not in t: continue
            out.append({"id": e["id"], "date": f"{d:%Y-%m-%d}", "neutral": c.get("neutralSite", False), "h": t["home"]["team"]["id"], "a": t["away"]["team"]["id"],
                        "hs": int(t["home"].get("score") or 0), "as": int(t["away"].get("score") or 0), "d1": all(x["team"]["id"] in teams for x in c["competitors"])})
        return out
    with ThreadPoolExecutor(6) as ex: G = {g["id"]: g for gs in ex.map(day, days) for g in gs}
    json.dump(list(G.values()), open(os.path.join(CACHE, f"scores_{season}.json"), "w")); print(season, len(G), "games", flush=True)


def games(season, team):
    """One team's missing games (De'Anthony Melton's 2016-17 USC season is not in data/raw) -> college_cache/raw/<season>/."""
    sys.path.insert(0, P("py")); import gzip; from fetch import slim
    G = [g["id"] for g in json.load(open(P("data", "hist", f"scores_{season}.json"))) if g["d1"] and team in (g["h"], g["a"])]; d = os.path.join(CACHE, "raw", str(season)); os.makedirs(d, exist_ok=True)
    G = [g for g in G if not os.path.exists(P("data", "raw", str(season), g + ".json.gz")) and not os.path.exists(os.path.join(d, g + ".json.gz"))]
    def one(g):
        x = slim(get(f"{SITE}/summary?event={g}"))
        with gzip.open(os.path.join(d, g + ".json.gz"), "wt") as f: json.dump(x, f)
    with ThreadPoolExecutor(6) as ex: list(ex.map(one, G))
    print(season, team, len(G), "games added")


if __name__ == "__main__":
    if sys.argv[1] == "games": games(int(sys.argv[2]), sys.argv[3])
    elif sys.argv[1] == "careers": careers()
    else:
        for s in sys.argv[2:]: scores(int(s))
