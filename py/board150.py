"""Main board from our own consensus (py/consensus.py -> data/consensus_board.txt: rank|name|school if needed|...) -> prospects.csv. Until 31 Dec 2026: ESPN Analytics' consensus 150 (data/espn_consensus150.txt).
Players we did not have are added from ESPN's rosters. Everyone the list leaves out keeps his old order below it.
Birth dates come from ESPN's public athlete data; when none is published the age is the median for his class on this board and is flagged as an estimate (data/age_estimates.json)."""
import csv, json, os, re, statistics, sys, unicodedata, urllib.request, datetime as dt
from concurrent.futures import ThreadPoolExecutor
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
BOARD_DATE = dt.date(2026, 12, 17)      # `age` in prospects.csv is as of this date (R/build.R moves it to draft night)
def norm(s): s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode().lower(); return " ".join(w for w in re.sub(r"[^a-z ]", "", s.replace("-", " ")).split() if w not in ("jr", "sr", "ii", "iii", "iv"))
ALIAS = {"marc owen fozdo dada": "marc owen fodzo dada", "hugo yimga mourkouri": "hugo yimga moukouri", "mikka muurinen": "miikka muurinen", "baba olatodun": "baba oladotun", "cheichk niang": "cheickh niang", "nikolas khamenia": "nik khamenia", "jojo tugler": "joseph tugler", "alvero folgueiras": "alvaro folgueiras", "kameron taylor": "kam taylor"}
B = [l.rstrip("\n").split("|")[:3] for l in open("data/consensus_board.txt", encoding="utf-8")]   # made by py/consensus.py
OLD = list(csv.DictReader(open("prospects.csv", encoding="utf-8"))); P = {norm(r["name"]): r for r in OLD}
RO, TM, idx = json.load(open("data/rosters.json")), json.load(open("data/teams.json")), {}
for tm, L in RO.items():
    for a in L: idx.setdefault(norm(a["name"]), []).append((tm, a))
LOCS = {t.get("loc") for t in TM.values()}
CLS = {1: "Freshman", 2: "Sophomore", 3: "Junior", 4: "Senior"}
def dob(i):
    try: return json.load(urllib.request.urlopen(urllib.request.Request(f"https://sports.core.api.espn.com/v2/sports/basketball/leagues/mens-college-basketball/athletes/{i}", headers={"User-Agent": "prospect-board/1.0"}), timeout=20)).get("dateOfBirth", "")[:10] or None
    except Exception as e: print("  no answer for", i, e); return None
rows, todo, est = [], [], json.load(open("data/age_estimates.json")) if os.path.exists("data/age_estimates.json") else ["Nasir Meyer"]
for r, name, d in B:
    k = ALIAS.get(norm(name), norm(name)); school = d.split("·")[0].strip()
    if k in P: rows.append(P.pop(k)); continue
    c = idx.get(k, []); c = [x for x in c if len(c) == 1 or TM[x[0]].get("loc") == school or TM[x[0]]["name"].startswith(school)]
    n = {"rank": 0, "name": c[0][1]["name"] if c else name, "school": school or (TM[c[0][0]].get("loc") if c else ""), "pos": c[0][1]["pos"] if c else "", "height": "", "age": "", "college": 1 if c or "·" in d and school in LOCS else 0}
    h = re.search(r"(\d)'(\d+)", d); n["height"] = f"{h[1]}-{h[2]}" if h else ""; rows.append(n); todo.append((n, c[0][1] if c else None))
with ThreadPoolExecutor(6) as ex: D = list(ex.map(lambda x: dob(x[1]["id"]) if x[1] else None, todo))
byc = {}
for r in OLD:
    a = next((a for _, a in idx.get(norm(r["name"]), [])), None)
    if a and r["age"] and r["name"] not in est: byc.setdefault(a.get("cls"), []).append(float(r["age"]))
for (n, a), b in zip(todo, D):
    if b: n["age"] = round((BOARD_DATE - dt.date.fromisoformat(b)).days / 365.25, 1)
    elif a: n["age"] = round(statistics.median(byc[a["cls"]]), 1); est.append(n["name"])
    print(f"  + {n['name']}, {n['school']}, {n['pos']}, {n['height']}, {n['age']}{'' if b else ' (no birth date)'}{'' if a else ' NOT ON A ROSTER'}")
rows += [r for r in OLD if norm(r["name"]) in P]
for i, r in enumerate(rows, 1): r["rank"] = i
if "--write" in sys.argv:
    w = csv.DictWriter(open("prospects.csv", "w", newline="", encoding="utf-8"), fieldnames=OLD[0].keys(), lineterminator="\n"); w.writeheader(); w.writerows(rows); json.dump(sorted(set(est)), open("data/age_estimates.json", "w"))
print(len(rows), "players,", len(todo), "new")
