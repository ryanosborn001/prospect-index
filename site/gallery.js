// The gallery: every section of the site hangs on one wall, and the screen is a camera that slides across it.
// Paintings, frames and slides are here. What stands in front of them: app.js (Prospects, players, My board, How it works, Compare) and mock.js (the mock draft).
(() => {
const VG = "Vincent van Gogh", CM = "Claude Monet", EM = "Édouard Manet";
// address of the painting on Wikimedia Commons, painter, title, year. Each painting hangs once on the whole site
const N = {
  starry: ["e/ea/Van_Gogh_-_Starry_Night_-_Google_Art_Project.jpg", VG, "The Starry Night", 1889], rhone: ["9/94/Starry_Night_Over_the_Rhone.jpg", VG, "Starry Night Over the Rhône", 1888], terrace: ["0/09/Van_Gogh_-_Terrasse_des_Caf%C3%A9s_an_der_Place_du_Forum_in_Arles_am_Abend1.jpeg", VG, "Café Terrace at Night", 1888], almond: ["6/68/Vincent_van_Gogh_-_Almond_blossom_-_Google_Art_Project.jpg", VG, "Almond Blossom", 1890], crows: ["b/ba/Vincent_van_Gogh_-_Wheatfield_with_crows_-_Google_Art_Project.jpg", VG, "Wheatfield with Crows", 1890],
  sunrise: ["5/59/Monet_-_Impression,_Sunrise.jpg", CM, "Impression, Sunrise", 1872], parasol: ["1/1b/Claude_Monet_-_Woman_with_a_Parasol_-_Madame_Monet_and_Her_Son_-_Google_Art_Project.jpg", CM, "Woman with a Parasol", 1875], venice: ["d/da/Claude_Monet,_Saint-Georges_majeur_au_cr%C3%A9puscule.jpg", CM, "San Giorgio Maggiore at Dusk", 1908], gare: ["9/96/La_Gare_Saint-Lazare_-_Claude_Monet.jpg", CM, "La Gare Saint-Lazare", 1877], lilies: ["6/66/Claude_Monet_-_The_Water_Lilies_-_Setting_Sun_-_Google_Art_Project.jpg", CM, "Water Lilies, Setting Sun", "1915–26"],
  yellow: ["7/7b/Vincent_van_Gogh_-_The_yellow_house_%28%27The_street%27%29.jpg", VG, "The Yellow House", 1888], cypress: ["c/ce/Wheat-Field-with-Cypresses-%281889%29-Vincent-van-Gogh-Met.jpg", VG, "Wheat Field with Cypresses", 1889], bedroom: ["7/76/Vincent_van_Gogh_-_De_slaapkamer_-_Google_Art_Project.jpg", VG, "The Bedroom", 1888], irises: ["3/3e/Irises-Vincent_van_Gogh.jpg", VG, "Irises", 1889],
  regatta: ["6/61/Claude_Monet_-_Regattas_at_Argenteuil_-_Google_Art_Project.jpg", CM, "Regattas at Argenteuil", 1872], garden: ["a/a0/Claude_Monet_-_Jardin_%C3%A0_Sainte-Adresse.jpg", CM, "Garden at Sainte-Adresse", 1867], railway: ["7/74/Edouard_Manet_-_Le_Chemin_de_fer_-_Google_Art_Project.jpg", EM, "The Railway", 1873], balcony: ["a/ad/Edouard_Manet_-_The_Balcony_-_Google_Art_Project.jpg", EM, "The Balcony", "1868–69"], sailing: ["3/36/Boating_-_%C3%89douard_Manet.jpg", EM, "Boating", 1874],
  europe: ["f/fe/G._Caillebotte_-_Le_pont_de_l%27Europe.jpg", "Gustave Caillebotte", "Le Pont de l’Europe", 1876], window: ["c/c3/Gustave_Caillebotte_-_Jeune_homme_%C3%A0_sa_fen%C3%AAtre_%28B_32%29.jpg", "Gustave Caillebotte", "Young Man at His Window", 1876], concorde: ["e/ef/Edgar_Degas_Place_de_la_Concorde.jpg", "Edgar Degas", "Place de la Concorde", 1875], orchestra: ["3/34/Degas_l%27orchestre.jpg", "Edgar Degas", "The Orchestra at the Opera", 1870], absinthe: ["e/e8/Edgar_Degas_-_In_a_Caf%C3%A9_-_Google_Art_Project_2.jpg", "Edgar Degas", "L’Absinthe", "1875–76"],
  umbrellas: ["4/43/Pierre-Auguste_Renoir_122.jpg", "Pierre-Auguste Renoir", "The Umbrellas", "1880s"], bathers: ["e/eb/Baigneurs_a_Asnieres.jpg", "Georges Seurat", "Bathers at Asnières", 1884], circus: ["4/41/Georges_Seurat%2C_1891%2C_Le_Cirque_%28The_Circus%29%2C_oil_on_canvas%2C_185_x_152_cm%2C_Mus%C3%A9e_d%27Orsay.jpg", "Georges Seurat", "The Circus", 1891], victoire: ["8/87/Cezanne_-_Mont_Sainte-Victoire%2C_Courtauld.jpg", "Paul Cézanne", "Mont Sainte-Victoire with Large Pine", 1887], dance: ["5/54/Henri_de_Toulouse-Lautrec%2C_French_-_At_the_Moulin_Rouge-_The_Dance_-_Google_Art_Project.jpg", "Henri de Toulouse-Lautrec", "At the Moulin Rouge: The Dance", 1890], rocket: ["b/b1/Whistler-Nocturne_in_black_and_gold.jpg", "James McNeill Whistler", "Nocturne in Black and Gold: The Falling Rocket", 1875],
  tuileries: ["7/7f/Edouard_Manet_Music_in_the_Tuileries_1862.jpg", EM, "Music in the Tuileries", 1862], night: ["4/45/Van_Gogh_-_The_Night_Caf%C3%A9_%281888%29.jpg", VG, "The Night Café", 1888],
  bar: ["8/8f/Edouard_Manet_004.jpg", EM, "A Bar at the Folies-Bergère", 1882], suicide: ["3/38/%C3%89douard_Manet_-_Le_Suicid%C3%A9_(ca._1877).jpg", EM, "Le Suicidé", "1877–81"], races: ["8/81/Edouard_Manet_053.jpg", EM, "The Races at Longchamp", 1866], zola: ["3/3f/Edouard_Manet_049.jpg", EM, "Portrait of Émile Zola", 1868],
  galette: ["2/21/Pierre-Auguste_Renoir,_Le_Moulin_de_la_Galette.jpg", "Pierre-Auguste Renoir", "Bal du moulin de la Galette", 1876], lunch: ["8/8d/Pierre-Auguste_Renoir_-_Luncheon_of_the_Boating_Party_-_Google_Art_Project.jpg", "Pierre-Auguste Renoir", "Luncheon of the Boating Party", 1881], ballet: ["8/81/Edgar_Degas_-_The_Ballet_Class_-_Google_Art_Project.jpg", "Edgar Degas", "The Ballet Class", 1874], paris: ["1/17/Gustave_Caillebotte_-_Paris_Street;_Rainy_Day_-_Google_Art_Project.jpg", "Gustave Caillebotte", "Paris Street; Rainy Day", 1877], floor: ["c/c0/Gustave_Caillebotte_-_The_Floor_Planers_-_Google_Art_Project.jpg", "Gustave Caillebotte", "The Floor Scrapers", 1875],
  cards: ["6/69/Les_Joueurs_de_cartes,_par_Paul_C%C3%A9zanne.jpg", "Paul Cézanne", "The Card Players", "1890s"], jatte: ["7/7d/A_Sunday_on_La_Grande_Jatte,_Georges_Seurat,_1884.jpg", "Georges Seurat", "A Sunday on La Grande Jatte", "1884–86"], rouge: ["2/27/Henri_de_Toulouse-Lautrec_-_At_the_Moulin_Rouge_-_Google_Art_Project.jpg", "Henri de Toulouse-Lautrec", "At the Moulin Rouge", "1892–95"], cradle: ["c/ca/Berthe_Morisot_-_The_Cradle_-_Google_Art_Project.jpg", "Berthe Morisot", "The Cradle", 1872], boating: ["d/d8/Mary_Cassatt_-_The_Boating_Party_-_Google_Art_Project.jpg", "Mary Cassatt", "The Boating Party", "1893–94"], boulevard: ["7/79/Camille_Pissarro_-_Boulevard_Montmartre,_morning,_cloudy_weather_-_Google_Art_Project.jpg", "Camille Pissarro", "Boulevard Montmartre, Morning, Cloudy Weather", 1897] };

// The wall as a map: each view's place in screens across and down. Clicking a painting slides the camera to that place
const MAP = { home: [0, 0], about: [0, -1], mine: [-1, 0], board: [1, 0], player: [2, 0], compare: [1, -1], order: [0, 1], lottery: [1, 1], draft: [0, 2], end: [0, 3], past: [-1, -1], pool: [-1, -2], record: [-2, -1], year: [-3, -1] };
const NEAR = { home: ["mine", "board", "order", "about", "past"], past: ["home", "pool", "record"], pool: ["past"], record: ["past", "year"], year: ["record"], order: ["home", "lottery", "draft"], lottery: ["order", "draft"], draft: ["order", "end"], end: ["draft"], board: ["home", "player", "compare"], mine: ["home", "player"], player: ["board"], compare: ["board"], about: ["home"] }, GAP = 1.3;   // GAP leaves room between views for the paintings that run off the screen
// n painting (a key of N), p crop, F [left, top, width, height] in per cent or at a place named in gallery.css, k which frame, f how wide, go where it leads, t its title, s title size
const VIEW = {
  home: [
    { n: "starry", p: "42% 50%", F: [32, 15, 38, 69], k: 3, f: 46, go: "#/draft", t: "Mock draft", s: 74 },
    { n: "suicide", p: "62% 50%", F: [4.5, 45, 24.5, 43], k: 0, f: 30, go: "#/mine", t: "My board", s: 50 },
    { n: "ballet", p: "38% 50%", F: [73.5, 21, 18.5, 67], k: 5, f: 32, go: "#/board", t: "Prospects", s: 42 },
    { n: "zola", p: "50% 30%", F: [16.8, 9, 11.2, 29], k: 4, f: 16, go: "#/past", t: "Past drafts", s: 25 },
    { n: "paris", p: "75% 50%", F: [-8, -13, 21, 47], k: 1, f: 36 },
    { n: "sunrise", p: "60% 85%", F: [73, -22, 23, 36], k: 2, f: 25, ro: 1 },
    { n: "terrace", p: "30% 60%", F: [95.5, 30, 17, 54], k: 0, f: 24 },
    { n: "lilies", p: "50% 40%", F: [34, 91, 22, 33], k: 2, f: 22 }],
  order: [
    { n: "jatte", p: "55% 60%", F: [7, 21, 42, 56], k: 0, f: 38, id: "st", t: "Current standings", s: 52 },
    { n: "cards", p: "50% 55%", F: [54, 14, 36, 59], k: 3, f: 44, id: "lo", t: "Random lottery", s: 52 },
    { n: "rouge", p: "70% 60%", F: [18, 83, 23, 40], k: 5, f: 22 },
    { n: "rhone", p: "50% 70%", F: [50, 82, 22, 40], k: 1, f: 30 },
    { n: "bar", p: "42% 15%", F: [93.5, 22, 19, 48], k: 4, f: 18 },
    { n: "cradle", p: "60% 30%", F: [-8, 40, 11.5, 45], k: 2, f: 22 }],
  past: [
    { n: "tuileries", p: "40% 50%", F: [7, 21, 45, 55], k: 3, f: 42, go: "#/board/past", t: "All past players", s: 52 },
    { n: "night", p: "50% 50%", F: [56.5, 14, 33.5, 59], k: 0, f: 38, go: "#/past/model", t: "Score against the draft", s: 52 },
    { n: "boulevard", p: "50% 60%", F: [21, 83, 24, 40], k: 2, f: 24 },
    { n: "regatta", p: "35% 55%", F: [52, 81, 21, 40], k: 5, f: 26 },
    { n: "almond", p: "50% 50%", F: [93.5, 24, 19, 46], k: 4, f: 18 },
    { n: "parasol", p: "50% 30%", F: [-8, 38, 11.5, 45], k: 1, f: 22 }],
  pool: [{ n: "europe", at: "a", p: "16% 50%", k: 3, f: 27 }, { n: "concorde", at: "b", p: "72% 50%", k: 5, f: 27 }],
  record: [{ n: "yellow", at: "a", p: "62% 50%", k: 0, f: 27 }, { n: "cypress", at: "b", p: "50% 60%", k: 1, f: 27 }],
  year: [{ n: "galette", at: "b", p: "50% 40%", k: 5, f: 27 }],
  lottery: [{ n: "races", at: "a", p: "62% 50%", k: 1, f: 27 }, { n: "circus", p: "50% 45%", at: "b", k: 3, f: 27 }],
  draft: [{ n: "dance", at: "a", p: "42% 50%", k: 3, f: 27 }, { n: "lunch", p: "50% 50%", at: "b", k: 5, f: 27 }],
  end: [{ n: "balcony", at: "a", p: "50% 40%", k: 0, f: 34 }, { n: "sailing", p: "50% 50%", at: "b", k: 5, f: 27 }],
  board: [{ n: "orchestra", at: "a", p: "50% 50%", k: 5, f: 27 }, { n: "gare", at: "b", p: "50% 50%", k: 1, f: 27 }],
  mine: [{ n: "rocket", at: "a1", p: "50% 50%", k: 0, f: 26 }, { n: "floor", at: "a2", p: "30% 60%", k: 2, f: 22 }, { n: "venice", at: "b", p: "50% 50%", k: 3, f: 27 }],
  about: [{ n: "window", at: "a", p: "50% 50%", k: 4, f: 27 }, { n: "crows", at: "b", p: "50% 50%", k: 2, f: 27 }],
  player: [{ n: "garden", at: "b", p: "50% 50%", k: 3, f: 27 }, { n: "", at: "a1", k: 0, f: 30 }, { n: "boating", at: "a2", p: "40% 40%", k: 5, f: 22 }],
  compare: [{ n: "victoire", at: "b", p: "50% 50%", k: 5, f: 27 }] };
const SC = [["dance", "42% 50%", 3], ["umbrellas", "50% 40%", 1], ["railway", "30% 50%", 0], ["absinthe", "60% 40%", 4], ["bathers", "50% 50%", 2]];   // the draft's own painting changes every six picks
const KEYS = Object.keys(VIEW), rm = matchMedia("(prefers-reduced-motion: reduce)").matches, phone = innerWidth < 821;
// ---- six mouldings, each drawn to the size of its painting. Light falls from the top left. [from, to, brightness, wood]
const WOOD = { g: [232, 184, 92], o: [203, 150, 68], p: [236, 214, 166], e: [58, 48, 40], w: [134, 82, 44] };
const cove = (a, b, n, lo, hi, w) => Array.from({ length: n }, (_, i) => [a + (b - a) * i / n, a + (b - a) * (i + 1) / n, lo + (hi - lo) * i / (n - 1), w]);
const MOULD = [
  [[0, 7, .5], [7, 13, 1.12], [13, 17, .62], [17, 37, .86], [37, 41, 1.2], [41, 51, .72], [51, 56, 1.1], [56, 60, .28]],                                     // leaf and bead
  [[0, 4, .5, "o"], [4, 9, 1.25, "o"], [9, 12, .6, "o"], ...cove(12, 44, 9, .55, 1.2, "o"), [44, 47, .55, "o"], [47, 54, 1.22, "o"], [54, 60, .32, "o"]],     // plain deep scoop
  [[0, 5, .8, "e"], [5, 8, 2, "e"], ...cove(8, 38, 6, 1.35, .7, "e"), [38, 41, 1.7, "e"], [41, 46, .5, "e"], [46, 55, 1.1], [55, 60, .4]],                     // black with a gold lip
  [[0, 5, .45], [5, 9, 1.15], ...cove(9, 40, 7, 1.05, .6), [40, 44, 1.25], [44, 48, .55], [48, 55, 1], [55, 60, .28]],                                         // deep carving, shells
  [[0, 6, .7, "p"], [6, 14, 1.05, "p"], [14, 20, .74, "p"], [20, 40, .97, "p"], [40, 46, .72, "p"], [46, 55, 1.06, "p"], [55, 60, .4, "p"]],                   // pale, two rows of beads
  [[0, 5, .6, "w"], [5, 10, 1.35, "w"], ...cove(10, 36, 6, 1.15, .72, "w"), [36, 40, .5, "w"], [40, 44, 1.2], [44, 50, .7], [50, 56, 1.15], [56, 60, .3]]];     // walnut with a gold slip
function gilt(w, h, f, kind) {
  const W = w * 60 / f, H = h * 60 / f, hue = (l, m = "g") => `rgb(${WOOD[m].map(c => Math.min(255, c * l | 0)).join()})`; let o = "";
  MOULD[kind].forEach(([a, b, l, m]) => { const X = W - a, Y = H - a, x = W - b, y = H - b; [[`${a},${a} ${X},${a} ${x},${b} ${b},${b}`, 1.08], [`${X},${a} ${X},${Y} ${x},${y} ${x},${b}`, .74], [`${a},${Y} ${X},${Y} ${x},${y} ${b},${y}`, .62], [`${a},${a} ${a},${Y} ${b},${y} ${b},${b}`, .92]].forEach(([p, k]) => { const c = hue(l * k, m); o += `<polygon points="${p}" fill="${c}" stroke="${c}" stroke-width=".4"/>`; }); });
  const D = kind === 4 ? "#94794a" : "#7d571e", M = kind === 4 ? "#dcc592" : "#c4913d", B = kind === 4 ? "#fbefcf" : "#f1cd79";
  const leaf = (x, y, r, z = 1) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${z})"><path d="M-10 8Q-9 -4 0 -9Q9 -4 10 8Q4 3 0 9Q-4 3 -10 8Z" fill="${D}"/><path d="M-7 5Q-6 -4 0 -7Q6 -4 7 5Q3 1 0 6Q-3 1 -7 5Z" fill="${B}"/><path d="M0 -6V5" stroke="${D}" stroke-width="1.2"/></g>`, bead = (x, y, r = 3.5) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${D}"/><circle cx="${x - .6}" cy="${y - .7}" r="${r * .77}" fill="${B}"/>`;
  const scroll = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r})"><path d="M-17 9Q-15 -8 -2 -9Q8 -9 8 -1Q8 5 2 5Q-3 5 -3 1Q-10 1 -17 9ZM17 -8Q15 9 5 11Q12 3 17 -8Z" fill="${D}"/><path d="M-14 5Q-12 -6 -2 -7Q6 -7 6 -1Q6 3 2 3Q-1 3 -1 0Q-8 -1 -14 5ZM15 -4Q13 6 8 9Q12 3 15 -4Z" fill="${B}"/></g>`;
  const shell = (x, y, r, z = 1) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${z})"><path d="M-24 16Q-28 -14 0 -25Q28 -14 24 16Q12 10 0 19Q-12 10 -24 16Z" fill="${D}"/>${[-52, -30, -10, 10, 30, 52].map(a => `<path transform="rotate(${a} 0 13)" d="M0 12Q-5 -8 0 -20Q5 -8 0 12Z" fill="${B}"/>`).join("")}<circle cy="13" r="5" fill="${M}" stroke="${D}"/></g>`;
  const rose = (x, y, r) => `<g transform="translate(${x} ${y}) rotate(${r})"><circle r="26" fill="${D}"/>${[0, 45, 90, 135, 180, 225, 270, 315].map(a => `<path transform="rotate(${a})" d="M0 -25Q10 -15 0 -5Q-10 -15 0 -25Z" fill="${a % 90 ? M : B}" stroke="${D}"/>`).join("")}<circle r="6.5" fill="${B}" stroke="${D}" stroke-width="1.5"/></g>`;
  const run = (len, gap, put) => { const n = Math.max(1, Math.round((len - 120) / gap)), s = (len - 120) / n; for (let i = 0; i < n; i++) put(60 + s * (i + .5)); }, both = (gap, at, g) => { run(W, gap, t => { o += g(t, at, 0) + g(t, H - at, 180); }); run(H, gap, t => { o += g(at, t, -90) + g(W - at, t, 90); }); }, corners = g => { o += g(30, 30, -45) + g(W - 30, 30, 45) + g(W - 30, H - 30, 135) + g(30, H - 30, 225); };
  if (kind === 0) { both(20, 27, leaf); both(10, 46, (x, y) => bead(x, y)); corners(rose); }
  if (kind === 3) { both(34, 25, scroll); both(8, 51.5, (x, y) => bead(x, y, 2.6)); corners((x, y, r) => shell(x, y, r, 1.25)); o += shell(W / 2, 27, 0) + shell(W / 2, H - 27, 180) + shell(27, H / 2, -90) + shell(W - 27, H / 2, 90); }
  if (kind === 4) { both(11, 10, (x, y) => bead(x, y, 4)); both(9, 50.5, (x, y) => bead(x, y, 3.2)); }
  if (kind === 5) { both(9, 47, (x, y) => bead(x, y, 2.6)); }
  if (kind === 2) { both(12, 50.5, (x, y, r) => leaf(x, y, r, .5)); }
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${o}</svg>`)}`;
}

