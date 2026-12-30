"""Past overseas draft picks: what they did in the season before the draft, and how they turned out.
EuroLeague and EuroCup games: the leagues' official feed. Home-league games: data/intl/home_lines.csv (made by py/intl_home.py).
The draft season comes first. The season before it is added only when the draft season has under 200 minutes, the same rule as for this year's prospects.
  python py/intl_past.py   -> data/intl/raw/shared/el/<comp><season>.json (kept, never fetched twice), data/intl/past_picks.csv"""
import csv, html, json, os, re, time, unicodedata, urllib.request
ROOT = os.environ.get("PI_ROOT") or os.path.dirname(os.path.dirname(os.path.abspath(__file__))); P = lambda *a: os.path.join(ROOT, *a); RAW = P("data", "intl", "raw", "shared", "el")
def get(comp, y):
    f = os.path.join(RAW, f"{comp}{y}.json")
    if not os.path.exists(f):
        L, off = [], 0
        while True:
            u = f"https://api-live.euroleague.net/v3/competitions/{comp}/statistics/players/traditional?SeasonMode=Single&SeasonCode={comp}{y}&limit=400&offset={off}&statisticMode=Accumulated"
            d = json.load(urllib.request.urlopen(urllib.request.Request(u, headers={"Accept": "application/json", "User-Agent": "stats-reader/1.0"}), timeout=40)); L += d["players"]; off += 400; time.sleep(1)
            if off >= d["total"]: break
        json.dump(L, open(f, "w", encoding="utf8"), ensure_ascii=False)
    return json.load(open(f, encoding="utf8"))
def key(s): s = unicodedata.normalize("NFD", html.unescape(s)).encode("ascii", "ignore").decode().lower(); return " ".join(sorted(w for w in re.sub("[^a-z ]", " ", s).split() if w not in ("jr", "sr", "ii", "iii", "iv")))
COLS = {"pts": "pointsScored", "p2m": "twoPointersMade", "p2a": "twoPointersAttempted", "p3m": "threePointersMade", "p3a": "threePointersAttempted", "ftm": "freeThrowsMade", "fta": "freeThrowsAttempted", "oreb": "offensiveRebounds", "dreb": "defensiveRebounds",
        "ast": "assists", "stl": "steals", "tov": "turnovers", "blk": "blocks", "pf": "foulsCommited", "min": "minutesPlayed", "g": "gamesPlayed"}
def outcomes():
    """DARKO DPM and minutes by player and season. Where the season's DPM is missing: the project's own impact blend, put on DARKO's scale (r = .87 on 1,332 seasons)"""
    fl = lambda v: float(v) if v not in ("", "NA", None) else None; names, D, M = {}, {}, {}
    for y, f in [(y, f) for f in sorted(os.listdir(P("data", "darko", "csv"))) if (m := re.match(r"darko_(\d{4})", f)) for y in [int(m[1])]]:
        for r in csv.DictReader(open(P("data", "darko", "csv", f), encoding="utf-8-sig")): D[r["NBA ID"], y] = float(r["DPM"].replace("+", "").replace("\u2212", "-")); names.setdefault(key(r["Player"]), {}).setdefault(r["NBA ID"], y)
    for r in csv.DictReader(open(P("data", "rapm", "openrapm_all_seasons.csv"), encoding="utf-8-sig")): M[r["player_id"], int(r["season"])] = float(r["possessions"]) * .49; names.setdefault(key(r["player"]), {}).setdefault(r["player_id"], int(r["season"]))
    for r in csv.DictReader(open(P("data", "models", "nba_metrics_long.csv"), encoding="utf8")):
        k = (r["nba_id"], int(r["season"])); names.setdefault(key(r["name"]), {}).setdefault(k[0], k[1]); m = fl(r["darko_min"]) or (fl(r["poss"]) or 0) * .491
        if m: M[k] = m
        if k not in D and fl(r["darko"]) is not None: D[k] = fl(r["darko"])
        if k not in D and fl(r["blend"]) is not None: D[k] = .158 + .680 * fl(r["blend"])
    for r in json.load(open(P("data", "darko", "current.json"), encoding="utf8")): D[str(r["nba_id"]), 2027] = r["dpm"]
    return names, D, M
def best3(D, M, i, d):
    end, best = min(2027, d + 7), None
    for a in range(d + 1, max(d + 2, end - 1)):
        q = [y for y in range(a, min(a + 2, end) + 1)]; need = sum(1000 * (.35 if y == 2027 else 1) for y in q); s = [(M.get((i, y), 0), D[i, y]) for y in q if (i, y) in D]; w = sum(m for m, _ in s); short = max(0, need - w)
        v = (sum(m * x for m, x in s) - 2 * short) / (w + short); best = v if best is None else max(best, v)
    return best
