"""How hard is each league? The same club, the same season, two competitions: the gap in its average scoring margin is the gap between the leagues.
  PI_ROOT=<project> python py/intl_leagues.py   -> data/intl/league_levels.csv   (EuroLeague/EuroCup results: official feed. Home-league tables: Wikipedia)"""
import csv, json, os, re, statistics as st, time, unicodedata, urllib.error, urllib.parse, urllib.request
from html.parser import HTMLParser
ROOT = os.environ.get("PI_ROOT") or os.path.dirname(os.path.dirname(os.path.abspath(__file__))); W = os.path.join(ROOT, "data", "intl", "raw", "shared", "wiki")
UA = {"User-Agent": "stats-reader/1.0", "Accept": "application/json"}
def cached(name, url):
    f = os.path.join(W, name + ".json")
    if not os.path.exists(f):
        for go in range(3):   # asked to slow down: wait as long as the site says
            try: d = json.load(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40)); break
            except urllib.error.HTTPError as e:
                if e.code != 429 or go == 2: raise
                time.sleep(min(90, int(e.headers.get("Retry-After") or 30)))
        json.dump(d, open(f, "w", encoding="utf8"), ensure_ascii=False); time.sleep(4 if "wikipedia" in url else .5)
    return json.load(open(f, encoding="utf8"))
class Tables(HTMLParser):
    def __init__(s): super().__init__(); s.T, s.stack, s.cell, s.skip = [], [], None, 0
    def handle_starttag(s, t, a):
        if t == "table": s.stack.append([]); s.T.append(s.stack[-1])
        elif t == "tr" and s.stack: s.stack[-1].append([])
        elif t in ("td", "th") and s.stack and s.stack[-1]: s.cell = []; s.stack[-1][-1].append(s.cell)
        elif t in ("style", "sup"): s.skip += 1
    def handle_endtag(s, t):
        if t == "table" and s.stack: s.stack.pop()
        elif t in ("td", "th"): s.cell = None
        elif t in ("style", "sup"): s.skip = max(0, s.skip - 1)
    def handle_data(s, d):
        if s.cell is not None and not s.skip: s.cell.append(d)
STOP = set("bc kk cb club basket basketball baloncesto pallacanestro sad b c de the of team as sporting real telekom red".split())
RIVAL = {"maccabi", "hapoel", "bnei", "ironi", "partizan", "crvena", "fmp", "besiktas", "galatasaray", "fenerbahce", "darussafaka"}   # a word that tells clubs of one city apart
def words(n): n = unicodedata.normalize("NFD", n).encode("ascii", "ignore").decode().lower(); return {w for w in re.sub("[^a-z0-9 ]", " ", n).split() if len(w) > 2 and w not in STOP}
def table(page):
    try: h = cached(re.sub(r"\W+", "_", page), "https://en.wikipedia.org/w/api.php?" + urllib.parse.urlencode({"action": "parse", "page": page, "prop": "text", "format": "json", "redirects": 1}))["parse"]["text"]["*"]
    except Exception as e: print("  missing", page, e); return {}
    p = Tables(); p.feed(h); best = {}
    for T in p.T:
        T = [["".join(c).strip() for c in r] for r in T if r]; out = {}
        if not T: continue
        H = T[0]; pf, pa, g = (next((i for i, x in enumerate(H) if x in n), None) for n in (("PF",), ("PA",), ("Pld", "GP", "G", "P")))
        tm = next((i for i, x in enumerate(H) if x.lower().startswith("team") or x == "Club"), None)
        if None in (pf, pa, g, tm): continue
        for r in T[1:]:
            try: n = int(r[g]); out[r[tm]] = ((int(r[pf].replace(",", "")) - int(r[pa].replace(",", ""))) / n, n)
            except (ValueError, IndexError, ZeroDivisionError): pass
        if page.startswith("ZZ") or len(out) > len(best): best = out
    return best
def euro(c, y):
    G = cached(f"games_{c}{y}", f"https://api-live.euroleague.net/v2/competitions/{c}/seasons/{c}{y}/games?limit=600")["data"]; M = {}
    for g in G:
        if not g.get("played"): continue
        a, b = g["local"], g["road"]; d = a["score"] - b["score"]
        for t, m in ((a, d), (b, -d)): M.setdefault(t["club"]["name"], []).append(m)
    return {k: (st.mean(v), len(v)) for k, v in M.items()}
if __name__ == "__main__":
    LG = {"ACB": ["{} ACB season"], "France": ["{} LNB Pro A season", "{} LNB Élite season", "{} Pro A season"], "Italy": ["{} LBA season"], "ABA": ["{} ABA League First Division", "{} ABA League season"],
          "Germany": ["{} Basketball Bundesliga"], "Turkey": ["{} Basketbol Süper Ligi"], "Israel": ["{} Israeli Basketball Premier League"], "Lithuania": ["{} LKL season"], "Greece": ["{} Greek Basket League", "{} Greek Basketball League"]}
    X = {}
    for y in range(2018, 2026):
        if y == 2019: continue
        s = f"{y}–{str(y + 1)[2:]}"; E = {c: euro(c, y) for c in "EU"}
        for l, P in LG.items():
            D = next((t for t in (table(p.format(s)) for p in P) if t), {})
            for c in "EU":   # each club once: the closest name on both sides, and most of the shorter name has to match (Maccabi, Tel Aviv and Istanbul are in many)
                sim = {(n, q): len(words(n) & words(q)) / max(1, min(len(words(n)), len(words(q)))) + .01 * len(words(n) & words(q)) for n in D for q in E[c]}
                for (n, q), v in sim.items():
                    if v > .6 and v >= max(sim[n, z] for z in E[c]) and v >= max(sim[z, q] for z in D) and sum(sim[z, q] == v for z in D) == 1 and not (words(n) ^ words(q)) & RIVAL:
                        m, k = D[n]; X.setdefault((l, c), []).append((E[c][q][0] - m, y, n, q, min(k, E[c][q][1])))
    rows = []
    for (l, c), v in sorted(X.items()): d = [a[0] for a in v]; sd = st.stdev(d) if len(d) > 1 else 0; rows.append({"league": l, "against": c, "n": len(d), "gap": round(st.mean(d), 2), "se": round(sd / len(d) ** .5, 2)}); print(rows[-1])
    if os.environ.get("SHOW"):
        for k, v in sorted(X.items()): print(k, sorted({(a, b) for _, _, a, b, _ in v}))
    w = csv.DictWriter(open(os.path.join(ROOT, "data", "intl", "league_levels.csv"), "w", newline="", encoding="utf8"), rows[0]); w.writeheader(); w.writerows(rows)
