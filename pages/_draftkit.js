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
