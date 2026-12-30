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
      { k: "score", l: "Score", t: "Preliminary. Projected best three-year DARKO DPM, 0 to 100, from stats, age and height.", dir: 1, get: p => p.score, h: K.sc, proj: "score" },
      fact("With big board", p => p.score2, v => K.sc(v), "Preliminary. The Score with the big board added."), fact("Star chance", p => p.star2, v => v + "%", "Best three-year DPM of +2 or better, by the score with the board."), fact("Bust chance", p => p.bust2, v => v + "%", "Best three-year DPM below −1, by the score with the board."),
      ...(K.R3 ? [fact("Projected 3-year DPM", p => p.r3, v => sg(v), "Best three consecutive NBA seasons: points per 100 possessions against an average NBA player. The number behind the Score.", p => p.r3o == null || p.r3d == null ? "" : `off. ${sg(p.r3o)}, def. ${sg(p.r3d)}`)] : [])]],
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
