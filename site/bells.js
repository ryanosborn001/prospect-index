// The site's only sound: quiet bells when the lottery's first pick lands. Made in the browser, no recording. LOUD is the volume.
(() => {
  const LOUD = .24, CHORD = [392, 587.33, 783.99, 987.77, 1174.66], PARTS = [[1, .42, 2.4], [2.01, .22, 1.6], [2.99, .16, 1], [4.2, .09, .6], [5.4, .05, .35]];   // times the pitch, loudness, seconds it rings
  const ring = (cx, start) => {
    const out = cx.createGain(), hall = cx.createConvolver(), IR = cx.createBuffer(2, cx.sampleRate * 1.8, cx.sampleRate); out.gain.value = LOUD; out.connect(cx.destination);
    for (let c = 0; c < 2; c++) { const d = IR.getChannelData(c); let y = 0; for (let i = 0; i < d.length; i++) { const x = i / d.length; y += (Math.random() * 2 - 1 - y) * (.5 - .4 * x); d[i] = y * (1 - x) ** 3.2; } }
    hall.buffer = IR; const wet = cx.createGain(); wet.gain.value = .25; out.connect(wet).connect(hall).connect(cx.destination);
    CHORD.forEach((f, i) => PARTS.forEach(([r, v, s]) => { const t = start + i * .09, o = cx.createOscillator(), g = cx.createGain(); o.frequency.value = f * r; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * .42, t + .002); g.gain.exponentialRampToValueAtTime(v * .0004, t + s); g.gain.linearRampToValueAtTime(0, t + s + .02); o.connect(g).connect(out); o.start(t); o.stop(t + s + .05); }));
  };
  let cx; window.BELLS = wait => { try { cx = cx || new AudioContext(); if (cx.state === "suspended") cx.resume(); ring(cx, cx.currentTime + .02 + wait); } catch (e) {} };   // no sound is no reason to stop the lottery
  BELLS.ring = ring;
})();
