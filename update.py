"""The whole update on Windows or Mac: python update.py   (the same steps as update.sh; nothing is published)
Stops at the first step that fails, so the site keeps its last good numbers from there on. Add --no-open to leave the browser alone."""
import glob, os, re, shutil, subprocess, sys, time, webbrowser
ROOT = os.path.dirname(os.path.abspath(__file__)); os.chdir(ROOT)
ENV = dict(os.environ, PYTHONHASHSEED="0", PYTHONUTF8="1", PYTHONIOENCODING="utf-8")   # UTF-8 everywhere: player names have accents


def rscript():
    home = os.path.expanduser("~"); found = [shutil.which("Rscript")]
    for p in (r"C:\Program Files\R\R-*\bin\Rscript.exe", home + r"\R\R-*\bin\Rscript.exe", home + r"\AppData\Local\Programs\R\R-*\bin\Rscript.exe"): found += sorted(glob.glob(p), reverse=True)
    return next((f for f in found if f), None)


R = rscript()
if not R: sys.exit("R was not found. Install R 4.5 or later, then run this again.")
py = lambda *a: [sys.executable, *a]
STEPS = [("New games", py("py/fetch.py", "2027")), ("Plays", py("py/parse.py", "2027")), ("College stats", py("py/features.py", "2027")), ("Net points", py("py/netpts.py", "2027")),
         ("Board", [R, "R/build.R"]), ("Player games", py("py/models/college_pgames.py", "2027")), ("Model stats", py("py/models/college_features.py")),
         ("NBA rosters", py("py/nba_rosters.py")), ("Score", [R, "R/score_model.R"]), ("DARKO Score", [R, "R/models/darko_score.R"]), ("Profile extras", py("py/extras.py")), ("Schools", py("py/make_schools.py")), ("Overseas", py("py/intl.py")), ("Overseas Scores", [R, "R/models/intl_score.R"])]
PAGES = ["real", "shots", "compare", "lottery"]


def run(name, cmd):
    t = time.time(); r = subprocess.run(cmd, env=ENV, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace")
    with open("update.log", "a", encoding="utf-8") as f: f.write(f"== {name}\n{r.stdout}\n")
    print(f"{name}: {'done' if r.returncode == 0 else 'FAILED'} ({time.time() - t:.0f}s)", flush=True)
    if r.returncode: print(r.stdout[-1500:])
    return r.returncode == 0


if __name__ == "__main__":
    open("update.log", "w", encoding="utf-8").write(time.strftime("%Y-%m-%d %H:%M\n"))
    for name, cmd in STEPS:
        if not run(name, cmd): sys.exit(f"\nStopped at: {name}. Details are in update.log.")
    for p in PAGES:
        if not run("Page: " + p, py(f"py/pages/{p}.py")): print(f'Page "{p}" was not updated; it keeps its last figures.')
    if not run("Joining pages", py("py/bundle_pages.py")): sys.exit("\nStopped at: Joining pages. Details are in update.log.")
    h = open("site/index.html", encoding="utf-8").read()
    open("site/index.html", "w", encoding="utf-8", newline="\n").write(re.sub(r'(src|href)="([a-z0-9]+\.(?:js|css))(\?v=[0-9]+)?"', rf'\1="\2?v={int(time.time())}"', h))
    print("\nProspect Index is up to date.")
    if "--no-open" not in sys.argv: webbrowser.open("file:///" + os.path.join(ROOT, "site", "index.html").replace("\\", "/").lstrip("/").replace(" ", "%20"))
