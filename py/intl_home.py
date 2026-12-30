"""Past overseas picks' home-league totals in the season before the draft -> data/intl/home_lines.csv
  python py/intl_home.py
Inputs kept in data/intl/raw/shared/home (not in the repository): gsa.json, summed from Global Sports Archive box scores (2017-18 on), and aba.json, season totals from the ABA League's own site.
PUBLISHED: seasons with no box scores in either, copied by hand from published season totals. Every line has to add up to the points given."""
import csv, json, os
ROOT = os.environ.get("PI_ROOT") or os.path.dirname(os.path.dirname(os.path.abspath(__file__))); P = lambda *a: os.path.join(ROOT, "data", "intl", *a); H = lambda f: json.load(open(P("raw", "shared", "home", f), encoding="utf8"))
LG = {"FR": "Betclic Élite", "ABA": "ABA League", "ACB": "Liga Endesa", "IT": "LBA Serie A", "BBL": "BBL", "NBL": "NBL Australia", "LKL": "LKL", "TR": "Super Lig", "IL": "Israel", "GR": "Greek League", "BR": "NBB Brazil", "CN": "CBA China", "FR2": "Second division, France", "GR2": "Second division, Greece", "ES2": "Second division, Spain", "RU": "VTB United League", "AR": "Liga Argentina", "LV": "Latvia"}
K = ["g", "min", "pts", "p2m", "p2a", "p3m", "p3a", "ftm", "fta", "oreb", "dreb", "ast", "stl", "tov", "blk", "pf"]
FULL = {"jokic": "Nikola Jokic", "micic": "Vasilije Micic", "dangubic": "Nemanja Dangubic", "saric": "Dario Saric", "bogdanovic": "Bogdan Bogdanovic", "nurkic": "Jusuf Nurkic", "milutinov": "Nikola Milutinov", "mitrovic": "Luka Mitrovic", "zagorac": "Rade Zagorac", "zubac": "Ivica Zubac", "zizic": "Ante Zizic", "luwawu": "Timothe Luwawu-Cabarrot",
        "cancar": "Vlatko Cancar", "jaramaz": "Ognjen Jaramaz", "bolden": "Jonah Bolden", "kaba": "Alpha Kaba", "musa": "Dzanan Musa", "sanon": "Issuf Sanon", "bitadze": "Goga Bitadze", "samanic": "Luka Samanic", "marinkovic": "Vanja Marinkovic", "lauvergne": "Joffrey Lauvergne", "simonovic": "Marko Simonovic", "petrusev": "Filip Petrusev", "vukcevic": "Tristan Vukcevic", "topic": "Nikola Topic", "djurisic": "Nikola Djurisic", "beringer": "Joan Beringer", "markovic": "Bogoljub Markovic", "jovic": "Nikola Jovic", "matkovic": "Karlo Matkovic"}
