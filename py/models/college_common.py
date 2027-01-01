"""Shared paths and the list of players: every college draft pick 2016-2026 and the 2027 board. No draft position is kept."""
import csv, json, os
ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
P = lambda *a: os.path.join(ROOT, *a)
OUT = P("data", "models"); CACHE = os.path.join(OUT, "college_cache")
FIRST = int(os.environ.get("PI_FIRST", 2016))      # PI_FIRST=2013 adds older classes, for the Score tests; the site uses 2016 on
TAG = "" if FIRST == 2016 else "_long"              # and those tables get their own files
YEARS = list(range(FIRST, 2027)); THIS = 2027
DRAFT_DATE = {2013: "2013-06-27", 2014: "2014-06-26", 2015: "2015-06-25", 2016: "2016-06-23", 2017: "2017-06-22", 2018: "2018-06-21", 2019: "2019-06-20", 2020: "2020-11-18", 2021: "2021-07-29",
              2022: "2022-06-23", 2023: "2023-06-22", 2024: "2024-06-26", 2025: "2025-06-25", 2026: "2026-06-24", 2027: "2027-06-24"}
# same corrections as R/score_model.R: ids ESPN's draft list is missing or has wrong; players who sat out their draft year
FIX = {(2018, "Moritz Wagner"): ("3150844", "1997-04-26"), (2018, "Kostas Antetokounmpo"): ("4066490", "1997-11-20"), (2023, "Jalen Hood-Schifino"): ("5105797", "2003-06-19")}
LAST = {(2014, "P.J. Hairston"): 2013, (2018, "De'Anthony Melton"): 2017, (2019, "Dewan Hernandez"): 2018}


def inches(s):
    try: a, b = s.split("-"); return 12 * int(a) + float(b)
    except Exception: return None


def undrafted(which="undrafted"):
    f = P("data", "models", which + ".csv")      # undrafted: py/models/undrafted.py, college players who were never drafted. small_school: R/models/small_school.R, more of them from smaller schools
    return [{"id": r["id"], "name": r["name"], "draft": int(r["season"]), "season": int(r["season"]), "dob": None, "age": None, "ht": None, "school_id": None, "cls": None, "und": 1}
            for r in csv.DictReader(open(f, encoding="utf-8"))] if os.path.exists(f) and not TAG else []


def class_list():
    rows = []
    for y in YEARS:
        for p in json.load(open(P("data", f"draft_{y}.json")))["picks"]:
            if not p["college"]: continue
            i, dob = FIX.get((y, p["name"]), (p.get("id"), p.get("dob")))
            ht = p.get("ht"); ht = ht if ht and ht > 60 else None
            rows.append({"id": i or "", "name": p["name"], "draft": y, "season": LAST.get((y, p["name"]), y), "dob": dob, "age": None, "ht": ht, "school_id": p.get("school_id"), "cls": p.get("cls")})
    for p in csv.DictReader(open(P("data", "prospects_out.csv"))):
        if p["college"] == "1" and p["id"] and p["id"] != "NA":
            rows.append({"id": p["id"], "name": p["name"], "draft": THIS, "season": THIS, "dob": None, "age": float(p["age"]) if p["age"] not in ("", "NA") else None,
                         "ht": inches(p["height_show"]), "school_id": None, "cls": None})
    return rows
