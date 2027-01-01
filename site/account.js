// Accounts. Google sign-in, and a private copy of your board, tiers, redrafts and mock drafts, so they open on any device.
// The site works in full without it: everything is kept in the browser first, and copied to the account when someone is signed in.
// Nothing from Google is loaded until someone opens the sign-in window or has signed in before. Who may read what: firestore.rules
window.ACCOUNT = (() => {
const CONFIG = window.ACCOUNT_CONFIG || null, SDK = "https://www.gstatic.com/firebasejs/13.5.1/firebase-";
const KEYS = { board: "pb-myboard", tiers: "pb-mytiers", redrafts: "pb-redraft", mocks: "pb-mocks" }, MOCKS = 20;
const raw = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, put = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) { /* storage blocked */ } };
const parse = s => { try { return JSON.parse(s); } catch (e) { return null; } }, esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const changed = () => new Set(parse(raw("pb-changed")) || []), mark = S => put("pb-changed", S.size ? JSON.stringify([...S]) : null);   // edited here and not yet in the account
const link = () => raw("pb-account"), on = !!(CONFIG || window.ACCOUNT_TEST) && self === top;   // never inside another site's frame, where clicks can be faked
let cloud = null, loading = null, user = null, state = "", timer = 0, busy = null, pulled = 0, ask = null, sure = "", note = "";

// ---- Google's side, behind six plain calls
async function firebase() {
  const [A, U, F] = await Promise.all(["app", "auth", "firestore-lite"].map(m => import(`${SDK}${m}.js`)));
  const app = A.initializeApp(CONFIG), auth = U.initializeAuth(app, { persistence: [U.indexedDBLocalPersistence, U.browserLocalPersistence] }), db = F.getFirestore(app), at = () => F.doc(db, "users", auth.currentUser.uid);
  const who = () => { const u = auth.currentUser; return u && { uid: u.uid, name: u.displayName || "", email: u.email || "" }; }, google = () => { const g = new U.GoogleAuthProvider(); g.setCustomParameters({ prompt: "select_account" }); return g; };
  await auth.authStateReady();
  return { who, signIn: async () => { await U.signInWithPopup(auth, google(), U.browserPopupRedirectResolver); return who(); }, signOut: () => U.signOut(auth),
    load: async () => { const s = await F.getDoc(at()); return s.exists() ? s.data() : null; }, save: patch => F.setDoc(at(), { ...patch, v: 1, updated: F.serverTimestamp() }, { merge: true }),
    erase: async () => { await U.reauthenticateWithPopup(auth.currentUser, new U.GoogleAuthProvider(), U.browserPopupRedirectResolver); await F.deleteDoc(at()); await U.deleteUser(auth.currentUser); } };
}
const start = () => loading = loading || (window.ACCOUNT_TEST ? Promise.resolve(window.ACCOUNT_TEST) : firebase()).then(c => cloud = c, e => { loading = null; throw e; });

