// Save as image: My board (app.js) as a framed poster, a finished mock draft (mock.js) as a wide one. gallery.js has the paintings and the frame
window.SHARE = (() => {
const Z = 1.5, CREAM = "#f0e8d8", K = "#221c14", RED = "#9c3a22", SOFT = "#6d6250", SITE = "ryanosborn001.github.io/prospect-index", SERIF = '"IM Fell English", Georgia, serif', SANS = '"Albert Sans", system-ui, sans-serif';
const kept = new Map(), load = url => { if (!url) return Promise.resolve(null); if (!kept.has(url)) { const get = cache => fetch(url, { cache, signal: AbortSignal.timeout?.(9000) }).then(r => { if (!r.ok) throw 0; return r.blob(); }).then(createImageBitmap); const j = get("default").catch(() => get("reload")).catch(() => { kept.delete(url); return null; }); kept.set(url, j); } return kept.get(url); };
const art = n => load(WALL.src(n, 1280)).then(b => b || load(WALL.src(n, 960))), gilt = (w, h, f, k) => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = WALL.gilt(w, h, f, k); });
const fonts = words => Promise.all([document.fonts.load(`60px ${SERIF}`, words), ...[400, 500, 600].map(w => document.fonts.load(`${w} 20px ${SANS}`, words))]);
const short = n => { const w = n.split(" ").filter(x => !/^(jr|sr|ii|iii|iv)\.?$/i.test(x)); return w.length > 1 ? `${w[0][0]}. ${w.slice(1).join(" ")}` : n; };

function pen(W, H) {
  const cv = document.createElement("canvas"), c = cv.getContext("2d"); cv.width = W * Z; cv.height = H * Z; c.scale(Z, Z); c.imageSmoothingQuality = "high";
  const o = { c, cv, font: (w, s, f = SANS) => { c.font = `${w} ${s}px ${f}`; }, wide: t => c.measureText(t).width, box: (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x, y, w, h); },
    text(t, x, y, col, al = "left") { c.fillStyle = col; c.textAlign = al; c.fillText(t, x, y); },
    // sets the font and gives back the text: smaller until it fits, then cut short
    fit(t, w, s, max, f, low = s * .65) { do o.font(w, s, f); while (o.wide(t) > max && --s > low); if (o.wide(t) > max) { while (t.length > 1 && o.wide(t + "…") > max) t = t.slice(0, -1).trimEnd(); t += "…"; } return t; },
    cover(im, x, y, w, h, py = .5, cut = 0) { if (!im) return; const iw = im.width * (1 - 2 * cut), ih = im.height * (1 - 2 * cut), s = Math.max(w / iw, h / ih), a = w / s, b = h / s; c.drawImage(im, im.width * cut + (iw - a) / 2, im.height * cut + (ih - b) * py, a, b, x, y, w, h); },
    credit: n => { const N = WALL.art[n]; return `${N[1]}, ${N[2]}, ${N[3]}`; }, done: () => new Promise(ok => cv.toBlob(ok, "image/png")) };
  o.box(0, 0, W, H, CREAM); return o;
}