NBA = {"Dennis Schroeder": "Dennis Schroder", "RJ Hampton": "R.J. Hampton", "Guillermo Hernangomez": "Willy Hernangomez", "Juan Hernangomez": "Juancho Hernangomez", "Aleksandar Vezenkov": "Sasha Vezenkov", "Walter Tavares": "Edy Tavares"}   # the names the NBA files use
DOB = {}   # filled in from data/intl/raw/shared/dob.json: birth dates the draft files and the EuroLeague do not have
if os.path.exists(P("data", "intl", "raw", "shared", "dob.json")): DOB = json.load(open(P("data", "intl", "raw", "shared", "dob.json"), encoding="utf8"))
if __name__ == "__main__":
    from concurrent.futures import ThreadPoolExecutor
    S = {}
    for y in range(2012, 2026):
        for c in "EU":
            for p in get(c, y): S.setdefault((key(p["player"]["name"]), y), []).append((c, p))
    names, D, M = outcomes(); rows, short = [], []; HOME = {}
    for r in csv.DictReader(open(P("data", "intl", "home_lines.csv"), encoding="utf8")): HOME.setdefault((key(r["name"]), int(r["draft"])), []).append(r)
    OTHER = {"Marko Simonovic"}   # the EuroCup player of that name is someone else
    for d in range(2013, 2027):
        for p in json.load(open(P("data", f"draft_{d}.json"), encoding="utf8"))["picks"]:
            if p["college"]: continue
            k = key(p["name"]); nm = html.unescape(p["name"]).strip(); eu = [] if nm in OTHER else S.get((k, d - 1), []); prev = [] if nm in OTHER else S.get((k, d - 2), []); hm = HOME.get((k, d), [])
            now = sum(x["minutesPlayed"] for _, x in eu) + sum(float(r["min"]) for r in hm); got = eu + prev if now < 200 else eu
            if not got and not hm: short.append(f'{d} {p["overall"]} {nm}: nothing'); continue
            if not hm: short.append(f'{d} {p["overall"]} {nm}: European games only, {now:.0f} minutes in the draft season')
            t = {a: sum(x[b] for _, x in got) + sum(float(r[a]) for r in hm) for a, b in COLS.items()}; em = sum(x["minutesPlayed"] for c, x in got if c == "E"); um = sum(x["minutesPlayed"] for c, x in got if c == "U"); ids = {i: y for i, y in names.get(key(NBA.get(nm, nm)), {}).items() if i != "NA" and y > d and y <= d + 7}; i = min(ids, key=ids.get) if ids else None
            rows.append({"draft": d, "pick": p["overall"], "name": html.unescape(p["name"]).strip(), "code": got[0][1]["player"]["code"] if got else "", "dob": p.get("dob") or DOB.get(nm, ""), "ht": p["ht"], "el_min": round(em), "ec_min": round(um), "home_min": round(sum(float(r["min"]) for r in hm)), "home": hm[0]["league"] if hm else "", "now_min": round(now), **{a: round(v, 1) for a, v in t.items()}, "nba_id": i or "", "y": round(best3(D, M, i, d), 3) if i else -2, "nba_min": round(sum(v for (j, y), v in M.items() if j == i and y > d)) if i else 0})
    f = os.path.join(RAW, "people.json"); B = json.load(open(f)) if os.path.exists(f) else {}
    def one(c): B[c] = json.load(urllib.request.urlopen(urllib.request.Request(f"https://api-live.euroleague.net/v2/people/{c}", headers={"Accept": "application/json", "User-Agent": "stats-reader/1.0"}), timeout=20)).get("birthDate", "")[:10]
    with ThreadPoolExecutor(4) as ex: list(ex.map(one, [r["code"] for r in rows if r["code"] and not r["dob"] and r["code"] not in B]))
    json.dump(B, open(f, "w"))
    for r in rows: r["dob"] = r["dob"] or B[r["code"]]; b = [int(x) for x in r["dob"].split("-")]; r["age"] = round(r["draft"] + .48 - b[0] - (b[1] - 1) / 12 - b[2] / 365, 2)
    w = csv.DictWriter(open(P("data", "intl", "past_picks.csv"), "w", encoding="utf8", newline=""), rows[0]); w.writeheader(); w.writerows(rows)
    print("not complete:", *short, sep="\n  ")
    for r in rows: print(r["draft"], r["pick"], r["name"], r["age"], f'{r["min"]:.0f}m', f'home {r["home_min"]} {r["home"]}', r["y"], r["nba_min"])
