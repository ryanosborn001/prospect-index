"""The big board: a consensus of public big boards and mock drafts -> data/consensus_board.txt (then py/board150.py --write puts it on the site)
  python py/consensus.py            uses the newest file in data/boards/ (one entry per source: name, address, date, kind, players in order)
Kept: boards by people, published or updated in the 14 days before. Left out: sites that only blend other boards, boards made from stats alone (the Score already has the stats), fan votes. One list per writer.
A player's place is the average of his ranks on a log scale, so 1st v 5th counts for more than 41st v 45th. Not on a list: he gets the rank just past its end, or his own typical rank if that is lower."""
import csv, datetime as dt, glob, json, math, os, re, statistics as st, sys, unicodedata
sys.stdout.reconfigure(encoding="utf-8"); os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
def norm(s): s = unicodedata.normalize("NFKD", s.replace("’", "'")).encode("ascii", "ignore").decode().lower(); return " ".join(w for w in re.sub(r"[^a-z ]", "", s.replace("-", " ")).split() if w not in ("jr", "sr", "ii", "iii", "iv"))
ALIAS = {"hugo yimga mourkouri": "hugo yimga moukouri", "mikka muurinen": "miikka muurinen", "baba olatodun": "baba oladotun", "cheichk niang": "cheickh niang", "nikolas khamenia": "nik khamenia", "jojo tugler": "joseph tugler", "alvero folgueiras": "alvaro folgueiras", "kameron taylor": "kam taylor", "neo avdalas": "neoklis avdalas", "rob wright": "robert wright", "mike ruzic": "michael ruzic", "momo faye": "mouhamed faye", "marc owen fozdo dada": "marc owen fodzo dada"}
WHERE = {"adam atamna": "Ulm"}   # school of a player who is new to the site, when his name is not enough to find him on a roster
key = lambda n: ALIAS.get(norm(n), norm(n))
f = sorted(glob.glob("data/boards/*.json"))[-1]; S = json.load(open(f, encoding="utf-8")); R, NM = {}, {}
MADE = dt.date.fromisoformat(os.path.basename(f)[:10]); S = {k: s for k, s in S.items() if (MADE - dt.date.fromisoformat(s["date"])).days <= 14}
for r in csv.DictReader(open("prospects.csv", encoding="utf-8")): NM[key(r["name"])] = r["name"]
for k, s in S.items():
    for i, n in enumerate(dict.fromkeys(key(p) for p in s["players"]), 1): R.setdefault(n, {})[k] = i
    for p in s["players"]: NM.setdefault(key(p), p)
LEN = {k: len(s["players"]) for k, s in S.items()}; LONG = max(LEN.values())
def place(n):
    own = [math.log(v) for v in R[n].values()]; typ = math.exp(st.mean(own)); v = []
    for k in S: v.append(math.log(R[n][k]) if k in R[n] else math.log(max(LEN[k] + 1 + LEN[k] * .15, typ)))
    return st.mean(v)
O = sorted(R, key=lambda n: (place(n), -len(R[n])))
with open("data/consensus_board.txt", "w", encoding="utf-8", newline="\n") as w:
    for i, n in enumerate(O, 1): w.write(f"{i}|{NM[n]}|{WHERE.get(n, '')}|{len(R[n])}|{min(R[n].values())}|{max(R[n].values())}\n")
with open("site/boards.js", "w", encoding="utf-8", newline="\n") as w: w.write("window.BOARDS = " + json.dumps({"date": os.path.basename(f)[:10], "src": [{"name": s["name"], "date": s["date"], "n": len(s["players"]), "kind": s["kind"], "url": s["url"]} for s in sorted(S.values(), key=lambda s: -len(s["players"]))], "p": {NM[n]: [len(R[n]), min(R[n].values()), max(R[n].values())] for n in O}}, ensure_ascii=False, separators=(",", ":")) + ";\n")
print(len(S), "boards,", len(O), "players"); new = [NM[n] for n in O if n not in {key(r["name"]) for r in csv.DictReader(open("prospects.csv", encoding="utf-8"))}]; print("not on the site yet:", new)
for i, n in enumerate(O[:45], 1): print(i, NM[n], len(R[n]), sorted(R[n].values()))