// ---- keeping the two copies the same
const mix = { redrafts: (a, b) => ({ ...a, ...b }), mocks: (a, b) => [...new Map([...(a || []), ...(b || [])].map(x => [x.t, x])).values()].sort((x, y) => y.t - x.t).slice(0, MOCKS) };   // b wins
const both = S => { if (S.has("board") || S.has("tiers")) { S.add("board"); S.add("tiers"); } return S; };   // a board and its tiers belong together
function take(data, names) { let board = 0; names.forEach(n => { const v = typeof data[n] === "string" && parse(data[n]) ? data[n] : null; if (v && v !== raw(KEYS[n])) { put(KEYS[n], v); if (n === "board" || n === "tiers") board = 1; } }); if (board) window.BOARD.reload(); }
function meet(data) {   // the account's copy has arrived
  const C = both(changed());
  Object.keys(mix).forEach(n => { if (C.has(n) && data[n]) put(KEYS[n], JSON.stringify(mix[n](parse(data[n]), parse(raw(KEYS[n]))))); });
  take(data, Object.keys(KEYS).filter(n => !C.has(n))); mark(C);
}
async function pull() {
  const data = await cloud.load() || {}; pulled = Date.now();
  if (link() !== user.uid) {   // first time this account is used in this browser
    const C = changed();
    if (link()) { if (!C.size) { Object.values(KEYS).forEach(k => put(k, null)); window.BOARD.reload(); } }   // what is here belonged to another account
    else { if (window.BOARD.edited()) C.add("board"); ["redrafts", "mocks"].forEach(n => { if (raw(KEYS[n])) C.add(n); }); }
    both(C); mark(C);
    if (C.has("board") && data.board && data.board !== raw(KEYS.board)) { ask = data; paint(); open(); return; }
    put("pb-account", user.uid);
  }
  meet(data); await push();
}
function choose(mine) { const data = ask; ask = null; if (!mine) { const C = changed(); C.delete("board"); C.delete("tiers"); mark(C); put("pb-myboard-before", raw(KEYS.board)); } put("pb-account", user.uid); meet(data); sync(push); paint(); }
async function push() {
  const C = both(changed()); if (!C.size) return; const patch = {}; C.forEach(n => { const v = raw(KEYS[n]); if (v) patch[n] = v; });
  if (Object.keys(patch).length) await cloud.save(patch); const now = changed(); C.forEach(n => { if (!(n in patch) || raw(KEYS[n]) === patch[n]) now.delete(n); }); mark(now); if (now.size) later();
}
// one thing at a time; a failure is tried again
function sync(f) { clearTimeout(timer); return busy = (busy || Promise.resolve()).then(async () => { if (!user || ask) return; say("Saving…"); try { await f(); say(ask ? "" : "Everything is saved to your account."); } catch (e) { console.warn("account:", e.code || e.message); say("Not saved to your account yet. It’s kept in this browser and will be tried again."); timer = setTimeout(() => sync(f), 20000); } }); }
const later = () => { clearTimeout(timer); timer = setTimeout(() => sync(push), 1200); };
function touch(n) { const C = changed(); C.add(n); mark(C); if (user && !ask) later(); }
const again = () => { if (user && !ask && document.visibilityState === "visible" && Date.now() - pulled > 15000) sync(pull); };
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden" && user && !ask && changed().size) sync(push); else again(); }); addEventListener("focus", again); addEventListener("online", () => { pulled = 0; again(); });

