/* ---------- _comps ---------- */
(function () {
// NBA comparison on a prospect's profile: the past college picks with the nearest last college season. Same distance as the Similar page, equal weights
const FULL = ["age", "hin", "mpg", "obpm", "dbpm", "pts40", "usg", "ts", "ftr", "unast_pct", "dunk40", "tpar", "tp_pct", "ft_pct", "rim_rate", "rim_pct", "mid_pct", "ast_pct", "tov_pct", "oreb_pct", "dreb_pct", "stl_pct", "blk_pct", "pf40"];
const BOX = ["age", "hin", "mpg", "pts40", "ts", "ftr", "tpar", "tp_pct", "ft_pct", "tov_pct", "reb40", "ast40", "stl40", "blk40", "pf40"];   // what an overseas box score gives
const ATT = { tp_pct: 330, ft_pct: 35, rim_pct: 150, mid_pct: 95 };   // attempts at which a percentage is half signal (Stat stability page)
const SHOWN = { full: ["age", "hin", "pts40", "usg", "ts", "tpar", "tp_pct", "ast_pct", "tov_pct", "oreb_pct", "dreb_pct", "stl_pct", "blk_pct"], box: ["age", "hin", "mpg", "pts40", "ts", "tpar", "tp_pct", "ft_pct", "reb40", "ast40", "stl40", "blk40"] };
const made = {};
function space(kind, A) {
  if (made[kind]) return made[kind]; const Q = window.STATKIT, keys = kind === "full" ? FULL : BOX, pool = A.filter(r => r.past && r.min >= Q.MIN_MIN), M = Q.means(pool, keys);
  const val = (r, k) => { const n = ATT[k] && r[k] != null ? Q.attempts(r, k) : NaN; return n >= 0 ? M[k] + (r[k] - M[k]) * n / (n + ATT[k]) : Q.value(r, k, M); };
  const X = pool.map(r => keys.map(k => val(r, k))), m = keys.map((_, j) => X.reduce((a, x) => a + x[j], 0) / X.length), sd = keys.map((_, j) => Math.sqrt(X.reduce((a, x) => a + (x[j] - m[j]) ** 2, 0) / (X.length - 1)) || 1);
  const z = r => keys.map((k, j) => (val(r, k) - m[j]) / sd[j]); return made[kind] = { keys, z, Z: pool.map(z), pool };
}
// p: the player. abroad: his stats overseas, if that is all there is. Returns { list: [[row, similarity]], ref, keys, basis } or null
window.COMPS = (K, p, last, abroad) => {
  const Q = window.STATKIT, A = Q.load(K); let ref = A.find(r => r.key === p.key), kind = "full", basis = "now";
  const own = { past: false, name: p.name, age: p.age, hin: p.ht ? +p.ht.split("-")[0] * 12 + +p.ht.split("-")[1] : null };
  if (!ref || p.min == null) { if (last) { ref = { ...own, ...last.s, age: p.age == null ? null : p.age - 1, min: last.min, mpg: last.min / last.g }; basis = "last"; } else if (abroad) { ref = { ...own, ...abroad }; kind = "box"; basis = "abroad"; } else return null; }
  const S = space(kind, A), use = S.keys.map(k => ref[k] != null), z = S.z(ref), d2 = (a, b) => { let s = 0; for (let j = 0; j < use.length; j++) if (use[j]) s += (a[j] - b[j]) ** 2; return s; };
  if (use.filter(Boolean).length < 8) return null;
  const mask = use.map(Number).join(""), H = S.half = S.half || {}; if (!H[mask]) { const T = []; for (let i = 0; i < S.Z.length; i++) for (let j = 1; j < 9; j++) T.push(d2(S.Z[i], S.Z[(i + 37 * j) % S.Z.length])); T.sort((a, b) => a - b); H[mask] = T[T.length >> 1]; } const half = H[mask];
  // only picks who have played in the NBA and been there at least a season
  const list = S.pool.map((r, i) => [r, i]).filter(([r]) => r.p.nba && r.cls < 2026).map(([r, i]) => [r, 100 * .5 ** (d2(z, S.Z[i]) / half)]).sort((a, b) => b[1] - a[1]).slice(0, 5);
  return { list, ref, basis, keys: SHOWN[kind].filter(k => ref[k] != null) };
};

})();
/* ---------- _draftkit ---------- */
(function () {
// Shared by the Lottery and Mock draft pages: the 3-2-1 lottery, the full 60-pick order and who owns each pick.
// Rules: NBA Board of Governors, 28 May 2026. 16 teams, 37 balls. The odds match the NBA's published table.
const LIMIT = { WSH: 2, UTAH: 6 };   // 2027 only, by the pick's original team: Washington had No. 1 in 2026; Utah was top five in 2025 and 2026
const rnd = n => { const a = new Uint32Array(1), top = Math.floor(2 ** 32 / n) * n; do crypto.getRandomValues(a); while (a[0] >= top); return a[0] % n; };
// teams: [{tm, w, l, conf, seed}] -> {lottery: [{tm, balls, relegated, why}] worst record first, rest: [tm] worst first}
function field(teams) {
  const pct = t => t.w / Math.max(1, t.w + t.l), worst = (a, b) => (a.pos ?? 0) - (b.pos ?? 0) || pct(a) - pct(b) || (a.tie ?? 0) - (b.tie ?? 0) || (a.tm < b.tm ? -1 : 1);
  const S = teams.slice().sort(worst), out = S.filter(t => t.seed > 10), low = new Set(out.slice(0, 3).map(t => t.tm)), L = [];
  S.forEach(t => {
    if (t.seed > 10) L.push({ tm: t.tm, balls: low.has(t.tm) ? 2 : 3, relegated: low.has(t.tm), why: low.has(t.tm) ? "Three worst records" : "Missed the play-in" });
    else if (t.seed > 8) L.push({ tm: t.tm, balls: 2, relegated: false, why: "9 and 10 seeds" }); else if (t.seed === 8) L.push({ tm: t.tm, balls: 1, relegated: false, why: "7 v 8 loser" });
  });
  const inL = new Set(L.map(x => x.tm)); return { lottery: L, rest: S.filter(t => !inL.has(t.tm)).map(t => t.tm) };
}
// One full draw. order[0] is pick 1. drawn = the order the balls came out; moved = teams held back by the repeat limits
function draw(L, r = rnd) {
  let left = L.slice(); const drawn = [];
  for (let s = 1; s <= L.length; s++) {
    const low = left.filter(t => t.relegated), forced = low.length > 0 && low.length >= 12 - s + 1, pool = forced ? low : left;   // relegated teams can't fall past 12
    let k = r(pool.reduce((a, t) => a + t.balls, 0)), t; for (t of pool) { k -= t.balls; if (k < 0) break; }
    drawn.push(t.tm); left = left.filter(x => x !== t);
  }
  const order = drawn.slice(), moved = [];
  ["UTAH", "WSH"].forEach(tm => { const i = order.indexOf(tm); if (i >= 0 && i + 1 < LIMIT[tm]) { order.splice(i, 1); order.splice(LIMIT[tm] - 1, 0, tm); moved.push({ tm, from: drawn.indexOf(tm) + 1, to: LIMIT[tm] }); } });
  return { order, drawn, moved };
}
// exact chance of each pick for each kind of team needs a long sum, so odds are simulated: {tm: [16 shares]}
function odds(L, n = 20000) {
  const C = {}; L.forEach(t => { C[t.tm] = Array(L.length).fill(0); }); for (let i = 0; i < n; i++) draw(L, m => Math.floor(Math.random() * m)).order.forEach((t, k) => C[t][k]++);
  Object.values(C).forEach(a => a.forEach((v, i) => { a[i] = v / n; })); return C;
}
// 60 original teams: 1-16 lottery, 17-30 the rest worst first, 31-46 the lottery backwards, 47-60 the rest worst first
const sixty = (order, rest) => [...order, ...rest, ...order.slice().reverse(), ...rest];
// Who really owns each pick, as of 24 Dec 2026 (sources: Hoops Rumors, Fanspo, Pro Sports Transactions, team and NBA reports).
// list = 60 original teams in pick order -> [{pick, from, to, note}]. Protections go by where the pick lands, after the lottery's floor and repeat limits.
// A better pick is a lower number. Swaps are options; the holder is assumed to take the better pick
const ASOF = "2026-12-24";
function owners(list) {
  const f = {}, s = {}; list.forEach((t, i) => { (i < 30 ? f : s)[t] = i + 1; });
  const W = {}, N = {}, give = (n, to, note = "") => { W[n] = to; N[n] = note; }, up = (...a) => a.sort((x, y) => x - y);
  const one = (t, yes, a, b, note) => give(f[t], yes ? a : b, note);
  // ---- first round
  ["BOS", "CHA", "CHI", "DET", "GS", "IND", "MEM", "ORL", "PHI", "POR", "SAC", "WSH"].forEach(t => give(f[t], t));
  give(f.ATL, "SA", "Unprotected."); give(f.PHX, "HOU", "Unprotected.");
  one("DAL", f.DAL > 2, "CHA", "DAL", "Top-2 protected, else to Charlotte."); one("MIA", f.MIA > 14, "CHA", "MIA", "Top-14 protected, else to Charlotte.");
  one("LAL", f.LAL > 4, "MEM", "LAL", "Top-4 protected, else to Memphis."); one("NY", f.NY > 16, "NO", "BKN", "1 to 16 to Brooklyn, 17 to 30 to New Orleans."); one("SA", f.SA > 16, "OKC", "SAC", "1 to 16 to Sacramento, 17 to 30 to Oklahoma City.");
  { const [a, b, c] = up(f.CLE, f.MIN, f.UTAH), n = "Of the Cleveland, Minnesota and Utah picks, Memphis gets the best, Utah the second and Phoenix the worst."; give(a, "MEM", n); give(b, "UTAH", n); give(c, "PHX", n); }
  { const [a, b] = up(f.MIL, f.NO), n = "New Orleans gets the better of the Milwaukee and New Orleans picks. Atlanta gets the other, unless it is 1 to 4."; give(a, "NO", n); give(b, b > 4 ? "ATL" : "NO", n); }
  { const [a, b] = up(f.HOU, f.BKN), n = "Houston gets the better of the Houston and Brooklyn picks."; give(a, "HOU", n); give(b, "BKN", n); }
  { const n = f.DEN > 5 ? "Oklahoma City gets the best two of its own, the Clippers' and Denver's picks." : "Denver keeps its pick at 1 to 5, so Oklahoma City gets the better of its own and the Clippers' picks.", m = [f.OKC, f.LAC]; if (f.DEN > 5) m.push(f.DEN); else give(f.DEN, "DEN", n);
    up(...m).slice(0, m.length - 1).forEach(x => give(x, "OKC", n)); const left = Math.max(...m), k = "Oklahoma City's leftover pick and Toronto's: the Clippers get the better one, Toronto the other."; give(Math.min(left, f.TOR), "LAC", k); give(Math.max(left, f.TOR), "TOR", k); }
  // ---- second round
  ["DET", "MIL", "NY", "TOR"].forEach(t => give(s[t], t));
  Object.entries({ CHI: "OKC", CLE: "CHI", DEN: "UTAH", LAC: "UTAH", MEM: "CHA", MIN: "POR", UTAH: "IND", WSH: "NY" }).forEach(([t, to]) => give(s[t], to, "Traded."));
  give(s.ATL, s.ATL > 55 ? "DAL" : "ATL", "Dallas gets it at 56 to 60."); give(s.LAL, f.LAL > 4 ? "NO" : "MEM", "New Orleans gets it if the Lakers' first goes to Memphis. Otherwise Memphis does.");
  ["CHA", "SAC"].forEach(t => give(s[t], f.SA > 16 ? "SAC" : "OKC", "Tied to San Antonio's first: Sacramento gets it if that lands at 17 to 30, Oklahoma City if not."));
  { const [a, b] = up(s.BOS, s.ORL), n = "Utah gets the better of the Boston and Orlando picks, Phoenix the other."; give(a, "UTAH", n); give(b, "PHX", n); }
  { const [a, b] = up(s.BKN, s.DAL), n = "Washington gets the better of the Brooklyn and Dallas picks, Milwaukee the other."; give(a, "WSH", n); give(b, "MIL", n); }
  { const [a, b] = up(s.NO, s.POR), n = "Charlotte gets the better of the New Orleans and Portland picks. Portland gets the other, or Houston at 56 to 60."; give(a, "CHA", n); give(b, b > 55 ? "HOU" : "POR", n); }
  const [x, w] = up(s.GS, s.PHX); give(w, "WSH", "Washington gets the worse of the Golden State and Phoenix picks.");
  const [y, q, k, l] = up(s.HOU, s.IND, s.MIA, s.OKC), four = "Houston, Indiana, Miami and Oklahoma City picks: "; give(q, "NO", four + "New Orleans gets the second best."); give(k, "NY", four + "New York gets the third best.");
  { const n = "San Antonio gets the better of its own pick and the worst of the Houston, Indiana, Miami and Oklahoma City picks. Miami gets the other."; give(Math.min(l, s.SA), "SA", n); give(Math.max(l, s.SA), "MIA", n); }
  { const [a, b, c] = up(x, y, s.PHI), n = "Three picks are pooled: Philadelphia's, the better of Golden State and Phoenix, and the best of Houston, Indiana, Miami and Oklahoma City. Washington gets the second best, Philadelphia the other two."; give(a, "PHI", n); give(b, "WSH", n); give(c, "PHI", n); }
  return list.map((from, i) => ({ pick: i + 1, from, to: W[i + 1], note: N[i + 1] || "" }));
}
// the saved lottery: one shared place, so the mock draft can read it
let MEM = null;   // the copy used when the browser keeps no storage
const KEY = "pb-lottery", save = x => { MEM = x; try { localStorage.setItem(KEY, JSON.stringify(x)); } catch (e) { /* private browsing */ } }, load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || MEM; } catch (e) { return MEM; } };
window.DRAFTKIT = { LIMIT, field, draw, odds, sixty, owners, ASOF, save, load, rnd };

})();
/* ---------- _statkit ---------- */
(function () {
// Shared by the Table, Similar and Model lab pages: stat definitions, percentiles, shrinkage, ridge regression.
// The Score's target is peak three-year NBA RAPM. Its inputs, class weights, height rule and replacement level come from score.js (meta.rule, meta.r3_repl);
// the 100-minute floor and small-sample rule repeat R/score_model.R: change those in both places.
const RULE = ((window.SCORE || {}).meta || {}).rule || { inputs: ["bpm_aa", "dbpm", "age", "mpg", "ht", "usg", "tpar", "ft_pct"], until: 2026.7, years: 5, ht: .6 };
const MIN_MIN = 100, K_MIN = 250, HT_KEEP = RULE.ht, THIS = 2027, INPUTS = RULE.inputs.map(k => k === "ht" ? "hin" : k);
// k: [label, group, direction (1 high is good, -1 low is good, 0 style), decimals, unit, definition, attempts it rests on]
const RAW = {
  score: ["Score", "Impact", 1, 1, "", "Projected peak three-year NBA RAPM, 0 to 100. Past classes scored out of sample."], r3: ["3-yr RAPM", "Impact", 1, 2, "+", "Projected peak three-year NBA RAPM, points per 100 possessions."], r3o: ["Proj. off. RAPM", "Impact", 1, 2, "+", "Offensive part of projected RAPM."], r3d: ["Proj. def. RAPM", "Impact", 1, 2, "+", "Defensive part of projected RAPM."],
  bpm: ["BPM", "Impact", 1, 1, "+", "Points per 100 possessions above an average Division I player, schedule-adjusted."], obpm: ["OBPM", "Impact", 1, 1, "+", "Offensive part of BPM, schedule-adjusted."], dbpm: ["DBPM", "Impact", 1, 1, "+", "Defensive part of BPM."],
  bpm_aa: ["Age-adj. BPM", "Impact", 1, 1, "+", "BPM moved to age 22 from age on draft night."], min: ["Minutes", "Impact", 0, 0, "", "Season minutes against Division I teams."], mpg: ["MPG", "Impact", 1, 1, "", "Minutes per game."], min_share: ["Min. share", "Impact", 1, 0, "%", "Share of team minutes in games played."],
  net: ["Net pts", "Net points", 1, 1, "+", "Share of team scoring margin per 100 possessions, adjusted for schedule."], net_aa: ["Age-adj. net", "Net points", 1, 1, "+", "Net points per 100 moved to age 22 from age on draft night."], onet: ["Off. net", "Net points", 1, 1, "+", "Offensive part of net points."], dnet: ["Def. net", "Net points", 1, 1, "+", "Defensive part of net points."],
  n_rim: ["Rim net", "Net points", 1, 1, "+", "Net points per 100 from shots at the rim."], n_mid: ["Mid net", "Net points", 1, 1, "+", "Net points per 100 from other twos."], n_three: ["Three net", "Net points", 1, 1, "+", "Net points per 100 from threes."], n_pass: ["Pass net", "Net points", 1, 1, "+", "Net points per 100 from passing."], n_tov: ["TO net", "Net points", 1, 1, "+", "Net points per 100 lost to turnovers. Nearer zero is better."], n_ft: ["Foul-draw net", "Net points", 1, 1, "+", "Net points per 100 from drawing fouls and free throws."],
  n_oreb: ["OREB net", "Net points", 1, 1, "+", "Net points per 100 from offensive rebounds."], n_dreb: ["DREB net", "Net points", 1, 1, "+", "Net points per 100 from defensive rebounds."], n_steal: ["Forced TO net", "Net points", 1, 1, "+", "Net points per 100 from forcing turnovers."], n_foul: ["Fouling net", "Net points", 1, 1, "+", "Net points per 100 lost to fouls. Nearer zero is better."], n_dfg: ["Opp. FG net", "Net points", 1, 1, "+", "Net points per 100 from blocks and a share of shots allowed."],
  sos: ["SOS", "Impact", 0, 1, "+", "Strength of schedule: average opponent, points per 100 possessions against an average team."], age: ["Age", "Age and size", 0, 1, "", "Age on draft night."], hin: ["Height", "Age and size", 0, 0, "ht", "Listed height."],
  pts40: ["Pts/40", "Scoring", 1, 1, "", "Points per 40 minutes."], usg: ["Usage", "Scoring", 0, 1, "%", "Share of team possessions used while on court."], ts: ["TS%", "Scoring", 1, 1, "%", "True shooting: points per shot chance, twos, threes and free throws."],
  ftr: ["FT rate", "Scoring", 1, 1, "", "Free throws attempted per 100 field goal attempts."], unast_pct: ["Unassisted", "Scoring", 0, 1, "%", "Share of made field goals without an assist."], dunk40: ["Dunks/40", "Scoring", 1, 2, "", "Dunks per 40 minutes."],
  tp_pct: ["3P%", "Shooting", 1, 1, "%", "Three-point percentage.", ["tpar", 20]], tpar: ["3PA rate", "Shooting", 0, 1, "%", "Share of field goal attempts from three."], tpa100: ["3PA/100", "Shooting", 0, 1, "", "Three-point attempts per 100 possessions."], ft_pct: ["FT%", "Shooting", 1, 1, "%", "Free throw percentage.", ["ftr", 15]],
  rim_rate: ["Rim rate", "Shooting", 0, 1, "%", "Share of field goal attempts at the rim."], rim_pct: ["Rim FG%", "Shooting", 1, 1, "%", "Layups, dunks and tips.", ["rim_rate", 15]], mid_rate: ["Mid rate", "Shooting", 0, 1, "%", "Share of field goal attempts from two, away from the rim."], mid_pct: ["Mid FG%", "Shooting", 1, 1, "%", "Twos away from the rim.", ["mid_rate", 15]],
  ast_pct: ["AST%", "Playmaking", 1, 1, "%", "Share of teammates' makes assisted while on court."], ast40: ["Ast/40", "Playmaking", 1, 1, "", "Assists per 40 minutes."], tov_pct: ["TOV%", "Playmaking", -1, 1, "%", "Turnovers per 100 plays. Low is good."], a2t: ["AST:TOV%", "Playmaking", 1, 2, "", "AST% divided by TOV%."],
  oreb_pct: ["OREB%", "Rebounding and defence", 1, 1, "%", "Share of available offensive rebounds."], dreb_pct: ["DREB%", "Rebounding and defence", 1, 1, "%", "Share of available defensive rebounds."], reb40: ["Reb/40", "Rebounding and defence", 1, 1, "", "Rebounds per 40 minutes."],
  stl_pct: ["STL%", "Rebounding and defence", 1, 1, "%", "Steals per 100 opponent possessions."], blk_pct: ["BLK%", "Rebounding and defence", 1, 1, "%", "Share of opponent twos blocked."], stl40: ["Stl/40", "Rebounding and defence", 1, 1, "", "Steals per 40 minutes."], blk40: ["Blk/40", "Rebounding and defence", 1, 1, "", "Blocks per 40 minutes."], pf40: ["Fouls/40", "Rebounding and defence", -1, 1, "", "Fouls per 40 minutes. Low is good."],
  pick: ["Pick", "NBA result", 0, 0, "", "Draft pick."], ar3: ["Peak RAPM", "NBA result", 1, 2, "+", "Peak three-year NBA RAPM so far. Low minutes: topped up with replacement level."]
};
if (!Object.values((window.SCORE || {}).p27 || {}).some(p => p.r3o != null)) { delete RAW.r3o; delete RAW.r3d; }   // only when offence and defence are fitted apart
const STATS = {}; for (const k in RAW) { const [l, g, dir, d, u, t, att] = RAW[k]; STATS[k] = { k, l, g, dir, d, u, t, att }; }
const NOT_COLLEGE = new Set(["score", "r3", "r3o", "r3d", "ar3", "pick"]);   // never a predictor or a similarity stat
const SHRUNK_NOT = new Set(["mpg", "min_share", "min", "age", "hin", "sos"]);
const ht = h => { const m = /(\d+)-(\d+)/.exec(h || ""); return m ? 12 * +m[1] + +m[2] : null; };
const show = (k, v) => { const s = STATS[k]; if (v == null || !isFinite(v)) return "–"; if (s.u === "ht") return `${Math.floor(v / 12)}-${Math.round(v % 12)}`; if (k === "min_share") v *= 100; const a = Math.abs(v).toFixed(s.d); return s.u === "+" ? (+a === 0 ? "" : v > 0 ? "+" : "−") + a : (v < 0 && +a ? "−" : "") + a; };

// one row per player with college stats. Overseas players and players without minutes are not in it
let ALL = null;
function load(K) {
  if (ALL) return ALL; const one = p => {
    const r = { p, key: p.key, name: p.name, f: K.fold(`${p.name} ${p.school || ""}`), cls: p.past ? p.draft : THIS, past: !!p.past, grp: p.grp, pick: p.past ? p.pick : null }; for (const k in STATS) if (!(k in r)) r[k] = typeof p[k] === "number" ? p[k] : null;
    r.hin = ht(p.ht); r.a2t = p.tov_pct > 0 ? p.ast_pct / p.tov_pct : null;
    r.fga = p.ts > 0 ? p.pts40 * p.min / 80 / (p.ts / 100) / (1 + .0044 * p.ftr) : 0; r.draft = p.draft; return r; };
  return ALL = [...K.P.filter(p => p.college), ...K.PAST].filter(p => p.min != null && p.bpm != null).map(one);
}
const attempts = (r, k) => STATS[k].att ? r.fga * (r[STATS[k].att[0]] || 0) / 100 : null, thin = (r, k) => STATS[k].att ? attempts(r, k) < STATS[k].att[1] : false;

// percentile (halves for ties) in a pool: "all" past picks, "cls" own class, "grp" past picks at the same position. Low-is-good stats are turned round
const SORTED = new Map();
function pct(r, k, pool) {
  const v = r[k], id = k + "|" + (pool === "cls" ? r.cls : pool === "grp" ? r.grp : "all"); if (v == null || thin(r, k) || k === "pick" || k === "min" && !r.past && pool !== "cls") return null;   // half a season against full ones
  let A = SORTED.get(id); if (!A) { A = Float64Array.from(ALL.filter(x => (pool === "cls" ? x.cls === r.cls : x.past && (pool !== "grp" || x.grp === r.grp)) && x.min >= MIN_MIN && x[k] != null && !thin(x, k)).map(x => x[k])).sort(); SORTED.set(id, A); }
  if (A.length < 5) return null; const at = hi => { let a = 0, b = A.length; while (a < b) { const m = a + b >> 1; if (hi ? A[m] <= v : A[m] < v) a = m + 1; else b = m; } return a; };
  const q = Math.round(50 * (at(0) + at(1)) / A.length); return STATS[k].dir < 0 ? 100 - q : q;
}
// shade: 4 steps each side of the middle fifth, none for style stats
const shade = (k, q) => q == null || !STATS[k].dir || Math.abs(q - 50) < 10 ? "" : (q > 50 ? "u" : "d") + Math.min(4, Math.floor(Math.abs(q - 50) / 10));

// ---------- the Score's own set-up
const classW = d => Math.min(1, (RULE.until - d) / RULE.years), exposure = d => Math.min(5, THIS - d), repl = () => window.SCORE.meta.r3_repl, target = r => r.ar3 ?? repl();
const trainable = r => r.past && r.cls < 2026 && r.min >= MIN_MIN && r.age != null;
function means(T, ks) { const M = {}; [...new Set([...ks, "bpm", "net"])].forEach(k => { let s = 0, w = 0; for (const r of T) if (r[k] != null) { const c = classW(r.cls); s += c * r[k]; w += c; } M[k] = w ? s / w : 0; }); return M; }
function value(r, k, M) { if (k === "bpm_aa") return value(r, "bpm", M) + (r.bpm_aa - r.bpm); if (k === "net_aa" && r.net != null && r.net_aa != null) return value(r, "net", M) + (r.net_aa - r.net); const v = r[k]; if (k === "hin") return v ?? 78; if (v == null) return M[k]; return SHRUNK_NOT.has(k) ? v : M[k] + (v - M[k]) * r.min / (r.min + K_MIN); }
// symmetric positive definite solve; false when the matrix can't be inverted
function solve(A, b) {
  const n = b.length, L = A.map(r => Float64Array.from(r)), x = Float64Array.from(b);
  for (let i = 0; i < n; i++) { for (let j = 0; j <= i; j++) { let s = L[i][j]; for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k]; if (i === j) { if (!(s > 1e-9)) return false; L[i][i] = Math.sqrt(s); } else L[i][j] = s / L[j][j]; } }
  for (let i = 0; i < n; i++) { for (let k = 0; k < i; k++) x[i] -= L[i][k] * x[k]; x[i] /= L[i][i]; } for (let i = n - 1; i >= 0; i--) { for (let k = i + 1; k < n; k++) x[i] -= L[k][i] * x[k]; x[i] /= L[i][i]; } return x;
}
// weighted ridge on standardised predictors: minimises mean weighted squared error + lam * sum(b^2). Intercept and years in the league are not penalised
function fit(T, ks, lam, y = target) {
  const M = means(T, ks), n = T.length, p = ks.length, X = T.map(r => Float64Array.from(ks, k => value(r, k, M))), m = new Float64Array(p), s = new Float64Array(p), w = T.map(r => classW(r.cls)), W = w.reduce((a, b) => a + b, 0), Y = T.map(y), E = T.map(r => exposure(r.cls));
  for (let j = 0; j < p; j++) { for (let i = 0; i < n; i++) m[j] += X[i][j] / n; for (let i = 0; i < n; i++) s[j] += (X[i][j] - m[j]) ** 2; s[j] = Math.sqrt(s[j] / (n - 1)) || 1; for (let i = 0; i < n; i++) X[i][j] = (X[i][j] - m[j]) / s[j]; }
  const useE = new Set(E).size > 1, q = p + (useE ? 1 : 0), Z = i => j => j < p ? X[i][j] : E[i], mu = new Float64Array(q); let my = 0; for (let i = 0; i < n; i++) { const z = Z(i); for (let j = 0; j < q; j++) mu[j] += w[i] * z(j) / W; my += w[i] * Y[i] / W; }
  const G = Array.from({ length: q }, () => new Float64Array(q)), g = new Float64Array(q);
  for (let i = 0; i < n; i++) { const z = Z(i), v = new Float64Array(q); for (let j = 0; j < q; j++) v[j] = z(j) - mu[j]; for (let a = 0; a < q; a++) { const c = w[i] * v[a] / W; g[a] += c * (Y[i] - my); for (let b = 0; b <= a; b++) G[a][b] += c * v[b]; } }
  for (let a = 0; a < q; a++) for (let b = a + 1; b < q; b++) G[a][b] = G[b][a];
  const pen = (idx, rhs) => { const A = idx.map(a => Float64Array.from(idx, b => G[a][b] + (a === b && a < p ? lam : 0))); let r = solve(A, rhs), sing = false; if (!r) { sing = true; idx.forEach((a, i) => { A[i][i] += 1e-6; }); r = solve(A, rhs) || new Float64Array(idx.length); } return [r, sing]; };
  const every = [...Array(q).keys()]; let [B, sing] = pen(every, g); const h = ks.indexOf("hin");
  if (h >= 0) { const bh = B[h] * HT_KEEP, idx = every.filter(j => j !== h), [r] = pen(idx, idx.map(j => g[j] - bh * G[j][h])), out = new Float64Array(q); idx.forEach((j, i) => { out[j] = r[i]; }); out[h] = bh; B = out; }
  let a = my; for (let j = 0; j < q; j++) a -= B[j] * mu[j]; if (useE) a += 5 * B[p]; const b = B.slice(0, p);
  return { a, b, sing, G, n, predict: r => { let v = a; for (let j = 0; j < p; j++) v += b[j] * (value(r, ks[j], M) - m[j]) / s[j]; return v; } };
}
// leave one draft class out
function crossval(T, ks, lam) { const P = new Map(), F = []; [...new Set(T.map(r => r.cls))].forEach(c => { const f = fit(T.filter(r => r.cls !== c), ks, lam); F.push({ c, f }); T.forEach(r => { if (r.cls === c) P.set(r, f.predict(r)); }); }); return { P, F }; }
const corr = (a, b, w) => { let W = 0, x = 0, y = 0, xx = 0, yy = 0, xy = 0; for (let i = 0; i < a.length; i++) { const c = w ? w[i] : 1; W += c; x += c * a[i]; y += c * b[i]; } x /= W; y /= W; for (let i = 0; i < a.length; i++) { const c = w ? w[i] : 1; xx += c * (a[i] - x) ** 2; yy += c * (b[i] - y) ** 2; xy += c * (a[i] - x) * (b[i] - y); } return xx > 0 && yy > 0 ? xy / Math.sqrt(xx * yy) : null; };
const ranks = v => { const o = v.map((x, i) => [x, i]).sort((a, b) => a[0] - b[0]), r = Array(v.length); for (let i = 0; i < o.length;) { let j = i; while (j < o.length && o[j][0] === o[i][0]) j++; for (let k = i; k < j; k++) r[o[k][1]] = (i + j + 1) / 2; i = j; } return r; };
// the published measures: r weighted by class, rank r averaged over classes
function grade(T, f) { const p = T.map(f), y = T.map(target), C = {}; T.forEach((r, i) => (C[r.cls] = C[r.cls] || []).push(i)); const rs = Object.values(C).filter(i => i.length > 4).map(i => corr(ranks(i.map(j => p[j])), ranks(i.map(j => y[j])))).filter(x => x != null);
  return { r: corr(p, y, T.map(r => classW(r.cls))), rank: rs.length ? rs.reduce((a, b) => a + b, 0) / rs.length : null, mae: p.reduce((a, v, i) => a + Math.abs(v - y[i]), 0) / p.length, n: T.length }; }

// ---------- small pieces
const store = (key, base) => { let v; try { v = JSON.parse(localStorage.getItem(key)); } catch (e) { /* blocked or damaged */ } const o = { ...base }; if (v && typeof v === "object" && !Array.isArray(v)) for (const k in base) if (k in v && (base[k] === null || Array.isArray(base[k]) === Array.isArray(v[k]) && typeof base[k] === typeof v[k] && v[k] !== null)) o[k] = v[k]; return o; };
const keep = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* private browsing */ } };
// a search box with a list: arrows, Enter, Escape. options(text) -> [[value, label, note]]
function combo(box, { id, label, placeholder, options, pick, esc, clear = true }) {
  box.innerHTML = `<div class="combo"><input class="ctl" id="${id}" type="text" role="combobox" aria-expanded="false" aria-controls="${id}_l" aria-autocomplete="list" aria-label="${label}" placeholder="${placeholder}" autocomplete="off" spellcheck="false"><div class="combo-l" id="${id}_l" role="listbox" aria-label="${label}" hidden></div></div>`;
  const q = box.querySelector("input"), l = box.querySelector(".combo-l"); let H = [], at = 0;
  const shut = () => { l.hidden = true; q.setAttribute("aria-expanded", "false"); q.removeAttribute("aria-activedescendant"); };
  const lit = () => { [...l.children].forEach((b, i) => { b.setAttribute("aria-selected", i === at); if (i === at) { q.setAttribute("aria-activedescendant", b.id); b.scrollIntoView({ block: "nearest" }); } }); };
  const open = () => { H = options(q.value); at = 0; l.innerHTML = H.map(([, t, n], i) => `<div role="option" id="${id}_${i}" data-i="${i}"><span>${esc(t)}</span>${n ? `<small>${esc(n)}</small>` : ""}</div>`).join("") || `<p>No match</p>`; l.hidden = false; q.setAttribute("aria-expanded", "true"); if (H.length) lit(); };
  const take = i => { if (!H[i]) return; const v = H[i][0]; if (clear) q.value = ""; shut(); pick(v); };
  q.onfocus = q.oninput = q.onclick = open; q.onblur = shut; q.shut = shut; l.onpointerdown = e => { e.preventDefault(); }; l.onclick = e => { const o = e.target.closest("[data-i]"); if (o) take(+o.dataset.i); };
  q.onkeydown = e => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); if (l.hidden) return open(); at = Math.max(0, Math.min(H.length - 1, at + (e.key === "ArrowDown" ? 1 : -1))); lit(); } else if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); if (!l.hidden) take(at); } else if (e.key === "Escape" && !l.hidden) { e.stopPropagation(); shut(); } };
  return q;
}
const where = r => r.past ? `${r.cls}, pick ${r.pick}` : "2027 class";
window.STATKIT = { STATS, INPUTS, NOT_COLLEGE, MIN_MIN, THIS, load, show, pct, shade, thin, attempts, value, means, fit, crossval, grade, target, trainable, classW, corr, ranks, store, keep, combo, where, repl, solve };

})();
/* ---------- compare ---------- */
(function () {
// Draft room: two to four prospects side by side. Figures come from the site's own files (so they match the profiles);
// window.SCOUT.compare (py/pages/compare.py) adds the chances behind each rate and the numbers that tell a real gap from luck.
const D = (window.SCOUT || {}).compare || { rule: {}, p: {} }, EX = window.EXTRA || {}, SM = (window.SCORE || {}).meta || {};
const MAX = 4, Z = 1.2816;   // Z: 9 in 10 that the gap is real
// each stat's forecast for the rest of the season and its range: carried in compare.json, or in real.json. Without them no leader is called on a stat
const RL = D.real || (window.SCOUT || {}).real || { order: [], pl: {} }, RK = { ts: "ts", ftr: "ftr", rim_pct: "rim", ft_pct: "ft", ast_pct: "ast", tov_pct: "tov", stl_pct: "stl", blk_pct: "blk", oreb_pct: "orb", dreb_pct: "drb", pf40: "pf", bpm: "bpm" };
const HELD = [92, 83, 96];   // of calls made this way by 23 Dec 2025 between players on top-75 teams: % that held over the rest of 2025-26, in the weakest stat (rim FG%) and the best (off. rebounds)
const TICK = `<svg class="tick" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="Better"><path d="M2 6.400 4.800 9.200 10 3"/></svg>`;
const CROSS = `<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M2.500 2.500l7 7M9.500 2.500l-7 7"/></svg>`;
let K, S = null, lastY = null;

// going back or forward between two sets redraws the page: remember how far down it was
addEventListener("hashchange", e => { lastY = /#\/scout\/compare/.test(e.oldURL) && /#\/scout\/compare/.test(e.newURL) ? document.querySelector(".compare .room").scrollTop : null; });

// ---------------- players and the address. Names are used because big board places move from day to day; profile addresses and ids work too
const slug = p => K.fold(p.name).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
function read(sub) {
  let t = sub; try { t = decodeURIComponent(sub); } catch (e) { /* a stray % */ }
  const L = [], bad = []; let extra = 0;
  t.split(/[+,\s]+/).filter(Boolean).forEach(w => {
    const v = w.replace(/^\/+|\/+$/g, "").replace(/^p\//, ""), p = /^\d+$/.test(v) ? K.P.find(x => x.key === "p/" + v) || K.byId(v) : K.P.find(x => slug(x) === K.fold(v));
    if (!p) bad.push(w); else if (L.includes(p)) return; else if (L.length === MAX) extra++; else L.push(p);
  });
  return { L, bad: bad.length, extra };
}
const addr = () => "#/scout/compare" + (S.length ? "/" + S.map(slug).join("+") : "");
const scored = () => K.P.filter(p => p.score != null).sort((a, b) => b.score - a.score);
const near = (p, n) => scored().filter(x => x !== p && x.grp === p.grp).sort((a, b) => Math.abs(a.score - p.score) - Math.abs(b.score - p.score)).slice(0, n);
const start = () => { const a = scored()[0]; return a ? [a, ...near(a, 1)] : K.P.slice(0, 2); };
const surname = p => { const w = p.name.split(" ").filter(x => !/^(jr\.?|sr\.?|i{2,3}|iv|v)$/i.test(x)); return w.length > 1 ? w.slice(1).join(" ") : w[0]; };
const short = p => S.some(x => x !== p && surname(x) === surname(p)) ? p.name.charAt(0) + ". " + surname(p) : surname(p);

// ---------------- the rows
const n0 = p => D.p[p.id] || { n: {}, top: [0, 0] }, ex = p => EX[p.id] || {}, last = p => ex(p).last;
const pc = v => K.fx(v) + "%", of = a => a && a[1] ? `${a[0]} of ${a[1]}` : "";
// how far the rest of a season usually moves a projection, scaled to how spread out each rating is
const sdOf = f => { const v = K.P.map(f).filter(x => x != null), m = v.reduce((a, b) => a + b, 0) / v.length; return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1)); };
const move = SM.early ? SM.early.miss * 1.2533 : null;
// rate(key, label, unit, explanation, direction 1/-1, small text)
const rate = (k, l, dir, t, h, sub) => ({ k, l, t, dir, get: p => p[k], h, sub, test: k });
const fact = (l, get, h, t, sub) => ({ l, get, h, t, sub });
function groups() {
  const sg = K.sg, any = f => S.some(f);
  const top = p => ex(p).top, vsAll = k => p => ex(p).all && ex(p).all[k] != null ? `all ${K.fx(ex(p).all[k])}` : "";
  return [
    ["Player", [
      fact("Position", p => p.pos, v => K.esc(v)), fact("Height", p => p.ht, v => K.esc(v)), fact("Age", p => p.age, (v, p) => K.ageOf(p), "Age on draft night."), fact("Class", p => p.cls, v => `<span class="tx">${K.esc(v)}</span>`),
      fact("Minutes", p => p.min, v => v.toLocaleString(), "Minutes against Division I teams this season.", p => p.g ? `${p.g} game${p.g === 1 ? "" : "s"}` : ""), fact("Minutes per game", p => p.mpg, v => K.fx(v))]],
    ["Projections", [
      { k: "score", l: "Score", t: "Projected peak three-year NBA RAPM, 0 to 100, from stats, age and height.", dir: 1, get: p => p.score, h: K.sc, proj: "score" },
      fact("bScore", p => p.score2, v => K.sc(v), "The Score with the big board added."), fact("Star chance", p => p.star2, v => v + "%", "Peak three-year RAPM of +2 or better, by the bScore."), fact("Bust chance", p => p.bust2, v => v + "%", "Peak three-year RAPM below −2, by the bScore."),
      ...(K.R3 ? [fact("Projected 3-year RAPM", p => p.r3, v => sg(v), "His best three NBA seasons in a row: points per 100 possessions against an average NBA player, after accounting for team-mates and opponents. The number behind the Score.", p => p.r3o == null || p.r3d == null ? "" : `off. ${sg(p.r3o)}, def. ${sg(p.r3d)}`)] : [])]],
    ["All-round", [
      { k: "bpm", l: "BPM", t: "Box Plus/Minus: points per 100 possessions above an average Division I player, schedule-adjusted. Padded by 250 minutes towards what players on teams that good, with those minutes a game, average.", dir: 1, get: p => p.bpm_p, h: v => sg(v), test: "bpm" },
      fact("Offence", p => p.obpm_p, v => sg(v), "Offensive part of BPM."), fact("Defence", p => p.dbpm_p, v => sg(v), "Defensive part of BPM."),
      { k: "bpm_aa", l: "Age-adjusted BPM", t: "Padded BPM moved to age 22 from age on draft night. Younger players gain, older players lose.", dir: 1, get: p => p.bpm_aa_p, h: v => sg(v), test: "bpm", shift: p => p.age_bonus || 0 },
    ]],
    ["Scoring", [
      fact("Points per game", p => p.ppg, v => K.fx(v), "", p => p.pts40 == null ? "" : `${K.fx(p.pts40)} per 40`), fact("Usage", p => p.usg, pc, "Share of team possessions used while on court."),
      rate("ts", "True shooting", 1, "Scoring efficiency: twos, threes and free throws.", pc, p => n0(p).n.ftr ? `${n0(p).n.ftr} shots` : ""), rate("ftr", "FT rate", 1, "Free throws attempted per 100 shots.", v => K.fx(v)),
      fact("Unassisted", p => p.unast_pct, pc, "Share of made shots without an assist.")]],
    ["Shooting", [
      rate("rim_pct", "Rim FG%", 1, "", pc, p => of(n0(p).rim)), rate("mid_pct", "Mid FG%", 1, "Twos away from the rim.", pc, p => of(n0(p).mid)), rate("tp_pct", "3P%", 1, "", pc, p => of((ex(p).att || {}).tp)), rate("ft_pct", "FT%", 1, "", pc, p => of((ex(p).att || {}).ft)),
      fact("Rim rate", p => p.rim_rate, pc, "Share of shots at the rim."), fact("Mid rate", p => p.mid_rate, pc, "Share of shots that are other twos."), fact("3PA rate", p => p.tpar, pc, "Share of shots that are threes.")]],
    ["Passing", [
      fact("Assists per game", p => p.apg, v => K.fx(v)), rate("ast_pct", "Assists", 1, "Share of teammates' makes assisted while on court.", pc), rate("tov_pct", "Turnovers", -1, "Turnovers per 100 plays finished. Lower is better.", pc)]],
    ["Defence", [
      rate("stl_pct", "Steals", 1, "Steals per 100 opponent possessions.", pc), rate("blk_pct", "Blocks", 1, "Share of opponent twos blocked, on court.", pc), rate("pf40", "Fouls per 40", -1, "Lower is better.", v => K.fx(v))]],
    ["Rebounding", [
      fact("Rebounds per game", p => p.rpg, v => K.fx(v)), rate("oreb_pct", "Off. rebounds", 1, "Share of available offensive rebounds, on court.", pc), rate("dreb_pct", "Def. rebounds", 1, "Share of available defensive rebounds, on court.", pc)]],
    ["Top-75 opponents", [
      fact("Schedule", p => p.sos, v => sg(v), "Mean opponent strength: points per 100 possessions above an average Division I team."),
      fact("Top-75 games", p => p.min == null ? null : n0(p).top[0], v => String(v), "Games against the 75 best Division I teams. Rates shown from three games. Small sample, so no leader is marked.", p => n0(p).top[1] ? `${n0(p).top[1]} minutes` : ""),
      fact("True shooting", p => top(p) && top(p).ts, pc, "Top-75 games only.", vsAll("ts")), fact("Points per 40", p => top(p) && top(p).pts, v => K.fx(v), "Top-75 games only.", vsAll("pts")),
      fact("Turnovers per 40", p => top(p) && top(p).tov, v => K.fx(v), "Top-75 games only.", vsAll("tov"))], "small"],
    ...(any(last) ? [["Last season", [
      fact("Minutes", p => last(p) && last(p).min, v => v.toLocaleString(), "Shown from 100 minutes.", p => last(p) ? K.esc(last(p).school || "") : ""), fact("BPM", p => last(p) && last(p).bpm, v => sg(v)),
      fact("Usage", p => last(p) && last(p).s.usg, pc), fact("True shooting", p => last(p) && last(p).s.ts, pc), fact("3P%", p => last(p) && last(p).s.tp_pct, pc)]]] : [])
  ];
}

// ---------------- is the gap real? Uses each player's forecast and its 80% range
const real = (p, k) => { const a = RL.pl[p.id], c = a && a.s[RL.order.indexOf(RK[k])]; return c && c[2] != null && c[3] != null ? c : null; };
// The best is marked only if it is at least 9 in 10 likely to beat every other player shown
function judge(r) {
  if (!r.test && !r.proj) return null;
  if (r.test === "tp_pct" || r.test === "mid_pct") return S.filter(p => r.get(p) != null).length < 2 ? null : { win: null, early: true };   // calls on these held only about 70% of the time
  const L = S.map(p => ({ p, v: r.get(p) })).filter(x => x.v != null); if (L.length < 2) return null;
  if (r.proj) { const m = move; if (!m) return null; L.forEach(x => { x.e = x.v; x.s = K.small(x.p) ? Infinity : m; }); }
  else { L.forEach(x => { const c = real(x.p, r.test); x.e = c ? c[2] + (r.shift ? r.shift(x.p) : 0) : 0; x.s = c ? (c[4] - c[3]) / 2 / Z : Infinity; }); }
  L.sort((a, b) => r.dir * (b.e - a.e)); const a = L[0], gap = Math.min(...L.slice(1).map(b => r.dir * (a.e - b.e) / Math.hypot(a.s, b.s)));
  // the figure on show has to be the best one too
  if (!(gap >= Z) || L.some(b => r.dir * (b.v - a.v) > 0)) return { win: null };
  return { win: a.p, size: r.dir * (a.e - L[1].e) / (r.proj ? sdOf(r.get) : sdOf(p => (real(p, r.test) || [])[2])) };
}

// ---------------- clearest differences: Score first if it is clear, then the biggest gaps. One line each: the figure, the leader, the others
const SAY = new Set(["score", "bpm_aa", "bpm", "ts", "ftr", "rim_pct", "mid_pct", "tp_pct", "ft_pct", "ast_pct", "tov_pct", "stl_pct", "blk_pct", "pf40", "oreb_pct", "dreb_pct"]);
function decides(G) {
  const C = [], B = p => `<b>${K.esc(short(p))}</b>`, vs = (r, w) => S.filter(p => p !== w && r.get(p) != null).map(p => `${K.esc(short(p))} ${r.h(r.get(p), p)}`).join(", ");
  const all = G.flatMap(g => g[1]).filter(r => r.k && SAY.has(r.k) && r.j && r.j.win), pick = ["score", "bpm_aa", "bpm"].map(k => all.find(r => r.k === k)).find(Boolean);
  all.forEach(r => { if (["score", "bpm_aa", "bpm"].includes(r.k) && r !== pick) return; const w = r.j.win; C.push({ size: r.k === "score" ? 99 : r.j.size, t: `${r.l}: ${B(w)} ${r.h(r.get(w), w)}, ${vs(r, w)}` }); });
  // exact facts: worth a line once the gap is more than the usual spread on this board
  const lone = (get, dir, say) => { const L = S.filter(p => get(p) != null).sort((a, b) => dir * (get(b) - get(a))); if (L.length < 2 || L.length < S.length) return; const gap = dir * (get(L[0]) - get(L[1])), sd = sdOf(get); if (gap >= sd) C.push({ size: gap / sd, t: say(L[0], L.slice(1)) }); };
  const inch = p => { const m = /(\d+)-(\d+)/.exec(p.ht || ""); return m ? 12 * +m[1] + +m[2] : null; };
  if (!S.some(p => /~/.test(K.ageOf(p)))) lone(p => p.age, -1, (a, o) => `Age: ${B(a)} ${K.fx(a.age)}, ${o.map(p => `${K.esc(short(p))} ${K.fx(p.age)}`).join(", ")}`);
  lone(inch, 1, (a, o) => `Height: ${B(a)} ${K.esc(a.ht)}, ${o.map(p => `${K.esc(short(p))} ${K.esc(p.ht)}`).join(", ")}`);
  return C.sort((a, b) => b.size - a.size).slice(0, 3).map(c => c.t);
}
function unknown() {
  const N = p => `<b>${K.esc(short(p))}</b>`, none = S.filter(p => p.min == null), few = S.filter(K.small), by = f => S.filter(p => p.min != null).sort((a, b) => f(a) - f(b))[0];
  if (none.length) return `No college games this season: ${none.map(N).join(", ")}`;
  if (few.length) return `Minutes: ${few.map(p => `${N(p)} ${p.min}`).join(", ")}`;
  const t = by(p => n0(p).top[0]), [g] = n0(t).top; if (g < 3) return `Top-75 opponents: ${N(t)} ${g} game${g === 1 ? "" : "s"}`;
  const a = p => p.grp === "big" ? 99 : ((ex(p).att || {}).tp || [0, 0])[1], s = by(a); if (a(s) < 30) return `Threes attempted: ${N(s)} ${a(s)}`;
  const u = by(p => n0(p).top[1]), [ug, um] = n0(u).top; return `Top-75 opponents: ${N(u)} ${um} minutes, ${ug} games`;
}

// ---------------- drawing
function sheet() {
  if (!S.length) return `<p class="none">No players selected</p>`;
  const G = groups(); G.forEach(g => g[1].forEach(r => { r.j = judge(r); }));
  const W = S.length > 1 ? decides(G) : [], cols = `<colgroup><col class="c-l">${S.map(() => "<col>").join("")}<col class="c-v"></colgroup>`;
  const verdict = r => !r.j ? "" : r.j.win ? `${TICK}${K.esc(short(r.j.win))}` : r.j.early ? "Too early" : "Too close";
  const row = r => `<tr${/^(Class|Mid rate)$/.test(r.l) ? ` class="noprint"` : ""}><th scope="row">${K.tl(r.l, r.t)}${r.j && !r.j.win ? `<small class="on-ph">Too ${r.j.early ? "early" : "close"}</small>` : ""}</th>${S.map(p => { const v = r.get(p), w = r.j && r.j.win === p, s = v != null && r.sub ? r.sub(p) : ""; return `<td${w ? ` class="win"` : ""}><span>${w ? TICK : ""}${v == null ? "–" : r.h(v, p)}</span>${s ? `<small>${s}</small>` : ""}</td>`; }).join("")}<td class="v${r.j && r.j.win ? " on" : ""}">${verdict(r)}</td></tr>`;
  const card = p => `<div class="card">${K.mark(p.sid)}<div><a href="#/${p.key}">${K.nm(p.name)}</a><small>${K.esc(p.school || "")}${!p.college ? ", overseas" : p.min == null ? ", no games" : K.small(p) ? ", small sample" : ""}</small></div><button type="button" class="off" data-off="${slug(p)}" aria-label="Remove ${K.esc(p.name)}">${CROSS}</button></div>`;
  return `<div class="cards n${S.length}"><span class="c-l"></span>${S.map(card).join("")}<span class="c-v">Leader</span></div>
    ${S.length < 2 ? `<p class="none">Two players needed</p>` : `<section class="case"><h2>Clearest differences</h2><ol>${W.map(t => `<li>${t}</li>`).join("") || `<li>${S.filter(p => p.min != null).length < 2 ? "Not enough college data" : "No difference beyond chance"}</li>`}</ol><p><em>Thinnest sample</em>${unknown()}</p></section>`}
    <div class="groups">${G.map(([h, R]) => `<table class="g">${cols}<thead><tr><th scope="col">${h}</th>${S.map(p => `<th scope="col"><span>${K.esc(short(p))}</span></th>`).join("")}<td class="v"></td></tr></thead><tbody>${R.map(row).join("")}</tbody></table>`).join("")}</div>
    <div class="end"><p>${TICK} Leader: gap at least 90% likely real, from each stat's forecast for the season. Calls by 23 December held last season: ${HELD[0]}% (rim FG% ${HELD[1]}%, offensive rebounds ${HELD[2]}%). 3P% and mid FG% not called. Projections: gap above usual rest-of-season movement${move ? `, ${Math.ceil(Z * Math.SQRT2 * move)} points of Score` : ""}. Not covered: medicals, character, interviews, workouts.</p></div>`;
}
function render(kit, box, sub) {
  K = kit; const q = read(sub); if (q.L.length) S = q.L; else if (!S || !S.length) S = start();
  history.replaceState(history.state, "", addr());
  const say = q.bad ? `${q.bad} player${q.bad === 1 ? "" : "s"} not on this board` : q.extra ? "Maximum four players" : "";
  box.innerHTML = `<p class="phead"><b id="compare_who"></b><span>Stats through ${K.fmtDate(D.through || K.M.through)}. Printed ${new Date().toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric" })}.</span></p>
    <div class="toolbar"><div class="find">${K.field("compare_q", "", "Add a player")}<div class="pop" id="compare_pop" role="listbox" aria-label="Players"></div></div><span id="compare_sets"></span><button type="button" class="ctl" id="compare_print">Print</button><span class="count" id="compare_n" role="status"></span></div><div id="compare_body"></div>`;
  const el = i => document.getElementById("compare_" + i), inp = el("q"), pop = el("pop"); let hits = [], at = 0;
  Object.entries({ role: "combobox", "aria-controls": "compare_pop", "aria-expanded": "false", "aria-autocomplete": "list" }).forEach(([k, v]) => inp.setAttribute(k, v));
  const draw = msg => {
    el("body").innerHTML = sheet(); el("who").innerHTML = S.map(p => `${K.esc(p.name)}${p.school ? ` <i>${K.esc(p.school)}</i>` : ""}`).join(", "); el("n").textContent = msg || `${S.length} of ${MAX}`; const full = S.length >= MAX; inp.disabled = full; inp.placeholder = full ? "Four of four" : "Add a player";
    const a = S[0], P3 = g => scored().filter(p => p.grp === g).slice(0, 3), SETS = [["", "Presets"]], F = {};
    const add = (k, l, L) => { if (L.length > 1) { SETS.push([k, l]); F[k] = L; } };
    if (a && a.score != null) add("near", `Nearest scores to ${surname(a)}, ${K.GN[a.grp]}`, [a, ...near(a, 2)]);
    if (a) add("board", `Next to ${surname(a)} on the big board`, [a, ...K.P.filter(p => p !== a).sort((x, y) => Math.abs(x.rank - a.rank) - Math.abs(y.rank - a.rank) || x.rank - y.rank).slice(0, 2)]);
    ["guard", "wing", "big"].forEach(g => add(g, `Top three ${K.GN[g]} by Score`, P3(g)));
    el("sets").innerHTML = K.dd("compare_set", "Presets", SETS, ""); K.DDH.compare_set = v => { if (F[v]) set(F[v]); const b = el("sets").querySelector(".dd-btn"); if (b) b.focus({ preventScroll: true }); };
  };
  const set = L => { S = L.slice(0, MAX); const u = addr(); if (location.hash !== u) history.pushState(null, "", u); draw(); };
  const shut = () => { pop.classList.remove("on"); inp.setAttribute("aria-expanded", "false"); inp.removeAttribute("aria-activedescendant"); };
  const paint = () => { [...pop.children].forEach((b, i) => b.setAttribute("aria-selected", i === at)); if (hits.length) { inp.setAttribute("aria-activedescendant", "compare_o" + at); pop.children[at].scrollIntoView({ block: "nearest" }); } };
  const open = () => { const f = K.fold(inp.value.trim()), L = K.P.filter(p => !S.includes(p) && (!f || K.fold(p.name + " " + (p.school || "")).includes(f)));
    const rk = p => !f ? 0 : K.fold(p.name).split(/\s+/).some(w => w.startsWith(f)) || K.fold(p.name).startsWith(f) ? 0 : 1; hits = L.sort((a, b) => rk(a) - rk(b) || (b.score ?? -1) - (a.score ?? -1)).slice(0, 8); at = 0;
    pop.innerHTML = hits.map((p, i) => `<button type="button" role="option" tabindex="-1" id="compare_o${i}" data-i="${i}">${K.mark(p.sid)}<span>${K.nm(p.name)}<small>${K.esc(p.school || "")}, ${K.esc(p.pos)}</small></span><em>${K.sc(p.score)}</em></button>`).join("") || `<p>No players match.</p>`; pop.classList.add("on"); inp.setAttribute("aria-expanded", "true"); paint(); };
  const add = p => { if (!p) return; inp.value = ""; shut(); set([...S, p]); if (!inp.disabled) inp.focus({ preventScroll: true }); };
  inp.oninput = open; inp.onfocus = open; inp.onclick = open; inp.onblur = shut;
  inp.onkeydown = e => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key], on = pop.classList.contains("on");
    if (d) { e.preventDefault(); if (!on) return open(); if (hits.length) { at = (at + d + hits.length) % hits.length; paint(); } }
    else if (e.key === "Enter" && on) { e.preventDefault(); add(hits[at]); } else if (e.key === "Escape" && on) { e.stopPropagation(); e.preventDefault(); shut(); } };
  pop.onpointerdown = e => e.preventDefault(); pop.onclick = e => { const b = e.target.closest("[data-i]"); if (b) add(hits[+b.dataset.i]); };
  el("body").onclick = e => { const b = e.target.closest("[data-off]"); if (!b) return; const i = S.findIndex(p => slug(p) === b.dataset.off); set(S.filter((p, j) => j !== i)); const n = el("body").querySelectorAll("[data-off]"); (n[Math.min(i, n.length - 1)] || inp).focus({ preventScroll: true }); };
  el("print").onclick = () => print();
  draw(say); if (lastY != null) { document.querySelector(".compare .room").scrollTop = lastY; lastY = null; }
}
(window.PAGES = window.PAGES || []).push({ k: "compare", sec: "compare", order: 5, name: "Compare", tab: "Compare", lede: "", render });

})();
/* ---------- shots ---------- */
(function () {
// Shot charts: where each prospect shoots from, against the rest of Division I and his own position. Data: py/pages/shots.py
// Addresses: #/scout/shots/p/3, #/scout/shots/p/3/vs/p/7, #/scout/shots/class
const D = (window.SCOUT || {}).shots || null;
const ZN = [["At the rim", "Layups, dunks and tip-ins."], ["Two, inside 10 ft", "Other twos within 10 feet of the rim."], ["Two, 10 to 16 ft"], ["Two, over 16 ft"], ["Corner three", "Threes from the straight part of the line."], ["Other three", "All other threes."], ["Two, no location"], ["Three, no location"]];
const S = { view: "p", a: null, b: null, opp: "", find: "", pos: [], hide: [], z: null, last: "", y: 0, focus: "" };
const RIM = 5.25, LINE = 22 + 1.75 / 12, CORNER = 21 + 8 / 12, BREAK = Math.sqrt(LINE * LINE - CORNER * CORNER);

// ---------- reading the data: four characters a shot (x, y, zone and result, game)
const num = c => (c > 92 ? c - 1 : c) - 40, seen = new Map();
function shotsOf(p) {
  if (!p || !D || !D.p[p.id]) return null; let r = seen.get(p.id); if (r) return r;
  const e = D.p[p.id], q = []; for (let i = 0; i < e.s.length; i += 4) { const k = num(e.s.charCodeAt(i + 2)); q.push({ x: num(e.s.charCodeAt(i)), y: num(e.s.charCodeAt(i + 1)) - 5, z: k >> 3, r: k & 7, g: num(e.s.charCodeAt(i + 3)) }); }
  seen.set(p.id, r = { games: e.g, q }); return r;
}
const isTop = (r, g) => !!r.games[g][2], end = D ? D.year + (+D.through.slice(5, 7) > 6 ? 1 : 0) : 0, iso = md => `${+md.slice(0, 2) > 6 ? end - 1 : end}-${md}`;
const zero = () => ZN.map(() => [0, 0, 0, 0]);
const sums = new Map();
function tally(p, opp) {
  const k = p.id + opp; let t = sums.get(k); if (t) return t; const r = shotsOf(p); if (!r) return null;
  t = zero(); r.q.forEach(s => { if (!opp || isTop(r, s.g)) t[s.z][s.r]++; }); sums.set(k, t); return t;
}
const att = c => c[0] + c[1] + c[2] + c[3], made = c => c[1] + c[2] + c[3], three = z => z === 4 || z === 5 || z === 7;
const add = (t, zs) => zs.reduce((s, z) => s.map((v, i) => v + t[z][i]), [0, 0, 0, 0]), ALL = [0, 1, 2, 3, 4, 5, 6, 7];
const pts = (t, zs) => zs.reduce((s, z) => s + made(t[z]) * (three(z) ? 3 : 2), 0);
const div = (a, b, m = 1) => b ? m * a / b : null, share = (t, zs) => div(att(add(t, zs)), att(add(t, ALL)), 100);

// ---------- placing the marks. Many shots share a foot of floor, so each goes to the nearest free place, on its own side of the three-point line
const GAP = .63, STEPS = [[0, 0]]; for (let r = .16; r < 9; r += .16) { const n = Math.ceil(2 * Math.PI * r / .4); for (let i = 0; i < n; i++) STEPS.push([r * Math.cos(2 * Math.PI * i / n), r * Math.sin(2 * Math.PI * i / n)]); }
const spotless = s => s.z > 5 || (s.x === 25 && s.y === 0), drawn = s => !spotless(s) && s.y + RIM < 46.6;  // exactly under the rim means no spot was logged
function place(r) {
  if (r.far != null) return r; const cell = new Map(), key = (x, y) => Math.floor(x / GAP) * 1000 + Math.floor(y / GAP); r.far = 0;
  const free = (x, y) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const c = cell.get(key(x + i * GAP, y + j * GAP)); if (c && c.some(o => (o[0] - x) ** 2 + (o[1] - y) ** 2 < GAP * GAP)) return false; } return true; };
  const side = (x, y, t) => { const w = Math.abs(x - 25), h = y - RIM, d = h <= BREAK ? w - CORNER : Math.hypot(w, h) - LINE; return t ? d > .36 : d < -.36; };
  r.q.forEach(s => {
    if (!drawn(s)) return; const X = s.x, Y = s.y + RIM;
    for (const [dx, dy] of STEPS) { const x = X + dx, y = Y + dy; if (x < .4 || x > 49.6 || y < .4 || !side(x, y, three(s.z)) || !free(x, y)) continue;
      const k = key(x, y); cell.has(k) ? cell.get(k).push([x, y]) : cell.set(k, [[x, y]]); s.px = x; s.py = y; r.far = Math.max(r.far, Math.hypot(dx, dy)); return; }
    s.px = X; s.py = Y;
  }); return r;
}

