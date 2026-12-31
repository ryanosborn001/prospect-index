// Runs first. The page's rules (the Content-Security-Policy line in index.html) allow scripts from files only, never from text inside the page,
// so pictures say what to do in data-pic and it is done here.
(() => {
  // if the local server drops a file, load the page once more
  addEventListener("error", e => { const t = e.target; if (/^(SCRIPT|LINK)$/.test(t.tagName) && !/^https/.test(t.href || "") && !/again/.test(name)) { name = "again"; location.reload(); } }, true);
  addEventListener("load", () => { if (window.MOCK) name = ""; });
  const next = i => { const n = i.dataset.next; if (n) { delete i.dataset.next; i.src = n; } else i.remove(); };
  const does = { face: { load: i => window.PBok(i), error: i => window.PBmiss(i) }, logo: { error: i => window.PBmiss(i) }, past: { load: i => { i.previousElementSibling.hidden = true; }, error: next }, mock: { error: i => i.remove() } };
  ["load", "error"].forEach(k => document.addEventListener(k, e => { const f = e.target.dataset && does[e.target.dataset.pic]; if (f && f[k]) f[k](e.target); }, true));
})();
