// Shared by the Table, Similar and Model lab pages: stat definitions, percentiles, shrinkage, ridge regression.
// The Score's target is best three-year DARKO DPM. Its inputs, class weights, height rule and replacement level come from score.js (meta.rule, meta.r3_repl);
// the 100-minute floor and small-sample rule repeat R/score_model.R: change those in both places.
const RULE = ((window.SCORE || {}).meta || {}).rule || { inputs: ["bpm_aa", "dbpm", "age", "mpg", "ht", "usg", "tpar", "ft_pct"], until: 2026.7, years: 5, ht: .6 };
const MIN_MIN = 100, K_MIN = 250, HT_KEEP = RULE.ht, THIS = 2027, INPUTS = RULE.inputs.map(k => k === "ht" ? "hin" : k);
// k: [label, group, direction (1 high is good, -1 low is good, 0 style), decimals, unit, definition, attempts it rests on]
const RAW = {
  score: ["Score", "Impact", 1, 1, "", "Projected best three-year DARKO DPM, 0 to 100. Past classes scored out of sample."], r3: ["3-yr DPM", "Impact", 1, 2, "+", "Projected best three-year DARKO DPM, points per 100 possessions."], r3o: ["Proj. off. RAPM", "Impact", 1, 2, "+", "Offensive part of projected RAPM."], r3d: ["Proj. def. RAPM", "Impact", 1, 2, "+", "Defensive part of projected RAPM."],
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
  pick: ["Pick", "NBA result", 0, 0, "", "Draft pick."], ar3: ["Best DPM", "NBA result", 1, 2, "+", "Best three-year DARKO DPM so far. Low minutes: topped up with replacement level."]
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
