"""Overseas players' stats and photos for their profiles.  python3 py/intl.py [--photos]   data/intl/<slug>.json -> site/intl.js, site/intl/<slug>.png
The files are researched by hand from league and club sites (sources inside each one). Nothing is estimated: an unknown figure stays blank.
Their Scores come from R/models/intl_score.R."""
import glob, json, os, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); P = lambda *a: os.path.join(ROOT, *a)
K = ["pts", "fgm", "fga", "tpm", "tpa", "ftm", "fta", "oreb", "dreb", "reb", "ast", "stl", "blk", "tov", "pf"]
div = lambda a, b, k=100: round(k * a / b, 1) if a is not None and b else None


def line(s):
    """One competition: per game, per 40 minutes, shooting, and shares of the team when its totals are known"""
    g = s.get("g"); t = {k: s.get(k) for k in K + ["min"]}; av = s.get("avg") or {}
    if t["reb"] is None and None not in (t["oreb"], t["dreb"]): t["reb"] = t["oreb"] + t["dreb"]
    o = {"season": s["season"], "team": s.get("team"), "league": s.get("league"), "comp": s.get("comp"), "g": g, "min": round(t["min"]) if t["min"] is not None else None}
    o["pg"] = {k: (round(t[k] / g, 1) if t[k] is not None and g else av.get(k)) for k in ["min", "pts", "reb", "ast", "stl", "blk", "tov", "pf", "oreb", "dreb"]}
    q = {k: t[k] if t[k] is not None else av.get(k) for k in K + ["min"]}     # ratios are the same from totals or averages
    o["avg"] = t["pts"] is None
    o["p40"] = {k: div(q[k], q["min"], 40) for k in ["pts", "reb", "oreb", "dreb", "ast", "stl", "blk", "tov", "pf"]}
    two = lambda a, b: q[a] - q[b] if None not in (q[a], q[b]) else None
    o["sh"] = {"fg": div(q["fgm"], q["fga"]), "p2": div(two("fgm", "tpm"), two("fga", "tpa")), "p3": div(q["tpm"], q["tpa"]), "ft": div(q["ftm"], q["fta"]),
               "ts": div(q["pts"], 2 * (q["fga"] + .44 * q["fta"])) if None not in (q["pts"], q["fga"], q["fta"]) else None, "tpar": div(q["tpa"], q["fga"]), "ftr": div(q["fta"], q["fga"]),
               "tovp": div(q["tov"], q["fga"] + .44 * q["fta"] + q["tov"]) if None not in (q["tov"], q["fga"], q["fta"]) else None}
    o["n"] = {k: [t[a], t[b]] for k, a, b in [("fg", "fgm", "fga"), ("p3", "tpm", "tpa"), ("ft", "ftm", "fta")] if None not in (t[a], t[b])}
    if None not in (t["fgm"], t["tpm"], t["fga"], t["tpa"]): o["n"]["p2"] = [t["fgm"] - t["tpm"], t["fga"] - t["tpa"]]
    T, U, a = s.get("team_tot") or {}, s.get("opp_tot") or {}, {}
    if T.get("min") and t["min"] and T.get("g") == g:       # only when the team's totals cover exactly his games
        sh = t["min"] / (T["min"] / 5); has = lambda *k: all(x is not None for x in k)
        if has(t["fga"], t["fta"], t["tov"], T.get("fga"), T.get("fta"), T.get("tov")): a["usg"] = div(t["fga"] + .44 * t["fta"] + t["tov"], sh * (T["fga"] + .44 * T["fta"] + T["tov"]))
        if has(t["ast"], t["fgm"], T.get("fgm")): a["ast"] = div(t["ast"], sh * T["fgm"] - t["fgm"])
        if has(t["oreb"], T.get("oreb"), U.get("dreb")): a["oreb"] = div(t["oreb"], sh * (T["oreb"] + U["dreb"]))
        if has(t["dreb"], T.get("dreb"), U.get("oreb")): a["dreb"] = div(t["dreb"], sh * (T["dreb"] + U["oreb"]))
        if has(t["blk"], U.get("fga"), U.get("tpa")): a["blk"] = div(t["blk"], sh * (U["fga"] - U["tpa"]))
        if has(t["stl"], U.get("fga"), U.get("oreb"), U.get("tov"), U.get("fta")): a["stl"] = div(t["stl"], sh * (U["fga"] - U["oreb"] + U["tov"] + .44 * U["fta"]))
    o["adv"] = a; o["src"] = s.get("source"); return o


def check(n, s):
    v = {k: s.get(k) for k in K}
    if None not in (v["pts"], v["fgm"], v["tpm"], v["ftm"]) and 2 * (v["fgm"] - v["tpm"]) + 3 * v["tpm"] + v["ftm"] != v["pts"]: print("  points don't add up:", n, s["season"], s["league"])
    if None not in (v["reb"], v["oreb"], v["dreb"]) and v["oreb"] + v["dreb"] != v["reb"]: print("  rebounds don't add up:", n, s["season"], s["league"])


def main():
    out = {}; os.makedirs(P("site", "intl"), exist_ok=True)
    for f in sorted(glob.glob(P("data", "intl", "*.json"))):
        d = json.load(open(f)); b = d.get("bio") or {}; cm = b.get("ht_cm"); inch = round(cm / 2.54) if cm else None; png = P("site", "intl", d["slug"] + ".png")
        ph = (d.get("photo") or {}).get("file")
        if "--photos" in sys.argv and ph:
            src = ph if os.path.isabs(ph) else next((q for q in (P(ph), P("data", "intl", ph), P("data", "intl", "photos", os.path.basename(ph))) if os.path.exists(q)), None)
            if src: r = subprocess.run(["swift", P("py", "cutout.swift"), src, png], capture_output=True, text=True); print(r.stdout.strip() or "PHOTO NOT MADE: " + r.stderr[:300])
        S = [s for s in d.get("seasons") or [] if s.get("g")]; [check(d["name"], s) for s in S]
        G = sorted((g for g in d.get("games") or [] if g.get("min")), key=lambda g: g["d"])
        out[d["name"]] = {"dob": b.get("dob"), "ht": f"{inch // 12}-{inch % 12}" if inch else None, "wt": round(b["wt_kg"] * 2.2046) if b.get("wt_kg") else None, "nat": b.get("nat"), "photo": f"intl/{d['slug']}.png?v={int(os.path.getmtime(png))}" if os.path.exists(png) else None,
                          "s": [line(s) for s in S], "log": [{k: g.get(k) for k in ["d", "league", "opp", "h", "min"] + K + ["us", "them"]} for g in G]}
        print(d["name"], len(S), "competitions", len(G), "games", "photo" if out[d["name"]]["photo"] else "NO PHOTO")
    open(P("site", "intl.js"), "w").write("window.INTL = " + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n")


if __name__ == "__main__": main()
