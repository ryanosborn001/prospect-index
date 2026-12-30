"""Past drafts page: who held every pick and which picks came from outside college -> site/pastdrafts.js

  python py/past_drafts.py      (reads data/draft_<year>.json; only needed once a year, after the draft)
"""
import html, json, os, sys
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
DATA = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "data")
TM = "ATL BOS NO CHI CLE DAL DEN DET GS HOU IND LAC LAL MIA MIL MIN BKN NY ORL PHI PHX POR SAC SA OKC UTAH WSH TOR MEM CHA".split()   # ESPN team number 1 to 30
out = {}
for y in range(2016, 2027):
    P = json.load(open(os.path.join(DATA, f"draft_{y}.json"), encoding="utf8"))["picks"]
    out[y] = {"tm": {p["overall"]: TM[int(p["nba_team"]) - 1] for p in P if p["overall"] <= 30}, "out": [[p["overall"], " ".join(html.unescape(p["name"]).split())] for p in P if not p["college"]]}
open(os.path.join(ROOT, "site", "pastdrafts.js"), "w", encoding="utf8", newline="\n").write("window.PASTDRAFTS = " + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n")
print({y: (len(v["tm"]), len(v["out"])) for y, v in out.items()})