// ---------- the court: 1 unit is 1 foot, basket at the top
const COURT = (() => { const h = Math.sqrt(LINE * LINE - CORNER * CORNER) + RIM, l = 25 - CORNER, r = 25 + CORNER;
  return `<g class="ct"><path d="M.1 .1H49.900V46.900H.1Z"/><path d="M19 .1V19H31V.1"/><path d="M19 19A6 6 0 0 0 31 19"/><path d="M${l} .1V${h}A${LINE} ${LINE} 0 0 0 ${r} ${h}V.1"/><path d="M21 4V${RIM}A4 4 0 0 0 29 ${RIM}V4"/><path d="M19 46.900A6 6 0 0 1 31 46.900"/><path class="bb" d="M22 4H28"/><circle class="bb" cx="25" cy="${RIM}" r=".75"/></g>`; })();
const WORD = ["Missed", "Made, no assist", "Made, assisted", "Made, putback"];
function court(K, p, q, r) {
  const { esc, fmtDate } = K;
  const g = q.map(s => { const G = r.games[s.g], x = s.px.toFixed(2), y = s.py.toFixed(2), ft = Math.round(Math.hypot(s.x - 25, s.y)), t = `${WORD[s.r]}: ${s.z ? `${three(s.z) ? "three" : "two"} from ${ft} ft` : "at the rim"}, against ${D.opp[G[1]] || "unknown"}, ${fmtDate(iso(G[0]))}`;
    return `<g class="m z${s.z} ${s.r === 0 ? "ms" : s.r === 2 ? "as" : "mk"}" data-tip="${esc(t)}"><circle class="ht" cx="${x}" cy="${y}" r=".33"/>${s.r === 0 ? `<path d="M${(s.px - .2).toFixed(2)} ${(s.py - .2).toFixed(2)}l.4 .4m0 -.4l-.4 .4"/>` : `<circle cx="${x}" cy="${y}" r="${s.r === 2 ? .21 : .27}"/>`}</g>`; }).join("");
  return `<svg class="map" viewBox="0 0 50 47" role="img" aria-label="Half court with ${q.length} shots by ${esc(p.name)}. The table has the numbers.">${COURT}${g}</svg>`;
}

