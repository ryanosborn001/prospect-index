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
