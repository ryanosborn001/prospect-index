"""Fill gaps in past box scores. For some past teams ESPN leaves players out of the public box score (their lines come without a name or
an id), so the listed players don't add up to the final score. This saves ESPN's own team totals into those games ("tot"), and
py/features.py adds one line for the unlisted players, so team totals, usage and team strength are right for everyone else.

  python3 py/fix_box.py 2016 ... 2025     then rerun py/features.py for the same seasons
"""
import glob, gzip, json, os, sys
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch import BASE, ROOT, get
from features import box_line


def short(d):
    p = defaultdict(float)
    for b in d["box"]:
        if not b.get("dnp"): p[b["tm"]] += box_line(b["stats"])["pts"]
    return any(float(t.get("score") or 0) - p[t["id"]] > 0 for t in d["teams"])


def main(season):
    todo = []
    for f in glob.glob(os.path.join(ROOT, "data", "raw", str(season), "*.json.gz")):
        d = json.load(gzip.open(f))
        if "tot" not in d and d["box"] and short(d): todo.append((f, d))
    def one(x):
        f, d = x
        try: r = get(f"{BASE}/summary?event={d['id']}")
        except Exception: return 1
        tot = {}
        for t in r.get("boxscore", {}).get("players", []):
            if not t.get("statistics"): continue
            st = t["statistics"][0]
            if st.get("totals"): tot[t["team"]["id"]] = dict(zip(st.get("keys") or st.get("labels") or st.get("names"), st["totals"]))
        d["tot"] = tot
        with gzip.open(f, "wt") as h: json.dump(d, h)
        return 0
    with ThreadPoolExecutor(5) as ex: fails = sum(ex.map(one, todo))
    print(f"{season}: {len(todo)} games with unlisted players, {fails} failed", flush=True)


if __name__ == "__main__":
    for s in sys.argv[1:]: main(int(s))
