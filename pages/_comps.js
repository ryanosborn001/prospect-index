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
