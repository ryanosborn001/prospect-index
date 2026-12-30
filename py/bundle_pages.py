"""Join the scouting pages into the site: pages/<key>.js + pages/<key>.css + data/scout/<key>.json -> site/scouting.js, scouting.css, scoutdata.js.
A page whose script doesn't parse is left out with a warning, so one broken page never takes down the site."""
import glob, json, os, re, shutil, subprocess, tempfile, time
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."); d = lambda *a: os.path.join(ROOT, *a); NODE = next((n for n in (os.path.expanduser("~/.local/node/bin/node"), shutil.which("node")) if n and os.path.exists(n)), None)   # without Node the pages are joined unchecked
def put(path, text):
    t = f"{path}.{os.getpid()}.tmp"; open(t, "w", encoding="utf-8").write(text); os.replace(t, path)
js, css, data = [], [], {}
for f in sorted(glob.glob(d("pages", "*.js"))):
    k = os.path.basename(f)[:-3]; r = subprocess.run([NODE, "--check", f], capture_output=True, text=True) if NODE else None
    if r and r.returncode: print(f"LEFT OUT {k}: {r.stderr.strip().splitlines()[-1] if r.stderr.strip() else 'does not parse'}\n{r.stderr[:400]}"); continue
    js.append(f"/* ---------- {k} ---------- */\n(function () {{\n{open(f, encoding='utf-8').read()}\n}})();")
    if os.path.exists(d("pages", k + ".css")): css.append(f"/* ---------- {k} ---------- */\n" + open(d("pages", k + ".css"), encoding="utf-8").read())
    if os.path.exists(d("data", "scout", k + ".json")): data[k] = json.load(open(d("data", "scout", k + ".json"), encoding="utf-8"))
data["lottery"] = json.load(open(d("data", "scout", "lottery.json"), encoding="utf-8"))   # today's records, read by the mock draft (site/mock.js)
# Compare reads the stat forecasts of real.json: just the part it needs
if "compare" in data and os.path.exists(d("data", "scout", "real.json")): r = json.load(open(d("data", "scout", "real.json"), encoding="utf-8")); data["compare"]["real"] = {"order": r["order"], "pl": {i: {"s": p["s"]} for i, p in r["pl"].items()}}
put(d("site", "scouting.js"), "\n".join(js) + "\n"); put(d("site", "scouting.css"), "\n".join(css) + "\n"); put(d("site", "scoutdata.js"), "window.SCOUT = " + json.dumps(data, separators=(",", ":"), ensure_ascii=False) + ";\n")
h = open(d("site", "index.html"), encoding="utf-8").read(); put(d("site", "index.html"), re.sub(r'(src|href)="(scout[a-z]*\.(?:js|css))(\?v=\d+)?"', rf'\1="\2?v={int(time.time())}"', h))
print("Pages:", ", ".join(f"{k} {len(json.dumps(v)) // 1024} KB" for k, v in data.items()) or "none with data", "|", len(js), "scripts")