// ---- the button in the menu and its window
let box, btn; const WHO = `<svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="5.6" r="3.4"/><path d="M2.4 16c.6-3.6 3.2-5.2 6.6-5.2s6 1.6 6.6 5.2"/></svg>`;
const G = `<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>`;
const mocks = () => { const L = parse(raw(KEYS.mocks)); return Array.isArray(L) ? L.filter(x => x && x.t && Array.isArray(x.p) && x.p.length) : []; };
const day = t => new Date(t).toLocaleDateString("en-AU", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const say = t => { state = t; const p = box?.querySelector("[role=status]"); if (p) p.textContent = t; tell(); };
function paint() {
  if (btn) { btn.querySelector("span").textContent = user ? "Account" : "Sign in"; btn.setAttribute("aria-label", user ? "Your account" : "Sign in"); btn.classList.toggle("in", !!user); document.querySelectorAll("[data-who]").forEach(e => { e.textContent = user ? "Account" : "Sign in"; }); } tell(); if (!box) return;
  const L = mocks(), h = t => `<header><h2>${t}</h2><button type="button" data-a="close">Close</button></header>`;
  box.innerHTML = ask ? `<header><h2>Which board do you want to keep?</h2></header><p>Your account has a board, and this browser has a different one.</p><div class="acts"><button type="button" class="main" data-a="theirs">Use my account’s board</button><button type="button" data-a="ours">Keep this browser’s board</button></div><p class="small">The one you keep replaces the other on all your devices.</p>`
    : !user ? `${h("Save your board")}<p>Sign in to keep your board and mock drafts, and open them on any device.</p><div class="acts"><button type="button" class="goog" data-a="in" ${cloud ? "" : "disabled"}>${G}<span>Sign in with Google</span></button></div><p role="status">${esc(note)}</p><p class="small">Google shares your name and email address so you can sign in. Other visitors can’t see them or your board. <a href="privacy.html">Privacy</a></p>`
    : `${h("Your account")}<p>${esc(user.name)}<br><span>${esc(user.email)}</span></p><p role="status">${esc(state)}</p>${L.length ? `<h3>Mock drafts</h3><ol>${L.map(x => `<li><button type="button" data-m="${+x.t}">${esc(day(x.t))}<small>${x.r === 2 ? "Two rounds" : "One round"}. ${x.p.slice(0, 3).map(q => esc(q[3])).join(", ")}</small></button><button type="button" data-d="${+x.t}" aria-label="Delete the draft from ${esc(day(x.t))}">Delete</button></li>`).join("")}</ol>` : ""}
      ${sure ? `<div class="sure"><p>${sure === "out" ? "Some changes haven’t reached your account. If you sign out now, they’ll be lost." : "This permanently deletes your account and everything saved in it. Your board stays in this browser. Google will ask you to confirm it’s you."}</p><div class="acts"><button type="button" class="bad" data-a="${sure === "out" ? "out2" : "erase"}">${sure === "out" ? "Sign out anyway" : "Delete my account"}</button><button type="button" data-a="no">Cancel</button></div></div>`
        : `<div class="acts"><button type="button" data-a="out">Sign out</button><button type="button" class="plain" data-a="del">Delete account</button></div>`}<p class="small">Signing out takes your board off this browser. It stays in your account. <a href="privacy.html">Privacy</a></p>`;
}
const why = e => ({ "auth/popup-blocked": "Your browser blocked the Google window. Allow pop-ups for this site and try again.", "auth/popup-closed-by-user": "", "auth/cancelled-popup-request": "", "auth/user-cancelled": "", "auth/network-request-failed": "No connection to Google. Try again in a moment." })[e.code] ?? "That didn’t work. Try again in a moment.";
function wipe() { [...Object.values(KEYS), "pb-changed", "pb-account", "pb-edited", "pb-myboard-before", "pb-espn60", "pb-mytop"].forEach(k => put(k, null)); location.reload(); }
const does = {
  close: () => box.close(), theirs: () => choose(false), ours: () => choose(true), no: () => { sure = ""; paint(); }, del: () => { sure = "del"; paint(); },
  in: async () => { note = ""; try { user = await cloud.signIn(); paint(); sync(pull).then(paint); } catch (e) { note = why(e); paint(); } },
  out: async () => { if (changed().size) await sync(push); if (changed().size) { sure = "out"; return paint(); } does.out2(); }, out2: async () => { await cloud.signOut(); wipe(); },
  erase: async () => { try { clearTimeout(timer); await busy; await cloud.erase(); user = null; sure = ""; put("pb-account", null); note = "Your account has been deleted."; paint(); } catch (e) { say(why(e) || "Nothing was deleted."); } }
};
function open() {
  if (!box) { box = document.createElement("dialog"); box.id = "account"; box.setAttribute("aria-label", "Account"); document.body.append(box); ["keydown", "wheel"].forEach(k => box.addEventListener(k, e => e.stopPropagation()));
    box.addEventListener("cancel", e => { if (ask) e.preventDefault(); }); box.addEventListener("close", () => { sure = note = ""; if (ask) setTimeout(open); });
    box.onclick = e => { if (e.target === box) return ask || box.close(); const b = e.target.closest("button"); if (!b) return; const q = b.dataset; if (q.a) does[q.a](); else if (q.m) { const x = mocks().find(m => m.t === +q.m); box.close(); if (x) window.MOCK.show(x); } else if (q.d) { put(KEYS.mocks, JSON.stringify(mocks().filter(m => m.t !== +q.d))); gone(); paint(); } }; }
  paint(); if (!box.open) box.showModal(); if (!cloud) start().then(paint, () => { note = "Sign-in couldn’t be loaded. Check your connection, or whether something is blocking Google."; paint(); });
}
// a deleted draft must not come back from the account's copy, so the shorter list is sent as it is
const gone = () => { const C = changed(); C.delete("mocks"); mark(C); if (user) sync(() => cloud.save({ mocks: raw(KEYS.mocks) })); };
addEventListener("hashchange", () => box?.open && !ask && box.close());

// ---- lines elsewhere on the site that say where things are kept
const where = () => !on ? "Saved in this browser." : user ? (ask || /^Not/.test(state) ? "Kept in this browser. Not in your account yet." : "Saved to your account.") : `Saved in this browser only. <button type="button" class="link" data-signin>Sign in</button> to open it anywhere.`;
const tell = () => document.querySelectorAll("[data-kept]").forEach(e => { const t = where(); if (e.dataset.was !== t) { e.dataset.was = t; e.innerHTML = t; } });
document.addEventListener("click", e => { if (e.target.closest("[data-signin]")) open(); });
function keepMock(x) { put(KEYS.mocks, JSON.stringify([x, ...mocks()].slice(0, MOCKS))); touch("mocks"); }

if (on) {
  btn = document.createElement("button"); btn.id = "acct"; btn.type = "button"; btn.innerHTML = `${WHO}<span></span>`; btn.onclick = open; document.getElementById("open-search").before(btn); paint();
  if (link()) addEventListener("load", () => setTimeout(() => start().then(c => { user = c.who(); paint(); if (user) sync(pull).then(paint); }, () => {}), 300), { once: true });
}
return { touch, keepMock, where, open, get user() { return user; } };
})();