// one player's map and a short zone table, for his profile. "" without shots
window.SHOTMAP = (K, p) => {
  const r = p.college && shotsOf(p); if (!r || !r.q.length) return ""; place(r);
  const { fx, tl } = K, pc = v => v == null ? "–" : fx(v, 0) + "%", t = tally(p, ""), B = D.base[0], T = add(t, ALL), zs = ALL.filter(z => z < 6 || att(t[z]));
  const key = (c, l, n, d) => `<span><svg width="16" height="16" viewBox="0 0 16 16" class="${c}" aria-hidden="true">${d}</svg>${l} <b>${n}</b></span>`;
  return `<div class="pg-shots"><div class="two"><figure>${court(K, p, r.q.filter(s => s.px != null), r)}<div class="keys">${key("mk", "Made, no assist", T[1] + T[3], `<circle cx="8" cy="8" r="5"/>`)}${key("as", "Made, assisted", T[2], `<circle cx="8" cy="8" r="4"/>`)}${key("ms", "Missed", T[0], `<path d="M4 4l8 8m0-8l-8 8"/>`)}</div></figure>
    <table class="mini"><thead><tr><th>Zone</th><th class="r">${tl("Share", "Share of shots from this zone.")}</th><th class="r">${tl("D-I share", "Share of all Division I shots.")}</th><th class="r">FG%</th></tr></thead><tbody>${zs.map(z => `<tr><td>${tl(ZN[z][0], ZN[z][1])}</td><td class="r">${pc(share(t, [z]))}</td><td class="r dim">${pc(share(B, [z]))}</td><td class="r">${pc(div(made(t[z]), att(t[z]), 100))}${att(t[z]) ? `<small class="dim"> ${made(t[z])}/${att(t[z])}</small>` : ""}</td></tr>`).join("")}<tr class="sum"><td>All shots</td><td class="r"></td><td class="r"></td><td class="r">${pc(div(made(T), att(T), 100))}<small class="dim"> ${made(T)}/${att(T)}</small></td></tr></tbody></table></div></div>`;
};

