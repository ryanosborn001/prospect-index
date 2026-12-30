"""Extras that only exist from 2025-26 on (substitutions, detailed shot and turnover wording): the 2026 class and the 2027 board.
  python3 py/models/college_extras.py   -> data/models/college_extras_2026_2027.csv     Not comparable with older classes; do not mix into the main table."""
import csv, glob, gzip, json, os, re, sys
from collections import defaultdict
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from college_common import *
FOOT = re.compile(r"(\d+)-foot"); K = 1000
def pc(a, b): return round(100 * a / b, 3) if b else None
rows = []
for y in (2026, 2027):
    T = {r["id"]: r for r in class_list() if r["draft"] == y and r["id"]}; X = defaultdict(lambda: defaultdict(float))
    for f in glob.glob(P("data", "raw", str(y), "*.json.gz")):
        d = json.load(gzip.open(f))
        if not any(b["id"] in T for b in d["box"]): continue
        for p in d["plays"]:
            a = p["ath"][0] if p["ath"] else None
            if a not in T: continue
            t = p["text"].lower().replace("\n", " "); x = X[a]
            if p["shot"] and "free throw" not in t and re.search(r"\b(makes|misses)\b", t):
                m = bool(p["score"]); x["shots"] += 1; three = p["pts"] == 3
                for k, w in (("driving", "driving layup"), ("pullup", "pullup"), ("stepback", "step back"), ("floater", "floating"), ("post", "turnaround"), ("hook", "hook shot"), ("alleyoop", "alley oop")):
                    if w in t: x[k] += 1; x[k + "_m"] += m
                if three and ("pullup" in t or "step back" in t): x["ot3"] += 1; x["ot3_m"] += m
                n = FOOT.search(t)
                if n:
                    n = int(n.group(1))
                    if three: x["d3"] += n; x["n3"] += 1; x["deep"] += n >= 25; x["deep_m"] += m and n >= 25
                    elif p["type"] == "JumpShot": x["d2"] += n; x["n2"] += 1
            elif "Turnover" in p["type"] and "bad pass" in t: x["badpass"] += 1; x["tov"] += 1
            elif "Turnover" in p["type"]: x["tov"] += 1
    O = defaultdict(lambda: [0.0] * 8); played = defaultdict(set); cur = None; buf = []      # on: off poss, pts, def poss, pts; off: the same
    def flush(buf):
        seen = {q for c in buf for q in c[6:16] if q in T}
        sides = {q: c[3] if q in c[6:11] else c[4] for c in buf for q in c[6:16] if q in T}
        for q in seen:
            o = O[q]; me = sides[q]; done = set()
            for c in buf:
                on = q in c[6:16]; k = (0 if on else 4) + (0 if c[3] == me else 2); key = (c[2], c[3], on); o[k] += key not in done; done.add(key); o[k + 1] += float(c[16])
    with open(P("data", f"chances_{y}.csv")) as h:
        rd = csv.reader(h); next(rd)
        for c in rd:
            if c[0] != cur: flush(buf); buf = []; cur = c[0]
            buf.append(c)
        flush(buf)
    for i, r in T.items():
        x, o = X.get(i, defaultdict(float)), O.get(i); out = {"id": i, "draft": y, "name": r["name"], "desc_shots": int(x["shots"]), "desc_tov": int(x["tov"])}
        for k in ("driving", "pullup", "stepback", "floater", "post", "hook", "alleyoop"): out[k + "_a"] = int(x[k]); out[k + "_rate"] = pc(x[k], x["shots"]); out[k + "_pct"] = pc(x[k + "_m"], x[k])
        out.update(offdrib3_a=int(x["ot3"]), offdrib3_rate=pc(x["ot3"], x["shots"]), offdrib3_pct=pc(x["ot3_m"], x["ot3"]), dist3_txt=round(x["d3"] / x["n3"], 2) if x["n3"] else None, deep3_a=int(x["deep"]), deep3_pct=pc(x["deep_m"], x["deep"]), jumper2_dist=round(x["d2"] / x["n2"], 2) if x["n2"] else None, badpass_share=pc(x["badpass"], x["tov"]))
        if o and o[0] and o[2]:
            on = (pc(o[1], o[0]), pc(o[3], o[2])); out.update(on_poss=int(o[0]), on_ortg=on[0], on_drtg=on[1], on_net=round(on[0] - on[1], 3))
            if o[4] and o[6]: of = (pc(o[5], o[4]), pc(o[7], o[6])); n = o[0] * o[4] / (o[0] + o[4]); dn = on[0] - on[1] - of[0] + of[1]; out.update(off_poss=int(o[4]), off_ortg=of[0], off_drtg=of[1], off_net=round(of[0] - of[1], 3), onoff_net=round(dn, 3), onoff_net_sh=round(dn * n / (n + K / 2), 3))
        rows.append(out)
cols = list(dict.fromkeys(k for r in rows for k in r))
with open(os.path.join(OUT, "college_extras_2026_2027.csv"), "w", newline="") as f: w = csv.DictWriter(f, fieldnames=cols); w.writeheader(); w.writerows(rows)
print(len(rows), "rows", {c: sum(r.get(c) is not None for r in rows) for c in cols})
for n in ("AJ Dybantsa", "Cameron Boozer", "Tyran Stokes"): print({k: v for r in rows if r["name"] == n for k, v in r.items()})
