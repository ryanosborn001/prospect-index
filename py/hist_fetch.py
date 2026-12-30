"""Historical data for the Projected RAPM model.

  python3 py/hist_fetch.py            # drafts 2016-2024, scores for every D-I game in those seasons,
                                      # full games (plays + box) for every team that had a college draftee

Draft classes: data/draft_<year>.json (py/draft.py).  Scores: data/hist/scores_<season>.json.
Games: data/raw/<season>/<id>.json.gz (same slim format as this season's games).
"""
import gzip, json, os, sys, datetime as dt
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch import BASE, ROOT, get, slim, season_dates
import draft as draftmod

YEARS = [int(a) for a in sys.argv[1:]] or list(range(2016, 2025))
P = lambda *a: os.path.join(ROOT, *a)


def scores(season, teams):
    """Every completed D-I vs D-I game: home/away, neutral, final score."""
    f = P("data", "hist", f"scores_{season}.json")
    if os.path.exists(f): return json.load(open(f))
    def day(d):
        try: sb = get(f"{BASE}/scoreboard?dates={d:%Y%m%d}&groups=50&limit=500")
        except Exception: return []
        out = []
        for e in sb.get("events", []):
            c = e["competitions"][0]
            if not e["status"]["type"].get("completed"): continue
            t = {x["homeAway"]: x for x in c["competitors"]}
            if "home" not in t or "away" not in t: continue
            out.append({"id": e["id"], "date": f"{d:%Y-%m-%d}", "neutral": c.get("neutralSite", False),
                        "h": t["home"]["team"]["id"], "a": t["away"]["team"]["id"], "hs": int(t["home"].get("score") or 0), "as": int(t["away"].get("score") or 0),
                        "d1": all(x["team"]["id"] in teams for x in c["competitors"])})
        return out
    days = [d for d in season_dates(season)]
    with ThreadPoolExecutor(6) as ex:
        G = {g["id"]: g for gs in ex.map(day, days) for g in gs}
    out = list(G.values()); json.dump(out, open(f, "w"))
    return out


def main():
    os.makedirs(P("data", "hist"), exist_ok=True)
    teams = json.load(open(P("data", "teams.json")))
    for y in YEARS:
        if not os.path.exists(P("data", f"draft_{y}.json")): draftmod.main(y)
    for s in YEARS:
        S = scores(s, teams)
        dr = json.load(open(P("data", f"draft_{s}.json")))
        tids = {p["school_id"] for p in dr["picks"] if p["college"] and p.get("school_id")}
        todo = [g["id"] for g in S if (g["h"] in tids or g["a"] in tids)]
        raw = P("data", "raw", str(s)); os.makedirs(raw, exist_ok=True)
        need = [g for g in todo if not os.path.exists(os.path.join(raw, g + ".json.gz"))]
        print(f"{s}: {len(S)} games scored, {len(tids)} draftee teams, {len(todo)} games, {len(need)} to download", flush=True)
        def game(gid):
            try: d = slim(get(f"{BASE}/summary?event={gid}"))
            except Exception as e: return str(e)
            with gzip.open(os.path.join(raw, gid + ".json.gz"), "wt") as f: json.dump(d, f)
        with ThreadPoolExecutor(6) as ex:
            fails = sum(r is not None for r in ex.map(game, need))
        print(f"{s}: done, {fails} failed", flush=True)


if __name__ == "__main__":
    main()
