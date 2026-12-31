// The opening: the gallery is dark and its lights come up, one picture at a time.
// Plays once in a tab, and only when that tab opens on the home page. Any click or key ends it.
(() => {
  let seen = 1; try { seen = sessionStorage.getItem("opened"); sessionStorage.setItem("opened", 1); } catch (e) {}
  const nav = (performance.getEntriesByType("navigation")[0] || {}).type;
  if (seen || nav === "reload" || location.hash.replace(/^#\/?/, "") || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const root = document.documentElement, css = document.createElement("style"), extra = [css], A = [], all = s => [...document.querySelectorAll(s)], $ = s => document.querySelector(s);
  css.textContent = `html.dark,html.dark body{background:#040706}.dark #wall:before,.unlit{content:"";position:absolute;inset:0;background:#040706}.dark .home>*,.dark #cap,.dark #acct{opacity:0!important}
    .wash{position:absolute;pointer-events:none;background:radial-gradient(closest-side,#c9b98a66,#7f8a6a33 55%,#0000)}`;
  document.head.append(css); root.classList.add("dark");
  let over = false; const ENDS = ["pointerdown", "keydown", "wheel", "touchstart", "hashchange"];
  const end = () => { if (over) return; over = true; root.classList.remove("dark"); A.forEach(a => a.cancel()); extra.forEach(e => e.remove()); ENDS.forEach(k => removeEventListener(k, end, true)); };
  ENDS.forEach(k => addEventListener(k, end, true));
  const go = (e, f, ms, delay, easing = "ease-out") => { if (e) A.push(e.animate(f, { duration: ms, delay, easing, fill: "both" })); }, wait = ms => new Promise(r => setTimeout(r, ms));
  const until = (f, ms) => new Promise(r => { const t = performance.now(); (function q() { over || f() || performance.now() - t > ms ? r() : setTimeout(q, 30); })(); });

  function lights() {
    const P = all(".home .pc"), dim = document.createElement("div"), at = [620, 960, 1200, 1400]; dim.className = "unlit"; $("#world").before(dim); extra.push(dim); root.classList.remove("dark");
    go($(".home .ttl"), [{ opacity: 0, filter: "blur(3px)" }, { opacity: 1, filter: "none" }], 600, 120);
    P.forEach((p, i) => {
      go(p, [{ filter: "brightness(.03)" }, { filter: "brightness(.75)", offset: .22 }, { filter: "brightness(.55)", offset: .36 }, { filter: "brightness(1.12)", offset: .7 }, { filter: "brightness(1)" }], i < 4 ? 560 : 800, at[i] || 1580);
      if (i > 3 || innerWidth < 821) return;
      // the light that falls on the wall around it
      const c = document.createElement("div"), r = p.getBoundingClientRect(), m = r.width * .32 + 40; c.className = "wash"; c.style.cssText = `left:${r.left - m}px;top:${r.top - m * 1.1}px;width:${r.width + 2 * m}px;height:${r.height + 1.9 * m}px`; $("#world").before(c); extra.push(c);
      go(c, [{ opacity: 0 }, { opacity: .8, offset: .12 }, { opacity: .6, offset: .2 }, { opacity: 1, offset: .4 }, { opacity: 0 }], 2550 - at[i], at[i], "linear");
    });
    go(dim, [{ opacity: 1 }, { opacity: 0 }], 800, 1750, "ease-in-out"); [$(".how"), $("#cap"), $("#acct")].forEach(e => go(e, [{ opacity: 0 }, { opacity: getComputedStyle(e).opacity }], 400, 2100));
    setTimeout(end, 2600);
  }
  (async () => {
    if (document.hidden) await new Promise(r => document.addEventListener("visibilitychange", r, { once: true }));   // a tab opened behind this one waits until it is looked at
    if (document.readyState === "loading") await Promise.race([new Promise(r => document.addEventListener("DOMContentLoaded", r, { once: true })), wait(4000)]);
    await until(() => all(".home .pc.hung").length > 3 && all(".home .bt .im>img.in").length > 3, 2500);
    await Promise.race([document.fonts.load('60px "IM Fell English"'), wait(800)]).catch(() => {});
    if (!over) lights();
  })().catch(end);
})();
