/* Prospect Index: Prospects, player pages, My board, How it works. Each is drawn into a room of the gallery (gallery.js); the mock draft is mock.js.
   Data: data.js (window.PB), score.js (window.SCORE), schools.js (window.SCHOOLS, window.PHOTOS); espn60.js. */
(() => {
  "use strict";
  const D = window.PB, M = D.meta, P = D.players, S = window.SCORE || {}, SM = S.meta || {}, SCH = window.SCHOOLS || {}, NOPE = (window.PHOTOS || {}).no || {};
  const root = document.documentElement, WALL = window.WALL; let app = WALL.room("board");   // the room being drawn; its parent is what scrolls
  const box = () => app.parentNode.getBoundingClientRect(), roof = () => box().top, floor = () => box().bottom, hall = () => app.parentNode;
  const phone = matchMedia("(max-width: 760px)"), calm = matchMedia("(prefers-reduced-motion: reduce)");
  const PAST = S.past || [], CLASSES = (S.classes || []).slice().sort((a, b) => a.draft - b.draft), FIRST = SM.first || 2016;

  const TT0 = { board: "Prospects", mine: "My board", compare: "Compare", about: "How it works", pool: "Past players", record: "The Score against the draft" };
  const head = (k, text) => `<header class="band"><h1>${TT0[k]}</h1>${text ? `<p class="lede">${text}</p>` : ""}</header>`;

  // ---------------- formatting
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const sg = (v, d = 1) => { if (v == null || isNaN(v)) return "–"; const a = Math.abs(v).toFixed(d); return (+a === 0 ? "" : v > 0 ? "+" : "−") + a; };
  const fx = (v, d = 1) => v == null || isNaN(v) ? "–" : (+v).toFixed(d);
  const sc = v => v == null ? "–" : v >= 99.95 ? "100" : fx(v);
  const cls = v => v == null ? "nil" : v > 0.05 ? "pos" : v < -0.05 ? "neg" : "";
  const fold = s => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const nth = r => r + (r % 100 >= 11 && r % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][r % 10] || "th");
  const DAYS = new Map(), fmtDate = s => { let v = DAYS.get(s); if (v === undefined) DAYS.set(s, v = new Date(s + "T12:00:00").toLocaleDateString("en-AU", { day: "numeric", month: "short" })); return v; };   // each date is worked out once: this is slow
  const htIn = h => { const m = /(\d+)-(\d+)/.exec(h || ""); return m ? 12 * +m[1] + +m[2] : null; };
  const season = y => `${y - 1}–${String(y).slice(2)}`;

  // ---------------- players: one shape for this year's prospects and past picks. key = the address of the profile and the row's name
  const schoolId = {}; for (const i in SCH) schoolId[SCH[i].short] = i;
  const posGroup = p => { const h = htIn(p.ht), s = p.pos || ""; return /C/.test(s) || (/F/.test(s) && !/SF/.test(s) && h >= 82) ? "big" : /F/.test(s) || (h && h >= 79) ? "wing" : "guard"; };
  const GN = { guard: "guards", wing: "forwards", big: "bigs" };
  const IS = window.INTLSCORE || { p: {} };
  P.forEach(p => {
    const s = p.id && (S.p27 || {})[p.id]; if (s) { const { why, ...n } = s; Object.assign(p, n); p.why = why; }
    const o = !p.college && IS.p[p.name]; if (o) { const { score, r3, lo, hi } = o; Object.assign(p, { score, r3, lo, hi, score2: o.score2, p2: o.p2 }); p.os = o; }   // overseas: a model of its own (R/models/intl_score.R)
    p.key = "p/" + p.rank; p.sid = p.college ? schoolId[p.school] : null; p.grp = posGroup(p); p.pos = p.pos || "–";
  });
  PAST.forEach(p => {
    p.past = true; p.key = `past/${p.draft}/${p.id || "pick" + p.pick}`; p.sid = p.school_id; p.grp = posGroup(p);
    if (p.mpg != null) [["ppg", "pts40"], ["rpg", "reb40"], ["apg", "ast40"]].forEach(([a, b]) => { if (p[a] == null && p[b] != null) p[a] = p[b] * p.mpg / 40; });
    if (p.age_bonus == null && p.bpm_aa != null) p.age_bonus = p.bpm_aa - p.bpm;
  });
  // BPM+ split into its two ends. The ageing curve only has a total; 85% of college players' yearly gain is on offence, measured on 3,778 pairs of seasons
  const OFF_SHARE = .85; [...P, ...PAST].forEach(p => { if (p.bpm_aa_p == null || p.obpm_p == null) return; p.obpm_aa_p = p.obpm_p + OFF_SHARE * (p.bpm_aa_p - p.bpm_p); p.dbpm_aa_p = p.bpm_aa_p - p.obpm_aa_p; });
  // past overseas picks with a Score (intlscore.js). Kept apart from PAST: no college stats, so they stay out of percentiles, similar players and Score bands
  const OVER = (IS.past || []).map(o => { const pg = k => o[k] / o.g; return { ...o, past: true, ov: true, key: `past/${o.draft}/pick${o.pick}`, school: "Overseas", sid: null, pos: "–", ht: `${Math.floor(o.ht / 12)}-${Math.floor(o.ht % 12)}`, hin: o.ht, grp: o.ht >= 82 ? "big" : o.ht >= 79 ? "wing" : "guard", min: null, omin: o.min, g: o.g, mpg: o.min / o.g, ppg: pg("pts"), rpg: pg("reb"), apg: pg("ast"), stl40: o.stl * 40 / o.min, blk40: o.blk * 40 / o.min,
    ar3: o.nba_min > 0 ? o.y : null, ar3f: o.nba_min > 0 && PAST.some(p => p.draft === o.draft && p.ar3f), nba: o.nba_min > 0 || o.team ? { team: o.team } : null, nid: o.eid }; }), OLD = [...PAST, ...OVER];
  // Net points, our own version of the published method (py/netpts.py -> netpts.js). n_* are its parts, all per 100 possessions
  const NP = window.NETPTS || { k: [], p27: {}, past: {}, pool: {} };
  [...P, ...PAST].forEach(p => { const x = p.id && (p.past ? NP.past : NP.p27)[p.id]; if (!x || p.min == null) return; [p.onet, p.dnet, p.net, p.net_aa, p.ntot] = x[0]; p.net_age = p.net_aa == null ? null : p.net_aa - p.net; p.npct = x[1]; p.apos = x[2]; NP.k.forEach((k, i) => { p["n_" + k] = x[3][i]; }); p.nskq = x[4]; });
  const byAddr = new Map([...P, ...OLD].map(p => [p.key, p]));
  // the Score's target is peak three-year NBA RAPM (R/models/rapm_score.R): r3 projected, ar3 actual; score2, p2, star2... add the big board
  const R3 = P.some(p => p.r3 != null), A3 = R3 && PAST.some(p => p.ar3 != null), RT = "peak 3-year RAPM", N3 = v => typeof v === "number" && isFinite(v);
  const act3 = (p, d = 1) => p.ar3 == null ? "–" : `${p.ar3f ? `<small class="dim">open</small> ` : ""}${sg(p.ar3, d)}`;   // open: a later window can still beat this one
  const small = p => !p.past && p.min != null && p.min < M.small;
  const TIP = {
    score: "Projected peak three-year RAPM in the NBA, 0 to 100, from college stats, age and height only. 50 = −0.7, 75 = +1.3, 90 = +2.6, 100 = +4.2.",
    score2: "The Score plus the big board, so scouting counts too. More accurate on past classes than the Score, the board or draft order alone.",
    star: `Chance of a peak three-year RAPM of ${sg(SM.r3_good)} or better, by the bScore. About ${SM.r3_good_pct}% of drafted college players get there.`,
    bust: `Chance of a peak three-year RAPM below ${sg(SM.bust)}, by the bScore. Includes never playing in the NBA.`,
    r3: "Projected RAPM over his best three NBA seasons in a row: points per 100 possessions his team gains with him on the court, against an average NBA player, after accounting for team-mates and opponents. The number behind the Score.",
    r3o: "Offensive part.", r3d: "Defensive part. Positive = good.",
    ar3: "Actual RAPM over his best three seasons in a row in NBA years 1 to 7. Low minutes are topped up with replacement level, −2.7. Open: can still improve.",
    bpm: "Box Plus/Minus: points per 100 possessions above an average Division I player, schedule-adjusted. Padded by 250 minutes towards what players on teams that good, with those minutes a game, average.",
    bpm_raw: "Before padding for few minutes.",
    bpm_aa: `Padded BPM moved to age ${M.target_age} from age on draft night. Younger players gain, older players lose.`,
    onet: "Points added on offence per 100 possessions, against an average Division I player.",
    dnet: "Points saved on defence per 100 possessions, against an average Division I player. Much of it is shared team defence.",
    net: "Share of the team's scoring margin per 100 possessions, adjusted for schedule. Credit and blame for every play is split between the players involved. Own calculation, not ESPN's figures.",
    net_aa: `Net points per 100 moved to age ${M.target_age} from age on draft night. Younger players gain, older players lose.`,
    min: `Minutes against Division I teams. Under ${M.small}: small sample.`,
    age: "Age on draft night."
  };
  // what past picks with a score like this turned into
  // peak three-year RAPM: counted here from the past picks (same bands, 2016 to 2021), no window = replacement level
  const B0 = SM.bands || [], ED = [...PAST.filter(p => p.draft <= 2021 && p.score != null && p.min >= 100)], BANDS = !R3 ? B0 : !A3 || !N3(SM.r3_good) || !N3(SM.r3_repl) ? [] : B0.map((b, i) => { const L = ED.filter(p => p.score >= b.lo && (p.score < b.hi || i === B0.length - 1)); return { lo: b.lo, hi: b.hi, n: L.length, good: Math.round(100 * L.filter(p => p.ar3 != null && p.ar3 >= SM.r3_good).length / L.length), avg: L.reduce((a, p) => a + (p.ar3 ?? SM.r3_repl), 0) / L.length }; }).filter(b => b.n);
  const bandName = b => b.lo <= 0 ? `under ${b.hi}` : b.hi >= 100 ? `${b.lo} or more` : `${b.lo} to ${b.hi}`;
  const bandOf = v => BANDS.find((b, i) => v >= b.lo && (v < b.hi || i === BANDS.length - 1));

  // ---------------- your own ranking, kept in this browser (localStorage), keyed by name so it survives updates
  const LS = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } } };
  const AGE_EST = new Set([].concat(D.meta.age_est || []));  // no published birth date: the board median for his class (py/board150.py)
  const ageOf = p => AGE_EST.has(p.name) && !p.past ? tl("~" + fx(p.age), "Estimate: birth date not published. Median age of his class on this board.") : fx(p.age);
  const pkey = p => p.name, byKey = Object.assign(Object.create(null), Object.fromEntries(P.map(p => [pkey(p), p])));
  // saved order, minus players no longer listed, with new players slotted in at their big-board rank
  function reconcile(saved) {
    const L = [...new Set(saved || [])].filter(k => byKey[k]), have = new Set(L);
    P.slice().sort((a, b) => a.rank - b.rank).forEach(p => { if (!have.has(pkey(p))) L.splice(Math.min(p.rank - 1, L.length), 0, pkey(p)); });
    return L;
  }
  const savedOrder = () => { const v = LS.get("pb-myboard"); return Array.isArray(v) ? v : null; };
  const MY = { order: reconcile(savedOrder()), saved: !!savedOrder(), on: false, find: "", ok: true };
  const myRank = p => MY.order.indexOf(pkey(p)) + 1;
  const stampRanks = () => MY.order.forEach((k, i) => { byKey[k].shown = MY.on ? i + 1 : byKey[k].rank; });
  function saveOrder(o) { MY.order = o; MY.saved = true; MY.ok = LS.set("pb-myboard", o); LS.set("pb-edited", 1); stampRanks(); window.ACCOUNT.touch("board"); }
  // ESPN Analytics' consensus top 60 (espn60.js): loaded into My board once; everyone else keeps his place below it
  const EL = window.ESPN60;
  if (EL && LS.get("pb-espn60") !== EL.version) {
    LS.set("pb-myboard-before", MY.order);
    MY.order = reconcile([...EL.order, ...MY.order]); MY.saved = true; MY.ok = LS.set("pb-myboard", MY.order); LS.set("pb-espn60", EL.version);
  }
  // a starting top 30 (also in espn60.js): moved to the top once, everyone else keeps his order below it
  const TL = window.MYTOP;
  if (TL && LS.get("pb-mytop") !== TL.version) {
    LS.set("pb-myboard-before", MY.order);
    const add = LS.get("pb-mytop") && TL.added;  // list already loaded: only slot in the newly added player, keeping any moves made since
    if (add) { const o = MY.order.filter(k => k !== add); o.splice(TL.order.indexOf(add), 0, add); MY.order = o; }
    else MY.order = reconcile([...TL.order, ...MY.order]);
    MY.saved = true; MY.ok = LS.set("pb-myboard", MY.order); LS.set("pb-mytop", TL.version);
  }
  // tiers on My board: headings that sit in the same list as the players. at = players above the heading, k = the first player under it (keeps the line in place when players are added or dropped). No name = numbered by position
  const T0 = [0, 4, 7, 14, 30, 60], isT = x => x.startsWith("tier:"), cleanT = L => Array.isArray(L) ? L.filter(t => t && Number.isFinite(t.at)).map((t, i) => ({ id: "tier:" + i, name: String(t.name ?? "").slice(0, 40), at: t.at, k: t.k })) : null;
  function loadT(L) {   // place each heading by its first player; by count if that would put them out of order
    const by = L.map(t => { const i = t.k ? MY.order.indexOf(t.k) : -1; return i < 0 ? t.at : i; }), ok = by.every((v, i) => !i || v >= by[i - 1]);
    MY.tiers = L.map((t, i) => ({ ...t, at: Math.max(0, Math.min(MY.order.length, i ? ok ? by[i] : t.at : 0)) })).sort((a, b) => a.at - b.at); MY.nt = L.length; }
  loadT(cleanT(LS.get("pb-mytiers")) || T0.map((at, i) => ({ id: "tier:" + i, name: "", at })));
  const seqOf = () => { const S = []; let j = 0; MY.order.forEach((k, i) => { while (j < MY.tiers.length && MY.tiers[j].at <= i) S.push(MY.tiers[j++].id); S.push(k); }); while (j < MY.tiers.length) S.push(MY.tiers[j++].id); return S; };
  const tName = i => MY.tiers[i].name.trim() || "Tier " + (i + 1), tierAt = i => { let t = -1; MY.tiers.forEach((x, j) => { if (x.at <= i) t = j; }); return t; };
  const keepTiers = () => LS.set("pb-mytiers", MY.tiers.map((t, i) => ({ name: t.name, at: t.at, k: t.at < (MY.tiers[i + 1]?.at ?? MY.order.length) ? MY.order[t.at] : undefined }))), tiersDone = ok => { window.ACCOUNT.touch("tiers"); return ok; };
  function saveSeq(S) {   // the first heading always stays on top
    const h = S.findIndex(isT); if (h > 0) S.unshift(...S.splice(h, 1)); const by = new Map(MY.tiers.map(t => [t.id, t])), o = []; MY.tiers = S.flatMap(x => { if (isT(x)) return [{ ...by.get(x), at: o.length }]; o.push(x); return []; });
    saveOrder(o); MY.ok = tiersDone(keepTiers()) && MY.ok; }
  stampRanks();
  // for account.js: the saved board has changed, so read it again. Not while a row is being dragged or typed in
  const starting = () => { const top = (window.MYTOP || { order: [] }).order.filter(k => byKey[k]); return top.every((k, i) => MY.order[i] === k); };
  window.BOARD = { edited: () => MY.saved && (!!LS.get("pb-edited") || !starting()), reload() {
    if (document.body.classList.contains("dragging-row") || document.activeElement && document.activeElement.closest("#mytb input")) return setTimeout(BOARD.reload, 1500);
    MY.order = reconcile(savedOrder()); MY.saved = !!savedOrder(); loadT(cleanT(LS.get("pb-mytiers")) || T0.map((at, i) => ({ id: "tier:" + i, name: "", at }))); stampRanks(); if (window.MOCK) MOCK.refresh();
    if (WALL.now === "mine" && lastPage) { const y = hall().scrollTop; route(y); } } };

  // ---------------- icons and small pieces
  const svg = (w, h, d, c = "") => `<svg${c ? ` class="${c}"` : ""} width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const I = {
    chev: svg(10, 10, `<path d="M2 3.5 5 6.5 8 3.5"/>`), check: svg(12, 12, `<path d="M2.5 6.2 5 8.6 9.5 3.5"/>`, "ck"), x: svg(12, 12, `<path d="M2.5 2.5l7 7M9.5 2.5l-7 7"/>`),
    lens: svg(16, 16, `<circle cx="7" cy="7" r="5.2"/><path d="M11 11l3.6 3.6"/>`), up: svg(12, 12, `<path d="M6 10V2M2.5 5.5 6 2l3.5 3.5"/>`), down: svg(12, 12, `<path d="M6 2v8M2.5 6.5 6 10l3.5-3.5"/>`),
    back: svg(14, 12, `<path d="M13 6H1.5M6 1.5 1.5 6 6 10.5"/>`),
    grip: `<svg width="10" height="16" viewBox="0 0 10 16" fill="currentColor" aria-hidden="true">${[3, 8, 13].map(y => `<circle cx="2" cy="${y}" r="1.4"/><circle cx="8" cy="${y}" r="1.4"/>`).join("")}</svg>`
  };
  // a label with an explanation: dotted underline, shown on hover, focus or tap
  const tl = (l, t) => t ? `<span class="tl" tabindex="0" data-tip="${esc(t)}" aria-description="${esc(t)}">${l}</span>` : l;
  // first name plain, surname bold
  const nm = n => { const w = n.split(" "), i = w.length > 2 && /^(jr\.?|sr\.?|i{2,3}|iv|v)$/i.test(w[w.length - 1]) ? 2 : 1, k = Math.max(1, w.length - i); return w.length < 2 ? `<b>${esc(n)}</b>` : `${esc(w.slice(0, k).join(" "))} <b>${esc(w.slice(k).join(" "))}</b>`; };
  const initials = n => { const w = n.split(/\s+/).filter(x => !/^(jr|sr|ii|iii|iv)\.?$/i.test(x)); return (w[0] || "").charAt(0) + (w.length > 1 ? w[w.length - 1].charAt(0) : ""); };

  // ---------------- the profile photo (photos are shown there and on the Compare card) and school logos.
  // Pointing at or pressing a player fetches his photo, so it is there when the profile opens. Until it has arrived the space holds his initials
  const kept = new Map(), done = new Set(), gone = new Set();
  const want = u => { let im = kept.get(u); if (!im) { im = new Image(); im.decoding = "sync"; im.onload = () => done.add(u); im.onerror = () => gone.add(u); im.src = u; kept.set(u, im); } return im; };
  const ready = u => { if (done.has(u)) return true; const im = kept.get(u); return !!im && im.complete && im.naturalWidth > 0; };
  // where his photo may be: past picks have an NBA one first, then the college one. The missing ones are listed in schools.js
  const noC = new Set(NOPE.c), noN = new Set(NOPE.n), has = (no, i) => /^\d+$/.test(i || "") && !no.has(String(i));
  const abroad = p => !p.past && !p.college && (window.INTL || {})[p.name] || null;      // overseas players: intl.js
  const face = p => abroad(p) ? [abroad(p).photo].filter(u => u && !gone.has(u)) : [p.past && has(noN, p.nid) && `nba/players/full/${p.nid}`, has(noC, p.id) && `mens-college-basketball/players/full/${p.id}`].filter(Boolean).map(x => `https://a.espncdn.com/i/headshots/${x}.png`).filter(u => !gone.has(u));
  const warm = p => { const u = p && face(p)[0]; if (u) want(u); };
  window.PBok = im => { done.add(im.getAttribute("src")); if (im.parentNode) im.parentNode.classList.add("ok"); };
  window.PBmiss = im => { gone.add(im.getAttribute("src")); const n = im.dataset.next; if (n) { im.removeAttribute("data-next"); im.src = n; } else im.remove(); };
  const logoU = (i, v, s = 60) => `https://a.espncdn.com/combiner/i?img=/i/teamlogos/ncaa/${v}/${i}.png&h=${s}&w=${s}`;
  const mark = (i, lazy) => `<span class="tmk">${i ? ["500", "500-dark"].map((v, k) => `<img class="${k ? "dk" : "lt"}" src="${logoU(i, v)}"${k ? ` data-next="${logoU(i, "500")}"` : ""} alt="" width="22" height="22" decoding="sync"${lazy ? ` loading="lazy"` : ""} data-pic="logo">`).join("") : ""}</span>`;
  // the school colour behind a photo, darkened if white wouldn't read on it
  const lum = c => { const f = c.map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * f[0] + .7152 * f[1] + .0722 * f[2]; };
  const tint = i => { const h = (SCH[i] || {}).color; let c = h ? [1, 3, 5].map(k => parseInt(h.slice(k, k + 2), 16)) : [74, 80, 86]; while (1.05 / (lum(c) + .05) < 4.6) c = c.map(v => Math.floor(v * .94)); if (lum(c) < .012) c = c.map(v => v + 30); return `rgb(${c.join(",")})`; };

  // ---------------- motion: short, and nothing at all for anyone who has asked for less of it
  const EASE = "cubic-bezier(.22, 1, .36, 1)";
  const move = (el, frames, ms) => { if (el && el.animate && !calm.matches) return el.animate(frames, { duration: ms, easing: EASE, fill: "backwards" }); };
  const onScreen = r => r.bottom > roof() && r.top < floor() && r.width > 0;
  // redraw a list and let each row slide from where it was to where it is now
  function glide(find, draw) {
    if (calm.matches) return draw(); const low = floor();
    const was = new Map(); for (const [k, el] of find()) { const b = el.getBoundingClientRect(); if (onScreen(b)) was.set(k, b.top); else if (b.top > low) break; }
    draw(); const go = [];
    for (const [k, el] of find()) { const b = el.getBoundingClientRect(); if (b.top > low) break; if (onScreen(b)) go.push([el, was.get(k), b.top]); }
    go.forEach(([el, a, b]) => {
      if (a === undefined) return void move(el, [{ opacity: 0 }, { opacity: 1 }], 160);
      if (Math.abs(a - b) < 1) return; el.classList.add("gliding");
      const m = move(el, [{ transform: `translateY(${a - b}px)` }, { transform: "none" }], 240); if (m) m.onfinish = m.oncancel = () => el.classList.remove("gliding");
    });
  }

  // ---------------- dropdowns: dd(id, name, [[value, text]], current); the handler goes in DDH[id]
  const DDH = {};
  const dd = (id, name, opts, cur) => `<div class="dd" data-dd="${id}"><button type="button" class="ctl dd-btn" aria-haspopup="listbox" aria-expanded="false" title="${name}"><span class="cur">${esc((opts.find(o => String(o[0]) === String(cur)) || opts[0])[1])}</span>${I.chev}</button>
    <div class="dd-menu" role="listbox" aria-label="${name}">${opts.map(o => `<button type="button" role="option" data-v="${esc(o[0])}" aria-selected="${String(o[0]) === String(cur)}"><span>${esc(o[1])}</span>${I.check}</button>`).join("")}</div></div>`;
  function setDD(id, v) { const d = document.querySelector(`[data-dd="${id}"]`); if (d) d.querySelectorAll(".dd-menu button").forEach(b => { const on = b.dataset.v === String(v); b.setAttribute("aria-selected", on); if (on) d.querySelector(".cur").textContent = b.firstElementChild.textContent; }); }
  const closeDD = d => { d.classList.remove("open"); d.querySelector(".dd-btn").setAttribute("aria-expanded", "false"); };
  document.addEventListener("click", e => {
    const b = e.target.closest(".dd-btn"), o = e.target.closest(".dd-menu button");
    document.querySelectorAll(".dd.open").forEach(d => { if (!b || d !== b.parentNode) closeDD(d); });
    if (b) {
      const d = b.parentNode, open = d.classList.toggle("open"); b.setAttribute("aria-expanded", String(open)); if (!open) return;
      const m = d.querySelector(".dd-menu"); m.style.left = ""; const left = d.getBoundingClientRect().left, over = left + m.offsetWidth - (root.clientWidth - 12); if (over > 0) m.style.left = -Math.min(over, left - 12) + "px";
      const s = m.querySelector('[aria-selected="true"]') || m.querySelector("button"); if (s) { m.scrollTop = s.offsetTop - m.clientHeight / 2; s.focus({ preventScroll: true }); }
    }
    if (o) { const d = o.closest(".dd"); closeDD(d); d.querySelector(".dd-btn").focus({ preventScroll: true }); DDH[d.dataset.dd](o.dataset.v); }
  });
  document.addEventListener("keydown", e => {
    const d = e.target.closest && e.target.closest(".dd"); if (!d) return;
    const it = [...d.querySelectorAll(".dd-menu button")], i = it.indexOf(document.activeElement), open = d.classList.contains("open"), k = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (e.key === "Escape" && open) { e.stopPropagation(); closeDD(d); d.querySelector(".dd-btn").focus(); }
    else if (e.key === "Tab" && open) closeDD(d);
    else if (k) {
      e.preventDefault(); if (!open) return void d.querySelector(".dd-btn").click();
      const cols = d.classList.contains("sgrid") ? getComputedStyle(d.querySelector(".dd-menu")).gridTemplateColumns.split(" ").length : 1, step = /Up|Down/.test(e.key) ? (i === 0 && cols > 1 ? 1 : cols) : 1;
      const n = it[Math.max(0, Math.min(it.length - 1, i + k * step))]; if (n) n.focus();
    } else if (e.key.length === 1 && e.key !== " " && open) { e.stopPropagation(); const n = it.slice(i + 1).concat(it).find(x => fold(x.textContent).startsWith(fold(e.key))); if (n) n.focus(); }
  }, true);

  // ---------------- tooltip
  const tipbox = document.getElementById("tipbox"); let tipEl = null;
  const hideTip = () => { if (tipEl) { tipEl = null; tipbox.classList.remove("on"); } };
  function showTip(e) {
    const el = e.target.closest && e.target.closest("[data-tip]"); if (!el || document.body.classList.contains("dragging-row")) return hideTip(); if (el === tipEl) return;
    tipEl = el; tipbox.style.left = "0"; tipbox.textContent = el.dataset.tip; tipbox.classList.add("on");
    const r = el.getBoundingClientRect(), w = tipbox.offsetWidth, h = tipbox.offsetHeight; let y = r.top - h - 8; if (y < 8) y = r.bottom + 8;
    tipbox.style.left = Math.max(10, Math.min(root.clientWidth - w - 10, r.left + r.width / 2 - w / 2)) + "px"; tipbox.style.top = y + "px";
  }
  document.addEventListener("mouseover", showTip); document.addEventListener("focusin", e => e.target.matches(":focus-visible") ? showTip(e) : hideTip());
  addEventListener("scroll", hideTip, { passive: true, capture: true });

  // ---------------- a sortable list. Column widths are fixed, so nothing shifts while rows fill in: a screenful straight away, the rest right after
  const idle = window.requestIdleCallback ? f => requestIdleCallback(f, { timeout: 300 }) : f => setTimeout(f, 0);
  const FIT = { cmp: 60, shown: 32, draft: 42, pick: 36, name: 142, school: 104, pos: 54, ht: 38, age: 46, score: 48, score2: 53, ar3: 84, gap: 54, star2: 38, bust2: 38, bpm_p: 44, bpm_aa_p: 48, obpm_aa_p: 54, dbpm_aa_p: 54, d_ts: 42, d_tp_pct: 42, d_ft_pct: 42, min: 54 };   // shares of the width in the Detailed view
  let list = null;
  function List(o) {
    const L = { need: 0, ...o };
    const rowsNow = () => { const b = document.getElementById("rows"); return b ? [...b.children].filter(r => r.dataset.id).map(r => [r.dataset.id, r]) : []; };
    L.inView = () => { const b = document.getElementById("rows"); if (!b || !b.rows.length || hall().scrollTop < 200) return 0; const q = b.getBoundingClientRect(); return Math.ceil((floor() - q.top) / (q.height / b.rows.length)) + 12; };
    L.mount = () => {
      list = L; const C = L.C = L.cols().map(c => ({ get: p => p[c.k], ...c })), wide = c => phone.matches && c.pw || c.w;
      const fit = L.fit && L.fit() ? C.map(c => FIT[c.k] || 45) : null, all = fit && fit.reduce((a, b) => a + b);   // fit: every column shares the width of the panel, so nothing runs off the side
      const full = fit ? 1200 : C.reduce((t, c) => t + (wide(c) || 180), 0); app.style.setProperty("--tw", full + "px"); document.getElementById("list").innerHTML = `<table class="list${fit ? " fit" : ""}" style="min-width:${full}px"><colgroup>${C.map((c, i) => `<col class="k-${c.k}"${fit ? ` style="width:${(fit[i] / all * 100).toFixed(3)}%"` : wide(c) ? ` style="width:${wide(c)}px"` : ""}>`).join("")}</colgroup><thead><tr>${C.map(c => `<th class="${c.c || "r"} c-${c.k}" data-sort="${c.k}">${c.t ? tl(c.l, c.t) : `<span tabindex="0">${c.l}</span>`}</th>`).join("")}</tr></thead><tbody id="rows"></tbody></table>`;
      const tb = document.getElementById("rows"), of = e => { const tr = e.target.closest("tr[data-id]"); return tr && byAddr.get(tr.dataset.id); };
      const sort = th => { const k = th.dataset.sort; if (L.sort === k) L.dir *= -1; else { L.sort = k; L.dir = L.C.find(c => c.k === k).up ? 1 : -1; } L.draw(1); };
      const hd = document.querySelector("#list thead"); hd.onclick = e => { const th = e.target.closest("th"); if (th) sort(th); };
      hd.onkeydown = e => { const th = e.target.closest("th"); if (th && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); sort(th); } };
      tb.onclick = e => { const p = of(e); if (p && !e.target.closest("a") && !String(getSelection())) location.hash = "#/" + p.key; };
      tb.onpointerover = tb.onpointerdown = e => warm(of(e));
      L.draw();
    };
    L.draw = moving => { if (moving) { L.need = L.inView(); glide(rowsNow, L.paint); } else L.paint(); };
    L.paint = () => {
      const C = L.C, by = C.find(c => c.k === L.sort) || C[0], rows = L.rows(), v = new Map(rows.map(p => [p, by.get(p)]));
      // blanks go last whichever way the list is sorted
      rows.sort((a, b) => { const x = v.get(a), y = v.get(b); if (x == null || y == null) return x == null && y == null ? L.tie(a, b) : x == null ? 1 : -1; return (typeof x === "string" ? L.dir * (x < y ? -1 : x > y ? 1 : 0) : L.dir * (x - y)) || L.tie(a, b); });
      document.querySelectorAll("#list th").forEach(th => { if (th.dataset.sort === L.sort) th.setAttribute("aria-sort", L.dir > 0 ? "ascending" : "descending"); else th.removeAttribute("aria-sort"); });
      const tb = document.getElementById("rows"), html = (a, b) => rows.slice(a, b).map((p, i) => `<tr data-id="${p.key}"${small(p) ? ` class="thin"` : ""}>${C.map(c => `<td class="${c.c || "r"} c-${c.k}${c.tone ? " " + cls(c.get(p)) : ""}">${c.h(p, a + i > 20)}</td>`).join("")}</tr>`).join("");
      let n = Math.max(30, L.need); L.need = 0;
      tb.innerHTML = html(0, n) || `<tr><td colspan="${C.length}" class="none">No players match. <button type="button" class="link" id="wipe">Clear filters</button></td></tr>`;
      const w = document.getElementById("wipe"); if (w) w.onclick = () => { L.wipe(); const s = app.querySelector('input[type="search"]'); if (s && (!document.activeElement || document.activeElement === document.body)) s.focus({ preventScroll: true }); };
      L.more = k => { if (n >= rows.length || !tb.isConnected) return false; tb.insertAdjacentHTML("beforeend", html(n, n + k)); n += k; return n < rows.length; };
      clearTimeout(L.fill); L.fill = setTimeout(function rest() { idle(() => { if (L.more(20)) L.fill = setTimeout(rest, 16); }); }, 280);
      L.count(rows.length);
    };
    return L;
  }
  // scrolling adds rows: at once if the end is in sight, otherwise a few at a time. A page that has just opened is left alone
  let opened = 0;
  addEventListener("scroll", () => { const b = document.getElementById("rows"); if (!b || !list || !list.more) return; const low = floor(), tall = low - roof(); let y = b.getBoundingClientRect().bottom;
    if (y >= low + tall * .3 && performance.now() - opened < 400) return; if (y < low + tall * 2 && list.more(40)) while ((y = b.getBoundingClientRect().bottom) < low + tall * .3 && list.more(40)); }, { passive: true, capture: true });
  phone.addEventListener("change", () => { if (document.getElementById("rows")) list.mount(); });

  // columns shared by the lists
  const pc0 = v => v == null ? "–" : v + "%";
  const num = (k, l, w, d = 1) => ({ k, l, w, t: TIP[k], tone: 1, h: p => sg(p[k], d) });
  const COL = {
    school: { k: "school", l: "School", w: 152, c: "sch", up: 1, get: p => p.school && fold(p.school), h: (p, z) => `${mark(p.sid, z)}<span>${esc(p.school ?? "–")}</span>` },
    pos: { k: "pos", l: "Pos", w: 72, c: "l", up: 1, get: p => p.pos === "–" ? null : p.pos, h: p => esc(p.pos) }, age: { k: "age", l: "Age", w: 54, up: 1, t: TIP.age, h: ageOf },
    score: { k: "score", l: "Score", w: 68, pw: 62, t: TIP.score, h: p => sc(p.score) }, r3: num("r3", "3-yr RAPM", 84), score2: { k: "score2", l: "bScore", w: 74, pw: 70, t: TIP.score2, h: p => sc(p.score2) }, star: { k: "star2", l: "Star", w: 62, t: TIP.star, h: p => pc0(p.star2) }, bust: { k: "bust2", l: "Bust", w: 62, up: 1, t: TIP.bust, h: p => pc0(p.bust2) }, bpm: { ...num("bpm_p", "BPM", 60), t: TIP.bpm }, bpm_aa: { ...num("bpm_aa_p", "BPM+", 66), t: `Age-adjusted BPM. ${TIP.bpm_aa}` },
    obpm_aa: { ...num("obpm_aa_p", "OBPM+", 72), t: "Offensive part of BPM+. Offence gets 85% of the age adjustment, its share of college players' yearly improvement." }, dbpm_aa: { ...num("dbpm_aa_p", "DBPM+", 72), t: "Defensive part of BPM+. Positive = good. Defence gets 15% of the age adjustment." },
    onet: num("onet", "Off. net", 70), dnet: num("dnet", "Def. net", 70), net: num("net", "Net pts", 68), net_aa: num("net_aa", "Age-adj. net pts", 116)
  };
  const nameCol = sub => ({ k: "name", l: "Player", pw: 172, c: "who", up: 1, get: p => fold(p.name), h: p => `<a href="#/${p.key}">${nm(p.name)}</a><small>${sub(p)}</small>` });
  const field = (id, v, ph) => `<label class="field"><span class="sr-only">${ph}</span>${I.lens}<input class="ctl" id="${id}" type="search" placeholder="${ph}" autocomplete="off" spellcheck="false" value="${esc(v)}"></label>`;
  const POS = [["guard", "Guards"], ["wing", "Forwards"], ["big", "Bigs"]], YRS = [["Freshman", "Fr", "Freshmen"], ["Sophomore", "So", "Sophomores"], ["Junior", "Jr", "Juniors"], ["Senior", "Sr", "Seniors"]];
  const posSeg = `<div class="seg" role="group" aria-label="Position"><button type="button" class="ctl" data-pos="">All</button>${POS.map(([k, l]) => `<button type="button" class="ctl" data-pos="${k}">${l}</button>`).join("")}</div>`;
  // buttons where any number can be on: none = everyone
  function pick(attr, F, then) {
    const bs = [...app.querySelectorAll(`[data-${attr}]`)], all = bs.filter(b => b.dataset[attr]).length, paint = () => bs.forEach(b => { const v = b.dataset[attr]; b.setAttribute("aria-pressed", v ? F[attr].includes(v) : !F[attr].length); });
    bs.forEach(b => b.onclick = () => { const v = b.dataset[attr], c = F[attr]; F[attr] = !v ? [] : c.includes(v) ? c.filter(x => x !== v) : [...c, v]; if (attr === "pos" && F[attr].length === all) F[attr] = []; paint(); then(); }); paint();
  }
  const many = n => { document.getElementById("count").textContent = `${n} player${n === 1 ? "" : "s"}`; };

  // ---------------- prospects: one table for this class and every past one. Simple = who he is, his Score and where it disagrees; Detailed = the stats behind it
  const BD = window.BOARDS, NB = Object.keys(BD.p).length;   // our consensus of public boards (py/consensus.py)
  const YEARS = [...new Set(PAST.map(p => p.draft))].sort((a, b) => b - a), F0 = () => ({ find: "", pos: [], cls: [], school: "", min: 0, away: true }), F = { ...F0(), yr: "2027", view: "simple", as: "val", cmp: [] };
  // Score rank and market rank inside a class, both counted among the players who have a Score. gap: places the Score has him above (+) or below (−) the market
  [P, ...YEARS.map(y => OLD.filter(p => p.draft === y))].forEach(L => { const S1 = L.filter(p => p.score != null), at = f => new Map(S1.slice().sort(f).map((p, i) => [p, i + 1])), a = at((x, y) => y.score - x.score), b = at((x, y) => x.past ? x.pick - y.pick : x.rank - y.rank);
    S1.forEach(p => { p.srank = a.get(p); p.gap = b.get(p) - a.get(p); }); });
  const now27 = () => F.yr === "2027", schools = [...new Set(P.map(p => p.sid).filter(Boolean))].sort((a, b) => SCH[a].short.localeCompare(SCH[b].short));
  // the stats in the Detailed view: [key, heading, better: 1 high, -1 low, 0 neither, explanation]
  const DS = [["usg", "USG%", 0, "Share of team possessions used while on court."], ["ts", "TS%", 1, "Scoring efficiency: twos, threes and free throws."], ["rim_pct", "Rim%", 1, "Field goal percentage at the rim."], ["tp_pct", "3P%", 1, "Three-point percentage."], ["tpar", "3PAr", 0, "Three-point attempt rate: share of shots that are threes."], ["ft_pct", "FT%", 1, "Free throw percentage."], ["ast_pct", "AST%", 1, "Share of teammates' makes assisted while on court."], ["tov_pct", "TOV%", -1, "Turnovers per 100 plays finished."], ["oreb_pct", "ORB%", 1, "Share of available offensive rebounds, on court."], ["dreb_pct", "DRB%", 1, "Share of available defensive rebounds, on court."], ["stl_pct", "STL%", 1, "Steals per 100 opponent possessions."], ["blk_pct", "BLK%", 1, "Share of opponent twos blocked, on court."]];
  // percentile among players at his position: this class for a prospect, every past pick for a past one. High is always good
  const PC = new Map(), pctOf = (p, k, dir) => { if (p[k] == null || p.min == null) return null; const id = (p.past ? "a" : "b") + p.grp + k; let v = PC.get(id); if (!v) PC.set(id, v = (p.past ? PAST : P).filter(x => x.grp === p.grp && x[k] != null && x.min != null).map(x => x[k])); return v.length < 5 ? null : Math.max(1, Math.min(99, Math.round(100 * v.filter(x => dir < 0 ? x > p[k] : x < p[k]).length / (v.length - 1)))); };
  // a shooting percentage on fewer than 30 attempts is not coloured
  const fewAtt = (p, k) => { const a = !p.past && k in { tp_pct: 1, ft_pct: 1 } && ((window.EXTRA || {})[p.id] || {}).att; const n = a && a[k === "tp_pct" ? "tp" : "ft"]; return !!n && n[1] < 30; };
  const shade = (q, dir) => q == null || !dir ? "" : q >= 75 ? "pos" : q <= 25 ? "neg" : "";
  const TICKW = 76;
  const BL = List({
    fit: () => F.view === "full" && !phone.matches, sort: "shown", dir: 1, tie: (a, b) => a.past ? a.draft === b.draft ? a.pick - b.pick : b.draft - a.draft : a.rank - b.rank, wipe: () => { Object.assign(F, F0()); board(); }, count: many,
    rows: () => { const f = fold(F.find.trim()), full = F.view === "full"; return (now27() ? P : F.yr === "past" ? OLD : OLD.filter(p => p.draft === +F.yr)).filter(p => (!F.pos.length || F.pos.includes(p.grp)) && (!f || fold(p.name + " " + (p.school || "")).includes(f)) && (!full || (!F.min || (p.min ?? 0) >= F.min) && (!now27() || (F.away || p.college) && (!F.cls.length || F.cls.includes(p.cls)) && (!F.school || p.sid === F.school)))); },
    cols: () => {
      const sm = phone.matches, full = F.view === "full", n = now27(), ht = { k: "ht", l: "Ht", w: 58, c: "l", get: p => htIn(p.ht), h: p => esc(p.ht ?? "–") }, min = { k: "min", l: "Min", w: 70, t: TIP.min, h: p => p.min ?? "–" };
      const state = p => p.past ? "" : !p.college ? "overseas" : p.min == null ? "no games" : small(p) ? "small sample" : "";
      const first = n ? [{ k: "shown", l: "#", w: 50, pw: 44, up: 1, t: `Big board: average of ${BD.src.length} public boards and mock drafts, ${fmtDate(BD.src.map(s => s.date).sort()[0])} to ${fmtDate(BD.src.map(s => s.date).sort().pop())}. Sources are on How it works.`, get: p => p.rank, h: p => p.rank }] : sm ? [] : [...(F.yr === "past" ? [{ k: "draft", l: "Draft", w: 64, h: p => p.draft }] : []), { k: "pick", l: "Pick", w: 58, up: 1, h: p => p.pick }];
      const who = nameCol(p => p.past ? sm ? `${p.draft}, pick ${p.pick}` : p.nba && p.nba.team ? esc(p.nba.team) : p.ov ? p.nba ? "Overseas" : "Overseas, no NBA minutes" : p.nba ? "Not on an NBA roster" : "No NBA minutes" : sm ? `${esc(p.school)}, ${state(p) || esc(p.pos)}` : [esc(p.role.split(" · ")[0]), state(p)].filter(Boolean).join(", "));
      const gap = { k: "gap", l: n ? "v board" : "v pick", w: 92, pw: 76, t: n ? "Places the Score ranks him above (+) or below (−) the big board, among players with a Score." : "Places the Score ranks him above (+) or below (−) his draft position, among scored players in his class.", tone: 1, h: p => p.gap == null ? "–" : p.gap ? sg(p.gap, 0) : "0" };
      const nba = n ? [] : [{ ...num("ar3", full && !sm ? "3-yr RAPM" : "Peak 3-yr RAPM", 126), pw: 112, h: p => act3(p) }];
      const stat = DS.map(([k, l, dir, t]) => ({ k: "d_" + k, l, w: 70, t: `${t}${F.as === "pct" ? ` Percentile at his position${dir < 0 ? ", high = few" : ""}.` : ""}`, get: p => F.as === "pct" ? pctOf(p, k, dir) : p[k], h: p => { const q = pctOf(p, k, dir), v = F.as === "pct" ? q : p[k]; return v == null ? "–" : `<span class="${small(p) ? "" : fewAtt(p, k) ? "dim" : shade(q, dir)}">${F.as === "pct" ? v : fx(v)}</span>`; } }));
      const bpm = [COL.bpm, COL.bpm_aa, COL.obpm_aa, COL.dbpm_aa].map(c => ({ ...c, tone: 0, h: p => `<span class="${small(p) ? "" : shade(pctOf(p, c.k, 1), 1)}">${sg(p[c.k])}</span>` }));
      const cmp = n && !sm ? [{ k: "cmp", l: "Compare", w: TICKW, c: "l", get: p => F.cmp.includes(p.key) ? 0 : 1, up: 1, h: p => `<button type="button" class="ctick" data-cmp="${p.key}" aria-pressed="${F.cmp.includes(p.key)}" aria-label="Compare ${esc(p.name)}">${I.check}</button>` }] : [];
      if (sm) return [...first, who, COL.score, COL.score2, gap, COL.star, COL.bust, ...nba, ...(full ? [...bpm, ...stat, min] : []), COL.age, ht, COL.pos];
      return [...cmp, ...first, who, { ...COL.school, w: n ? 150 : 132 }, { ...COL.pos, w: 66 }, ht, COL.age, { ...COL.score, w: 68 }, { ...COL.score2, w: 74 }, ...nba.map(c => ({ ...c, w: 112 })), { ...gap, w: n ? 78 : 64 }, COL.star, COL.bust, ...(full ? [...bpm, ...stat, min] : [])];
    }
  });
  const GK = { guard: "guards", wing: "forwards", big: "bigs" }, boardKey = () => now27() ? "board" : "board/" + F.yr;
  // the players ticked for Compare: a card with their main numbers side by side. The better number is gold; for Bust, lower is better
  const H2H = [["Score", "score", sc, 100], ["bScore", "score2", sc, 100], ["Star chance", "star2", v => Math.round(v) + "%", 100], ["Bust chance", "bust2", v => Math.round(v) + "%", 100, 1], ["BPM+", "bpm_aa_p", sg, 16], ["True shooting", "ts", v => fx(v), 80]];
  let shut = false, had = [];
  function tray() {
    const b = document.getElementById("tray"); if (!b) return; const L = F.cmp.map(k => byAddr.get(k)).filter(Boolean), n = L.length; b.hidden = !n || !now27(); if (b.hidden) { had = []; b.innerHTML = ""; return; }
    const pic = p => { const u = face(p)[0]; return `<span class="pic"><i>${esc(p.name.split(" ").map(w => w[0]).slice(0, 2).join(""))}</i>${u ? `<img src="${u}" alt="" data-pic="face">` : ""}</span>`; };
    const row = ([l, k, f, max, low]) => {
      const V = L.map(p => p[k] ?? null), T = V.map(v => v == null ? "–" : f(v)), ok = V.filter(v => v != null), top = ok.length > 1 && new Set(T.filter((t, i) => V[i] != null)).size > 1 ? f((low ? Math.min : Math.max)(...ok)) : null;
      return `<tr><th scope="row">${l}</th>${V.map((v, i) => `<td${v != null && T[i] === top ? ` class="best"` : ""}><span>${T[i]}</span><i><u style="width:${v == null ? 0 : Math.max(3, Math.min(100, v / max * 100))}%"></u></i></td>`).join("")}</tr>`;
    };
    b.style.setProperty("--n", Math.max(2, n));
    b.innerHTML = `<div class="heads"><span></span>${L.map(p => `<div class="slot${had.includes(p.key) ? "" : " in"}">${pic(p)}<p><b>${nm(p.name)}</b><small>${esc(p.school || "")}</small></p><button type="button" class="off" data-off="${p.key}" aria-label="Remove ${esc(p.name)}">${I.x}</button></div>`).join("")}${n < 2 ? `<div class="slot none"><span class="pic"><i>?</i></span><p>Tick another player</p></div>` : ""}</div>
      ${n > 1 && !shut ? `<table>${H2H.map(row).join("")}</table>` : ""}<footer>${n > 1 ? `<button type="button" class="link" id="traymin" aria-expanded="${!shut}">${shut ? "Show stats" : "Hide stats"}</button>` : ""}<button type="button" class="link" id="trayx">Clear</button>${n > 1 ? `<a class="ctl go" href="#/scout/compare/${L.map(p => fold(p.name).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")).join("+")}">Full comparison</a>` : ""}</footer>`;
    had = L.map(p => p.key);
    const set = v => { F.cmp = v; document.querySelectorAll("[data-cmp]").forEach(x => x.setAttribute("aria-pressed", v.includes(x.dataset.cmp))); tray(); };
    document.getElementById("trayx").onclick = () => set([]); b.querySelectorAll("[data-off]").forEach(x => x.onclick = () => set(F.cmp.filter(k => k !== x.dataset.off)));
    const m = document.getElementById("traymin"); if (m) m.onclick = () => { shut = !shut; tray(); document.getElementById("traymin").focus({ preventScroll: true }); };
  }
  function board() {
    const el = id => document.getElementById(id), go = () => BL.draw(1), base = () => { BL.sort = now27() ? "shown" : F.yr === "past" ? "score" : "pick"; BL.dir = F.yr === "past" ? -1 : 1; };
    if (!BL.for || BL.for !== F.yr) { BL.for = F.yr; base(); }
    app.innerHTML = `${head(now27() ? "board" : "pool", `${now27() ? `${phone.matches ? "Games" : "2027 class, games"} through ${fmtDate(M.through)}` : `${F.yr === "past" ? `Picks since ${FIRST}` : `${F.yr} draft`}, scored on what they did before the draft`}. <a href="#/about">How the Score works</a>`)}
      <div class="toolbar">${dd("yr", "Class", [...(now27() ? [["2027", "2027 class"]] : []), ["past", "All past classes"], ...YEARS.map(y => [y, `${y} draft`])], F.yr)}${field("find", F.find, "Player or school")}${posSeg}
        <div class="seg" role="group" aria-label="Detail">${[["simple", "Simple"], ["full", "Detailed"]].map(([k, l]) => `<button type="button" class="ctl" data-view="${k}" aria-pressed="${F.view === k}">${l}</button>`).join("")}</div>
        <span class="count" id="count" role="status"></span></div>
      <div class="toolbar more" id="more"${F.view === "full" ? "" : " hidden"}>
        <div class="seg" role="group" aria-label="Show stats as">${[["val", "Values"], ["pct", "Percentiles"]].map(([k, l]) => `<button type="button" class="ctl" data-as="${k}" aria-pressed="${F.as === k}">${l}</button>`).join("")}</div>
        ${now27() ? `<div class="sq" role="group" aria-label="Class year">${YRS.map(([k, l, t]) => `<button type="button" class="ctl" data-cls="${k}" aria-label="${t}" title="${t}">${l}</button>`).join("")}</div>
        <div class="dd sgrid" data-dd="school"><button type="button" class="ctl dd-btn" aria-haspopup="listbox" aria-expanded="false"><span class="cur"></span>${I.chev}</button><button type="button" class="clear" aria-label="Back to all schools">${I.x}</button>
          <div class="dd-menu" role="listbox" aria-label="School"><button type="button" class="every" role="option" data-v="">All schools</button>${schools.map(i => `<button type="button" role="option" data-v="${i}" aria-label="${esc(SCH[i].short)}">${mark(i, 1)}<small>${esc(SCH[i].short)}</small></button>`).join("")}</div></div>
        ${dd("min", "Minutes", [[0, "All minutes"], [200, "200+ minutes"], [350, "350+ minutes"]], F.min)}
        <button type="button" class="ctl" id="away" aria-pressed="${!F.away}">Hide overseas</button>` : ""}
        <small class="key">Stats: green = top quarter at the position, red = bottom quarter, grey = under 30 attempts.</small></div>
      <div class="sheet" id="list"></div><div class="tray" id="tray" role="region" aria-label="Players to compare" hidden></div>`;
    el("find").oninput = e => { F.find = e.target.value; go(); }; pick("pos", F, go);
    DDH.yr = v => { if ((v === "2027") !== now27()) { location.hash = v === "2027" ? "#/board" : "#/board/" + v; return; } F.yr = v; Object.assign(F, { cls: [], school: "", min: 0, away: true }); history.replaceState(history.state, "", "#/" + boardKey()); at = location.hash; lastPage = boardKey(); board(); hall().scrollTop = 0; app.querySelector('[data-dd="yr"] .dd-btn').focus({ preventScroll: true }); };
    app.querySelectorAll("[data-view]").forEach(b => b.onclick = () => { if (F.view === b.dataset.view) return; F.view = b.dataset.view; app.querySelectorAll("[data-view]").forEach(x => x.setAttribute("aria-pressed", x === b)); el("more").hidden = F.view !== "full"; WALL.wide(now27() ? "board" : "pool", F.view === "full"); hall().scrollLeft = 0; if (!BL.cols().some(c => c.k === BL.sort)) base(); BL.mount(); });
    app.querySelectorAll("[data-as]").forEach(b => b.onclick = () => { if (F.as === b.dataset.as) return; F.as = b.dataset.as; app.querySelectorAll("[data-as]").forEach(x => x.setAttribute("aria-pressed", x === b)); BL.mount(); });
    if (now27()) {
      pick("cls", F, go); DDH.min = v => { F.min = +v; setDD("min", v); go(); };
      const g = app.querySelector(".sgrid"), paint = () => { g.classList.toggle("has", !!F.school); g.querySelector(".cur").innerHTML = F.school ? mark(F.school) + esc(SCH[F.school].short) : "All schools"; g.querySelectorAll(".dd-menu button").forEach(b => b.setAttribute("aria-selected", b.dataset.v === F.school)); };
      DDH.school = v => { F.school = v; paint(); go(); }; g.querySelector(".clear").onclick = () => { DDH.school(""); g.querySelector(".dd-btn").focus({ preventScroll: true }); }; paint();
      el("away").onclick = e => { F.away = !F.away; e.currentTarget.setAttribute("aria-pressed", !F.away); go(); };
    }
    const mount = BL.mount0 = BL.mount0 || BL.mount; BL.mount = () => { mount(); const tb = el("rows"), open = tb.onclick; tb.onclick = e => { const c = e.target.closest("td, th"), b = c && c.cellIndex < 2 && c.parentNode.querySelector("[data-cmp]"); if (!b) return open(e);   /* the whole tick cell and the number beside it, so a near miss never opens the profile */ const k = b.dataset.cmp; F.cmp = F.cmp.includes(k) ? F.cmp.filter(x => x !== k) : [...F.cmp, k].slice(-4); tb.querySelectorAll("[data-cmp]").forEach(x => x.setAttribute("aria-pressed", F.cmp.includes(x.dataset.cmp))); tray(); }; };
    BL.mount(); tray(); WALL.wide(now27() ? "board" : "pool", F.view === "full");
  }

  // ---------------- scouting: separate pages, one file each in pages/, joined into scouting.js by py/bundle_pages.py
  const PG = (window.PAGES || []).filter(g => g.k !== "shots").sort((a, b) => a.order - b.order), pgOf = k => PG.find(x => x.k === k);
  const KIT = { P, PAST, M, esc, sg, fx, cls, tl, nm, ageOf, small, fold, mark, sc, List, COL, nameCol, field, posSeg, pick, dd, DDH, setDD, glide, move, phone, calm, face, fmtDate, GN, nth, R3, RT, BANDS, bandName, get app() { return app; }, byId: i => P.find(p => p.id === String(i)), get list() { return list; } };
  function scout(k, sub) {
    const g = pgOf(k); app.innerHTML = `${head(g.k, "")}<div class="pg pg-${g.k}" id="pg"></div>`; g.render(KIT, document.getElementById("pg"), sub || "");
  }

  // ---------------- profile
  // [key, label, 1 higher is better / -1 lower is better / 0 neither, explanation, unit]
  const STATS = [
    ["Shooting", [["usg", "Usage", 0, "Share of team possessions used while on court."], ["ts", "True shooting", 1, "Scoring efficiency: twos, threes and free throws."], ["rim_pct", "Rim FG%", 1], ["mid_pct", "Mid FG%", 1, "Twos away from the rim."], ["tp_pct", "3P%", 1], ["ft_pct", "FT%", 1]]],
    ["Shot selection", [["rim_rate", "Rim rate", 0, "Share of shots at the rim."], ["mid_rate", "Mid rate", 0, "Share of shots that are other twos."], ["tpar", "3PA rate", 0, "Share of shots that are threes."], ["tpa100", "3PA per 100", 0, "Threes attempted per 100 team possessions.", ""], ["ftr", "FT rate", 1, "Free throws attempted per 100 shots.", ""], ["unast_pct", "Unassisted", 0, "Share of made shots without an assist."], ["dunk40", "Dunks per 40", 0, "", ""]]],
    ["Role and defence", [["ast_pct", "Assists", 1, "Share of teammates' makes assisted while on court."], ["tov_pct", "Turnovers", -1, "Turnovers per 100 plays finished. High percentile = few."], ["oreb_pct", "Off. rebounds", 1, "Share of available offensive rebounds, on court."], ["dreb_pct", "Def. rebounds", 1, "Share of available defensive rebounds, on court."], ["stl_pct", "Steals", 1, "Steals per 100 opponent possessions."], ["blk_pct", "Blocks", 1, "Share of opponent twos blocked, on court."], ["pf40", "Fouls per 40", -1, "High percentile = few.", ""]]]];
  const pools = new Map(), poolOf = (id, f) => { let L = pools.get(id); if (!L) pools.set(id, L = f()); return L; };
  // every past pick's score as a line on the scale
  let lines = ""; const scale = () => lines || (lines = [...new Set(PAST.map(p => p.score).filter(x => x != null).map(x => Math.round(x * 5) / 5))].map(x => `M${(x * 10).toFixed(0)} 0V30`).join(""));
  const bars = (W, d) => { const mx = Math.max(.01, ...W.map(w => Math.abs(w.v))); return `<table class="why"><tbody>${W.map(w => `<tr><td>${esc(w.label)}</td><td class="bar"><span><i class="${w.v < 0 ? "dn" : "up"}" style="width:${50 * Math.abs(w.v) / mx}%"></i></span></td><td class="r ${cls(w.v)}">${sg(w.v, d)}</td></tr>`).join("")}</tbody></table>`; };
  const EX = window.EXTRA || {};
  const strong = x => x && x.top ? `<section><h2>${tl("Top-75 opponents", "Games against the 75 best Division I teams. Small sample, rough check only.")}</h2><table class="mini"><thead><tr><th></th><th class="r">${x.top.g} games</th><th class="r">All ${x.all.g}</th></tr></thead><tbody>${[["Minutes", "min", 0], ["True shooting", "ts", 1, "%"], ["Points per 40", "pts", 1], ["Rebounds per 40", "reb", 1], ["Assists per 40", "ast", 1], ["Turnovers per 40", "tov", 1]].map(([l, k, d, u = ""]) => `<tr><td>${l}</td>${[x.top[k], x.all[k]].map((v, i) => `<td class="r${i ? " dim" : ""}">${v == null ? "–" : fx(v, d) + u}</td>`).join("")}</tr>`).join("")}</tbody></table></section>` : "";
  // ---------------- an overseas player's competitions and games (intl.js), and his Score (intlscore.js)
  const f1 = v => v == null ? "–" : fx(v), pc = v => v == null ? "–" : fx(v) + "%";
  // a past overseas pick: his Score set without him, and what it was made from
  function pastOver(p) {
    return `<section class="score"><h2>${tl("Score", TIP.score)} <small class="prelim">Overseas, a rough guide</small></h2>
        <div class="ruler"><span class="flag" style="left:clamp(31px, ${p.score}%, calc(100% - 31px))">${sc(p.score)}</span><svg viewBox="0 0 1000 30" preserveAspectRatio="none" aria-hidden="true"><path d="${scale()}" vector-effect="non-scaling-stroke"/></svg><i style="left:${p.score}%"></i></div><div class="axis" aria-hidden="true"><span>0</span><span>25</span><span>50</span><span>75</span><span>100</span></div>
        <table class="mini two"><thead><tr><th></th><th class="r">Score</th><th class="r">${tl("Projected", TIP.r3)}</th></tr></thead><tbody><tr><td>Stats only</td><td class="r"><b>${sc(p.score)}</b></td><td class="r">${sg(p.r3)}</td></tr><tr><td>${tl("bScore", TIP.score2)}</td><td class="r"><b>${sc(p.score2)}</b></td><td class="r">${sg(p.p2)}</td></tr></tbody></table>
        <p>From ${p.omin.toLocaleString()} minutes before the draft: ${esc(p.lg)}. Adjusted for level of competition.${p.board ? ` Pre-draft big board: ${p.board}.` : ""}</p></section>
      <section><h2>Before the draft</h2><dl class="line">${[[p.g, "games"], [fx(p.mpg), "MPG"], [fx(p.ppg), "PPG"], [fx(p.rpg), "RPG"], [fx(p.apg), "APG"]].map(([v, l]) => `<div><dt>${l}</dt><dd>${v}</dd></div>`).join("")}</dl></section>`;
  }
  function overseas(p, X) {
    const S = X.s, m = mainRow(X), tb = (H, R, c = "") => `<div class="scroll"><table class="log ${c}"><thead><tr>${H.map((h, i) => `<th class="${i ? "r" : ""}">${h}</th>`).join("")}</tr></thead><tbody>${R.join("")}</tbody></table></div>`;
    const td = (v, i) => `<td class="${i ? "r" : ""}">${v}</td>`, rows = f => S.filter(s => f(s).slice(+(f(s)[0] === (s.g ?? "–"))).some(v => v !== "–")).map((s, i, S) => `<tr class="${i && S[i - 1].season !== s.season ? "yr" : ""}">${[`${esc(s.season)} <span class="dim">${esc(s.team || "")}, ${esc(s.league || "")}</span>`, ...f(s)].map(td).join("")}</tr>`), of = (s, k) => s.sh[k] == null ? "–" : `${fx(s.sh[k])}${s.n[k] ? `<small class="dim"> ${s.n[k][0]}-${s.n[k][1]}</small>` : ""}`;
    const any = (o, ks) => S.some(s => ks.some(k => s[o][k] != null)), A = [["usg", "USG%"], ["ast", "AST%"], ["oreb", "ORB%"], ["dreb", "DRB%"], ["stl", "STL%"], ["blk", "BLK%"]].filter(a => any("adv", [a[0]]));
    return `${p.os ? `<section class="score"><h2>${tl("Score", TIP.score)} <small class="prelim">Overseas, less certain</small></h2>
        <div class="ruler"><span class="flag" style="left:clamp(31px, ${p.score}%, calc(100% - 31px))">${sc(p.score)}</span><svg viewBox="0 0 1000 30" preserveAspectRatio="none" aria-hidden="true"><path d="${scale()}" vector-effect="non-scaling-stroke"/></svg><i style="left:${p.score}%"></i></div><div class="axis" aria-hidden="true"><span>0</span><span>25</span><span>50</span><span>75</span><span>100</span></div>
        <table class="mini two"><thead><tr><th></th><th class="r">Score</th><th class="r">${tl("Projected", TIP.r3)}</th><th class="r">${tl("Range", "Four in five past overseas picks landed inside a range this wide. Peak three-year RAPM.")}</th></tr></thead><tbody><tr><td>Stats only</td><td class="r"><b>${sc(p.score)}</b></td><td class="r">${sg(p.r3)}</td><td class="r">${sg(p.lo)} to ${sg(p.hi)}</td></tr><tr><td>${tl("bScore", TIP.score2)}</td><td class="r"><b>${sc(p.score2)}</b></td><td class="r">${sg(p.p2)}</td><td class="r"></td></tr></tbody></table>
        <p>From ${p.os.min} club minutes: ${esc(p.os.lg)}. Adjusted for level of competition: ${p.os.lev >= .3 ? "his games were harder than the EuroCup" : p.os.lev > -.15 ? "about EuroCup level" : "easier than the EuroCup"}. Checked on ${IS.n} past overseas picks (rank r ${fx(IS.rank, 2)}).</p></section>` : `<p class="note">No Score: under 100 minutes of senior club basketball.</p>`}${m ? `<section><h2>${esc(m.season)}, ${esc(m.league)}</h2><dl class="line">${[[m.g, "games"], [m.min == null ? null : m.min.toLocaleString(), "minutes"], [m.pg.min, "MPG"], [m.pg.pts, "PPG"], [m.pg.reb, "RPG"], [m.pg.ast, "APG"], [m.sh.ts, "TS%"], [m.adv.usg, "USG%"]].filter(x => x[0] != null).map(([v, l]) => `<div><dt>${l}</dt><dd>${typeof v === "number" && !["games"].includes(l) ? fx(v) : v}</dd></div>`).join("")}</dl></section>
      <section><h2>Per game</h2>${tb(["Season", "G", "Min", "Pts", "Reb", "Ast", "Stl", "Blk", "TO", "PF"], rows(s => [s.g ?? "–", ...["min", "pts", "reb", "ast", "stl", "blk", "tov", "pf"].map(k => f1(s.pg[k]))]))}</section>
      <section><h2>Shooting</h2>${tb(["Season", "2P%", "3P%", "FT%", "TS%", "3PA rate", "FT rate", "TOV%"], rows(s => [of(s, "p2"), of(s, "p3"), of(s, "ft"), f1(s.sh.ts), f1(s.sh.tpar), f1(s.sh.ftr), f1(s.sh.tovp)]))}</section>
      <section><h2>Per 40 minutes</h2>${tb(["Season", "Pts", "ORB", "DRB", "Reb", "Ast", "Stl", "Blk", "TO", "PF", ...A.map(a => a[1])], rows(s => [...["pts", "oreb", "dreb", "reb", "ast", "stl", "blk", "tov", "pf"].map(k => f1(s.p40[k])), ...A.map(a => f1(s.adv[a[0]]))]))}</section>` : ""}
      ${X.log.length ? `<section><h2>Games</h2>${tb(["Date", "Opponent", "Competition", "Result", "Min", "Pts", "FG", "3P", "FT", "Reb", "Ast", "Stl", "Blk", "TO"], X.log.slice().reverse().map(x => { const sh = (a, b) => x[a] == null ? "–" : `${x[a]}-${x[b]}`; return `<tr>${[fmtDate(x.d), `${x.h === -1 ? "at " : ""}${esc(x.opp || "")}`, esc(x.league || ""), x.us == null || x.them == null ? "–" : `${+x.us > +x.them ? "W" : "L"} ${x.us}-${x.them}`, Math.round(x.min), x.pts ?? "–", sh("fgm", "fga"), sh("tpm", "tpa"), sh("ftm", "fta"), ...["reb", "ast", "stl", "blk", "tov"].map(k => x[k] ?? "–")].map((v, i) => `<td class="${i > 3 ? "r" : ""}">${v}</td>`).join("")}</tr>`; }), "intl")}</section>` : ""}`;
  }
  // the past picks with the nearest college stat line (pages/_comps.js)
  // his main competition: the one with most minutes this season, or the season before if he has hardly played
  const mins = s => s.min ?? s.g * (s.pg.min || 0), mainRow = X => { const L = X.s.filter(s => mins(s)), yr = [...new Set(L.map(s => s.season).filter(y => y.includes("-")))].sort().reverse(); for (const y of yr) { const m = L.filter(s => s.season === y).sort((a, b) => mins(b) - mins(a))[0]; if (mins(m) >= 100) return m; } return L[0]; };
  // his main competition, in the terms the match uses
  function boxLine(AB) {
    const s = AB && mainRow(AB), min = s && mins(s); if (!min) return null; const o = { from: `${s.season} ${s.league}`, min, mpg: s.pg.min };
    const add = (k, v) => { if (v != null) o[k] = v; }; [["pts40", "pts"], ["reb40", "reb"], ["ast40", "ast"], ["stl40", "stl"], ["blk40", "blk"], ["pf40", "pf"]].forEach(([k, q]) => add(k, s.p40[q])); [["ts", "ts"], ["ftr", "ftr"], ["tpar", "tpar"], ["tp_pct", "p3"], ["ft_pct", "ft"], ["tov_pct", "tovp"]].forEach(([k, q]) => add(k, s.sh[q])); if (s.n.fg) o.fga = s.n.fg[1]; return o;
  }
  function comps(p, AB) {
    const ls = (EX[p.id] || {}).last, own = boxLine(AB), C = !p.past && window.COMPS && window.COMPS(KIT, AB && !p.ht ? { ...p, ht: AB.ht } : p, ls, own); if (!C) return p.past || !window.COMPS ? "" : `<section class="comp"><h2>NBA comparison</h2><p class="dim">No stats to compare yet.</p></section>`;
    const note = C.basis === "last" ? `On last season, ${esc(ls.school)}.` : C.basis === "abroad" ? `On ${esc(own.from)} stats, not adjusted for league.` : small(p) ? `Small sample: ${p.min} minutes.` : "";
    return `<section class="comp"><h2>${tl("NBA comparison", "Nearest last college season among 2016 to 2025 picks who have played in the NBA. Stats, age and height, equal weights. Style and production match, not a projection.")}</h2>${note ? `<p class="dim">${note}</p>` : ""}
      <ol class="near">${C.list.slice(0, 3).map(([x, v]) => `<li><a href="#/${x.key}">${nm(x.name)}</a><p>${esc(x.p.school)}, ${x.p.draft} pick ${x.p.pick}</p><dl><div><dt>${tl("Similarity", "100 = identical stat line, 50 = a typical pair of picks.")}</dt><dd>${Math.round(v)}</dd></div>${A3 ? `<div><dt>${tl("Peak 3-yr RAPM", TIP.ar3)}</dt><dd class="${cls(x.p.ar3)}">${act3(x.p)}</dd></div>` : ""}</dl></li>`).join("")}</ol></section>`;
  }
  // best and worst percentiles at his position. Percentages on under 30 attempts are left out, and only one of two stats that measure the same thing is shown
  const TWIN = { rim_pct: "ts", mid_pct: "ts", tp_pct: "ts", ts: "ts", oreb_pct: "reb", dreb_pct: "reb" };
  function skills(p, pct, ex) {
    const who = `Percentile among ${p.past ? `drafted ${GN[p.grp]} since ${FIRST}` : `${GN[p.grp]} in this class`}`, wrap = b => `<section class="skills"><h2>${tl("Strengths and weaknesses", `${who}. Strength: 70th or higher. Weakness: 30th or lower.`)}</h2>${b}</section>`;
    if (p.min < M.small) return wrap(`<p class="dim">Not shown under ${M.small} minutes.</p>`);
    const Q = window.STATKIT, r = Q && Q.load(KIT).find(x => x.key === p.key), att = k => { const a = ex && ex.att && ex.att[{ tp_pct: "tp", ft_pct: "ft" }[k]]; return a ? a[1] : r ? Q.attempts(r, k) : null; };
    const L = STATS.flatMap(g => g[1]).filter(([k, , dir]) => dir && p[k] != null && !(/_pct$/.test(k) && (att(k) ?? 99) < 30)).map(([k, l, dir, t, u = "%"]) => ({ k, l, t, u, q: pct(k, dir) })).filter(x => x.q != null);
    const top = (keep, by) => { const used = new Set(); return L.filter(keep).sort(by).filter(x => { const g = TWIN[x.k] || x.k; return !used.has(g) && used.add(g); }).slice(0, 3); };
    const list = (h, c, R) => `<table class="mini"><thead><tr><th>${h}</th><th class="r"></th><th class="r">Percentile</th></tr></thead><tbody>${R.map(x => `<tr><td>${tl(x.l, x.t)}</td><td class="r">${fx(p[x.k]) + x.u}</td><td class="r ${c}">${nth(x.q)}</td></tr>`).join("") || `<tr><td colspan="3" class="dim">None stands out</td></tr>`}</tbody></table>`;
    return wrap(`<div class="duo">${list("Strengths", "pos", top(x => x.q >= 70, (a, b) => b.q - a.q))}${list("Weaknesses", "neg", top(x => x.q <= 30, (a, b) => a.q - b.q))}</div>`);
  }
  function profile(p) {
    const AB = abroad(p);
    const ex = p.past ? null : EX[p.id], ls = ex && ex.last, few = k => { const a = ex && ex.att && ex.att[k === "tp_pct" ? "tp" : "ft"]; return (k === "tp_pct" || k === "ft_pct") && a ? a : null; };
    const cl = poolOf("c" + (p.past ? p.draft : 2027), () => (p.past ? PAST.filter(x => x.draft === p.draft) : P).filter(x => x.min != null)), peers = poolOf((p.past ? "a" : "b") + p.grp, () => (p.past ? PAST : P).filter(x => x.min != null && x.grp === p.grp));
    const rank = k => { if (p[k] == null) return "–"; const v = cl.filter(x => x[k] != null); return `${nth(1 + v.filter(x => x[k] > p[k]).length)} of ${v.length}`; };
    const pct = (k, dir) => pctOf(p, k, dir);
    const us = face(p), ini = `<i aria-hidden="true">${esc(initials(p.name))}</i>`;
    const shot = us.length ? `${ini}<img src="${us[0]}"${us[1] ? ` data-next="${us[1]}"` : ""} alt="${esc(p.name)}" decoding="sync" data-pic="face">` : ini;
    const fact = (k, v) => v ? `<div><dt>${k}</dt><dd>${v}</dd></div>` : "";
    const facts = [fact(AB ? "Club" : "School", p.school && `${p.sid ? mark(p.sid) : ""}${esc(p.school)}`), fact("Position", p.pos !== "–" && `${esc(p.pos)}${p.role ? `, ${esc(p.role.replace(/ · /g, ", ").toLowerCase())}` : ""}`), fact("Height", p.ht ? esc(p.ht) : AB && AB.ht && esc(AB.ht)), AB ? fact("Weight", AB.wt && AB.wt + " lb") + fact("Nationality", AB.nat && esc(AB.nat.split(" (")[0])) : "", fact("Age", p.age != null && `${ageOf(p)} on draft night`),
      p.past ? fact("Drafted", `${p.draft}, pick ${p.pick}`) : fact("Class", p.cls), p.past ? "" : fact("Big board", p.rank > NB ? "Not ranked" : "#" + p.rank + (BD.p[p.name] ? `<small class="dim"> ${BD.p[p.name][0]} of ${BD.src.length} boards, ${BD.p[p.name][1] === BD.p[p.name][2] ? "all" : "from"} ${BD.p[p.name][1]}${BD.p[p.name][1] === BD.p[p.name][2] ? "" : " to " + BD.p[p.name][2]}</small>` : "")), p.past || !MY.saved ? "" : fact("My board", "#" + myRank(p) + (MY.tiers.length ? `, ${esc(tName(tierAt(myRank(p) - 1)))}` : ""))].join("");
    const row = (l, k, t, c = "", d = 1) => `<tr class="${c}"><td>${tl(l, t)}</td><td class="r ${cls(p[k])}">${sg(p[k], d)}</td><td class="r dim">${rank(k)}</td></tr>`;
    const inClass = p.past ? `${p.draft} rank` : "Class rank", tbl = (h, body) => `<section><h2>${h}</h2><table class="mini"><thead><tr><th></th><th class="r">Per 100</th><th class="r">${inClass}</th></tr></thead><tbody>${body}</tbody></table></section>`;
    const nba = p.nba, W = (p.why || []).filter(w => w.v != null).slice().sort((a, b) => b.v - a.v), g = (v, l) => `<div><dt>${l}</dt><dd>${v}</dd></div>`;
    const none = !p.past && !p.college ? "Overseas: no college stats, not scored." : p.min == null ? (p.past ? "No college stats: not scored." : "No Division I games this season: not scored.") : p.score == null ? "Too few minutes: not scored." : "";
    const place = p.score == null ? 0 : 1 + cl.filter(x => x.score > p.score).length, EA = SM.early;
    const nbaBox = !p.past ? "" : `<section><h2>NBA</h2>${!nba ? `<p class="dim">No NBA minutes.</p>` : `<table class="mini"><tbody>${A3 ? `
      <tr><td>${tl("Peak 3-year RAPM", TIP.ar3)}</td><td class="r ${cls(p.ar3)}">${p.ar3 == null ? "No window" : act3(p)}</td></tr>${p.r3 == null ? "" : `<tr><td>Projected, stats only</td><td class="r ${cls(p.r3)}">${sg(p.r3)}</td></tr><tr><td>Projected, bScore</td><td class="r ${cls(p.p2)}">${sg(p.p2)}</td></tr>`}` : ""}
      <tr><td>Team</td><td class="r">${esc(nba.team || "–")}</td></tr></tbody></table>`}</section>`;
    const scoreBox = () => `<section class="score"><h2>${tl("Score", TIP.score)} <small class="prelim">Preliminary</small></h2>
        <div class="ruler"><span class="flag" style="left:clamp(31px, ${p.score}%, calc(100% - 31px))">${sc(p.score)}</span><svg viewBox="0 0 1000 30" preserveAspectRatio="none" aria-hidden="true"><path d="${scale()}" vector-effect="non-scaling-stroke"/></svg><i style="left:${p.score}%"></i></div><div class="axis" aria-hidden="true"><span>0</span><span>25</span><span>50</span><span>75</span><span>100</span></div>
        <table class="mini two"><thead><tr><th></th><th class="r">Score</th><th class="r">${tl("Projected", TIP.r3)}</th><th class="r">${tl("Range", "Four in five past picks with projections like this landed inside it. Peak three-year RAPM.")}</th><th class="r">${tl("Star", `Chance of ${sg(SM.r3_good)} or better.`)}</th><th class="r">${tl("Bust", `Chance of below ${sg(SM.bust)}, never sticking included.`)}</th></tr></thead><tbody>
          <tr><td>Stats only</td><td class="r"><b>${sc(p.score)}</b></td><td class="r">${sg(p.r3)}</td><td class="r">${sg(p.lo)} to ${sg(p.hi)}</td><td class="r">${pc0(p.star)}</td><td class="r">${pc0(p.bust)}</td></tr>
          <tr><td>${tl("bScore", TIP.score2)}</td><td class="r"><b>${sc(p.score2)}</b></td><td class="r">${sg(p.p2)}</td><td class="r">${sg(p.lo2)} to ${sg(p.hi2)}</td><td class="r">${pc0(p.star2)}</td><td class="r">${pc0(p.bust2)}</td></tr></tbody></table>
        <p>${p.past ? `Score rank ${place} in the ${p.draft} class, pick ${p.pick}${p.board ? `, big board ${p.board}` : ""}.` : `Score rank ${place}, ${p.rank > NB ? "not on the big board" : `big board ${p.rank}`}.`}${small(p) ? ` Small sample: ${p.min} minutes.` : ""}${p.season ? ` Season scored: ${season(p.season)}.` : ""}${!p.past && EA && EA.miss && +M.through.slice(5, 7) === 12 ? ` December scores typically move ${fx(EA.miss, 0)} points by April.` : ""} <a href="#/about">How the Score works</a></p></section>`;
    const statBox = () => `<section class="season"><h2>${p.past ? "Last college season" : "This season"}</h2>${ls ? `<p class="dim">Last season: ${ls.g} games, ${ls.min.toLocaleString()} minutes, ${esc(ls.school)}</p>` : ""}<dl class="line">${g(p.g ?? "–", "games")}${g(p.min.toLocaleString(), "minutes")}${g(fx(p.mpg), "minutes per game")}${g(fx(p.ppg), "points")}${g(fx(p.rpg), "rebounds")}${g(fx(p.apg), "assists")}${p.sos == null ? "" : g(sg(p.sos), tl("schedule", "Mean opponent strength: points per 100 possessions above an average Division I team."))}</dl>
        <div class="stats">${STATS.map(([h, R]) => `<table class="mini"><thead><tr><th>${h}</th><th class="r">${ls ? "Now" : ""}</th>${ls ? `<th class="r">Last yr</th>` : ""}<th class="r">${ls ? tl("Pctile", `Percentile among ${GN[p.grp]} in this class.`) : `Percentile, ${GN[p.grp]}`}</th></tr></thead><tbody>${R.map(([k, l, dir, t, u = "%"]) => { const q = pct(k, dir), a = few(k); return `<tr><td>${tl(l, t)}${a ? `<small class="dim"> ${a[0]} of ${a[1]}</small>` : ""}</td><td class="r">${p[k] == null ? "–" : fx(p[k]) + u}</td>${ls ? `<td class="r dim">${ls.s[k] == null ? "–" : fx(ls.s[k]) + u}</td>` : ""}<td class="r ${q == null || !dir || a && a[1] < 30 ? "dim" : q >= 75 ? "pos" : q <= 25 ? "neg" : "dim"}">${q ?? "–"}</td></tr>`; }).join("")}</tbody></table>`).join("")}${strong(ex)}</div></section>`;
    const log = !(p.log || []).length ? "" : `<section><h2>Games</h2><div class="scroll"><table class="log"><thead><tr>${["Date", "Opponent", "Min", "Pts", "FG", "3P", "FT", "Reb", "Ast", "Stl", "Blk", "TO"].map((h, i) => `<th class="${i > 1 ? "r" : ""}">${h}</th>`).join("")}</tr></thead><tbody>${p.log.slice().reverse().map(x => `<tr><td>${fmtDate(x.d)}</td><td>${x.h === -1 ? "at " : ""}${esc(x.opp)}${x.h === 0 ? " (neutral)" : ""}</td>${[x.min ?? "–", x.pts, `${x.fgm}-${x.fga}`, `${x.tpm}-${x.tpa}`, `${x.ftm}-${x.fta}`, x.reb, x.ast, x.stl, x.blk, x.tov].map(v => `<td class="r">${v}</td>`).join("")}</tr>`).join("")}</tbody></table></div></section>`;
    const parts = p.min == null || AB ? "" : (none ? "" : `<div class="cols2">${W.length ? `<section><h2>${tl("Score drivers", "Points of Score added or removed, against the average draftee.")}</h2>${bars(W, 1)}</section>` : ""}
        ${tbl("College BPM", row("Offence", "obpm_p") + row("Defence", "dbpm_p") + row("BPM", "bpm_p", TIP.bpm, "sum") + (ls ? `<tr><td>${tl("Last season's BPM", `${ls.g} games, ${ls.min.toLocaleString()} minutes, ${ls.school}.`)}</td><td class="r ${cls(ls.bpm)}">${sg(ls.bpm)}</td><td></td></tr>` : "") + row("Age adjustment", "age_bonus") + row("Age-adjusted BPM", "bpm_aa_p", TIP.bpm_aa, "sum") + row("Unpadded BPM", "bpm", TIP.bpm_raw))}</div>`) + log;
    const back = from.startsWith("draft") ? "Mock draft" : p.past ? from.startsWith("past/model") ? "Score against the draft" : "Past players" : from.startsWith("scout/") ? (pgOf(from.split("/")[1]) || {}).name || "Prospects" : TT0[from] || "Prospects";
    const map = !p.past && window.SHOTMAP ? window.SHOTMAP(KIT, p) : "", skill = p.min == null || AB ? "" : skills(p, pct, ex);
    WALL.portrait(us, tint(p.sid), esc(initials(p.name)), p.name);
    app.innerHTML = `<article class="profile"><a class="back" href="#/${esc(p.past && !/^(board\/|draft|past\/)/.test(from) ? "board/" + p.draft : from)}">${I.back}${esc(back)}</a>
      <header class="id"><div class="shot${us.length && ready(us[0]) ? " ok" : ""}" style="background:${tint(p.sid)}">${shot}</div>
        <div class="bio"><h1>${nm(p.name)}</h1><dl class="facts">${facts}</dl>${p.past || p.min == null || !pgOf("compare") ? "" : `<a class="ctl cmp" href="#/scout/compare/${p.key}">Compare</a>`}</div></header>
      ${p.ov ? pastOver(p) : AB ? overseas(p, AB) : none ? `<p class="note">${none}</p>` : scoreBox()}
      ${p.past ? `<div class="cols2">${nbaBox}${skill}</div>` : skill}
      ${map ? `<section><h2>Shot chart</h2>${map}</section>` : ""}
      ${p.min == null ? "" : statBox()}
      ${p.ov ? "" : comps(p, AB)}
      ${parts}
      </article>`;
  }

  // ---------------- my board
  // its rows are made once, in a quiet moment, and only reordered after that
  const r1 = v => v == null ? null : Math.round(v * 10) / 10, per = (p, k) => p[k] == null || !p.mpg ? null : r1(p[k] * p.mpg / 40);
  // this season's basic figures, college or overseas: My board and the mock draft
  const basics = p => { const X = abroad(p), s = X && X.s && X.s[0], L = p.log || [];
    return s ? { ppg: s.pg.pts, rpg: s.pg.reb, apg: s.pg.ast, spg: s.pg.stl, bpg: s.pg.blk, tpg: s.pg.tov, g: s.g, mpg: s.pg.min, ts: s.sh.ts, tp: s.sh.p3, ft: s.sh.ft, tpar: s.sh.tpar, ftr: s.sh.ftr, tov: s.sh.tovp, orb: s.adv.oreb, drb: s.adv.dreb, stl: s.adv.stl, blk: s.adv.blk, season: s.season }
      : { ppg: p.ppg, rpg: p.rpg, apg: p.apg, spg: per(p, "stl40"), bpg: per(p, "blk40"), tpg: L.length ? r1(L.reduce((a, x) => a + (x.tov || 0), 0) / L.length) : null, g: p.g, mpg: p.mpg, ts: p.ts, tp: p.tp_pct, ft: p.ft_pct, tpar: p.tpar, ftr: p.ftr, tov: p.tov_pct, orb: p.oreb_pct, drb: p.dreb_pct, stl: p.stl_pct, blk: p.blk_pct }; };
  const MR = new Map();
  function myRows() {
    if (MR.has(phone.matches)) return MR.get(phone.matches); const t = document.createElement("tbody");
    t.innerHTML = MY.order.map((k, i) => { const p = byKey[k], g = basics(p), one = v => v == null ? "–" : v.toFixed(1);
      return `<tr data-k="${esc(k)}"><td class="grip" aria-hidden="true">${I.grip}</td><td class="r"><input class="rankin" type="number" min="1" max="${MY.order.length}" aria-label="Rank for ${esc(p.name)}"></td>
        <td class="who"><a href="#/${p.key}" draggable="false">${nm(p.name)}</a><small>${phone.matches ? esc(p.school) : esc(p.role.split(" · ")[0])}</small></td><td class="sch x">${mark(p.sid, i > 20)}<span>${esc(p.school)}</span></td><td class="x">${esc(p.pos)}</td><td class="x">${esc(p.ht ?? "–")}</td><td class="r x">${ageOf(p)}</td>
        <td class="r c-score">${sc(p.score)}</td><td class="r x c-score">${sc(p.score2)}</td><td class="r x">${one(g.ppg)}</td><td class="r x">${one(g.rpg)}</td><td class="r x">${one(g.apg)}</td>
        <td class="mv"><button type="button" data-d="-1" aria-label="Move ${esc(p.name)} up">${I.up}</button><button type="button" data-d="1" aria-label="Move ${esc(p.name)} down">${I.down}</button></td></tr>`; }).join("");
    return MR.set(phone.matches, new Map([...t.rows].map(r => [r.dataset.k, r]))).get(phone.matches);
  }
  function mine() {
    app.innerHTML = `${head("mine", `<span data-kept>${window.ACCOUNT.where()}</span>`)}
      <div class="toolbar">${field("myfind", MY.find, "Player or school")}<button type="button" class="ctl" id="mytier">Add tier</button><button type="button" class="ctl" id="myimg">Save as image</button><button type="button" class="ctl" id="mysave">Export</button><button type="button" class="ctl" id="myload">Import</button><input type="file" id="myfile" accept=".json,application/json" hidden><span class="count" id="mycount" role="status"></span></div>
      <div class="sheet" id="mylist"><table class="list my"><thead><tr><th class="grip"></th><th class="r rk">Rank</th><th class="who">Player</th><th class="x sch">School</th><th class="x pp">Pos</th><th class="x ss">Ht</th><th class="r x ss">Age</th><th class="r c-score">${tl("Score", TIP.score)}</th><th class="r x c-score">${tl("bScore", TIP.score2)}</th><th class="r x bb">Pts</th><th class="r x bb">Reb</th><th class="r x bb">Ast</th><th class="mv"></th></tr></thead><tbody id="mytb"></tbody></table></div>`;
    const el = id => document.getElementById(id), say = t => { el("mycount").textContent = t; }, tb = el("mytb"), wrap = el("mylist"), rows = myRows();
    let tail = [];   // rows still to come
    // tier headings: rows of their own, made when first needed
    const TR = new Map(), headRow = id => { let r = TR.get(id); if (r) return r; r = document.createElement("tr"); r.className = "tier"; r.dataset.k = id;
      r.innerHTML = `<td class="grip" aria-hidden="true">${I.grip}</td><td class="tn"><input class="tname" maxlength="40" autocomplete="off" spellcheck="false"><span class="upto"><small></small><button type="button" data-e="-1">−</button><input class="tend" type="number" inputmode="numeric" min="1"><button type="button" data-e="1">+</button></span><button type="button" class="tdel">Remove</button></td><td class="mv"><button type="button" data-d="-1">${I.up}</button><button type="button" data-d="1">${I.down}</button></td>`; TR.set(id, r); return r; };
    const span = () => { const n = [...wrap.querySelectorAll("thead th")].filter(x => x.offsetParent).length - 2; TR.forEach(r => { r.cells[1].colSpan = Math.max(1, n); }); };
    const heads = S => MY.tiers.forEach((t, i) => { const r = headRow(t.id), end = MY.tiers[i + 1]?.at ?? MY.order.length, c = end - t.at, inp = r.querySelector(".tname"), at = S.indexOf(t.id), [a, b] = r.querySelectorAll(".mv button"), name = tName(i);
      r.style.transform = ""; r.classList.remove("held", "nudge"); r.classList.toggle("top", !i); inp.placeholder = "Tier " + (i + 1); if (inp.value !== t.name) inp.value = t.name; inp.setAttribute("aria-label", `Name of tier ${i + 1}`); r.querySelector("small").textContent = `Rank ${Math.min(t.at + 1, MY.order.length)} to`;
      const te = r.querySelector(".tend"), [less, more] = r.querySelectorAll("[data-e]"); te.value = Math.max(end, 0); te.max = MY.order.length; te.setAttribute("aria-label", `Last rank in ${name}`); less.disabled = c < 2; more.disabled = end >= MY.order.length; less.setAttribute("aria-label", `One player fewer in ${name}`); more.setAttribute("aria-label", `One player more in ${name}`);
      a.disabled = at <= 1; b.disabled = !i || at === S.length - 1; a.setAttribute("aria-label", `Move the ${name} line up`); b.setAttribute("aria-label", `Move the ${name} line down`); r.querySelector(".tdel").setAttribute("aria-label", `Remove ${name}`); });
    const draw = (flash, first) => {
      const q = fold(MY.find.trim()), n = MY.order.length, S = seqOf(), lead = S.length && isT(S[0]) ? 1 : 0; heads(S);
      const show = MY.order.map((k, i) => { const p = byKey[k], r = rows.get(k), [a, b] = r.querySelectorAll(".mv button");
        r.style.transform = ""; r.classList.remove("held", "flash"); r.querySelector(".rankin").value = i + 1; a.disabled = S[lead] === k; b.disabled = S[S.length - 1] === k;
        return !q || fold(p.name + " " + p.school).includes(q) ? r : null; }).filter(Boolean);
      if (!q) MY.tiers.slice().reverse().forEach(t => show.splice(t.at, 0, TR.get(t.id)));   // a search shows players only
      tail = first ? show.splice(first) : []; const now = [...tb.children]; if (now.length !== show.length || now.some((r, i) => r !== show[i])) tb.replaceChildren(...show);
      if (!show.length) tb.innerHTML = `<tr><td colspan="12" class="none">No players match.</td></tr>`;
      if (flash) rows.has(flash) ? rows.get(flash).classList.add("flash") : TR.get(flash).classList.add("nudge"); span();
    };
    const seen = () => [...tb.children].filter(r => r.dataset.k).map(r => [r.dataset.k, r]);
    const commit = (S, msg, k) => { saveSeq(S); glide(seen, () => draw(k)); say(MY.ok ? typeof msg === "function" ? msg() : msg : "Not saved: browser storage blocked. Use Export."); };
    // put a player or a tier heading at place "to" in the list without it
    const put = (k, to) => { const S = seqOf(), at = S.indexOf(k); if (to === at) return glide(seen, () => draw()); const was = MY.order.indexOf(k); S.splice(at, 1); S.splice(to, 0, k);
      commit(S, () => { if (isT(k)) return `${tName(MY.tiers.findIndex(t => t.id === k))} moved`; const i = MY.order.indexOf(k), t = tierAt(i); return i === was && t >= 0 ? `${k} is now in ${tName(t)}` : `${k} is now #${i + 1}${t >= 0 ? `, ${tName(t)}` : ""}`; }, k); };
    // move player k to a rank: he joins the tier of the player who holds it
    const shift = (k, to) => { const at = MY.order.indexOf(k); to = Math.max(0, Math.min(MY.order.length - 1, to)); if (to === at) return glide(seen, () => draw()); const S = seqOf().filter(x => x !== k); put(k, S.indexOf(MY.order[to]) + (to > at ? 1 : 0)); };
    const keyOf = e => e.target.closest("tr")?.dataset.k, rowOf = k => rows.get(k);
    // where a tier stops. The next tier starts straight after; later ones move only if they have to. Shortening the last tier puts the rest in a new one
    const endTier = (id, v) => { const i = MY.tiers.findIndex(t => t.id === id), T = MY.tiers, n = MY.order.length; v = Math.max(T[i].at + 1, Math.min(n, v));
      if (i === T.length - 1) { if (v < n) T.push({ id: "tier:" + MY.nt++, name: "", at: v }); } else { T[i + 1].at = v; for (let j = i + 2; j < T.length; j++) T[j].at = Math.min(n, Math.max(T[j].at, T[j - 1].at + 1)); }
      commit(seqOf(), () => `${tName(i)} is now ${T[i].at + 1} to ${v}`, id); };
    const dropTier = id => { const i = MY.tiers.findIndex(t => t.id === id), n = tName(i); commit(seqOf().filter(x => x !== id), `${n} removed`); };
    tb.oninput = e => { if (!e.target.matches(".tname")) return; MY.tiers.find(t => t.id === keyOf(e)).name = e.target.value; say(tiersDone(keepTiers()) ? "Saved" : "Not saved: browser storage blocked. Use Export."); };
    tb.onclick = e => { if (e.target.closest(".tdel")) return dropTier(keyOf(e)); const z = e.target.closest("[data-e]"); if (z) { const id = keyOf(e), i = MY.tiers.findIndex(t => t.id === id); endTier(id, (MY.tiers[i + 1]?.at ?? MY.order.length) + +z.dataset.e); if (!z.disabled) z.focus({ preventScroll: true }); return; } const b = e.target.closest("button[data-d]"); if (!b) return; const k = keyOf(e), d = +b.dataset.d; put(k, seqOf().indexOf(k) + d); if (!b.disabled) b.focus({ preventScroll: true }); };
    tb.onchange = e => { if (e.target.matches(".tend")) { const v = parseInt(e.target.value, 10); return v ? endTier(keyOf(e), v) : draw(); } if (!e.target.matches(".rankin")) return; const v = parseInt(e.target.value, 10); if (!v) return draw(); const k = keyOf(e); shift(k, v - 1); rowOf(k).scrollIntoView({ block: "center" }); };
    tb.onkeydown = e => { if (e.key === "Enter" && e.target.matches(".rankin,.tname,.tend")) e.target.blur(); };
    tb.onpointerover = e => { if (!D && e.target.closest("a")) warm(byKey[keyOf(e)]); };
    // dragging: the row follows the pointer, the others slide aside, and the page scrolls by itself near the top and bottom of the window.
    // Mouse: grab the row anywhere. Touch: grab the dots, so a swipe still scrolls the page.
    let D = null, noClick = false;
    const place = () => { // where the held row sits, from the pointer and how far the list has scrolled
      const top = D.mids[0] - D.h[0] / 2, end = D.mids[D.n - 1] + D.h[D.n - 1] / 2, half = D.h[D.from] / 2;
      const c = Math.max(top + half, Math.min(end - half, D.y - tb.getBoundingClientRect().top - D.grab + half));
      D.row.style.transform = `translateY(${c - D.mids[D.from]}px)`;
      let to = 0; for (let i = 0; i < D.n; i++) if (i !== D.from && D.mids[i] + (i > D.from ? -D.h[D.from] / 2 : D.h[D.from] / 2) < c) to++;
      if (to === D.to) return; D.to = to;
      D.rows.forEach((r, i) => { if (i === D.from) return; const v = i > D.from && i <= to ? -D.h[D.from] : i < D.from && i >= to ? D.h[D.from] : 0; if (D.sh[i] !== v) { D.sh[i] = v; r.style.transform = v ? `translateY(${v}px)` : ""; } });
      if (!isT(D.k)) D.row.querySelector(".rankin").value = seqOf().filter(x => x !== D.k).slice(0, target()).filter(x => !isT(x)).length + 1;
    };
    // full-list position for the current gap (the list may be filtered by the search box)
    const target = () => { const all = seqOf(), rest = all.filter(x => x !== D.k), vis = D.rows.filter((r, i) => i !== D.from).map(r => r.dataset.k);
      return D.to === D.from ? all.indexOf(D.k) : D.to > D.from ? rest.indexOf(vis[D.to - 1]) + 1 : rest.indexOf(vis[D.to]); };
    const tick = t => { if (!D || !D.live) return;
      const dt = Math.min(40, t - (D.t || t)); D.t = t;
      const b = wrap.getBoundingClientRect(), hd = wrap.querySelector("thead").offsetHeight, top0 = roof(), low = floor(), up = Math.max(b.top, top0) + hd, dn = Math.min(b.bottom, low), zone = Math.min(90, (dn - up) / 4);
      const f = D.y < up + zone ? -Math.min(1.6, (up + zone - D.y) / zone) : D.y > dn - zone ? Math.min(1.6, (D.y - dn + zone) / zone) : 0;
      if (f) { D.rest += Math.sign(f) * f * f * 1.1 * dt; const px = Math.trunc(D.rest); D.rest -= px; if (px && (f < 0 ? b.top < top0 : b.bottom > low)) hall().scrollTop += px; } else D.rest = 0;
      place(); requestAnimationFrame(tick); };
    const lift = () => { D.live = true; D.rows = [...tb.rows]; D.n = D.rows.length; const o = tb.getBoundingClientRect().top, R = D.rows.map(r => r.getBoundingClientRect());
      D.h = R.map(r => r.height); D.mids = R.map(r => r.top - o + r.height / 2); D.from = D.to = D.rows.indexOf(D.row); D.grab = D.y0 - R[D.from].top; D.sh = []; D.rest = 0;
      document.activeElement?.blur?.(); getSelection().removeAllRanges(); hideTip(); tb.classList.add("sorting"); D.row.classList.add("held"); document.body.classList.add("dragging-row"); requestAnimationFrame(tick); };
    const stop = keep => { if (!D) return; const d = D; removeEventListener("pointermove", onMove); removeEventListener("pointerup", onUp); removeEventListener("pointercancel", onCancel); removeEventListener("keydown", onKey, true);
      if (!d.live) { D = null; return; }
      const to = target(); D = null; noClick = true; setTimeout(() => { noClick = false; }, 0);
      tb.classList.remove("sorting"); document.body.classList.remove("dragging-row"); if (keep) put(d.k, to); else glide(seen, () => draw()); };
    const onMove = e => { if (e.pointerId !== D.id) return; D.y = e.clientY; if (!D.live && Math.hypot(e.clientX - D.x0, e.clientY - D.y0) > 4) lift(); };
    const onUp = e => { if (e.pointerId === D.id) { D.y = e.clientY; if (D.live) place(); stop(true); } }, onCancel = e => { if (e.pointerId === D.id) stop(false); };
    const onKey = e => { if (e.key === "Escape") { e.preventDefault(); stop(false); } };
    tb.onpointerdown = e => { const row = e.target.closest("tr"); if (row && e.target.closest("a")) warm(byKey[row.dataset.k]);
      if (D || !row || !row.dataset.k || row.classList.contains("top") || e.button || e.target.closest("input,button") || (e.pointerType !== "mouse" && !e.target.closest(".grip"))) return;
      D = { id: e.pointerId, k: row.dataset.k, row, x0: e.clientX, y0: e.clientY, y: e.clientY, live: false };
      addEventListener("pointermove", onMove); addEventListener("pointerup", onUp); addEventListener("pointercancel", onCancel); addEventListener("keydown", onKey, true); };
    tb.addEventListener("click", e => { if (noClick) { e.preventDefault(); e.stopPropagation(); } }, true);
    tb.ondragstart = e => e.preventDefault();
    el("myfind").oninput = e => { MY.find = e.target.value; draw(); };
    el("mysave").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify({ board: "2027 prospects", order: MY.order, tiers: MY.tiers.map(t => ({ name: t.name, at: t.at })) }, null, 1)], { type: "application/json" })); a.download = "my-2027-board.json"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
    el("myimg").onclick = () => SHARE.open(n => ({ draw: SHARE.board, title: "My 2027 draft board", alt: `My 2027 draft board, top ${n}`, file: `my-2027-board-top-${n}.png`,
      rows: MY.order.slice(0, n).flatMap((k, i) => { const p = byKey[k]; return [...MY.tiers.flatMap((t, j) => t.at === i && (MY.tiers[j + 1]?.at ?? MY.order.length) > i ? [{ head: tName(j) }] : []), { n: i + 1, name: p.name, school: p.school || "", pos: p.pos && p.pos !== "–" ? p.pos : "" }]; }) }), [14, 30, 60].map(n => [n, `Top ${n}`]), 30);
    // a new tier starts at the player nearest the middle of the window; its name is ready to type
    el("mytier").onclick = () => { if (MY.find) { MY.find = el("myfind").value = ""; draw(); } const id = "tier:" + MY.nt++, S = seqOf(); let at = 0;
      if (MY.tiers.length) { const all = [...tb.rows].filter(r => !isT(r.dataset.k)), in2 = all.filter(r => !isT(S[S.indexOf(r.dataset.k) - 1] || "")), L = in2.length ? in2 : all, gapTo = r => Math.abs(r.getBoundingClientRect().top - (roof() + floor()) / 2); at = S.indexOf(L.reduce((a, r) => gapTo(r) < gapTo(a) ? r : a).dataset.k); }
      MY.tiers.push({ id, name: "", at: 0 }); S.splice(at, 0, id); commit(S, () => `${tName(MY.tiers.findIndex(t => t.id === id))} added. Set the rank it runs to`, id); TR.get(id).querySelector("input").focus({ preventScroll: true }); };
    new ResizeObserver(() => { if (wrap.isConnected) span(); }).observe(wrap);
    el("myload").onclick = () => el("myfile").click();
    el("myfile").onchange = async e => { try { const f = JSON.parse(await e.target.files[0].text()), o = f.order, T = cleanT(f.tiers); if (!Array.isArray(o) || !o.some(k => byKey[k])) throw 0; MY.order = reconcile(o); if (T) { TR.clear(); loadT(T); } commit(seqOf(), "Ranking imported"); } catch (x) { say("Not a board file"); } e.target.value = ""; };
    // a screenful straight away and the rest a moment later, unless we're going back to a place further down
    draw("", Math.max(24, Math.ceil(((spots.get("mine") || 0) + innerHeight) / 40))); setTimeout(function rest() { if (!tb.isConnected || !tail.length) return; if (!D) tb.append(...tail.splice(0, 24)); setTimeout(rest, 24); }, 240);
    say(`${MY.order.length} players`);
  }

  // ---------------- method. Every number comes from score.js, and a comparison is only made if the numbers back it
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  function about() {
    const T = SM.text || {}, tests = SM.tests || [], W = (S.weights || []).map(w => ({ label: w.label, v: w.b })).sort((a, b) => Math.abs(b.v) - Math.abs(a.v)).slice(0, 12);
    const extra = k => [].concat(T[k] || []).map(x => `<p>${esc(x)}</p>`).join("");
    const us = tests[0], order = tests.find(t => /draft/i.test(t.name)), aa = tests.find((t, i) => i && /^BPM\+/.test(t.name)), d = us && order ? us.rank - order.rank : null, over = aa && us.rank - aa.rank > .03;
    const lead = (x, l) => `${x <= -.03 ? "behind" : x < .03 ? "level with" : "ahead of"} ${l}`, verdict = d == null ? "" : cap(`${lead(d, "draft order")}${aa ? `, ${over ? "ahead of" : "not ahead of"} BPM+ alone` : ""}`);
    const ok3 = PAST.filter(p => p.draft < 2026 && p.min >= 100 && p.age != null), had = ok3.filter(p => p.ar3 != null).length;
    // a label and its value, one row each; rows with nothing to say are left out
    const spec = rows => `<dl class="defs spec">${rows.filter(r => r && r[1]).map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
    app.innerHTML = `${head("about", "")}<div class="method">
      <section><h2>Score</h2><p class="fillup">Projected peak three-year NBA RAPM, 0 to 100</p>
        ${spec([["Target", "RAPM (regularised adjusted plus-minus): points per 100 possessions his team gains with him on the court, against an average NBA player, after accounting for everyone else on it"], ["Window", "Best three seasons in a row in NBA years 1 to 7, rated together. Open: can still improve"],
          ["Low minutes", "Under about 2,000 across the three seasons: topped up with replacement level, −2.7. Never played: −2.7"], ["Recent classes", "Moved to where such careers have ended up, and counted for less"],
          ["Scale", "Fixed: 50 = −0.7, 75 = +1.3, 90 = +2.6, 100 = +4.2"]])}</section>
      <section><h2>Two numbers</h2>${spec([["Score", "Stats, age and height only. Average of three models, on about 240 stats from box scores and play-by-play"], ["Competition", "BPM is adjusted for opponents, the Score also looks at schedule strength, and it learns from 1,462 productive players at smaller schools, most of whom never made the NBA. Big numbers against weak teams count for less"], ["bScore", "The same stats plus the big board. Past classes: ESPN's final board. This class: the big board on this site"], ["Star, bust", `Chance of ${sg(SM.r3_good)} or better, and of below ${sg(SM.bust)}. From past picks with similar projections`], ["Range", "Four in five past picks with such projections landed inside it"]])}
        ${BANDS.length ? `<table class="mini tests"><thead><tr><th>Score, 2016 to 2021 picks</th><th class="r">n</th><th class="r">${tl(`${sg(SM.r3_good)} or better`, `Actual ${RT} of ${sg(SM.r3_good)} or more.`)}</th><th class="r">${tl("Mean RAPM", `Actual ${RT}. Never played: replacement level.`)}</th></tr></thead><tbody>${BANDS.map(b => `<tr><td>${bandName(b).replace(/^u/, "U")}</td><td class="r">${b.n}</td><td class="r">${b.good}%</td><td class="r ${cls(b.avg)}">${sg(b.avg)}</td></tr>`).join("")}</tbody></table>` : ""}${extra("what")}</section>
      ${W.length ? `<section><h2>What moves the Score</h2>${spec([["Unit", "Typical swing in projected RAPM between drafted players, by family of stats"], ["Big-man skill", "From 6-8 up: passing and baskets a player makes for himself. Past big men who lived on dunks and assisted baskets fell short of their Score"]])}${bars(W, 2).replace(/>\+/g, ">±")}${[SM.bpm_note, SM.age_note].filter(Boolean).map(x => `<p>${esc(x)}</p>`).join("")}${extra("matters")}</section>` : ""}
      ${(SM.solo || []).length && us && order ? `<section><h2>Best single stats</h2>${spec([["Measure", "How well one college stat, used alone, ranks each draft class by peak RAPM. 2016 to 2023 picks. 1 perfect, 0 chance"], ["Versions", "Close versions of the same stat are shown once. The last few are nearly tied"], ["In the Score", "Steals and blocks also count inside BPM, so they move the Score less than their place here suggests"]])}<table class="mini tests"><thead><tr><th></th><th class="r">${tl("Rank r", "Mean rank correlation with NBA outcome within a class. 1 perfect, 0 chance.")}</th></tr></thead><tbody>${SM.solo.map(t => `<tr><td>${esc(t.name)}</td><td class="r">${fx(t.rank, 2)}</td></tr>`).join("")}${[us, order].map(t => `<tr><td><b>${t === us ? "For comparison: Score" : "For comparison: draft order"}</b></td><td class="r"><b>${fx(t.rank, 2)}</b></td></tr>`).join("")}</tbody></table></section>` : ""}
      <section><h2>Sample</h2>${spec([SM.n_train && ["Training", `${SM.n_train} drafted college players, and ${(SM.n_undrafted || 0).toLocaleString("en-US")} who were never drafted`], A3 && ["Played in the NBA", `${had} of ${ok3.length}`]])}${extra("trained")}</section>
      ${tests.length ? `<section><h2>Validation</h2>${spec([["Design", "2016 to 2023 classes, each scored by models that never saw it"], ["Score", verdict], N3(SM.rho2) && ["bScore", `Clearly ahead of the board alone, probably ahead of draft order`]])}<table class="mini tests"><thead><tr><th></th><th class="r">${tl("Rank r", "Mean rank correlation with NBA outcome within a class. 1 perfect, 0 chance.")}</th><th class="r">${tl("Top ten", `Mean actual ${RT} of the ten players ranked highest in each class.`)}</th></tr></thead><tbody>${tests.map(t => `<tr><td>${esc(t.name)}</td><td class="r">${fx(t.rank, 2)}</td><td class="r ${cls(t.top10)}">${sg(t.top10)}</td></tr>`).join("")}</tbody></table>${extra("tested")}</section>` : ""}
      <section><h2>Limitations</h2>${spec([SM.early && ["Early season", `On December stats rank r is ${fx(SM.dec, 2)}, and ${fx(SM.dec2, 2)} with the final board. December scores typically move ${fx(SM.early.miss)} points by April`], ["Scouted freshmen", "Freshmen picked in the top five have beaten the stats-only Score by 1.1 RAPM on average (24 players, 2016 to 2022)"], ["Small samples", `Under ${M.small} minutes: much less stable`], ["Not modelled", "Wingspan, medicals, foot speed"], ["Overseas", `Scored by a simpler model of box-score stats, age and height, adjusted for how hard each league is. Checked on ${IS.n} past picks (rank r ${fx(IS.rank, 2)}). Past picks are listed if their club minutes before the draft could be found (100 or more). G League and high-school picks are not`]])}${extra("limits")}</section>
      <section><h2>Big board</h2>${spec([["Method", `Average place on ${BD.src.length} public boards and mock drafts from the 14 days to ${fmtDate(BD.date)}. High places count for more, and a player missing from a list is placed just past its end${BD.src.filter(s => s.w > 1).map(s => `. ${s.name} counts ${["", "", "twice", "three times"][s.w]}, because it pools many people's mock drafts`).join("")}`], ["Left out", "Other sites that blend boards, boards made from stats alone, fan votes"]])}<table class="mini tests"><thead><tr><th>Source</th><th class="r">Players</th><th class="r">Date</th></tr></thead><tbody>${BD.src.map(s => `<tr><td><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>, ${{ mock: "mock draft", consensus: "consensus" }[s.kind] || "big board"}</td><td class="r">${s.n}</td><td class="r">${fmtDate(s.date)}</td></tr>`).join("")}</tbody></table></section>
      <section><h2>College data</h2>${spec([["Source", `${M.games.toLocaleString()} Division I games through ${fmtDate(M.through)}, box score and play-by-play`], ["BPM", "Per 100 above Division I average; team total = schedule-adjusted margin"], ["Padding", "250 minutes at the BPM expected from team net rating and minutes per game. Site BPM only; the Score pads separately"], ["Age adjustment", `BPM moved to age ${M.target_age}`]])}</section></div><p class="by">Created by Ryan Osborn <a href="privacy.html">Privacy</a></p>`;
  }

  // ---------------- search (button, "/" or Cmd/Ctrl+K)
  const pal = document.getElementById("palette"), q = document.getElementById("q"), res = document.getElementById("results");
  let act = 0, hits = [], before = null, index = null;
  function find() {
    const s = fold(q.value.trim()); act = 0;
    if (!index) index = [...P.slice().sort((a, b) => a.rank - b.rank), ...OLD.slice().sort((a, b) => (b.score ?? -1) - (a.score ?? -1))].map(p => [fold(p.name), fold(p.school), p]);
    const rate = ([n, c]) => n.startsWith(s) ? 0 : n.includes(" " + s) ? 1 : n.includes(s) ? 2 : c.startsWith(s) ? 3 : 9;
    hits = s ? index.map(x => [rate(x), x[2]]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0]).slice(0, 10).map(x => x[1]) : index.slice(0, 6).map(x => x[2]);
    res.innerHTML = hits.map((p, i) => `<a class="opt" role="option" id="opt${i}" tabindex="-1" href="#/${p.key}">${mark(p.sid)}<span>${nm(p.name)}</span><small>${esc(p.school)}, ${p.past ? `${p.draft} pick ${p.pick}` : `#${p.rank}`}</small></a>`).join("") || `<p>No players match.</p>`; lit();
  }
  const lit = () => { [...res.querySelectorAll(".opt")].forEach((r, i) => { r.classList.toggle("active", i === act); r.setAttribute("aria-selected", i === act); if (i === act) r.scrollIntoView({ block: "nearest" }); }); if (hits.length) { q.setAttribute("aria-activedescendant", "opt" + act); if (q.value) warm(hits[act]); } else q.removeAttribute("aria-activedescendant"); };
  const openPal = () => { if (pal.classList.contains("open")) return; before = document.activeElement; pal.classList.add("open"); pal.setAttribute("aria-hidden", "false"); q.value = ""; find(); q.focus(); };
  const closePal = () => { if (!pal.classList.contains("open")) return; pal.classList.remove("open"); pal.setAttribute("aria-hidden", "true"); q.blur(); if (before && before.isConnected && before !== document.body) before.focus({ preventScroll: true }); before = null; };
  document.getElementById("open-search").onclick = openPal; q.oninput = find;
  q.onkeydown = e => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); act = Math.max(0, Math.min(hits.length - 1, act + (e.key === "ArrowDown" ? 1 : -1))); lit(); } else if (e.key === "Enter" && !e.isComposing && hits[act]) { location.hash = "#/" + hits[act].key; closePal(); } else if (e.key === "Tab") e.preventDefault(); };
  pal.onclick = e => { if (e.target === pal || e.target.closest("a")) closePal(); };
  res.onpointerover = res.onpointerdown = e => { const o = e.target.closest(".opt"); if (o) warm(hits[+o.id.slice(3)]); };
  document.addEventListener("keydown", e => {
    if (document.body.classList.contains("dragging-row")) return; const t = document.activeElement, typing = t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
    if ((e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey) || (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey)) { e.preventDefault(); openPal(); } else if (e.key === "Escape") { closePal(); hideTip(); }
  });
  ["pointerover", "pointerdown", "focusin"].forEach(n => document.addEventListener(n, e => { const a = e.target.closest("[data-warm]"); if (a) warm(byAddr.get(a.dataset.warm)); }));

  // ---------------- the mock draft (mock.js): the players as it needs them, and My board, which both share
  // what each player is good at, for the skill buttons: the best of this year's class at each, by the same few stats for everyone. Accuracy is pulled to the average on few attempts
  const SKILL = (() => {
    const inch = h => h ? h.split("-").reduce((a, b) => a * 12 + +b, 0) : 0, grp = p => { const t = p.pos || "", h = inch(p.ht); return /C/.test(t) || (/F/.test(t) && !/SF/.test(t) && h >= 82) ? "B" : /F/.test(t) || h >= 79 ? "F" : "G"; };
    const line = p => { const X = abroad(p), f = { p, g: grp(p), h: inch(p.ht || X && X.ht) }; let m = 0, a = 0, fm = 0, fa = 0;
      if (X) { const L = (X.s || []).filter(s => /^(domestic|europe)$/.test(s.comp) && s.season === X.s[0].season && s.min && s.p40), T = L.reduce((t, s) => t + s.min, 0); if (T < M.small) return null;
        const w = k => { let n = 0, v = 0; L.forEach(s => { const x = k(s); if (x != null) { n += s.min; v += x * s.min; } }); return n ? v / n : null; }, or = (k, b, by) => w(s => s.adv && s.adv[k] != null ? s.adv[k] : s.p40[b] == null ? null : s.p40[b] * by);
        L.forEach(s => { const n = s.n || {}; if (n.p3) { m += n.p3[0]; a += n.p3[1]; } if (n.ft) { fm += n.ft[0]; fa += n.ft[1]; } });
        Object.assign(f, { vol: a / T * 53, ast: or("ast", "ast", 4), usg: w(s => s.adv && s.adv.usg), tov: w(s => s.sh && s.sh.tovp), stl: or("stl", "stl", 1.25), blk: or("blk", "blk", 2.5), orb: or("oreb", "oreb", 2.6), drb: or("dreb", "dreb", 2.6) });
      } else { if (p.min == null || p.min < M.small) return null; const e = (window.EXTRA || {})[p.id] || {}, t = e.att || {}, l = e.last;
        if (t.tp) { m += t.tp[0]; a += t.tp[1]; } if (t.ft) { fm += t.ft[0]; fa += t.ft[1]; } if (l && l.s && l.s.tp_pct != null && l.s.tpa100) { const n = l.s.tpa100 * l.min * .0185; m += n * l.s.tp_pct / 100; a += n; }
        const r = (p.rim_rate || 0) * p.min * (p.usg || 0), K0 = 384000;
        Object.assign(f, { vol: p.tpa100, ast: p.ast_pct, usg: p.usg, own: p.unast_pct, tov: p.tov_pct, stl: p.stl_pct, blk: p.blk_pct, orb: p.oreb_pct, drb: p.dreb_pct, dbpm: p.dbpm, dunk: p.dunk40, rimv: (p.rim_rate || 0) * (p.usg || 0), rim: ((p.rim_pct || 64) * r + 64 * K0) / (r + K0) }); }
      f.tp = (m + .335 * 120) / (a + 120) * 100; f.ft = (fm + .72 * 40) / (fa + 40) * 100; return f; };
    const A = P.map(line).filter(Boolean), C = A.filter(f => !abroad(f.p)), out = new Map(P.map(p => [p, []]));
    const z = (L, k) => { const v = L.map(f => f[k]).filter(x => x != null), mu = v.reduce((a, b) => a + b, 0) / v.length, sd = Math.sqrt(v.reduce((a, b) => a + (b - mu) ** 2, 0) / v.length) || 1; return f => f[k] == null ? 0 : (f[k] - mu) / sd; };
    // the cut is set among the college players; overseas players meet it or do not
    const pick = (name, L, share, w, ok = () => true) => { const col = C.filter(f => L.includes(f)); if (col.length < 4) return; const Z = Object.entries(w).map(([k, v]) => [z(col, k), v]), v = f => Z.reduce((t, [q, x]) => t + q(f) * x, 0), cut = col.map(v).sort((a, b) => b - a)[Math.round(col.length * share) - 1]; L.forEach(f => { if (v(f) >= cut && ok(f)) out.get(f.p).push(name); }); };
    pick("shoot", A, .3, { tp: 1, vol: .8, ft: .3 }, f => f.tp >= 32.5 && f.vol >= 4); pick("init", A, .3, { ast: 1, usg: .45, own: .35, tov: -.3 }); pick("fin", A, .25, { rim: 1, rimv: .8, dunk: .3 }, f => f.rim != null);
    ["G", "F", "B"].forEach(g => pick("def", A.filter(f => f.g === g), .3, { dbpm: 1, stl: .5, blk: .35 })); pick("prot", A, .2, { blk: 1 }, f => f.h >= 79); pick("reb", A, .25, { orb: 1, drb: 1 });
    return out; })();
  const moveTo = (k, to) => { const at = MY.order.indexOf(k); to = Math.max(0, Math.min(MY.order.length - 1, to)); if (at < 0 || at === to) return; const S = seqOf().filter(x => x !== k); S.splice(S.indexOf(MY.order[to]) + (to > at ? 1 : 0), 0, k); saveSeq(S); };
  window.MAKEMOCK({ teams: window.TEAMS.teams, standings: window.SCOUT.lottery.teams, mine: () => MY.order.map(k => byKey[k].rank), move: (id, to) => moveTo(P.find(p => p.rank === id).name, to),
    players: P.slice().sort((a, b) => a.rank - b.rank).map(p => { const X = abroad(p);
      return { id: p.rank, rank: p.rank, name: p.name, school: p.school, pos: p.pos === "–" ? "" : p.pos, ht: p.ht || X && X.ht || null, age: p.age ?? null, cls: p.cls, role: p.role, sk: SKILL.get(p), photo: face(p)[0] || null, ...basics(p), score: p.score == null ? null : Math.round(p.score), bscore: p.score2 == null ? null : Math.round(p.score2) }; }) });

  // ---------------- the Score against the real draft, class by class (past.js)
  const PR = window.MAKEPAST({ PAST: OLD, esc, sg, face });

  // ---------------- pages: an address, the room it is drawn in, and the camera's move to it
  let lastPage = null, from = "board"; const spots = new Map();
  if ("scrollRestoration" in history) history.scrollRestoration = "manual";
  const where = h => { const s = h.replace(/^#\/?/, ""), [a, b, c] = s.split("/");
    if (!a) return { page: "home" };
    if (a === "draft" || a === "teams" || a === "scout" && !pgOf(b)) return { page: "draft", k: a === "draft" ? b || "order" : b === "lottery" ? b : "order" };
    if (a === "p") { const p = byAddr.get(s) || P.find(x => x.id === b); if (p) return { page: "player", p }; }
    if (a === "past" && c && byAddr.get(s)) return { page: "player", p: byAddr.get(s) };
    if (a === "past" && !b) return { page: "past" };
    if (a === "past" && (b === "model" || b === "redraft")) return PR.YEARS.includes(+c) ? { page: "year", y: +c } : { page: "record" };   // redraft: old links
    if (a === "past") return { page: "board", yr: "past", room: "pool" };
    if (a === "scout") return { page: "compare", sub: s.split("/").slice(2).join("/") };
    return a === "mine" || a === "about" ? { page: a } : b === "past" || YEARS.includes(+b) ? { page: "board", yr: b, room: "pool" } : { page: "board", yr: "2027" }; };
  const keyOf = w => w.p ? w.p.key : w.page === "compare" ? "scout/compare" : w.page === "board" && w.yr !== "2027" ? "board/" + w.yr : w.y ? `past/model/${w.y}` : w.page === "record" ? "past/model" : w.page;
  var at = location.hash;
  function route(y) {
    const w = where(at), key = keyOf(w), same = WALL.now === (w.room || w.page) && lastPage && lastPage !== key; closePal(); hideTip(); if (w.page !== "draft") window.MOCK.leave();
    document.body.dataset.page = w.page === "draft" ? "mock" : w.page; document.querySelectorAll("#secs a").forEach(a => { if (a.dataset.k === (w.p && w.p.past || w.room || /^(record|year)$/.test(w.page) ? "past" : w.p || w.page === "compare" ? "board" : w.page)) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    document.title = (w.p ? w.p.name + " · " : w.room ? "Past players · " : { past: "Past drafts · ", record: "The Score against the draft · ", year: `${w.y} draft · `, board: "Prospects · ", mine: "My board · ", about: "How it works · ", compare: "Compare · ", draft: "Mock draft · " }[w.page] || "") + "Prospect Index"; lastPage = key; window.VISIT(w.p && !w.p.past ? "player/" + w.p.name : key, document.title);
    if (w.page === "home" || w.page === "past") return WALL.go(w.page); if (w.page === "year") return PR.year(w.y); if (w.page === "draft") { window.MOCK.open(w.k); return; }
    list = null; app = WALL.room(w.room || w.page); document.querySelectorAll(".leaf [id]").forEach(x => { if (!app.contains(x)) x.id === "tray" ? x.remove() : x.removeAttribute("id"); });   // the room being left stays up while the camera moves: without its ids, nothing is drawn into it
    if (w.page === "board") F.yr = w.yr;
    if (w.p) profile(w.p); else if (w.page === "compare") scout("compare", w.sub); else ({ board, mine, about, record: () => PR.record(app, head) })[w.page]();
    opened = performance.now(); if (y) while (list && list.more && hall().scrollHeight < y + hall().clientHeight && list.more(40)); hall().scrollTop = y || 0; hall().scrollLeft = 0;
    WALL.go(w.room || w.page); if (same) move(app, [{ opacity: .25, transform: "translateX(28px)" }, { opacity: 1, transform: "none" }], 260);
  }
  // every step in the browser's history has a number, so back and forward return to the same spot
  let seq = Date.now(), cur = 0; const places = new Map();
  const step = () => { const n = history.state && history.state.n; if (!n) history.replaceState({ n: ++seq }, ""); cur = n || seq; return !!n; };
  addEventListener("hashchange", () => {
    const A = where(at), y = hall() ? hall().scrollTop : 0; places.set(cur, y); if (lastPage) spots.set(lastPage, y); at = location.hash; const again = step(), B = where(at);
    if (!A.p && A.page !== "home") from = A.page === "draft" ? "draft" + (A.k === "order" ? "" : "/" + A.k) : A.page === "compare" ? "scout/compare" + (A.sub ? "/" + A.sub : "") : A.page === "about" ? "board" : A.page === "mine" ? "mine" : /^(past|record|year)$/.test(A.page) ? A.page === "past" ? "past/model" : keyOf(A) : boardKey();
    if (list) list.need = list.inView(); route(again ? places.get(cur) || 0 : A.p && !B.p ? spots.get(keyOf(B)) || 0 : 0);
  });
  addEventListener("keydown", e => { if (e.key === "Escape" && !e.defaultPrevented && WALL.now !== "home" && !document.querySelector(".dd.open") && !/^(INPUT|SELECT)$/.test((document.activeElement || {}).tagName) && !document.body.classList.contains("dragging-row")) location.hash = "#/"; });
  route(0); step();

  // once the first view is up: school logos, My board's rows and the comparison sums, one small job per quiet moment
  const later = window.requestIdleCallback || (f => setTimeout(f, 50));
  // the schools' logos are fetched once someone points at a way in, not while the front page is loading
  const badges = e => { if (e && e.type === "pointerover" && !e.target.closest?.('a[href^="#/"]')) return; ["pointerover", "hashchange"].forEach(n => removeEventListener(n, badges)); for (const i in SCH) want(logoU(i, "500-dark")); };
  const soon = () => idle(() => { if (window.WALL.now === "home") ["pointerover", "hashchange"].forEach(n => addEventListener(n, badges, { passive: true })); else badges(); const all = [myRows, () => window.COMPS && window.COMPS(KIT, P[0]), scale]; (function next() { const f = all.shift(); if (f) later(() => { f(); next(); }); })(); });
  // pointing at a link to a player fetches his photo
  const point = e => { const a = e.target.closest && e.target.closest('a[href^="#/"]'); if (!a) return; const w = where(a.getAttribute("href")); if (w.p) warm(w.p); };
  ["pointerover", "pointerdown", "focusin"].forEach(n => document.addEventListener(n, point, { passive: true }));
  if (document.readyState === "complete") setTimeout(soon, 900); else addEventListener("load", () => setTimeout(soon, 900), { once: true });
})();