# (offensive rebounds 0: only the total is published; the model uses the total)
# draft, name, league, games, minutes, field goals, threes, free throws, off. and def. rebounds, assists, steals, blocks, turnovers, fouls, points
PUBLISHED = [
    (2013, "Alex Abrines", "ACB", 30, 327, 38, 96, 16, 54, 13, 20, 6, 25, 6, 9, 7, 18, 38, 105),
    (2013, "Bojan Dubljevic", "ACB", 33, 676, 143, 271, 33, 69, 80, 95, 0, 122, 17, 20, 10, 72, 90, 399),
    (2013, "Raul Neto", "ACB", 34, 834, 105, 228, 23, 59, 57, 72, 15, 65, 99, 35, 3, 61, 85, 290),
    (2013, "Marko Todorovic", "ACB", 23, 161, 25, 45, 2, 8, 12, 22, 20, 26, 5, 4, 7, 13, 23, 64),
    (2013, "Dennis Schroeder", "BBL", 32, 809, 129, 306, 42, 105, 84, 101, 22, 58, 102, 29, 1, 81, 62, 384),
    (2013, "Rudy Gobert", "FR", 27, 612, 89, 124, 0, 3, 50, 71, 57, 88, 11, 18, 50, 41, 58, 228),
    (2013, "Livio Jean-Charles", "FR", 24, 347, 34, 62, 5, 13, 9, 15, 24, 41, 12, 12, 6, 16, 29, 82),
    (2014, "Walter Tavares", "ACB", 32, 667, 78, 132, 0, 1, 35, 49, 74, 137, 8, 17, 52, 26, 86, 191),
    (2014, "Damien Inglis", "FR", 27, 412, 45, 91, 12, 31, 21, 29, 18, 78, 27, 16, 4, 32, 32, 123),
    (2014, "Louis Labeyrie", "FR", 21, 270, 52, 81, 11, 22, 19, 27, 30, 48, 5, 7, 11, 9, 34, 134),
    (2014, "Alessandro Gentile", "IT", 27, 651, 111, 233, 23, 61, 58, 76, 0, 95, 79, 23, 6, 65, 70, 303),
    (2015, "Mario Hezonja", "ACB", 32, 470, 56, 124, 29, 77, 5, 6, 12, 50, 43, 20, 3, 41, 56, 146),
    (2015, "Guillermo Hernangomez", "ACB", 34, 718, 144, 268, 1, 6, 72, 104, 82, 129, 18, 31, 14, 70, 73, 361),
    (2015, "Nikola Radicevic", "ACB", 33, 679, 87, 224, 19, 73, 38, 58, 8, 71, 96, 22, 0, 54, 59, 231),
    (2015, "Daniel Diez", "ACB", 30, 888, 131, 273, 58, 140, 44, 61, 34, 171, 16, 31, 1, 35, 32, 364),
    (2015, "Dimitrios Agravanis", "GR", 18, 293, 43, 98, 13, 41, 24, 37, 24, 39, 12, 15, 17, 6, 34, 123),
    (2015, "Arturas Gudaitis", "LKL", 38, 647, 116, 197, 0, 3, 126, 165, 57, 139, 16, 29, 44, 39, 86, 358),   # fouls: his EuroLeague rate
    (2015, "Cedi Osman", "TR", 39, 831, 110, 261, 36, 101, 68, 98, 39, 129, 43, 39, 12, 39, 98, 324),   # from averages a game
    (2016, "Dragan Bender", "IL", 28, 406, 54, 116, 24, 65, 22, 30, 29, 55, 21, 17, 25, 17, 75, 154),
    (2016, "Furkan Korkmaz", "TR", 37, 480, 73, 153, 30, 77, 12, 19, 0, 52, 26, 11, 4, 18, 56, 188),   # rebounds to fouls from averages a game
    (2016, "Isaia Cordinier", "FR2", 32, 748, 113, 244, 40, 99, 81, 104, 23, 93, 64, 38, 17, 76, 98, 347),
    (2016, "Zhou Qi", "CN", 42, 1437, 229, 380, 9, 15, 197, 260, 0, 410, 64, 47, 134, 71, 111, 664),
    (2017, "Terrance Ferguson", "NBL", 27, 414, 48, 127, 19, 60, 11, 18, 0, 32, 18, 7, 7, 28, 49, 126),
    (2017, "Isaiah Hartenstein", "LKL", 22, 299, 37, 79, 7, 23, 27, 37, 24, 63, 15, 22, 16, 29, 57, 108),
    (2019, "Marcos Louzada Silva", "BR", 33, 624, 109, 240, 38, 104, 63, 84, 26, 68, 32, 19, 3, 38, 63, 319),
    (2020, "Aleksej Pokusevski", "GR2", 11, 249, 41, 102, 17, 52, 17, 22, 0, 85, 33, 14, 19, 19, 16, 116),   # from averages per 40 minutes
    (2021, "Juhann Begarin", "FR2", 33, 886, 146, 318, 51, 140, 50, 78, 16, 99, 103, 45, 15, 76, 56, 393),
    (2013, "Lucas Nogueira", "ACB", 34, 461, 76, 115, 0, 0, 32, 48, 57, 60, 9, 16, 38, 19, 62, 184),
    (2015, "Juan Vaulet", "AR", 34, 589, 96, 190, 2, 20, 52, 78, 0, 141, 28, 17, 15, 43, 59, 246),
    (2016, "David Michineau", "FR", 34, 461, 76, 175, 14, 43, 26, 39, 0, 32, 52, 18, 0, 31, 63, 192),
    (2016, "Wang Zhelin", "CN", 8, 184, 36, 73, 0, 2, 18, 27, 21, 33, 10, 0, 4, 15, 22, 90),
    (2021, "Georgios Kalaitzakis", "GR", 11, 138, 12, 32, 4, 19, 15, 18, 2, 17, 13, 8, 2, 13, 26, 43),
    (2014, "Clint Capela", "FR", 30, 651, 127, 191, 0, 1, 42, 73, 76, 144, 36, 20, 50, 46, 66, 296),
    (2015, "Kristaps Porzingis", "ACB", 34, 737, 137, 291, 25, 80, 65, 84, 55, 109, 15, 30, 33, 45, 98, 364),
    (2016, "Juan Hernangomez", "ACB", 34, 806, 107, 235, 34, 95, 81, 113, 58, 137, 19, 28, 9, 46, 44, 329),
    (2016, "Guerschon Yabusele", "FR", 34, 975, 145, 269, 26, 61, 75, 98, 87, 145, 36, 37, 15, 55, 84, 391),
    (2016, "Paul Zipser", "BBL", 40, 730, 89, 180, 34, 78, 71, 88, 26, 118, 56, 18, 15, 34, 96, 283),
    (2016, "Petr Cornelie", "FR", 33, 635, 119, 219, 31, 72, 46, 67, 55, 123, 10, 11, 14, 35, 88, 315),
    (2017, "Frank Ntilikina", "FR", 32, 587, 63, 130, 22, 51, 18, 29, 0, 68, 44, 24, 7, 28, 73, 166),
    (2017, "Anzejs Pasecniks", "ACB", 32, 525, 100, 154, 7, 12, 48, 77, 41, 60, 8, 10, 22, 18, 57, 255),
    (2017, "Mathias Lessort", "FR", 34, 784, 143, 249, 2, 2, 63, 106, 101, 144, 24, 23, 35, 59, 88, 351),
    (2016, "Georgios Papagiannis", "GR", 24, 240, 59, 87, 0, 0, 16, 24, 0, 55, 11, 5, 16, 16, 28, 134),
    (2017, "Aleksandar Vezenkov", "ACB", 32, 604, 105, 196, 37, 98, 40, 48, 0, 101, 27, 17, 9, 26, 69, 287),
    (2021, "Rokas Jokubaitis", "LKL", 43, 860, 135, 283, 30, 91, 42, 61, 11, 59, 170, 31, 2, 55, 66, 342),
    (2018, "Arnoldas Kulboka", "IT", 29, 756, 75, 205, 47, 128, 44, 54, 9, 92, 20, 26, 5, 40, 32, 241),
    (2019, "Deividas Sirvydis", "LKL", 40, 566, 57, 160, 37, 117, 24, 30, 20, 57, 36, 22, 3, 19, 53, 175),
    (2022, "Gabriele Procida", "IT", 26, 480, 59, 113, 23, 60, 40, 51, 15, 63, 18, 21, 9, 19, 25, 181),
    (2022, "Matteo Spagnolo", "IT", 25, 675, 107, 243, 30, 68, 62, 72, 15, 73, 65, 19, 1, 66, 55, 306),
    (2022, "Gui Santos", "BR", 37, 948, 129, 299, 34, 114, 83, 111, 44, 143, 73, 28, 30, 72, 86, 375),
    (2023, "Tarik Biberovic", "TR", 18, 262, 24, 76, 14, 49, 13, 15, 13, 32, 10, 7, 1, 17, 36, 75),
    (2021, "Alperen Sengun", "TR", 29, 821, 203, 314, 4, 21, 147, 181, 0, 272, 73, 39, 48, 68, 89, 557),   ]