// a frame is drawn once onto a canvas, so moving it costs nothing
const root = document.documentElement, el = h => { const t = document.createElement("template"); t.innerHTML = h.trim(); return t.content.firstChild; };
const later = new Map(), dry = e => { const w = e.offsetWidth, h = e.offsetHeight, f = parseFloat(getComputedStyle(e).getPropertyValue("--f")), c = e.firstChild, z = Math.min(2, devicePixelRatio || 1); if (!w || !h || !f) return; const i = new Image(); i.onload = () => { c.width = w * z; c.height = h * z; c.getContext("2d").drawImage(i, 0, 0, c.width, c.height); e.classList.add("hung"); }; i.src = gilt(w, h, f, +e.dataset.k); };
const RO = new ResizeObserver(L => L.forEach(({ target: e }) => { clearTimeout(later.get(e)); if (e.classList.contains("hung")) later.set(e, setTimeout(dry, 120, e)); else dry(e); const i = e.querySelector("img[data-w]"); if (i && wide(i) > +i.dataset.w && !Q.includes(i)) { Q.push(i); first(); } }));
const seen = new Set(), hang = k => { if (!seen.has(k)) { seen.add(k); V[k].querySelectorAll(".pc").forEach(e => RO.observe(e)); } };

// ---- pictures: the open view first. The views next to it wait until the page has loaded, and the rest until someone gets near them. Each is decoded before it is shown
const Q = [], src = (n, w) => { const f = N[n][0]; return `https://upload.wikimedia.org/wikipedia/commons/thumb/${f}/${w}px-${f.split("/")[2]}`; }, BIG = /starry|tuileries|night|almond|races|lunch|galette|jatte|cards|boulevard|gare|venice|crows|rouge|yellow|cypress|bedroom|irises|regatta|garden|sailing|europe|concorde|bathers|victoire/;
const old = n => { const f = decodeURIComponent(N[n][0].split("/")[2]); return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(f)}?width=960`; }; let busy = 0, calm = false;
// width over height of each painting, so the smallest copy that is still sharp in its frame can be asked for. 0 = not shown at this window size
const ASP = { almond: 1.27, balcony: .72, ballet: .87, bar: 1.37, boating: 1.3, boulevard: 1.27, cards: 1.22, circus: .8, concorde: 1.41, cradle: .82, crows: 2.1, cypress: 1.28, dance: 1.32, europe: 1.36, floor: 1.42, galette: 1.34, garden: 1.33, gare: 1.37, jatte: 1.5, lilies: 3.01, lunch: 1.35, night: 1.27, orchestra: .82, parasol: .81, paris: 1.32, races: 1.96, regatta: 1.55, rhone: 1.29, rocket: .75, rouge: 1.14, sailing: 1.32, starry: 1.26, suicide: 1.23, sunrise: 1.29, terrace: .76, tuileries: 1.57, venice: 1.41, victoire: 1.38, window: .68, yellow: 1.29, zola: .76 };
const wide = i => { const n = i.dataset.n, top = BIG.test(n) && !phone && !i.dataset.s ? 1280 : 960, w = i.clientWidth, need = Math.max(w, i.clientHeight * (ASP[n] || 2)) * Math.min(2, devicePixelRatio || 1); return !w ? 0 : ASP[n] && need <= 520 ? 500 : need <= 990 ? 960 : top; };
const rank = i => { const v = i.closest(".vw"), k = v && v.dataset.v; return k === now ? 0 : now && NEAR[now].includes(k) ? 1 : 9; };
const show = i => (i.decode ? i.decode() : Promise.resolve()).catch(() => {}).then(() => i.classList.add("in"));
function feed() { while (Q.length) { const r = rank(Q[0]); if (r > 1 || r && !calm || busy >= (r ? 3 : 8)) return; const i = Q.shift(), n = i.dataset.n, w = wide(i); i.dataset.w = w; if (!w) continue; busy++; if (!r && n === VIEW[now][0].n) i.fetchPriority = "high"; let t = 0; const end = ok => { if (!ok && t < 5) { t++; return setTimeout(() => { i.src = t % 2 ? old(n) : src(n, 960); }, 400 * t); } i.onload = i.onerror = null; busy--; if (ok) show(i); feed(); }; i.onload = () => end(1); i.onerror = () => end(0); i.src = src(n, w); } }
const first = () => { Q.sort((a, b) => rank(a) - rank(b)); feed(); };
const idle = f => window.requestIdleCallback ? requestIdleCallback(f, { timeout: 1500 }) : setTimeout(f, 60), around = () => { if (calm) (function next(L) { if (L.length) idle(() => { hang(L[0]); next(L.slice(1)); }); })(NEAR[now]); };
addEventListener("load", () => setTimeout(() => { calm = true; around(); first(); }, 200), { once: true });

// Ryan Osborn's signature, painted into the corner of one picture
const RYAN = `<svg class="ro" viewBox="40 8 198 136" role="img" aria-label="Signed RO"><path d="M52 138C60 104 70 66 82 30M44 48C62 22 112 8 122 32C130 54 98 76 74 80C92 84 100 108 118 122C138 136 150 108 156 86C164 54 192 34 210 50C228 68 214 112 186 122C160 130 148 104 160 78C170 56 196 46 232 52"/></svg>`;
const piece = q => {
  const go = q.t, e = document.createElement(q.go ? "a" : go ? "button" : "div"), set = (k, v) => e.style.setProperty(k, v); e.className = `pc ${q.at || "free"}${go ? " bt" : ""}`; e.dataset.k = q.k || 0; e.dataset.n = q.n; if (q.id) e.dataset.c = q.id; set("--f", (phone ? Math.max(12, q.f * .5) : q.f || 24) + "px");
  if (q.F) ["--fx", "--fy", "--fw", "--fh"].forEach((k, i) => set(k, q.F[i] + "%")); if (q.s) set("--t", `clamp(${q.s * .6}px,${(q.s / 14.4).toFixed(2)}vw,${q.s * 1.3}px)`);
  e.innerHTML = `<canvas class="fr"></canvas><span class="im">${q.n ? `<img alt="" data-n="${q.n}"${q.F && q.F[2] < 24 && !go ? ` data-s="1"` : ""} style="object-position:${q.p || "50% 50%"}" draggable="false">` : ""}${go ? `<span class="lab"><b>${q.t}</b>${q.id ? "<em></em>" : ""}</span>` : ""}${q.ro ? RYAN : ""}</span>`;
  if (q.n) Q.push(e.querySelector("img")); if (q.go) { e.href = q.go; e.draggable = false; } if (q.id) e.onclick = () => pick[q.id](); if (go) e.onfocus = () => name(q.n);
  return e; };

// ---- the wall
let now = "";
const pick = {}, V = {}, cap = document.getElementById("cap"), world = document.getElementById("world"), name = n => { if (N[n]) { const [, who, t, y] = N[n]; cap.innerHTML = `${who}, <i>${t}</i>, ${y}`; } };
KEYS.forEach(k => { const v = V[k] = document.createElement("section"); v.className = "vw " + k; v.dataset.v = k; v.inert = true; v.style.left = MAP[k][0] * GAP * 100 + "%"; v.style.top = MAP[k][1] * GAP * 100 + "%"; v.append(...VIEW[k].map(piece));
  if (k === "home") v.append(el(`<h1 class="ttl">Prospect Index</h1>`), el(`<div class="how"><a href="#/about">How it works</a>${document.getElementById("acct") ? `<button type="button" data-signin data-who>Sign in</button>` : ""}</div>`)); else if (k === "order") v.append(el(`<h1 class="ttl">Set the draft order</h1>`)); else if (k === "past") v.append(el(`<h1 class="ttl">Past drafts</h1>`));
  if (/lottery|draft|end|order|year/.test(k)) v.append(el(`<div class="mock"></div>`)); else if (k !== "home" && k !== "past") v.append(el(`<div class="room"><div class="leaf"></div></div>`)); world.append(v); });
let scene = 0, off = 0; const at = [0, 0];
function go(k) {
  const s = /^s(\d)/.exec(k), v = s ? "draft" : k;
  if (s && +s[1] !== scene) { scene = +s[1]; const [n, p, fk] = SC[scene], was = V.draft.querySelectorAll(".a"), e = piece({ n, at: "a", p, k: fk, f: 27 }); V.draft.prepend(e); RO.observe(e); const i = Q.pop(); if (i) { i.onload = () => show(i); i.src = src(n, 960); } e.style.zIndex = 1; e.animate([{ transform: "translateY(-125%)" }, { transform: "none" }], { duration: rm || now !== v ? 1 : 460, easing: "cubic-bezier(.5,0,.1,1)" }).onfinish = () => { was.forEach(o => o.remove()); e.style.zIndex = ""; }; }
  name(v === "draft" ? SC[scene][0] : VIEW[v][0].n); if (v === now) return;
  const [x, y] = MAP[v], far = Math.hypot(x - at[0], y - at[1]), ms = rm || !now ? 0 : Math.min(900, 540 + 90 * far), away = now; at[0] = x; at[1] = y; now = v; document.body.dataset.view = v;
  KEYS.forEach(q => { V[q].inert = q !== v; if (q === v || q === away) V[q].classList.add("on"); });
  world.style.transition = ms ? `transform ${ms}ms cubic-bezier(.6,.02,.12,1)` : "none"; world.style.transform = `translate3d(${-x * GAP * 100}%,${-y * GAP * 100}%,0)`; root.classList.add("sliding");
  clearTimeout(off); off = setTimeout(() => { root.classList.remove("sliding"); KEYS.forEach(q => { V[q].classList.toggle("on", q === v || NEAR[v].includes(q)); if (q !== v) { const r = V[q].querySelector(".leaf,.mock"); if (r && r.firstChild) r.replaceChildren(); } }); around(); }, ms + 60);
  hang(v); first();
}
// a player's own photo hangs where the painting would
function portrait(us, tint, ini, who) { const m = V.player.querySelector(".a1 .im"); m.style.background = tint; m.innerHTML = `<i>${ini}</i>`; if (!us.length) return; const i = new Image(); let k = 0; i.alt = who; i.onload = () => m.classList.add("ok"); i.onerror = () => { if (us[++k]) i.src = us[k]; else i.remove(); }; m.classList.remove("ok"); i.className = "in"; i.src = us[0]; m.append(i); }

window.WALL = { gilt, src, art: N, go, room: k => V[k].querySelector(".leaf,.mock"), portrait, wide: (k, on) => V[k].classList.toggle("wide", on), get now() { return now; } };
window.WALLFLOW = { dark: true, disc: true, wall: go, room: k => V[k].querySelector(".mock"),
  order(m, q) { const L = k => V.order.querySelector(`[data-c=${k}] em`), n = phone ? 7 : 8; L("st").innerHTML = q.st.slice(0, n).map((t, i) => `<i>${i + 1}${q.logo(t)}</i>`).join(""); L("lo").innerHTML = q.top.map(t => `<i class="ball">${q.lite(t)}</i>`).join(""); pick.st = q.standings; pick.lo = q.lottery; },
pool(i, n) { const out = i < 21, k = out ? i / 21 : (i - 21) / (n - 21), a = k * 6.283 - 1.57 + (out ? 0 : .2), r = out ? 1 : .77; return `left:calc(50% + min(39cqw,43cqh)*${(Math.cos(a) * r).toFixed(3)});top:calc(46% + min(50cqw,39cqh)*${(Math.sin(a) * r).toFixed(3)})`; },
  scene: n => "s" + ((n - 1) / 6 | 0) % SC.length,
  moment(mo, { p, s, anim, el, pic, team, ms }) {
    const e = el(`<div class="br"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><filter id="rg" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".012 .09" numOctaves="2" seed="${s.n}"/><feDisplacementMap in="SourceGraphic" scale="16"/></filter><g filter="url(#rg)">${Array.from({ length: 7 }, (_, i) => { const y = 4 + i * 15.5, D = i % 2 ? `M108 ${y - 4}Q50 ${y + 9} -8 ${y}` : `M-8 ${y + 3}Q50 ${y - 9} 108 ${y}`; return `<path pathLength="1" d="${D}"/><path class="l" pathLength="1" d="${D}" transform="translate(0 ${i % 3 * 3 - 4})"/>`; }).join("")}</g></svg><span class="ph">${pic(p)}</span><p>Pick ${s.n}, ${team.name}<b>${p.name}</b></p></div>`); mo.append(e);
    e.querySelectorAll("path").forEach((q, i) => anim(q, [{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], 260, { delay: (i >> 1) * 32, easing: "cubic-bezier(.5,0,.3,1)" }));
    anim(e.querySelector("p"), [{ opacity: 0, transform: "translateX(-14px)" }, { opacity: 1, transform: "none" }], 260, { delay: 190 }); anim(e.querySelector(".ph"), [{ opacity: 0, transform: "translateY(24px)" }, { opacity: 1, transform: "none" }], 300, { delay: 210 });
    anim(e, [{ opacity: 1 }, { opacity: 1, offset: .88 }, { opacity: 0 }], ms, { easing: "linear" }).onfinish = () => e.remove();
  } };
// whichever painting is under the mouse is named, buttons or not, half off the screen or behind a panel
let mx = 0, my = 0, look = 0; addEventListener("pointermove", e => { mx = e.clientX; my = e.clientY; if (!look) look = requestAnimationFrame(() => { look = 0; if (root.classList.contains("sliding")) return; const p = document.elementsFromPoint(mx, my).find(x => x.classList.contains("pc")); if (p) name(p.dataset.n); }); }, { passive: true });
// the first view is on screen before the data has loaded
const h = location.hash.replace(/^#\/?/, "").split("/"), oldies = h[0] === "past" ? !h[1] ? "past" : h[1] === "model" || h[1] === "redraft" ? h[2] ? "year" : "record" : "player" : h[0] === "board" && h[1] ? "pool" : ""; go(oldies || { mine: "mine", about: "about", p: "player", draft: "order", board: "board", scout: "compare" }[h[0]] || "home");
})();
