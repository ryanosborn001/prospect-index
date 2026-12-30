"""Download an NBA draft class from ESPN's public core API (picks, college athlete ids, birth dates).

  python3 py/draft.py 2026      -> data/draft_2026.json
"""
import json, os, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
CORE = "http://sports.core.api.espn.com/v2/sports/basketball/leagues/nba"
UA = {"User-Agent": "prospect-board/1.0"}
# picks ESPN lists without a link to their college page: (year, overall) -> college id, birth date, class
FIX = {(2025, 8): {"id": "5175643", "dob": "2006-03-03", "cls": 1}}  # Egor Demin, BYU
get = lambda u: json.load(urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=30))


def pick(p):
    a = get(p["athlete"]["$ref"])
    out = {"overall": p["overall"], "round": p["round"], "pick": p["pick"], "name": a.get("displayName"),
           "pos": (a.get("position") or {}).get("abbreviation"), "ht": a.get("height"), "htd": a.get("displayHeight"),
           "nba_team": p.get("team", {}).get("$ref", "").split("/teams/")[-1].split("?")[0]}
    tref = (a.get("team") or {}).get("$ref", "")
    out["college"] = "mens-college-basketball" in tref
    out["school_id"] = tref.split("/teams/")[-1].split("?")[0] if out["college"] else None
    aref = (a.get("athlete") or {}).get("$ref", "")
    out["id"] = aref.split("/athletes/")[-1].split("?")[0] if aref else None
    if aref:
        try:
            ca = get(aref)
            out["dob"] = (ca.get("dateOfBirth") or "")[:10] or None
            out["cls"] = (ca.get("experience") or {}).get("years")
            out["htd"] = out["htd"] or ca.get("displayHeight")
        except Exception:
            pass
    if not out["college"]:
        out["club"] = (a.get("team") or {}).get("$ref") and None
    return out


def main(year):
    d = get(f"{CORE}/seasons/{year}/draft")
    picks = [p for r in get(f"{CORE}/seasons/{year}/draft/rounds")["items"] for p in r["picks"]]
    with ThreadPoolExecutor(8) as ex:
        rows = list(ex.map(pick, picks))
    rows.sort(key=lambda r: r["overall"])
    for r in rows:
        if not r["id"]: r.update(FIX.get((year, r["overall"]), {}))
    json.dump({"year": year, "date": d.get("startDate", "")[:10], "picks": rows}, open(os.path.join(ROOT, "data", f"draft_{year}.json"), "w"))
    print(f"{year} draft: {len(rows)} picks, {sum(r['college'] for r in rows)} from college, draft date {d.get('startDate', '')[:10]}")


if __name__ == "__main__":
    main(int(sys.argv[1]))
