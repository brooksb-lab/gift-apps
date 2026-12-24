// Chains' opening: a disc hits the chains and drops into the basket. Then the disc in the wordmark flies at you and opens
// onto the map from its middle.
(() => {
  const { T, clamp, seg, out, outQ, io, FPS, lerp, rnd, mixc, grain, TEL, telR, telescope } = Splash;
  /* ---------- Chains: a real basket seen from a low camera. The disc flies in and the chains catch it. ---------- */
  const CAM = { y: 25, z: 62, f: 1440, cx: 512, cy: 936 };
  const P = p => { const d = CAM.z - p[2]; return [CAM.cx + p[0] * CAM.f / d, CAM.cy - (p[1] - CAM.y) * CAM.f / d]; };
  const arc = (r, y, a, b, n = 48) => Array.from({ length: n + 1 }, (_, i) => { const t = a + (b - a) * i / n; return [r * Math.cos(t), y, r * Math.sin(t)]; });
  const trace = (c, ps, close) => { c.beginPath(); ps.forEach((p, i) => { const q = P(p); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }); if (close) c.closePath(); };
  const B = { r: 11.2, y0: 51.5, y1: 55.6 }, C = { r: 13, y0: 24.5, y1: 32.5 }, A = d => d * Math.PI / 180, HIT = .95;
  function pill(c, w, h) { const r = h / 2, x = w / 2 - r; c.beginPath(); c.moveTo(-x, -r); c.lineTo(x, -r); c.arc(x, 0, r, -Math.PI / 2, Math.PI / 2); c.lineTo(-x, r); c.arc(-x, 0, r, Math.PI / 2, Math.PI * 1.5); c.closePath(); }
  function chain(c, a, r0, r1, yb, w, push, swing, color, yc = 41.8) {
    const n = 26, q = [];
    for (let i = 0; i <= n; i++) { const t = i / n, y = B.y0 + .3 - (B.y0 - yb) * t, r = r1 + (r0 - r1) * Math.pow(1 - t, 1.55), g = Math.exp(-Math.pow((y - yc) / 4.6, 2)), s = Math.sin(Math.PI * t); q.push(P([r * Math.cos(a) + push * g + swing * s, y, r * Math.sin(a) - Math.abs(push) * g * 1.2])); }
    const L = [0]; for (let i = 1; i < q.length; i++) L.push(L[i - 1] + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]));
    const at = s => { let i = 1; while (i < n && L[i] < s) i++; const k = (s - L[i - 1]) / (L[i] - L[i - 1]); return [q[i - 1][0] + (q[i][0] - q[i - 1][0]) * k, q[i - 1][1] + (q[i][1] - q[i - 1][1]) * k]; };
    const len = w * 2.25, step = len * .74, end = L[n]; c.fillStyle = c.strokeStyle = color; c.lineWidth = w * .3;
    for (let s = len / 2, j = 0; s < end; s += step, j++) { const a0 = at(Math.max(0, s - 2)), b0 = at(Math.min(end, s + 2)), m = at(s); if (typeof color === 'function') c.fillStyle = c.strokeStyle = color(m[1]); c.save(); c.translate(m[0], m[1]); c.rotate(Math.atan2(b0[1] - a0[1], b0[0] - a0[0])); if (j % 2) { pill(c, len, w * .32); c.fill(); } else { pill(c, len, w); c.stroke(); } c.restore(); }
  }
  const BACK = [200, 235, 270, 305, 340], FRONT = [[172, 2], [138, 4.6], [106, 2.6], [74, .9], [42, .3], [8, 0]];
  function drawDisc(c, d) {
    const e = (r, dy) => Array.from({ length: 61 }, (_, i) => { const t = i / 60 * T, x = r * Math.cos(t), z = r * Math.sin(t); return [d.x + x * Math.cos(d.tilt), d.y + dy + x * Math.sin(d.tilt) - z * Math.sin(d.roll), d.z + z * Math.cos(d.roll)]; });
    c.lineJoin = 'round';
    trace(c, e(7, 0), true); c.fillStyle = c.strokeStyle = '#8E3418'; c.lineWidth = 16; c.fill(); c.stroke();
    const a = P([d.x - 7, d.y + 3, d.z]), b = P([d.x + 7, d.y - 3, d.z]), g = c.createLinearGradient(a[0], a[1], b[0], b[1]); g.addColorStop(0, '#F09A6E'); g.addColorStop(1, '#C8552D');
    trace(c, e(7, .95), true); c.fillStyle = c.strokeStyle = g; c.lineWidth = 14; c.fill(); c.stroke();
    trace(c, e(4.76, 1.15), true); c.globalAlpha = .7; c.fillStyle = '#F4B08C'; c.fill(); c.globalAlpha = 1;
  }
  /* After the hit: the disc sinks into the chains, the chains give, then it drops into the tray under gravity
     (inches and seconds, g = 386 in/s squared, slowed a little by the chains at first), bounces twice and settles. */
  const REST = { x: -5.6, y: 42.4, z: 4.5, tilt: .1, roll: -.2 }, FLOOR = C.y0 + 2.4;
  function discAfter(h) {
    const A0 = .1; // time spent pressing into the chains
    const sink = 2.4 * Math.sin(Math.min(h / A0, 1) * Math.PI / 2);
    if (h < A0) return { x: REST.x + sink, y: REST.y + .3 * Math.sin(h / A0 * Math.PI), z: REST.z - sink * .3, tilt: .1, roll: REST.roll, press: h / A0, fall: 0 };
    // fall, with a fixed-step integration so the bounce is real
    let y = REST.y, v = 0, tt = 0, landed = -1, bounces = 0; const dt = .002;
    while (tt < h - A0) { const g = tt < .06 ? 220 : 386; v -= g * dt; y += v * dt; tt += dt; if (y < FLOOR) { y = FLOOR; if (landed < 0) landed = tt; if (Math.abs(v) > 18 && bounces < 3) { v = -v * .28; bounces++; } else v = 0; } }
    const fp = clamp((REST.y - y) / (REST.y - FLOOR)), e = 1 - Math.pow(1 - fp, 2), ls = landed < 0 ? 0 : (h - A0 - landed);
    const wob = landed < 0 ? 0 : Math.exp(-5 * ls) * Math.sin(ls * 26) * .12;
    return { x: lerp(REST.x + 2.4, -1.2, e), y, z: lerp(REST.z - .7, 1.5, e), tilt: lerp(.1, .34, Math.sin(fp * Math.PI)) + (landed < 0 ? 0 : .16) + wob, roll: lerp(REST.roll, -.06, e), press: 1, fall: fp, landed: landed >= 0, ls };
  }
  function chains(c, W, H, t, f) {
    const s = Math.min(W * .98, H * .48) / 1024, ox = W / 2 - 512 * s, oy = H * .12, unit = (x, y) => [ox + x * s, oy + y * s];
    const bg = c.createRadialGradient(W / 2, H * .36, 0, W / 2, H * .36, H * .78); bg.addColorStop(0, '#29507F'); bg.addColorStop(.5, '#16305A'); bg.addColorStop(1, '#0A1832');
    c.fillStyle = bg; c.fillRect(0, 0, W, H);
    const h = t - HIT, up = outQ(seg(t, 0, .7)), gy = unit(0, 1270)[1];
    const D = h >= 0 ? discAfter(h) : null;
    // how hard the disc is leaning on the chains, and at what height: it follows the disc down and lets go below the chains
    const lean = D ? D.press * clamp((D.y - 31) / 7) : 0, yc = D ? Math.min(D.y, 45) : 41.8;
    // once it lets go the chains swing back and ring down
    const rel = D && D.fall > .55 ? h - .1 - .2 : -1, ring = h > 0 ? (rel > 0 ? Math.exp(-2.6 * rel) : 1) * Math.min(1, h / .05) : 0;
    const hill = (dy, col) => { c.beginPath(); c.moveTo(0, gy + dy + H * .05); c.quadraticCurveTo(W / 2, gy + dy - H * .05, W, gy + dy + H * .05); c.lineTo(W, H); c.lineTo(0, H); c.closePath(); c.fillStyle = col; c.fill(); };
    hill(-H * .03, '#12284A');
    const body = () => { c.translate(ox, oy + (1 - up) * H * .06); c.scale(s, s); c.globalAlpha = up; c.lineCap = 'round'; c.translate(512, 1290); c.rotate(h > 0 ? Math.sin(h * 17) * .012 * Math.exp(-3 * h) : 0); c.translate(-512, -1290); };
    c.save(); body();
    trace(c, [...arc(B.r, B.y0, Math.PI, T), ...arc(B.r, B.y1, T, Math.PI)], true); c.fillStyle = '#1C3A63'; c.fill();
    // light comes from above: the band shades the top of every chain, and the back ones sit in the basket's shade
    const hex = x => [1, 3, 5].map(i => parseInt(x.slice(i, i + 2), 16)), ya = P([0, B.y0, 0])[1], yb = P([0, C.y1, 0])[1];
    const vg = (top, mid, low, k) => { const A1 = hex(top), A2 = hex(mid), A3 = hex(low); return y => { const t = clamp((y - ya) / (yb - ya)), [p, q, u] = t < k ? [A1, A2, t / k] : [A2, A3, (t - k) / (1 - k)]; return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * u)).join(',')})`; }; };
    const backCol = vg('#2C4670', '#566F96', '#7E93B3', .25), frontCol = vg('#B9B2A5', '#F4EFE6', '#F4EFE6', .16);
    BACK.forEach((d, i) => chain(c, A(d), 10.2, 1.6, 33.5, 20, -lean * 1.2 * Math.max(0, Math.cos(A(d) - A(200))), ring * 1.3 * Math.sin(h * 11 + i * .7), backCol, yc));
    c.strokeStyle = '#4A6790'; c.lineWidth = 9; for (let i = 0; i < 9; i++) { const a = Math.PI + Math.PI * i / 8; trace(c, [[C.r * Math.cos(a), C.y1, C.r * Math.sin(a)], [C.r * Math.cos(a), C.y0, C.r * Math.sin(a)]]); c.stroke(); }
    trace(c, arc(C.r, C.y1, Math.PI, T)); c.strokeStyle = '#6683AA'; c.lineWidth = 13; c.stroke();
    c.fillStyle = '#B7C4D6'; c.fillRect(490, 180, 44, 1120); // the pole sits in front of the back chains
    { const m = P([0, C.y0 + .4, 0]), e = P([C.r * .55, C.y0 + .4, 0]), rx = Math.abs(e[0] - m[0]), g = c.createRadialGradient(m[0], m[1], 0, m[0], m[1], rx); g.addColorStop(0, 'rgba(6,16,34,.5)'); g.addColorStop(1, 'rgba(6,16,34,0)'); c.fillStyle = g; c.beginPath(); c.ellipse(m[0], m[1], rx, rx * .28, 0, 0, T); c.fill(); }
    c.restore();
    const rest = REST;
    if (t > .2) { c.save(); c.translate(ox, oy); c.scale(s, s);
      const u = seg(t, .2, HIT);
      if (h < 0) {
        const at = q => ({ x: -46 * (1 - q) + rest.x * q - 9 * Math.sin(Math.PI * q), y: rest.y - 8 * (1 - q) + 13 * Math.sin(Math.PI * q) * (1 - .35 * q), z: rest.z + 20 * (1 - q), tilt: .1 + .5 * (1 - q), roll: -.2 - .25 * (1 - q) });
        // smear frames, the way an animator draws a fast throw
        for (let i = 3; i > 0; i--) { const q = u - i * .05; if (q > 0) { c.globalAlpha = .12 * (4 - i); drawDisc(c, at(q)); c.globalAlpha = 1; } }
        drawDisc(c, at(u));
      } else drawDisc(c, D);
      c.restore(); }
    c.save(); body();
    const open = lean;
    FRONT.forEach(([d, p], i) => chain(c, A(d), 10.6, 2, 33.2, 29.5, p * open * 1.25, ring * (rel > 0 ? 2.2 : .6) * Math.sin(h * 12 + i * .55), frontCol, yc));
    trace(c, [...arc(B.r, B.y0, 0, Math.PI), ...arc(B.r, B.y1, Math.PI, 0)], true);
    const l = P([-B.r, B.y0, 0])[0], r = P([B.r, B.y0, 0])[0], g = c.createLinearGradient(l, 0, r, 0); g.addColorStop(0, '#D9A35A'); g.addColorStop(.5, '#F2CF8E'); g.addColorStop(1, '#C08440'); c.fillStyle = g; c.fill();
    c.lineJoin = 'round'; c.strokeStyle = '#F4EFE6'; c.lineWidth = 20; for (let i = 0; i < 9; i++) { const a = A(3 + 174 * i / 8); trace(c, [[C.r * Math.cos(a), C.y1, C.r * Math.sin(a)], [C.r * Math.cos(a), C.y0, C.r * Math.sin(a)]]); c.stroke(); }
    trace(c, arc(C.r, C.y0, 0, T), true); c.lineWidth = 22; c.stroke();
    trace(c, arc(C.r, C.y1, 0, Math.PI)); c.lineWidth = 38; c.stroke();
    c.restore();
    hill(0, '#0C1D38');
  }

  function moveCH(w, t, f) {
    w.querySelectorAll('.l').forEach((n, i) => { const p = outQ(seg(t, .9 + i * .045, 1.52 + i * .045)); n.setAttribute('transform', `translate(${(rnd(f, i) * .8).toFixed(2)} ${((1 - p) * 170).toFixed(1)}) rotate(${(rnd(f, i + 30) * .28).toFixed(2)} 290 75)`); });
    const d = w.querySelector('.dk'), p = seg(t, 1.35, 1.87), e = p < 1 ? 1 - Math.pow(1 - p, 3) * (1 - .15 * Math.sin(p * Math.PI)) : 1, o = Math.min(1, p / .3);
    d.setAttribute('transform', `translate(${((1 - e) * -420 + rnd(f, 50) * .7).toFixed(1)} ${((1 - e) * -60).toFixed(1)}) rotate(${((1 - e) * -30 + rnd(f, 51) * .35).toFixed(2)} 271 88)`); d.style.opacity = o;
  }

  /* Chains' way out: the wordmark's disc lifts, turns toward you and flies at the lens until it fills the screen,
     then an opening spins out from its middle, rimmed like a disc's edge, and the app is behind it. */
  function discOut({ L, cv, wm, W, H, dpr, scene, END, open, end, freeze: FREEZE }) {
    const dk = wm.querySelector('.dk'), r = dk.getBoundingClientRect(), lr = L.getBoundingClientRect();
    const sx = r.left - lr.left + r.width / 2, sy = r.top - lr.top + r.height / 2, R0 = r.width / 2, BIG = Math.hypot(W, H) * .62, FAR = Math.hypot(W, H) * .62;
    // the disc flies on its own layer above the wordmark, so it never slips behind the A
    const mk = () => { const k = document.createElement('canvas'); k.width = cv.width; k.height = cv.height; return k; };
    const tc = mk(); tc.style.cssText = 'position:absolute;inset:0;z-index:5;pointer-events:none'; L.appendChild(tc);
    const c = tc.getContext('2d'), bc = cv.getContext('2d'), op = mk(), oc = op.getContext('2d'), am = mk(), ac = am.getContext('2d');
    dk.style.opacity = 0; let t0 = 0, lastF = -1, gave = false;
    const letters = [...wm.querySelectorAll('.l')];
    const discAt = (x, y, R, k, rot, F, g2 = oc) => { // the disc face: brick with a lighter flight plate and a rim
      g2.save(); g2.translate(x, y); g2.rotate(rot); g2.scale(1, k);
      g2.beginPath(); g2.arc(0, 0, R * (1 + rnd(F, 300) * .006), 0, T); const g = g2.createLinearGradient(-R, -R, R, R); g.addColorStop(0, '#EF8A5E'); g.addColorStop(1, '#B9481F'); g2.fillStyle = g; g2.fill();
      g2.beginPath(); g2.arc(0, 0, R * .68, 0, T); g2.fillStyle = 'rgba(244,176,140,.35)'; g2.fill();
      g2.lineWidth = Math.max(1.5, R * .05); g2.strokeStyle = 'rgba(140,48,20,.55)'; g2.beginPath(); g2.arc(0, 0, R * .9, 0, T); g2.stroke();
      g2.restore(); };
    /* Grain exactly as in the opening (same tile, same strength, same frame count), but only inside what is drawn:
       the picture is drawn opaque, grained, then cut to its own shape and opacity, so none ever lands on the map. */
    const out1 = (F, paintOpaque, paintAlpha) => {
      for (const x of [oc, ac]) { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, op.width, op.height); x.setTransform(dpr, 0, 0, dpr, 0, 0); }
      paintOpaque(); if (paintAlpha) paintAlpha(); else { ac.setTransform(1, 0, 0, 1, 0, 0); ac.drawImage(op, 0, 0); }
      oc.setTransform(dpr, 0, 0, dpr, 0, 0); grain(oc, W, H, F, .11);
      oc.setTransform(1, 0, 0, 1, 0, 0); oc.globalCompositeOperation = 'destination-in'; oc.drawImage(am, 0, 0); oc.globalCompositeOperation = 'source-over';
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, tc.width, tc.height); c.drawImage(op, 0, 0);
    };
    const CX = W / 2, CY = H * .46;
    const drawing = (t, f) => {
      const F = Math.floor(END * FPS) + 1 + f;
      const p1 = clamp(t / .42), e1 = p1 * p1 * (3 - 2 * p1);
      // letters drop away a few at a time
      letters.forEach((n, i) => { const q = clamp((t - i * .03) / .22), e = q * q; n.setAttribute('transform', `translate(${(rnd(F, i) * .6).toFixed(2)} ${(e * 190).toFixed(1)})`); });
      if (t < .42) {
        scene(bc, END + t, F); // the picture behind keeps its own grain, drawn once
        const x = lerp(sx, CX, e1) + rnd(F, 310) * .6, y = lerp(sy, CY, e1) - Math.sin(p1 * Math.PI) * 60 + rnd(F, 311) * .6;
        out1(F, () => discAt(x, y, lerp(R0, BIG, Math.pow(p1, 2.4)), lerp(.32, 1, e1), lerp(-.21, .35, e1), F));
      } else {
        if (!gave) { gave = true; open(); cv.style.visibility = 'hidden'; }
        const u = t - .42 - .04, rot = .35 + (t - .42) * 1.2;
        let over = false;
        out1(F, () => {
          // opaque picture: the disc face, and plain disc orange wherever a circle has opened
          discAt(CX, CY, BIG * (1 + (t - .42) * .3), 1, rot, F);
          oc.fillStyle = '#E3764E'; oc.beginPath(); oc.arc(CX, CY, telR(u, 0, FAR) + 1, 0, T); oc.fill();
        }, () => {
          // the opacity of each layer, telescoping in from the center
          over = telescope(ac, CX, CY, u, FAR, W, H, (k, al) => { ac.globalAlpha = al; ac.fillStyle = '#000'; ac.fillRect(-W, -H, W * 3, H * 3); ac.globalAlpha = 1; });
        });
        if (over && FREEZE == null) { end(); return true; }
      }
    };
    const step = now => {
      if (!t0) t0 = now; const t = (now - t0) / 1000, f = Math.floor(t * FPS);
      if (FREEZE != null) { drawing(FREEZE, Math.floor(FREEZE * FPS)); return; }
      if (f !== lastF) { lastF = f; if (drawing(f / FPS, f)) return; }
      if (t < 1.4) requestAnimationFrame(step); else end();
    };
    requestAnimationFrame(step);
  }
  Splash.run({ draw: chains, move: moveCH, exit: discOut, end: 2.55, boil: .55 });
})();
