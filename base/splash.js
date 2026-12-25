// Home Screen app: tag the root first thing, so base/grid.css can size it to the full screen before the first layout.
if (window.matchMedia && matchMedia('(display-mode: standalone)').matches || navigator.standalone === true) document.documentElement.classList.add('standalone');
// iPhone and iPad: newer iOS lays a frosted strip under the clock in Home Screen apps, which blurs anything that sits right
// below the status bar. grid.css moves titles, buttons and bars down clear of it (Dec 25).
if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) document.documentElement.classList.add('ios');
// Opening animation engine. Each app's splash.js gives it a scene, the moves for its wordmark and its way out.
// Everything is drawn on a canvas (Safari cuts moving SVG shapes at the edge) at 12 drawings a second, with a small boil and
// paper grain on each, off one clock that never jumps while the app is busy loading. A tap skips to the way out.
// Reduce Motion gets the finished picture, then a fade. base.css fades the splash out if this never runs.
window.Splash = (() => {
  const T = Math.PI * 2, clamp = x => Math.max(0, Math.min(1, x)), seg = (t, a, b) => clamp((t - a) / (b - a));
  const out = x => 1 - Math.pow(1 - x, 3), outQ = x => 1 - Math.pow(1 - x, 5), io = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  const FPS = 12; // drawings per second
  const lerp = (a, b, t) => a + (b - a) * t;
  // seeded wobble so each drawing boils a little differently, the same way every replay
  const rnd = (n, k = 0) => { const s = Math.sin(n * 91.7 + k * 47.3) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  const mixc = (a, b, k) => { const h = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)), x = h(a), y = h(b); return 'rgb(' + x.map((v, i) => Math.round(v + (y[i] - v) * k)).join(',') + ')'; };

  // paper grain: a few noise tiles, a different one on each drawing
  const GRAIN = Array.from({ length: 4 }, (_, n) => { const c = document.createElement('canvas'); c.width = c.height = 160; const x = c.getContext('2d'), d = x.createImageData(160, 160); for (let i = 0; i < d.data.length; i += 4) { const v = 128 + (Math.random() - .5) * 255 * (.6 + Math.random() * .4); d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; } x.putImageData(d, 0, 0); return c; });
  function grain(c, W, H, f, a) { c.save(); c.globalCompositeOperation = 'overlay'; c.globalAlpha = a; const g = GRAIN[f % 4], o = (f * 37) % 160; c.fillStyle = c.createPattern(g, 'repeat'); c.translate(-o, -((f * 53) % 160)); c.fillRect(0, 0, W + 160, H + 160); c.restore(); }
  /* Telescoping layers: K layers, each a little less opaque, cut by circles that grow from 0 one after another.
     Layer 0 shows outside the first circle, layer k between circle k and circle k-1, and inside the last circle nothing. */
  const TEL = { K: 6, alpha: [1, .84, .67, .5, .33, .16], gap: .07, dur: .42 };
  const telR = (u, k, far) => { const q = clamp((u - k * TEL.gap - (k % 2 ? .008 : 0)) / TEL.dur); return (1 - Math.pow(1 - q, 3)) * far; };
  function telescope(c, cx, cy, u, far, W, H, layer) {
    const r = Array.from({ length: TEL.K }, (_, k) => telR(u, k, far));
    for (let k = 0; k < TEL.K; k++) {
      const outer = k ? r[k - 1] : Infinity, inner = r[k]; if (outer <= inner + .5) continue;
      c.save(); c.beginPath();
      if (outer === Infinity) c.rect(-W, -H, W * 3, H * 3); else c.arc(cx, cy, outer, 0, T);
      if (inner > 0) { c.moveTo(cx + inner, cy); c.arc(cx, cy, inner, 0, T); }
      c.clip('evenodd'); layer(k, TEL.alpha[k]); c.restore();
    }
    return r[TEL.K - 1] >= far * .999;
  }
  function vignette(c, W, H, a) { const v = c.createRadialGradient(W / 2, H * .42, H * .2, W / 2, H * .45, H * .85); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, `rgba(0,0,0,${a})`); c.fillStyle = v; c.fillRect(0, 0, W, H); }

  // draw(c, W, H, t, f, opt): the scene. move(wm, t, f): the wordmark. exit(o): the way out, which calls o.open() when the
  // app starts to show and o.end() when nothing is left on screen. boil: how much each drawing shifts.
  function run({ draw, move, exit, end, boil = 1 }) {
    const L = document.querySelector('.splash'), cv = L && L.querySelector('canvas'), wm = L && L.querySelector('.hwm'); if (!cv || !wm) return;
    const W = L.clientWidth, H = L.clientHeight, dpr = Math.min(2, devicePixelRatio || 1), c = cv.getContext('2d'); cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    const Q = new URLSearchParams(location.search), num = k => Q.has(k) ? +Q.get(k) : null, HT = num('ht'), FT = num('ft'); // ?ht=1.5 or ?ft=.6 holds one drawing, for checking
    const scene = (c, t, f, opt) => {
      c.setTransform(dpr, 0, 0, dpr, 0, 0); c.globalAlpha = 1;
      c.translate(W / 2, H / 2); c.rotate(rnd(f, 1) * .0018 * boil); c.translate(-W / 2 + rnd(f, 2) * .55 * boil, -H / 2 + rnd(f, 3) * .55 * boil);
      draw(c, W, H, t, f, opt);
      c.setTransform(dpr, 0, 0, dpr, 0, 0); vignette(c, W, H, .42); grain(c, W, H, f, .11);
    };
    const paint = (t, f) => { scene(c, t, f); move(wm, t, f); };
    let gone = false, over = false;
    const open = () => { L.style.background = 'transparent'; L.style.pointerEvents = 'none'; }, done = () => { if (over) return; over = true; L.remove(); };
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const leave = () => {
      if (gone) return; gone = true;
      if (still) { open(); L.classList.add('done'); return setTimeout(done, 520); }
      try { exit({ L, cv, wm, W, H, dpr, scene, END: end, open, end: done, freeze: FT }); } catch (e) { done(); }
      if (FT == null) setTimeout(done, 3500);
    };
    L.style.pointerEvents = 'auto'; L.style.animation = 'none';
    if (HT != null) return paint(HT, Math.floor(HT * FPS));
    if (FT != null) { paint(end, Math.floor(end * FPS)); return leave(); }
    L.addEventListener('pointerdown', leave, { once: true, passive: true });
    if (still) { paint(60, 0); setTimeout(leave, 900); return; }
    let t = 0, last = 0, lastF = 0;
    const step = now => {
      if (gone) return;
      if (last) t += Math.min(.1, (now - last) / 1000); last = now;
      const f = Math.floor(t * FPS); if (f !== lastF) { lastF = f; paint(f / FPS, f); }
      if (t > end) return leave();
      requestAnimationFrame(step);
    };
    paint(0, 0); requestAnimationFrame(step);
    setTimeout(leave, 9000);
  }
  return { T, clamp, seg, out, outQ, io, FPS, lerp, rnd, mixc, grain, TEL, telR, telescope, vignette, run };
})();
