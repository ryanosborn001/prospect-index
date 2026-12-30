#!/usr/bin/env python3
"""Build site/schools.js: school names and colours, and which player photos ESPN doesn't have.

Put this file in the project's py/ folder and run it after data.js and score.js are built:
    python3 py/make_schools.py
Other places:  python3 make_schools.py --teams <teams.json> --site <folder with data.js, score.js> [--drafts <folder with draft_*.json>]

Reads public ESPN pages only (team colours, and whether a headshot exists), and only for schools and players
that aren't in schools.js yet. Players without a photo are checked again each run. If ESPN can't be reached,
anything unknown is left out and the page falls back by itself. --offline skips the network.
"""
import argparse, glob, json, os, re, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser()
ap.add_argument("--teams", default=os.path.join(ROOT, "data", "teams.json"))
ap.add_argument("--drafts", default=os.path.join(ROOT, "data"))
ap.add_argument("--site", default=os.path.join(ROOT, "site"))
ap.add_argument("--offline", action="store_true")
a = ap.parse_args()


def js(name, var):
    """The JSON a data file assigns to window.<var>, or None."""
    f = os.path.join(a.site, name)
    if not os.path.exists(f):
        return None
    s = open(f, encoding="utf-8").read()
    m = re.search(r"window\." + var + r"\s*=\s*", s)
    return json.JSONDecoder().raw_decode(s, m.end())[0] if m else None


def get(url, method="GET"):
    """(status, body); status 0 when there was no answer."""
    try:
        with urllib.request.urlopen(urllib.request.Request(url, method=method), timeout=12) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, b""
    except Exception:
        return 0, b""


teams = json.load(open(a.teams, encoding="utf-8"))
PB, SCORE = js("data.js", "PB") or {"players": []}, js("score.js", "SCORE") or {}
old, seen = js("schools.js", "SCHOOLS") or {}, js("schools.js", "PHOTOS") or {}
past = SCORE.get("past") or []

# schools: this year's players, every past pick, and every college pick in the draft files
short = {t["short"]: i for i, t in teams.items()}
ids = {short[p["school"]] for p in PB["players"] if p.get("school") in short}
ids |= {str(p["school_id"]) for p in past if p.get("school_id")}
for f in glob.glob(os.path.join(a.drafts, "draft_*.json")):
    ids |= {str(p["school_id"]) for p in json.load(open(f, encoding="utf-8"))["picks"] if p.get("school_id")}
ids = sorted((i for i in ids if i in teams), key=int)


def colour(i):
    c = old.get(i, {}).get("color")
    if c or a.offline:
        return c
    st, b = get(f"https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball/teams/{i}")
    c = json.loads(b)["team"].get("color") if st == 200 else None
    return "#" + c.lower() if c and re.fullmatch(r"[0-9a-fA-F]{6}", c) else None


with ThreadPoolExecutor(8) as ex:
    cols = list(ex.map(colour, ids))
S = {i: {"short": teams[i]["short"], **({"color": c} if c else {})} for i, c in zip(ids, cols)}

# photos: c = college ids, n = NBA ids. "no" lists the missing ones; "ok" is kept so they aren't asked about again
# (a made-up id such as "p2018-36" has no ESPN page, so it is skipped)
want = {"c": {str(p["id"]) for p in PB["players"] + past if str(p.get("id")).isdigit()}, "n": {str(p["nid"]) for p in past if str(p.get("nid")).isdigit()}}
KIND = {"c": "mens-college-basketball", "n": "nba"}
P = {"no": {}, "ok": {}}
for k in KIND:
    ok, no = set(seen.get("ok", {}).get(k, [])) & want[k], set(seen.get("no", {}).get(k, [])) & want[k]
    ask = sorted(want[k] - ok)
    if not a.offline:
        with ThreadPoolExecutor(12) as ex:
            for i, (st, _) in zip(ask, ex.map(lambda i: get(f"https://a.espncdn.com/i/headshots/{KIND[k]}/players/full/{i}.png", "HEAD"), ask)):
                if st == 200:
                    ok.add(i); no.discard(i)
                elif st in (403, 404):
                    no.add(i)
    P["no"][k], P["ok"][k] = sorted(no, key=int), sorted(ok, key=int)

out = os.path.join(a.site, "schools.js")
d = lambda x: json.dumps(x, ensure_ascii=False, separators=(",", ":"))
with open(out, "w", encoding="utf-8") as f:
    f.write(f"window.SCHOOLS = {d(S)};\nwindow.PHOTOS = {d(P)};\n")
print(f"{out}: {len(S)} schools, {sum('color' in s for s in S.values())} with a colour; photos missing: "
      + ", ".join(f"{len(P['no'][k])} of {len(want[k])} {n}" for k, n in (("c", "college"), ("n", "NBA"))))
