// Visitor numbers, by GoatCounter: a tiny picture is asked for once per page opened. No cookies, nothing kept in the browser, no outside script.
// Sends the page (never what is on someone's board), its title, the site that linked here and the screen size. Counts on the live address only.
(() => {
  const LIVE = location.hostname === "ryanosborn001.github.io" && self === top && !navigator.webdriver; let last = null, first = true;
  window.VISIT = (page, title) => {
    if (page === last) return; last = page;
    const q = new URLSearchParams({ p: "/" + page, t: title, s: [screen.width, screen.height, devicePixelRatio || 1].join(","), rnd: Math.random().toString(36).slice(2, 8) });
    let from = ""; try { from = new URL(document.referrer).origin; } catch (e) {} if (first && from && from !== location.origin) q.set("r", from); first = false;
    const url = "https://prospectindex.goatcounter.com/count?" + q; if (LIVE) new Image().src = url; else (VISIT.log = VISIT.log || []).push(url);
  };
})();