// rows: { head } for a tier, or { n, name, school, pos }
async function board({ title, rows }) {
  const F = 46, M = 44, W = 1172, X = F + M, w = W - 2 * X, col = 480, gap = w - 2 * col, ART = 600, n = "jatte", TIER = 52, ROW = 45, sum = L => L.reduce((a, r) => a + (r.head ? TIER : ROW), 0);
  // two columns of about the same height, split between tiers where that comes close; a tier's name never ends a column
  let at = rows.length, low = 1e9, best = 1e9; for (let i = 1; i < rows.length; i++) { if (rows[i - 1].head) continue; const v = Math.max(sum(rows.slice(0, i)), sum(rows.slice(i))); const cost = v + (rows[i].head ? 0 : 110); if (cost < best) { best = cost; low = v; at = i; } } if (low === 1e9) low = sum(rows);
  const H = Math.round(2 * F + M + ART + 206 + low + 84), top = F + M, [im, fr] = await Promise.all([art(n), gilt(W, H, F, 3), fonts(title + rows.map(r => r.head || r.name + r.school).join(""))]), o = pen(W, H);
  o.cover(im, X, top, w, ART, .6, .02); const t = o.fit(title, 400, 112, w, SERIF); o.text(t, W / 2, top + ART + 108, K, "center"); o.box(X, top + ART + 152, w, 2, K);
  [rows.slice(0, at), rows.slice(at)].forEach((L, k) => { const x = X + k * (col + gap); let y = top + ART + 170;
    L.forEach(r => {
      if (r.head) { const s = o.fit(r.head, 400, 26, col - 70, SERIF, 24), m = o.wide(s); o.text(s, x + 4, y + 38, RED); o.box(x + m + 18, y + 31, col - m - 18, 1, "#9c3a2280"); y += TIER; return; }
      o.font(400, 31, SERIF); o.text(r.n, x + 36, y + 33, RED, "right"); o.font(600, 18); o.text(r.pos, x + col, y + 32, K, "right"); const pw = o.wide(r.pos);
      const s = o.fit(r.name, 400, 33, 290, SERIF), m = o.wide(s); o.text(s, x + 52, y + 33, K); const c = o.fit(r.school, 400, 16, col - 52 - m - 12 - pw - 14); o.text(c, x + 64 + m, y + 33, SOFT); y += ROW; }); });
  const y = H - F; o.box(X, y - 58, w, 1, K); o.font(600, 19); o.text(SITE, X, y - 27, K); o.font(400, 15); o.text(o.credit(n), W - X, y - 27, SOFT, "right"); if (fr) { o.c.shadowColor = "#000b"; o.c.shadowBlur = 26; o.c.shadowOffsetY = 14; o.c.drawImage(fr, 0, 0, W, H); } return o.done();
}

// rows: { n, name, school, pos, team, logo, photo, mine }, up to 30
async function mock({ title, sub, rows }) {
  const W = 1920, H = 1080, n = "lunch", X = 44, w = 530, cx = X + w / 2, per = Math.max(10, Math.ceil(rows.length / 3)), rh = 992 / per, d = Math.min(78, rh - 18), cw = 402, [im, pics] = await Promise.all([art(n), Promise.all(rows.map(r => Promise.all([load(r.photo), load(r.logo)]))), fonts(title.join("") + sub.join("") + rows.map(r => r.name + r.school).join(""))]), o = pen(W, H), c = o.c;
  o.cover(im, X, 44, w, 430, .3); o.fit(title[1], 400, 140, w, SERIF); o.text(title[0], cx, 612, K, "center"); o.text(title[1], cx, 738, K, "center"); sub.forEach((s, i) => { const t = o.fit(s, 500, 23, w); o.text(t, cx, 820 + i * 34, SOFT, "center"); });
  o.box(X, 968, w, 1, K); o.font(600, 20); o.text(SITE, X, 1004, K); o.font(400, 16); o.text(o.credit(n), X, 1032, SOFT); o.box(X + w + 26, 44, 2, H - 88, K);
  rows.forEach((r, i) => { const x = 622 + (i / per | 0) * 426, y = 44 + i % per * rh, m = y + rh / 2, [face, logo] = pics[i], px = x + 54 + (78 - d) / 2;
    if (r.mine) { o.box(x - 4, y + 2, cw + 10, rh - 3, "#e2b84a5c"); o.box(x - 4, y + 2, 4, rh - 3, RED); } if (i % per) o.box(x, y, cw, 1, "#221c1426");
    o.font(400, 38, SERIF); o.text(r.n, x + 40, m + 12, RED, "right"); c.save(); c.beginPath(); c.arc(px + d / 2, m, d / 2, 0, 7); c.clip(); o.box(px, m - d / 2, d, d, "#d5c9af"); if (face) { const s = Math.max(d / face.width, d / face.height); c.drawImage(face, px + (d - face.width * s) / 2, m + d / 2 - face.height * s, face.width * s, face.height * s); } else { o.font(400, 40, SERIF); o.text(r.name[0], px + d / 2, m + 13, SOFT, "center"); } c.restore();
    let s = o.fit(short(r.name), 400, 35, 186, SERIF, 19); o.text(s, x + 146, m - 2, K); s = o.fit([r.pos, r.school].filter(Boolean).join(", "), 400, 18.5, 186); o.text(s, x + 147, m + 28, SOFT);
    if (logo) { const q = Math.min(54 / logo.width, 54 / logo.height); c.drawImage(logo, x + cw - 27 - logo.width * q / 2, m - logo.height * q / 2, logo.width * q, logo.height * q); } else { o.font(600, 20); o.text(r.team, x + cw - 27, m + 7, K, "center"); } });
  return o.done();
}