MINUTES = {(2025, "Saliou Niang"): 20.7}   # box scores without minutes: published minutes a game
def published(r): d, n, l, g, mn, fm, fa, tm, ta, fm1, fa1, o, dr, a, s, b, tv, pf, pts = r; return (d, n), dict(league=LG[l], g=g, min=mn, pts=pts, p2m=fm - tm, p2a=fa - ta, p3m=tm, p3a=ta, ftm=fm1, fta=fa1, oreb=o, dreb=dr, ast=a, stl=s, tov=tv, blk=b, pf=pf, source="published totals")
if __name__ == "__main__":
    out = dict(map(published, PUBLISHED)); clubs = {}
    for (d, n, l, club, _), s, _ in H("gsa.json"):
        if s and s["g"] and not ((d, n) in out):
            t = clubs.setdefault((d, n), dict(league=LG[l], source="Global Sports Archive", **{k: 0 for k in K}))
            for k in K: t[k] += s["sec"] / 60 if k == "min" else s[k]
    for k, m in MINUTES.items():
        if k in clubs: clubs[k]["min"] = m * clubs[k]["g"]
    out.update({k: t for k, t in clubs.items() if t["min"]})
    for d, n, team, page, v in H("aba.json"):
        if not v or n not in FULL or (n not in page and n != "djurisic") or (n == "bogdanovic" and "bogdan-" not in page) or (n == "zizic" and "ante" not in page) or (n == "milutinov" and "nikola" not in page): continue
        x = [float(z or 0) for z in v]   # Min Pts FG% 2M 2A % 3M 3A % FTM FTA % Def Off Tot Ast Stl Tov Blk (against) PF
        out[(d, FULL[n])] = dict(league=LG["ABA"], g=0, min=x[0], pts=x[1], p2m=x[3], p2a=x[4], p3m=x[6], p3a=x[7], ftm=x[9], fta=x[10], oreb=x[13], dreb=x[12], ast=x[15], stl=x[16], tov=x[17], blk=x[18], pf=x[20], source="ABA League")
    for (d, n), t in out.items(): assert 2 * t["p2m"] + 3 * t["p3m"] + t["ftm"] == t["pts"], (d, n, t)
    G = {(d, FULL[n]): c for d, n, c in H("aba_games.json")}
    for k, c in G.items(): out[k]["g"] = c
    w = csv.DictWriter(open(P("home_lines.csv"), "w", encoding="utf8", newline=""), ["draft", "name", "league", *K, "source"]); w.writeheader()
    for (d, n), t in sorted(out.items()): w.writerow({"draft": d, "name": n, **{k: round(v, 1) if isinstance(v, float) else v for k, v in t.items()}})
    print(len(out), "seasons")
