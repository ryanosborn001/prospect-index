// Past drafts: the Score against the real draft. For each class since 2016: who teams took, who the Score liked, and who has been best in the NBA so far.
// app.js hands over the players and helpers (X); the rooms and paintings are in gallery.js, the class page's look is in mock.css, the overview's in rooms.css
window.MAKEPAST = X => {
const { PAST, esc, sg, face } = X, WALL = window.WALL, NONE = -2.7, YEARS = [...new Set(PAST.map(p => p.draft))].filter(y => y <= 2025).sort((a, b) => b - a), DONE = 2023;   // classes up to DONE have had three NBA seasons
const $$ = (s, r = document) => [...r.querySelectorAll(s)], rm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const pic = p => { const u = face(p); return `<i>${esc(p.name.split(" ").slice(-1)[0][0])}</i>${u[0] ? `<img src="${u[0]}"${u[1] ? ` data-next="${u[1]}"` : ""} alt="" loading="lazy" draggable="false" data-pic="past">` : ""}`; };
const nth = n => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th"), WORD = { 5: "five", 10: "ten" };
// a player's result: his actual peak three-year RAPM. Never played enough for one = replacement level
const got = p => p.ar3 ?? NONE, open = y => PAST.some(p => p.draft === y && p.ar3f), avg = L => L.reduce((a, p) => a + got(p), 0) / L.length, r2 = v => +v.toFixed(2);
// a class in three orders, and each player's place in them
const C = new Map(), cls = y => { let c = C.get(y); if (!c) { const L = PAST.filter(p => p.draft === y && p.score != null), by = f => L.slice().sort((a, b) => f(a) - f(b) || a.pick - b.pick), at = S => new Map(S.map((p, i) => [p, i + 1])); c = { L, real: by(p => p.pick), score: by(p => -p.score), best: by(p => -got(p)) }; c.r = at(c.real); c.s = at(c.score); c.b = at(c.best); C.set(y, c); } return c; };
// first-round picks nobody could score: they came from G League Ignite, Overtime Elite, prep school or a year without games. Left out of both sides, and named on their class's page
const OUT = { 2016: [[10, "Thon Maker"]], 2018: [[24, "Anfernee Simons"]], 2019: [[23, "Darius Bazley"]], 2021: [[2, "Jalen Green"], [7, "Jonathan Kuminga"]], 2022: [[7, "Shaedon Sharpe"], [8, "Dyson Daniels"], [24, "MarJon Beauchamp"]], 2023: [[3, "Scoot Henderson"], [4, "Amen Thompson"], [5, "Ausar Thompson"]], 2024: [[5, "Ron Holland II"], [11, "Matas Buzelis"]] };
let size = 10;
const tone = v => v >= .05 ? "pos" : v <= -.05 ? "neg" : "";
const sizes = () => `<div class="seg" role="group" aria-label="How many players">${[5, 10].map(k => `<button type="button" class="ctl" data-n="${k}" aria-pressed="${k === size}">Top ${k}</button>`).join("")}</div>`;
const resize = (m, again) => $$("[data-n]", m).forEach(b => b.onclick = () => { size = +b.dataset.n; again(); m.querySelector(`[data-n="${size}"]`).focus({ preventScroll: true }); });

// ---- 1. every class, and the biggest calls. One rule for good and bad: the widest gaps between the Score's order and the real one
const CALLS = [["Steals it saw", c => p => c.b.get(p) <= 10 && c.r.get(p) - c.s.get(p)], ["Stars it missed", c => p => c.b.get(p) <= 10 && c.s.get(p) - c.r.get(p)],
  ["Busts it saw coming", c => p => c.r.get(p) <= 10 && c.b.get(p) > 20 && c.s.get(p) - c.r.get(p)], ["Busts it liked", c => p => c.s.get(p) <= 10 && c.b.get(p) > 20 && c.r.get(p) - c.s.get(p)]];
const calls = f => YEARS.filter(y => y <= DONE).flatMap(y => { const c = cls(y), g = f(c); return c.L.map(p => ({ p, c, v: +g(p) })); }).filter(x => x.v > 0).sort((a, b) => b.v - a.v || got(b.p) - got(a.p)).slice(0, 4);
function record(app, head) {
  const n = size, rows = YEARS.map(y => ({ y, v: [avg(cls(y).score.slice(0, n)), avg(cls(y).real.slice(0, n))].map(r2) })), won = rows.filter(r => r.v[0] > r.v[1]).length;
  const row = ({ y, v }) => `<tr data-y="${y}"><th scope="row"><a href="#/past/model/${y}">${y}</a></th>${v.map((x, i) => `<td class="r">${x > v[1 - i] ? `<b>${sg(x, 2)}</b>` : sg(x, 2)}</td>`).join("")}<td class="go"><a class="ctl" href="#/past/model/${y}" tabindex="-1">See the class</a></td></tr>`;
  const part = (h, R) => R.length ? `<tbody><tr class="grp"><th colspan="4">${h}</th></tr>${R.map(row).join("")}</tbody>` : "", mean = i => sg(rows.reduce((a, r) => a + r.v[i], 0) / rows.length, 2);
  app.innerHTML = `${head("record", `Who teams picked, who the Score liked, and who turned out best. The Score’s top ${WORD[n]} did better than the first ${WORD[n]} picks in ${won} of ${rows.length} classes.`)}
    <div class="toolbar">${sizes()}</div>
    <div class="recs"><table class="redo"><thead><tr><th>Class</th><th class="r">Score’s top ${WORD[n]}</th><th class="r">First ${WORD[n]} picks</th><th></th></tr></thead>${part("Still open: these numbers can change", rows.filter(r => open(r.y)))}${part("Finished", rows.filter(r => !open(r.y)))}<tbody><tr class="sum"><th scope="row">Average</th><td class="r">${mean(0)}</td><td class="r">${mean(1)}</td><td></td></tr></tbody></table>
    <div class="calls">${CALLS.map(([h, f]) => `<section><h2>${h}</h2><ol>${calls(f).map(({ p, c }) => `<li><a href="#/${p.key}"><span class="ph">${pic(p)}</span><span><b>${esc(p.name)}</b><small>${p.draft}, picked ${nth(p.pick)}<br>Score ${nth(c.s.get(p))}, now ${nth(c.b.get(p))}</small></span></a></li>`).join("")}</ol></section>`).join("")}</div></div>
    <div class="fine"><p>Numbers are the average peak three-year RAPM of the players, with −2.7 for anyone who never played. Higher is better, and the better one is bold.</p><p>Each class is scored by a model that never saw it, though the choice of stats was tuned across all these classes, which flatters the Score a little. Only drafted players with a Score count, on both sides. A few early picks who skipped college, such as Amen Thompson and Jalen Green, have none. They are named on their class’s page.</p><p>Steals and stars are among the best ten in their class so far. Busts are outside the best 20. Each list has the four widest gaps between the Score’s order and the draft’s, from 2016 to ${DONE}.</p></div>`;
  resize(app, () => record(app, head));
  app.querySelector(".redo").onclick = e => { const r = e.target.closest("tr[data-y]"); if (r && !e.target.closest("a")) location.hash = `#/past/model/${r.dataset.y}`; };
}

// ---- 2. one class: three orders side by side
function year(y, still) {
  const m = WALL.room("year"), n = size, c = cls(y), top = new Set(c.best.slice(0, n)), i = YEARS.indexOf(y), S = p => `Score ${nth(c.s.get(p))}`;
  const sides = [["Real draft", c.real, p => `Score had him ${nth(c.s.get(p))}`], ["The Score", c.score, p => `Picked ${nth(p.pick)}`], ["Best so far", c.best, p => `Picked ${nth(p.pick)}, ${S(p)}`]].map(([h, L, sub]) => ({ h, sub, L: L.slice(0, n), v: r2(avg(L.slice(0, n))), hit: L.slice(0, n).filter(p => top.has(p)).length })), [re, sc] = sides;
  const t = sc.v > re.v ? "The Score did better" : sc.v < re.v ? "The draft did better" : "All level", to = (k, l, r) => YEARS[k] ? `<a class="go2" href="#/past/model/${YEARS[k]}">${l}${YEARS[k]}${r}</a>` : "";
  m.innerHTML = `<div class="vd"><header><div><h1>${y}: ${t}</h1><p>Average peak three-year RAPM, −2.7 for anyone who never played.${open(y) ? y > DONE ? " It’s early for this class, so these can change a lot." : " This class is still open, so these can change." : ""}${OUT[y] ? ` Left out, as they have no Score: ${OUT[y].map(([k, x]) => `${x} (${nth(k)})`).join(", ")}.` : ""}</p></div><div class="acts">${sizes()}${to(i + 1, "‹ ", "")}${to(i - 1, "", " ›")}<a class="go2" href="#/past/model">All classes</a></div></header>
    <div class="sides">${sides.map((s, j) => `<section class="${j < 2 && s.v === Math.max(re.v, sc.v) ? "lead" : ""}"><div class="top"><h2>${s.h}</h2><strong>${sg(s.v, 2)}</strong><small>${j < 2 ? `${s.hit} of the class’s best ${WORD[n]}` : "The best possible"}</small></div><ol>${s.L.map((p, k) => `<li data-k="${p.key}"><span class="n">${j ? k + 1 : p.pick}</span><span class="ph">${pic(p)}</span><a href="#/${p.key}"><b>${esc(p.name)}</b><small>${s.sub(p)}</small></a><em class="${tone(got(p))}">${p.ar3 == null ? `<small>never stuck</small> ` : ""}${sg(got(p), 1)}</em></li>`).join("")}</ol></section>`).join("")}</div></div>`;
  resize(m, () => year(y, 1));
  // pointing at a player picks him out in the other lists
  const box = m.querySelector(".sides"), lit = k => $$("li", box).forEach(l => l.classList.toggle("lit", l.dataset.k === k)); box.onpointerover = e => lit(e.target.closest("li")?.dataset.k); box.onpointerleave = () => lit();
  if (still) return; const was = WALL.now; WALL.go("year");
  $$(".sides section", m).forEach((s, k) => s.animate([{ opacity: 0, transform: "translateY(22px)" }, { opacity: 1, transform: "none" }], { duration: rm ? 1 : 420, delay: rm ? 0 : (was === "year" ? 0 : 420) + k * 130, easing: "cubic-bezier(.22,1,.36,1)", fill: "both" }));
}
return { record, year, YEARS };
};