let box, url = "", blob = null, turn = 0;
// make(v) gives { draw, title, file, alt } for a choice; choices are [value, label], none for a single image
function open(make, choices = [], first) {
  if (!box) { box = document.createElement("dialog"); box.id = "share"; box.setAttribute("aria-label", "Save as image"); document.body.append(box); box.addEventListener("close", () => { turn++; URL.revokeObjectURL(url); url = ""; blob = null; }); ["keydown", "wheel"].forEach(k => box.addEventListener(k, e => e.stopPropagation())); }
  const touch = (() => { try { return navigator.canShare?.({ files: [new File(["x"], "x.png", { type: "image/png" })] }); } catch (e) { return false; } })(), copy = !!(window.ClipboardItem && navigator.clipboard?.write);
  box.innerHTML = `<header>${choices.length ? `<div class="pick" role="group" aria-label="What to include">${choices.map(([v, t]) => `<button type="button" data-n="${v}">${t}</button>`).join("")}</div>` : `<h2>Save as image</h2>`}<button type="button" data-a="close">Close</button></header><div class="pv"><p role="status"></p><img alt="" hidden></div><footer><button type="button" class="main" data-a="save">Save</button>${copy ? `<button type="button" data-a="copy">Copy</button>` : ""}${touch ? `<button type="button" data-a="share">Share</button>` : ""}</footer>`;
  const im = box.querySelector("img"), note = box.querySelector("p"), acts = [...box.querySelectorAll("footer button")]; let what = null;
  const say = (b, t) => { const was = b.dataset.t || (b.dataset.t = b.textContent); b.textContent = t; clearTimeout(b.wait); b.wait = setTimeout(() => { b.textContent = was; }, 1800); };
  async function show(v) { const id = ++turn; blob = null; what = make(v); box.classList.toggle("wide", what.draw === mock); acts.forEach(b => { b.disabled = true; }); note.textContent = "Drawing…"; note.hidden = false; box.querySelectorAll("[data-n]").forEach(b => b.setAttribute("aria-pressed", +b.dataset.n === v));
    let b = null; try { b = await what.draw(what); } catch (e) { console.error(e); } if (id !== turn || !box.open) return; if (!b) { im.hidden = true; note.textContent = "The image couldn’t be made. Try again."; return; }
    blob = b; URL.revokeObjectURL(url); url = im.src = URL.createObjectURL(b); im.alt = what.alt; im.hidden = false; note.hidden = true; acts.forEach(x => { x.disabled = false; }); }
  box.onclick = async e => { if (e.target === box) return box.close(); const b = e.target.closest("button"); if (!b) return; if (b.dataset.n) return show(+b.dataset.n); const a = b.dataset.a;
    if (a === "close") box.close(); else if (!blob) return; else if (a === "save") { const l = document.createElement("a"); l.href = url; l.download = what.file; l.click(); say(b, "Saved"); }
    else if (a === "copy") navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]).then(() => say(b, "Copied"), () => say(b, "Couldn’t copy"));
    else navigator.share({ files: [new File([blob], what.file, { type: "image/png" })] }).catch(() => {}); };
  box.showModal(); show(first);
}
addEventListener("hashchange", () => box?.open && box.close());
return { open, board, mock };
})();
