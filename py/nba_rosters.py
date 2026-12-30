"""Today's NBA rosters from ESPN's public site API -> data/nba/rosters.json. R/score_model.R reads them for the team a past pick is on."""
import json, os, urllib.request

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "data", "nba", "rosters.json")
FIX = {"GS": "GSW", "NO": "NOP", "NY": "NYK", "SA": "SAS", "UTAH": "UTA", "WSH": "WAS"}   # ESPN's short names -> the site's
U = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba/teams"
get = lambda u: json.load(urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "prospect-board/1.0"}), timeout=30))
out = {}
for t in [t["team"] for t in get(U)["sports"][0]["leagues"][0]["teams"]]:
    out[FIX.get(t["abbreviation"], t["abbreviation"])] = [
        {"id": a["id"], "name": a["displayName"], "pos": (a.get("position") or {}).get("abbreviation"), "dob": (a.get("dateOfBirth") or "")[:10],
         "ht": a.get("height"), "exp": (a.get("experience") or {}).get("years")} for a in get(f"{U}/{t['id']}/roster")["athletes"]]
if len(out) != 30 or min(map(len, out.values())) < 8: raise SystemExit(f"NBA rosters look incomplete ({len(out)} teams). The last good file was kept.")
json.dump(out, open(OUT, "w", encoding="utf-8")); print(f"NBA rosters: {len(out)} teams, {sum(map(len, out.values()))} players")
