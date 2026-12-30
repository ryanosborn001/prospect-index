"""Today's NBA records and seeds -> data/scout/lottery.json, for the Lottery and Mock draft pages. ESPN's public standings feed."""
import json, os, sys, urllib.request, datetime as dt
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "data", "scout", "lottery.json")
d = json.load(urllib.request.urlopen("https://site.api.espn.com/apis/v2/sports/basketball/nba/standings?season=2027&seasontype=2", timeout=30)); T = []
for c in d["children"]:
    for e in c["standings"]["entries"]:
        s = {x["name"]: x.get("value") for x in e["stats"]}; T.append({"tm": e["team"]["abbreviation"], "name": e["team"]["displayName"], "conf": c["name"].split()[0], "w": int(s["wins"]), "l": int(s["losses"]), "seed": int(s["playoffSeed"])})
if len(T) != 30 or any(sorted(t["seed"] for t in T if t["conf"] == c) != list(range(1, 16)) for c in ("Eastern", "Western")): sys.exit("lottery: the standings look wrong, keeping the old file")
# ESPN's seeds change with the play-in results, but the lottery goes by the places before it: once every team has played 82, keep the first full table
done = lambda L: all(x["w"] + x["l"] >= 82 for x in L)
if done(T) and os.path.exists(OUT) and done(json.load(open(OUT))["teams"]): sys.exit(print("Lottery: regular season over, final records kept") or 0)
t = OUT + ".tmp"; json.dump({"asof": dt.date.today().isoformat(), "teams": T}, open(t, "w"), separators=(",", ":")); os.replace(t, OUT); print("Lottery: records for 30 teams")