(window.PAGES = window.PAGES || []).push({
  k: "shots", order: 3, name: "Shot charts", tab: "Shot charts", lede: "",
  warm: K => { const J = [], L = D ? K.P : []; for (let i = 0; i < L.length; i += 8) J.push(() => L.slice(i, i + 8).forEach(shotsOf)); return J; },
  render(K, box, sub) {
    const { P, esc, fx, tl, nm, mark, fold, dd, DDH, setDD, GN, COL, nameCol, field, posSeg, phone, fmtDate } = K, $ = (q, e = box) => e.querySelector(q);
    if (!D) { box.innerHTML = `<p class="say">No data</p>`; return; }
    const has = P.filter(p => shotsOf(p) && shotsOf(p).q.length).sort((a, b) => a.rank - b.rank), at = k => P.find(p => p.key === k);
    const pc = (v, d = 0) => v == null ? "–" : fx(v, d) + "%", link = (a, b) => `#/scout/shots/${a.key}${b ? "/vs/" + b.key : ""}`;
    // ---------- which view
    if (!S.a) { S.a = has[0]; }
    const m = /^(p\/\w+)(?:\/vs\/(p\/\w+))?$/.exec(sub || S.last), was = S.view;
    if ((sub || S.last) === "class") S.view = "class"; else { S.view = m && m[2] ? "vs" : "p"; if (m && at(m[1])) S.a = at(m[1]); if (m && m[2] && at(m[2])) S.b = at(m[2]); }
    if (sub) S.last = sub;
    if (!S.b || S.b === S.a) S.b = has.find(p => p !== S.a && p.grp === S.a.grp) || has.find(p => p !== S.a);

    // ---------- pieces
    const seg = `<div class="seg" role="group" aria-label="View">${[["p", "Player", link(S.a)], ["vs", "Two players", link(S.a, S.b)], ["class", "Class", "#/scout/shots/class"]].map(([k, l, u]) => `<button type="button" class="ctl" data-go="${u}" aria-pressed="${S.view === k}">${l}</button>`).join("")}</div>`;
    const opp = dd("shots-opp", "Opponents", [["", "All games"], ["t", "Top-75 opponents"]], S.opp);
    const combo = (id, p, label) => `<div class="combo" data-combo="${id}"><label class="sr-only" for="cb-${id}">${label}</label><input class="ctl" id="cb-${id}" type="text" role="combobox" aria-expanded="false" aria-controls="cl-${id}" aria-autocomplete="list" autocomplete="off" spellcheck="false" value="${esc(p.name)}"><svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 3.5 5 6.5 8 3.5"/></svg><div class="cb-list" id="cl-${id}" role="listbox" aria-label="${label}" hidden></div></div>`;
    function wire(id, p, go) {
      const w = $(`[data-combo="${id}"]`), inp = $("input", w), L = $(".cb-list", w); let hit = [], on = 0;
      const mark1 = () => { [...L.children].forEach((b, i) => b.setAttribute("aria-selected", i === on)); const b = L.children[on]; if (b && b.id) { inp.setAttribute("aria-activedescendant", b.id); if (b.offsetTop < L.scrollTop) L.scrollTop = b.offsetTop - 5; else if (b.offsetTop + b.offsetHeight > L.scrollTop + L.clientHeight) L.scrollTop = b.offsetTop + b.offsetHeight - L.clientHeight + 5; } else inp.removeAttribute("aria-activedescendant"); };
      const open = f => { f = fold(f.trim()); hit = has.filter(x => !f || fold(x.name + " " + x.school).includes(f)); on = f ? 0 : Math.max(0, hit.indexOf(p)); L.innerHTML = hit.map((x, i) => `<div role="option" id="co-${id}-${i}" data-i="${i}"><span>${esc(x.name)}</span><small>${esc(x.school)}</small></div>`).join("") || `<p>No match</p>`; L.hidden = false; inp.setAttribute("aria-expanded", "true"); mark1(); };
      const shut = () => { L.hidden = true; inp.setAttribute("aria-expanded", "false"); inp.removeAttribute("aria-activedescendant"); inp.value = p.name; }, take = x => { shut(); if (x && x !== p) { S.focus = phone.matches ? "" : id; go(x); } };
      inp.onfocus = () => inp.select(); inp.onclick = () => { if (L.hidden) open(""); }; inp.oninput = () => open(inp.value); inp.onblur = shut;
      inp.onkeydown = e => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); if (L.hidden) return open(""); on = Math.max(0, Math.min(hit.length - 1, on + d)); mark1(); } else if (e.key === "Enter") { if (L.hidden) open(""); else take(hit[on]); } else if (e.key === "Escape" && !L.hidden) { e.stopPropagation(); shut(); } };
      L.onmousedown = e => { e.preventDefault(); const o = e.target.closest("[data-i]"); if (o) take(hit[+o.dataset.i]); };
      if (S.focus === id) { S.focus = ""; inp.focus({ preventScroll: true }); }
    }

    const map = p => { const r = place(shotsOf(p)); return court(K, p, r.q.filter(s => s.px != null && (!S.opp || isTop(r, s.g))), r); };
    const legend = ts => { const c = [0, 0, 0, 0]; ts.forEach(t => ALL.forEach(z => t[z].forEach((v, i) => c[i] += v)));
      return `<div class="keys" role="group" aria-label="Shots shown">${[["mk", "Made, no assist", c[1] + c[3] + (c[3] ? ` (${c[3]} putback${c[3] === 1 ? "" : "s"})` : ""), `<circle cx="8" cy="8" r="5"/>`], ["as", "Made, assisted", c[2], `<circle cx="8" cy="8" r="4"/>`], ["ms", "Missed", c[0], `<path d="M4 4l8 8m0-8l-8 8"/>`]].map(([k, l, n, d]) => `<button type="button" data-key="${k}" aria-pressed="${!S.hide.includes(k)}"><svg width="16" height="16" viewBox="0 0 16 16" class="${k}" aria-hidden="true">${d}</svg>${l}${ts.length < 2 ? ` <b>${n}</b>` : ""}</button>`).join("")}</div>`; };
    // what the map leaves out, and whether it agrees with the box score
    function notes(p) {
      const r = shotsOf(p), G = r.games.map((g, i) => [g, i]).filter(([g]) => !S.opp || g[2]), q = r.q.filter(s => !S.opp || isTop(r, s.g)), no = q.filter(spotless).length, deep = q.filter(s => !spotless(s) && !drawn(s)).length, out = [];
      const n3 = q.filter(s => three(s.z)).length; let f = q.length, t = n3; G.forEach(([g]) => { if (g[3]) { f += g[3][0] - g[4][0]; t += g[3][2] - g[4][2]; } });
      const gone = G.filter(([g]) => g[3] && !g[4][0]);
      gone.forEach(([g]) => out.push(`No shot detail: ${esc(D.opp[g[1]])}, ${fmtDate(iso(g[0]))} (${g[3][0]} shots, ${g[3][2]} threes).`));
      const other = G.some(([g]) => g[3] && g[4][0]);
      out.push(other || gone.length ? `Box score: ${f} shots, ${t} threes. Play-by-play: ${q.length}, ${n3}.` : `Matches box score: ${f} shots, ${t} threes.`);
      if (no) out.push(`${no} without location: counted, not drawn.`); if (deep) out.push(`${deep} from beyond half court: not drawn.`);
      return out;
    }
    const spot = L => `Spots to nearest foot, marks moved up to ${Math.ceil(Math.max(...L.map(p => place(shotsOf(p)).far)))} ft to avoid overlap. Left and right unreliable.`;
    const dates = p => { const r = shotsOf(p), G = r.games.filter(g => !S.opp || g[2]); if (!G.length) return ""; const a = fmtDate(iso(G[0][0])), b = fmtDate(iso(G[G.length - 1][0])); return `${G.length} game${G.length > 1 ? "s" : ""}, ${a === b ? a : `${a} to ${b}`}`; };
    const who = p => `<div class="who1"><h2><a href="#/${p.key}">${esc(p.name)}</a></h2><p>${mark(p.sid)}<span>${esc(p.school)}, ${esc(p.pos)}</span></p><p>${att(add(tally(p, S.opp), ALL))} shots in ${dates(p) || "0 games"}</p></div>`;
    const lack = p => `<p class="empty">${esc(p.name)}: ${!p.college ? "overseas, no college shots" : !shotsOf(p) || !shotsOf(p).q.length ? "no college games" : "no shots against top-75 teams"}</p>`;
    const some = p => { const t = shotsOf(p) && tally(p, S.opp); return t && att(add(t, ALL)) ? t : null; };
    // pointing at a zone, or pressing it, picks out its shots on the map
    function zones(tb) {
      const set = z => box.querySelectorAll(".map").forEach(s => { if (z == null) s.removeAttribute("data-z"); else s.dataset.z = z; }), paint = () => { tb.querySelectorAll("[data-zone]").forEach(b => b.setAttribute("aria-pressed", +b.dataset.zone === S.z)); set(S.z); };
      tb.onclick = e => { const r = e.target.closest("tr[data-zr]"); if (r) { const z = +r.dataset.zr; S.z = S.z === z ? null : z; paint(); } };
      tb.onpointerover = e => { if (e.pointerType !== "mouse") return; const r = e.target.closest("tr[data-zr]"); set(r ? +r.dataset.zr : S.z); }; tb.onpointerleave = () => set(S.z); paint();
    }
    function keys() { const paint = () => { box.querySelectorAll("[data-key]").forEach(b => b.setAttribute("aria-pressed", !S.hide.includes(b.dataset.key))); box.querySelectorAll(".map").forEach(s => ["mk", "as", "ms"].forEach(k => s.classList.toggle("no-" + k, S.hide.includes(k)))); };
      box.querySelectorAll("[data-key]").forEach(b => b.onclick = () => { const k = b.dataset.key; S.hide = S.hide.includes(k) ? S.hide.filter(x => x !== k) : [...S.hide, k]; if (S.hide.length === 3) S.hide = []; paint(); }); paint(); }
    const zbtn = z => `<button type="button" class="zb" data-zone="${z}" aria-pressed="false"${ZN[z][1] ? ` data-tip="${esc(ZN[z][1])}"` : ""}>${ZN[z][0]}</button>`;
    const TA = "Share of makes assisted.", TP = "Points per field goal attempt. Free throws excluded.";

    // ---------- one player
    function player() {
      const p = S.a, t = some(p), body = $("#shots-body");
      if (!t) { body.innerHTML = lack(p); return; }
      const B = D.base[S.opp ? 1 : 0], mates = has.filter(x => x !== p && x.grp === p.grp), peer = mates.reduce((s, x) => { const u = tally(x, S.opp); return s.map((c, z) => c.map((v, i) => v + u[z][i])); }, zero());
      const T = add(t, ALL), n = att(T), mk = made(T), zs = ALL.filter(z => z < 6 || att(t[z])), top = Math.max(...zs.map(z => share(t, [z])), ...zs.map(z => share(B, [z])));
      const big = (l, v, s, tip) => `<div><dt>${tl(l, tip)}</dt><dd>${v}<small>${s}</small></dd></div>`, bt = add(B, ALL), tr = [4, 5, 7];
      body.innerHTML = `<div class="top1">${who(p)}<dl class="nums">
          ${big("Points per shot", fx(pts(t, ALL) / n, 2), `D-I ${fx(pts(B, ALL) / att(bt), 2)}`, TP)}
          ${big("Threes", pc(share(t, tr)), `D-I ${pc(share(B, tr))}`, "Share of shots that are threes.")}
          ${big("Self-created", pc(div(T[1], mk, 100)), `${T[1]} of ${mk} makes, D-I ${pc(div(bt[1], made(bt), 100))}`, "Unassisted makes, excluding tip-ins and makes within 3 seconds of own offensive rebound.")}
          ${big("Assisted", pc(div(T[2], mk, 100)), `${T[2]} of ${mk} makes, D-I ${pc(div(bt[2], made(bt), 100))}`, TA)}
          ${big("Putbacks", pc(div(T[3], mk, 100)), `${T[3]} of ${mk} makes, D-I ${pc(div(bt[3], made(bt), 100))}`, "Tip-ins, and makes within 3 seconds of own offensive rebound.")}</dl></div>
        <div class="two"><figure>${map(p)}${legend([t])}</figure>
        <div class="side"><div class="wide" tabindex="0" role="region" aria-label="Shots by zone"><table class="mini zt"><thead><tr><th>Zone</th><th class="r">${tl("Share", "Share of shots from this zone. Line on the bar: Division I average.")}</th><th></th><th class="r">${tl("D-I", `Share of all Division I shots${S.opp ? " against top-75 teams" : ""}.`)}</th><th class="r">${tl(({ guard: "Guards", wing: "Forwards", big: "Bigs" })[p.grp], `The other ${mates.length} ${GN[p.grp]} on this board, shots pooled.`)}</th><th class="r">Made</th><th class="r">FG%</th><th class="r">${tl("Pts/shot", TP)}</th><th class="r">${tl("Assisted", TA)}</th></tr></thead><tbody>
          ${zs.map(z => { const c = t[z], a = att(c); return `<tr data-zr="${z}"><td>${zbtn(z)}</td><td class="r"><b>${pc(share(t, [z]))}</b></td><td class="sb"><span><i style="width:${100 * share(t, [z]) / top}%"></i><u style="left:${100 * share(B, [z]) / top}%"></u></span></td><td class="r">${pc(share(B, [z]))}</td><td class="r">${pc(share(peer, [z]))}</td><td class="r">${made(c)}/${a}</td><td class="r">${pc(div(made(c), a, 100))}</td><td class="r">${a ? fx(pts(t, [z]) / a, 2) : "–"}</td><td class="r">${pc(div(c[2], made(c), 100))}</td></tr>`; }).join("")}
          <tr class="sum"><td>All shots</td><td class="r"></td><td></td><td></td><td></td><td class="r">${mk}/${n}</td><td class="r">${pc(100 * mk / n)}</td><td class="r">${fx(pts(t, ALL) / n, 2)}</td><td class="r">${pc(div(T[2], mk, 100))}</td></tr></tbody></table></div>
          <div class="fine"><p>${notes(p).join(" ")}</p><p>${spot([p])}</p></div></div></div>`;
      zones($(".zt tbody")); keys();
    }

    // ---------- two players
    function versus() {
      const L = [S.a, S.b], T = L.map(some), body = $("#shots-body"), ln = p => { const w = p.name.split(" ").filter(x => !/^(jr\.?|sr\.?|i{2,3}|iv|v)$/i.test(x)); const l = x => x.name.split(" ").filter(y => !/^(jr\.?|sr\.?|i{2,3}|iv|v)$/i.test(y)).pop(); return esc((l(L[0]) === l(L[1]) && L[0] !== L[1] ? p.name.charAt(0) + ". " : "") + w[w.length - 1]); }, ok = T.every(Boolean);
      const cols = (z, f) => T.map((t, i) => `<td class="r${i ? "" : " g"}">${f(t, z)}</td>`).join("");
      const F = [["Share of shots", (t, z) => `<b>${pc(share(t, z))}</b>`], ["Made", (t, z) => `${made(add(t, z))}/${att(add(t, z))}`], ["Points per shot", (t, z) => { const a = att(add(t, z)); return a ? fx(pts(t, z) / a, 2) : "–"; }], ["Assisted makes", (t, z) => pc(div(add(t, z)[2], made(add(t, z)), 100))], ["Self-created", (t, z) => pc(div(add(t, z)[1], made(add(t, z)), 100))]];
      const zs = ok ? ALL.filter(z => z < 6 || T.some(t => att(t[z]))) : [];
      body.innerHTML = `<div class="pair">${L.map((p, i) => `<figure>${T[i] ? who(p) + map(p) : lack(p)}</figure>`).join("")}</div>${T.some(Boolean) ? legend(T.filter(Boolean).length > 1 ? T : T.filter(Boolean)) : ""}
        ${ok ? `<div class="wide" tabindex="0" role="region" aria-label="Both players by zone"><table class="mini vt"><thead><tr><th rowspan="2">Zone</th>${F.map(([l]) => `<th colspan="2" class="g">${l === "Self-created" ? tl(l, "Unassisted makes, excluding tip-ins and makes within 3 seconds of own offensive rebound.") : l}</th>`).join("")}</tr><tr>${F.map(() => L.map((p, i) => `<th class="r${i ? "" : " g"}">${ln(p)}</th>`).join("")).join("")}</tr></thead><tbody>
          ${zs.map(z => `<tr data-zr="${z}"><td>${zbtn(z)}</td>${F.map(([, f]) => cols([z], f)).join("")}</tr>`).join("")}<tr class="sum"><td>All shots</td>${F.map(([l, f]) => l === "Share of shots" ? `<td class="g"></td><td></td>` : cols(ALL, f)).join("")}</tr></tbody></table></div>` : ""}
        <div class="fine">${L.map((p, i) => T[i] ? `<p>${esc(p.name)}: ${notes(p).join(" ").replace(/^./, c => c.toLowerCase())}</p>` : "").join("")}${T.some(Boolean) ? `<p>${spot(L.filter((p, i) => T[i]))}</p>` : ""}</div>`;
      if (ok) zones($(".vt tbody")); keys();
    }

    // ---------- the class
    function klass() {
      const g = (k, l, w, zs, t) => ({ k, l, w, t, get: p => { const u = some(p); return u ? share(u, zs) : null; }, h: p => { const u = some(p); return u ? pc(share(u, zs)) : "–"; } });
      const mkd = (k, l, w, i, t) => { const f = p => { const u = some(p), c = u && add(u, ALL); return c ? div(c[i], made(c), 100) : null; }; return { k, l, w, t, get: f, h: p => pc(f(p)) }; };
      const n = p => { const u = some(p); return u ? att(add(u, ALL)) : null; }, pps = p => { const u = some(p); return u ? pts(u, ALL) / n(p) : null; };
      const L = K.List({
        sort: S.sort || "s_n", dir: S.dir || -1, tie: (a, b) => a.shown - b.shown, count: c => { $("#count").textContent = `${c} player${c === 1 ? "" : "s"}`; S.sort = L.sort; S.dir = L.dir; }, wipe: () => { S.find = ""; S.pos = []; $("#find").value = ""; K.pick("pos", S, () => L.draw(1)); L.draw(1); },
        rows: () => { const f = fold(S.find.trim()); return P.filter(p => (!S.pos.length || S.pos.includes(p.grp)) && (!f || fold(p.name + " " + p.school).includes(f))); },
        cols: () => { const sm = phone.matches, name = { ...nameCol(p => sm ? esc(p.school) : ""), pw: 160, h: p => `<a href="${link(p)}">${nm(p.name)}</a><small>${sm ? esc(p.school) + ", " : ""}${!p.college ? sm ? "overseas" : "Overseas" : !shotsOf(p) ? sm ? "no games" : "No college games" : !n(p) ? sm ? "no shots" : "No shots" : esc(p.pos)}</small>` };
          return [{ k: "shown", l: "#", w: 50, pw: 50, up: 1, t: "Big board rank, or My board if My ranking is on.", h: p => p.shown }, name, ...(sm ? [] : [{ ...COL.school, w: 156 }]),
            { k: "s_n", l: "Shots", w: 74, t: "Field goal attempts in the play-by-play.", get: n, h: p => n(p) ?? "–" }, g("s_rim", "Rim", 74, [0], "Share of shots: layups, dunks and tip-ins."), g("s_mid", "Mid", 74, [1, 2, 3, 6], "Share of shots: all other twos."), g("s_3", "Threes", 80, [4, 5, 7], "Share of shots: threes, corners included."), g("s_c3", "Corner three", 112, [4], "Share of shots: corner threes."),
            mkd("s_as", "Assisted", 92, 2, TA), mkd("s_al", "Self-created", 104, 1, "Share of makes unassisted, excluding tip-ins and makes within 3 seconds of own offensive rebound."), { k: "s_pps", l: "Pts/shot", w: 88, t: TP, get: pps, h: p => fx(pps(p), 2) }]; }
      });
      const mount = L.mount; L.mount = () => { mount(); const tb = $("#rows"); tb.onclick = e => { const tr = e.target.closest("tr[data-id]"), p = tr && at(tr.dataset.id); if (!p) return; S.y = scrollY; if (!e.target.closest("a") && !String(getSelection())) location.hash = link(p); }; };
      const avg = () => { const B = D.base[S.opp ? 1 : 0], c = add(B, ALL); $("#shots-avg").textContent = `Division I: rim ${pc(share(B, [0]))}, mid ${pc(share(B, [1, 2, 3, 6]))}, threes ${pc(share(B, [4, 5, 7]))}, corner three ${pc(share(B, [4]))}. Assisted ${pc(div(c[2], made(c), 100))}, self-created ${pc(div(c[1], made(c), 100))}, ${fx(pts(B, ALL) / att(c), 2)} points per shot.`; };
      $("#shots-body").innerHTML = `<p class="avg" id="shots-avg"></p><div class="sheet" id="list"></div>`; avg();
      $("#find").oninput = e => { S.find = e.target.value; L.draw(1); }; K.pick("pos", S, () => L.draw(1)); if (S.y) L.need = 200; L.mount();
      return () => { avg(); L.draw(1); };
    }

    // ---------- put it together
    const lost = m && sub && !at(m[1]) || sub && sub !== "class" && !m; if (lost) { history.replaceState(null, "", link(S.a)); S.last = S.a.key; }
    box.innerHTML = `${lost ? `<p class="empty">Player not on this board. Showing ${esc(S.a.name)}.</p>` : ""}<div class="toolbar">${seg}${S.view === "class" ? field("find", S.find, "Player or school") + posSeg : combo("a", S.a, "Player") + (S.view === "vs" ? `<span class="v">and</span>${combo("b", S.b, "Second player")}` : "")}${opp}${S.view === "class" ? `<span class="count" id="count" role="status"></span>` : ""}</div><div id="shots-body"></div>`;
    box.querySelectorAll("[data-go]").forEach(b => b.onclick = () => { location.hash = b.dataset.go; });
    if (S.view !== "class") wire("a", S.a, p => { location.hash = S.view === "vs" ? link(p, p === S.b ? S.a : S.b) : link(p); });
    if (S.view === "vs") wire("b", S.b, p => { location.hash = link(p === S.a ? S.b : S.a, p); });
    let draw = S.view === "p" ? player : S.view === "vs" ? versus : null; if (draw) draw(); else draw = klass();
    DDH["shots-opp"] = v => { S.opp = v; setDD("shots-opp", v); draw(); };
    // the address of the page doesn't change between views, so the scroll is set here: the class list where it was left, a player from the top of the page's own part
    if (was !== S.view) { const top = box.getBoundingClientRect().top + scrollY; if (S.view === "class") { if (S.y) scrollTo(0, S.y); S.y = 0; } else if (scrollY > top) scrollTo(0, top - 60); }
  }
});

})();
