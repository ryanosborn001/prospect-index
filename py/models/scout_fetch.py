"""Scouting data for past classes from ESPN's public draft feed (max 6 requests at once), for the DARKO Score tests.

  python py/models/scout_fetch.py     -> data/scouting/board_<year>.json   pre-draft big-board rank, height, weight, wingspan, reach (2016-2026)
                                         data/scouting/recruits.json high-school rank and grade of each pick and this year's prospects
Files already there are kept. The board rank is ESPN's own before the draft, not the pick.
"""
import csv, json, os, re, sys, time, unicodedata, urllib.request
from concurrent.futures import ThreadPoolExecutor
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."); OUT = os.path.join(ROOT, "data", "scouting")
C = "http://sports.core.api.espn.com/v2/sports/basketball/leagues"


def get(u, tries=4):
    for k in range(tries):
        try: return json.load(urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "stats-script/1.0"}), timeout=30))
        except Exception:
            if k == tries - 1: raise
            time.sleep(2 * (k + 1))


def board(y):
    f = os.path.join(OUT, f"board_{y}.json")
    if os.path.exists(f): return
    L = get(f"{C}/nba/seasons/{y}/draft/athletes?limit=400")["items"]
    def one(x):
        d = get(x["$ref"]); a = {z["name"]: z.get("value") for z in d.get("attributes", [])}; r = (d.get("athlete") or {}).get("$ref", "")
        return {"name": d.get("displayName"), "id": r.split("/athletes/")[-1].split("?")[0] or None, "rank": a.get("overall"), "pos_rank": a.get("rank"), "grade": a.get("grade"), "ht": d.get("height"), "wt": d.get("weight"),
                "wing": a.get("wingspan"), "reach": a.get("reach"), "dob": (d.get("dateOfBirth") or "")[:10]}
    with ThreadPoolExecutor(6) as ex: R = list(ex.map(one, L))
    json.dump(R, open(f, "w")); print("board", y, len(R), "ranked", sum(bool(r["rank"]) for r in R), "wingspan", sum(bool(r["wing"]) for r in R), flush=True)


norm = lambda s: re.sub(r"\s+", " ", re.sub(r"\b(jr|sr|ii|iii|iv)\b", "", re.sub(r"[^a-z ]", "", unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower()))).strip()
lastfirst = lambda s: (" ".join(norm(s).split()[1:]), norm(s).split()[0] if norm(s) else "")


def recruits():
    """High-school rank and grade for every pick since 2016 and this year's board. ESPN lists a class by surname, so look players up instead of reading all of it."""
    f = os.path.join(OUT, "recruits.json"); T = {}
    for r in csv.DictReader(open(os.path.join(ROOT, "data", "models", "college_features.csv"), encoding="utf-8")):
        if r["n_seasons"] not in ("", "NA"): T[r["draft"], r["id"]] = (r["name"], int(r["draft"]) - int(float(r["n_seasons"])))
    years = sorted({y + k for _, y in T.values() for k in (-1, 0, 1)}); refs = {}; cf = os.path.join(OUT, "recruits_seen.json")   # what has been read so far, so a stopped run can go on
    seen = {tuple(map(int, k.split("-"))): v for k, v in json.load(open(cf)).items()} if os.path.exists(cf) else {}
    def pages(y):
        d = get(f"{C}/mens-college-basketball/seasons/{y}/recruits?limit=1000&page=1"); L = [x["$ref"] for x in d["items"]]
        for p in range(2, d["pageCount"] + 1): L += [x["$ref"] for x in get(f"{C}/mens-college-basketball/seasons/{y}/recruits?limit=1000&page={p}")["items"]]
        return L
    with ThreadPoolExecutor(6) as ex: refs = dict(zip(years, ex.map(pages, years)))
    print("classes", {y: len(v) for y, v in refs.items()}, flush=True)
    def rec(y, i):
        if (y, i) not in seen:
            x = get(refs[y][i]); a = x.get("athlete", {}); t = {z["name"]: z.get("value") for z in x.get("attributes", [])}
            seen[y, i] = {"cls": y, "name": a.get("fullName"), "aid": a.get("alternateId"), "grade": x.get("grade"), "rank": t.get("rank"), "ht": a.get("height"), "wt": a.get("weight")}
        return seen[y, i]
    def find(item):
        (dr, pid), (name, y0) = item; k = lastfirst(name)
        for y in (y0, y0 - 1, y0 + 1):
            lo, hi = 0, len(refs.get(y, []))
            while lo < hi:
                m = (lo + hi) // 2
                if lastfirst(rec(y, m)["name"])[0] < k[0]: lo = m + 1
                else: hi = m
            for i in range(max(0, lo - 2), min(len(refs.get(y, [])), lo + 25)):
                r = rec(y, i); q = lastfirst(r["name"])
                if i >= lo and q[0] > k[0]: break
                if r["aid"] == pid or q == k: return {"draft": int(dr), "id": pid, "name": name, **{"r_" + a: b for a, b in r.items()}}
        return {"draft": int(dr), "id": pid, "name": name}
    R, todo = [], list(T.items())
    for i in range(0, len(todo), 60):
        with ThreadPoolExecutor(6) as ex: R += list(ex.map(find, todo[i:i + 60]))
        json.dump({f"{y}-{k}": v for (y, k), v in list(seen.items())}, open(cf, "w")); print(len(R), "of", len(todo), "| requests", len(seen), flush=True)
    json.dump(R, open(f, "w")); print("players", len(R), "found", sum("r_cls" in r for r in R), "ranked", sum(bool(r.get("r_rank")) for r in R), "requests", len(seen), flush=True)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for y in range(2016, 2027): board(y)
    recruits()
