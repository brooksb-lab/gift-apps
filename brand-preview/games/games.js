// 3D games preview: Chains putting and Marsh Light Golden Hour.
// No library: a small perspective camera projects world points (meters, y up, z away from you) onto a canvas.
(function(){
const cv = document.getElementById('cv'), c = cv.getContext('2d'), $ = s => document.querySelector(s);
const hud = $('#hud'), say = $('#say'), hint = $('#hint'), end = $('#end'), card = $('#card');
const T = Math.PI * 2, cl = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, k) => a + (b - a) * k;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let W = 0, H = 0, D = 1;
function size(){ D = Math.min(2, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * D; cv.height = H * D; c.setTransform(D, 0, 0, D, 0, 0); }
addEventListener('resize', size); size();

/* ---------- camera ---------- */
const cam = { x: 0, y: 1.6, z: 0, yaw: 0, pitch: 0, hz: .5, fk: 1.6 };
const F = () => Math.min(W, H * .75) * cam.fk;
function P(x, y, z){
  const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z, cy = Math.cos(cam.yaw), sy = Math.sin(cam.yaw), cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  const x1 = dx * cy - dz * sy, z1 = dx * sy + dz * cy, y1 = dy * cp - z1 * sp, z2 = dy * sp + z1 * cp;
  if (z2 < .05) return null;
  const k = F() / z2; return { x: W / 2 + x1 * k, y: H * cam.hz - y1 * k, k, z: z2 };
}
const horizon = () => { const p = P(cam.x + Math.sin(-cam.yaw) * 1e4, cam.y, cam.z + Math.cos(cam.yaw) * 1e4); return p ? p.y : H * cam.hz; };
const quad = (pts, fill) => { const q = pts.map(p => P(...p)); if (q.some(v => !v)) return; c.beginPath(); q.forEach((v, i) => i ? c.lineTo(v.x, v.y) : c.moveTo(v.x, v.y)); c.closePath(); c.fillStyle = fill; c.fill(); };
const fog = (z, near, far) => cl((z - near) / (far - near), 0, 1);

/* ---------- shared ---------- */
let game = null, last = 0, sayT = 0;
function tell(big, small, ms = 1300){ say.innerHTML = big + (small ? '<small>' + small + '</small>' : ''); say.classList.add('on'); clearTimeout(sayT); sayT = setTimeout(() => say.classList.remove('on'), ms); }
function buzz(n){ if (navigator.vibrate) navigator.vibrate(n); }
let drag = null;
cv.addEventListener('pointerdown', e => { if (!game) return; drag = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t: performance.now(), hist: [[e.clientX, e.clientY, performance.now()]] }; try { cv.setPointerCapture(e.pointerId); } catch(_){} game.down && game.down(drag); });
cv.addEventListener('pointermove', e => { if (!drag) return; drag.x = e.clientX; drag.y = e.clientY; const n = performance.now(); drag.hist.push([e.clientX, e.clientY, n]); while (drag.hist.length > 2 && n - drag.hist[0][2] > 120) drag.hist.shift(); game.move && game.move(drag); });
['pointerup', 'pointercancel'].forEach(t => cv.addEventListener(t, e => { if (!drag) return; const d = drag; drag = null; if (t === 'pointerup') game.up && game.up(d); else game.cancel && game.cancel(); }));

/* ===================================================== Chains: Putt ===================================================== */
const putt = (() => {
  const FT = 3.28084, START = 3.05; // 10 ft
  let dist, streak, best = +localStorage.getItem('gp:putt') || 0, disc, shake = 0, wind = { mph: 0, dir: 0, live: false }, state, settle = 0, camZ = 0;
  fetch('https://api.open-meteo.com/v1/forecast?latitude=26.6&longitude=-80.1&current=wind_speed_10m,wind_direction_10m&wind_speed_unit=mph')
    .then(r => r.json()).then(j => { wind = { mph: Math.round(j.current.wind_speed_10m), dir: j.current.wind_direction_10m, live: true }; if (game === putt) paintHud(); }).catch(() => {});
  // wind blows toward dir+180. You face north (+z), east is +x.
  const wv = () => { const a = (wind.dir + 180) * Math.PI / 180, m = wind.mph * .447; return { x: Math.sin(a) * m, z: Math.cos(a) * m }; };
  const arrow = () => { const w = wv(); const a = Math.atan2(w.x, w.z) * 180 / Math.PI; return '<svg width="16" height="16" viewBox="0 0 16 16" style="transform:rotate(' + a + 'deg);vertical-align:-2px"><path d="M8 1l5 9H9.5v5h-3v-5H3z" fill="#FFC93D"/></svg>'; };
  function paintHud(){ hud.innerHTML = '<div><b>' + Math.round(dist * FT) + ' ft</b><span>distance</span></div><div><b>' + streak + '</b><span>streak · best ' + best + '</span></div><div><b>' + (wind.mph || 0) + ' ' + arrow() + '</b><span>' + (wind.live ? 'wind now' : 'wind') + '</span></div>'; }
  function reset(full){ if (full){ dist = START; streak = 0; } disc = null; state = 'aim'; settle = 0; paintHud(); hint.textContent = 'Flick up at the basket. Harder for longer putts.'; hint.style.opacity = 1; }

  /* scene */
  const TREES = Array.from({ length: 70 }, (_, i) => ({ x: -70 + i * 2 + Math.sin(i * 7.1) * 1.2, z: 46 + Math.abs(Math.sin(i * 3.3)) * 18, h: 9 + Math.abs(Math.sin(i * 1.7)) * 9, w: 2.4 + Math.abs(Math.cos(i * 2.9)) * 1.6, pine: i % 3 !== 0 }));
  function sky(){
    const hy = horizon(), g = c.createLinearGradient(0, 0, 0, hy); g.addColorStop(0, '#5FA9D6'); g.addColorStop(1, '#D9EEF2'); c.fillStyle = g; c.fillRect(0, 0, W, hy + 2);
    const g2 = c.createLinearGradient(0, hy, 0, H); g2.addColorStop(0, '#8DB36A'); g2.addColorStop(.25, '#4E8B3E'); g2.addColorStop(1, '#2E6B2C'); c.fillStyle = g2; c.fillRect(0, hy, W, H - hy);
    // mowing stripes
    for (let z = Math.floor(cam.z) + 1; z < 44; z += 2) quad([[-40, 0, z], [40, 0, z], [40, 0, z + 1], [-40, 0, z + 1]], 'rgba(255,255,255,' + (.07 * (1 - z / 44)) + ')');
    // tee pad under you
    quad([[-.6, .01, cam.z + .3], [.6, .01, cam.z + .3], [.6, .01, cam.z + 1.4], [-.6, .01, cam.z + 1.4]], '#9C9A90');
    // tree line, far first
    TREES.slice().sort((a, b) => b.z - a.z).forEach(t => {
      const b = P(t.x, 0, t.z), top = P(t.x, t.h, t.z); if (!b || !top) return;
      const f = fog(t.z, 40, 70), w = t.w * b.k;
      c.fillStyle = 'rgb(' + Math.round(lerp(26, 140, f)) + ',' + Math.round(lerp(78, 175, f)) + ',' + Math.round(lerp(44, 160, f)) + ')';
      c.beginPath();
      if (t.pine){ c.moveTo(top.x, top.y); c.lineTo(b.x + w, b.y); c.lineTo(b.x - w, b.y); }
      else { c.ellipse(b.x, (b.y + top.y) / 2 - w * .3, w * 1.25, (b.y - top.y) / 2, 0, 0, T); }
      c.fill();
    });
  }
  // a ring of points around the pole
  const ring = (r, y, n = 28, z0 = dist) => Array.from({ length: n }, (_, i) => { const a = i / n * T; return [Math.cos(a) * r, y, z0 + Math.sin(a) * r, Math.sin(a)]; });
  function band(r, y1, y2, col, side){
    const a = ring(r, y1), b = ring(r, y2);
    for (let i = 0; i < a.length; i++){
      const j = (i + 1) % a.length, mid = (a[i][3] + a[j][3]) / 2; if ((side === 'back') !== (mid > 0)) continue;
      const shade = .75 + .25 * Math.cos(i / a.length * T - 1);
      quad([a[i].slice(0, 3), a[j].slice(0, 3), b[j].slice(0, 3), b[i].slice(0, 3)], shadeCol(col, side === 'back' ? shade * .7 : shade));
    }
  }
  const shadeCol = (h, k) => { const n = parseInt(h.slice(1), 16); return 'rgb(' + [n >> 16, n >> 8 & 255, n & 255].map(v => Math.round(cl(v * k, 0, 255))).join(',') + ')'; };
  function chains(side, t){
    const n = 14; c.lineWidth = 1.4; c.strokeStyle = side === 'back' ? '#8D969B' : '#D3D9DC';
    for (let i = 0; i < n; i++){
      const a = i / n * T, s = Math.sin(a); if ((side === 'back') !== (s > 0)) continue;
      c.beginPath();
      for (let k = 0; k <= 8; k++){
        const u = k / 8, r = lerp(.29, .04, u), y = lerp(1.3, .82, u) - Math.sin(u * Math.PI) * .03, wob = Math.sin(t * 22 + i) * shake * .06 * Math.sin(u * Math.PI);
        const p = P(Math.cos(a + wob) * r, y, dist + Math.sin(a + wob) * r); if (!p) continue; k ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y);
      }
      c.stroke();
    }
  }
  function cage(side){
    band(.32, .7, .76, '#B7BEC2', side);
    for (let i = 0; i < 16; i++){ const a = i / 16 * T, s = Math.sin(a); if ((side === 'back') !== (s > 0)) continue;
      const p1 = P(Math.cos(a) * .32, .7, dist + s * .32), p2 = P(Math.cos(a) * .3, .5, dist + s * .3); if (!p1 || !p2) continue;
      c.strokeStyle = side === 'back' ? '#7E878C' : '#C9CFD2'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(p1.x, p1.y); c.lineTo(p2.x, p2.y); c.stroke(); }
    if (side === 'back') quad(ring(.3, .5).map(p => p.slice(0, 3)).slice(0, 28), '#5E676C');
  }
  function basket(t){
    const sh = P(0, 0, dist); if (sh){ c.fillStyle = '#0000002e'; c.beginPath(); c.ellipse(sh.x + 4 * sh.k / 10, sh.y, .45 * sh.k, .1 * sh.k, 0, 0, T); c.fill(); }
    cage('back'); band(.3, 1.3, 1.38, '#FFC93D', 'back'); chains('back', t);
    const p0 = P(0, 0, dist), p1 = P(0, 1.46, dist); if (p0 && p1){ c.strokeStyle = '#9AA3A8'; c.lineWidth = Math.max(2, .045 * p0.k); c.beginPath(); c.moveTo(p0.x, p0.y); c.lineTo(p1.x, p1.y); c.stroke(); }
    if (disc && disc.in) drawDisc();
    chains('front', t); band(.3, 1.3, 1.38, '#FFC93D', 'front'); cage('front');
  }
  function drawDisc(){
    const d = disc, p = P(d.x, d.y, d.z); if (!p) return;
    if (!d.in){ const g = P(d.x, 0, d.z); if (g){ c.fillStyle = '#00000038'; c.beginPath(); c.ellipse(g.x, g.y, .11 * g.k, .035 * g.k, 0, 0, T); c.fill(); } }
    const r = .108 * p.k, view = cl(Math.abs((cam.y - d.y) / Math.hypot(cam.y - d.y, d.z - cam.z)) + .12, .14, 1);
    c.save(); c.translate(p.x, p.y); c.rotate(d.tilt || 0);
    c.fillStyle = '#C9430F'; c.beginPath(); c.ellipse(0, r * .12, r, r * view, 0, 0, T); c.fill();
    c.fillStyle = '#FF6A21'; c.beginPath(); c.ellipse(0, 0, r, r * view, 0, 0, T); c.fill();
    c.strokeStyle = '#FFB48D'; c.lineWidth = Math.max(1, r * .1); c.beginPath(); c.ellipse(0, 0, r * .62, r * .62 * view, 0, 0, T); c.stroke();
    c.restore();
  }
  function step(dt, t){
    if (disc && !disc.done){
      const d = disc, w = wv();
      if (!d.in){
        d.vx += w.x * .32 * dt; d.vz += -w.z * .06 * dt; d.vy += (-6.2 + Math.max(0, -w.z) * .08) * dt;
        const pz = d.z; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.tilt += d.vx * .02 * dt;
        if (pz < dist && d.z >= dist){
          const ax = Math.abs(d.x);
          if (ax < .26 && d.y > .62 && d.y < 1.3){ d.in = true; d.vx = 0; d.vy = 0; d.vz = 0; shake = 1; made(); }
          else if (ax < .05 && d.y <= .62 && d.y > 0){ d.vz = -d.vz * .3; d.vx = (Math.random() - .5) * 2; clang('Off the pole'); }
          else if (ax < .34 && d.y >= 1.3 && d.y < 1.42){ d.vz = -1.5; d.vy = 1; clang('Off the band'); }
          else if (ax < .34 && d.y > .5 && d.y <= .62){ d.vz = -d.vz * .2; clang('Off the cage'); }
        }
        if (d.y <= 0){ d.y = 0; d.done = true; if (!d.in && state === 'fly') missed(); }
        if (d.z > dist + 18) { d.done = true; if (state === 'fly') missed(); }
      } else {
        d.x = lerp(d.x, d.x * .5, dt * 4); d.y = lerp(d.y, .58, dt * 5); d.z = lerp(d.z, dist + .05, dt * 5);
      }
    }
    shake = Math.max(0, shake - dt * .9);
    const want = state === 'fly' && disc ? Math.min(dist * .35, Math.max(0, disc.z - 1.2)) : 0; camZ = lerp(camZ, want, dt * 2.2);
    cam.z = -.8 + camZ; cam.y = 1.5; cam.pitch = .1; cam.yaw = 0; cam.hz = .42; cam.fk = 1.75;
    if (state === 'next' && (settle -= dt) <= 0) reset(false);
  }
  function made(){
    state = 'next'; streak++; buzz([18, 40, 18]);
    const ft = Math.round(dist * FT); if (streak > best){ best = streak; localStorage.setItem('gp:putt', best); }
    tell(streak > 1 && streak === best ? 'Personal best' : 'Chains!', ft + ' ft putt' + (streak > 1 ? ', ' + streak + ' in a row' : '') + '. Back 3 ft.');
    dist = Math.min(dist + .914, 15.2); settle = 2.1;
  }
  function clang(m){ tell(m, '', 900); buzz(30); }
  function missed(){
    state = 'over'; const ft = Math.round(dist * FT);
    setTimeout(() => {
      card.innerHTML = '<h2>' + (streak ? streak + ' in a row' : 'Missed') + '</h2><p>' + (streak ? 'Made it to ' + Math.round((dist - .914) * FT) + ' ft. Best: ' + best + '.' : 'The ' + ft + ' ft putt got away. Best: ' + best + '.') + '</p><button id="again">Putt again</button>';
      end.classList.add('on'); $('#again').onclick = () => { end.classList.remove('on'); reset(true); };
    }, 900);
  }
  return {
    start(){ document.body.className = 'chains'; reset(true); },
    down(){ if (state === 'aim') hint.style.opacity = 0; },
    up(d){
      if (state !== 'aim') return;
      const h = d.hist, a = h[0], b = h[h.length - 1], dt = Math.max(16, b[2] - a[2]), dx = b[0] - a[0], dy = b[1] - a[1];
      if (dy > -30 || d.y0 - d.y < 40){ hint.textContent = 'Flick up, toward the basket'; hint.style.opacity = 1; return; }
      const sp = Math.hypot(dx, dy) / dt, v = cl(sp * 2.8, 3, 15), aim = cl(Math.atan2(dx, -dy) * .55, -.35, .35);
      disc = { x: .15, y: 1.05, z: -.3, vx: Math.sin(aim) * v, vz: Math.cos(aim) * v, vy: v * .22, tilt: -aim * .6, in: false, done: false };
      state = 'fly'; buzz(10);
    },
    frame(dt, t){ step(dt, t); sky(); basket(t); if (disc && !disc.in) drawDisc(); },
  };
})();

/* ===================================================== Marsh Light: Golden Hour ===================================================== */
const marsh = (() => {
  const HR = window.HERON, H6 = HR ? HR.paths.map(p => new Path2D(p)) : null;
  const SP = {
    heron: { n: 'Great Blue Heron', h: 1.25, col: '#5D6F80' }, egret: { n: 'Great Egret', h: 1.0, col: '#F7F5EE' },
    spoon: { n: 'Roseate Spoonbill', h: .8, col: '#EE8AAE' }, ibis: { n: 'White Ibis', h: .65, col: '#F2EFE6' },
    stork: { n: 'Wood Stork', h: 1.0, col: '#E9E6DC' }, osprey: { n: 'Osprey', h: .6, col: '#3E3026', fly: true }, kite: { n: 'Swallow-tailed Kite', h: .55, col: '#1F2622', fly: true },
  };
  const LV = [
    { n: 'Wakodahatchee at dawn', shots: 3, birds: [['egret', -1.7, 8], ['spoon', 2.6, 11], ['heron', -.4, 16, 1]], reeds: [[.4, 5.5, 1], [1.6, 9, 1.4], [3, 13, 2]] },
    { n: 'Green Cay boardwalk', shots: 3, birds: [['ibis', -2.8, 7], ['ibis', -2.2, 7.6], ['stork', 2, 12], ['osprey', -4, 14, 0, 4.5]], reeds: [[0, 7, 1.4], [-1, 11, 1.8], [3.5, 9, 1.2]] },
    { n: 'Loxahatchee at sunset', shots: 3, birds: [['spoon', -1.4, 9, 1], ['heron', 2.6, 14], ['kite', 4, 17, 0, 5.5], ['egret', -3.4, 19]], reeds: [[1.4, 6.5, 1.4], [-2.4, 12, 2], [.6, 16, 2.2]] },
  ];
  let lv = 0, birds, reeds, shots, frame, got, aim, state, t0 = 0, ripples = [], flash = 0, stars = JSON.parse(localStorage.getItem('gp:gh') || '{}'), camYaw = 0;
  const g = 9.8 * .7, START = { x: 0, y: 1.3, z: 1 };
  function load(i){
    lv = i; const L = LV[i];
    birds = L.birds.map(([s, x, z, skit, y]) => ({ s, sp: SP[s], x, z, y: y || 0, skit: !!skit, got: false, flip: x > 0 ? -1 : 1, ph: Math.random() * 9, fx: 0 }));
    reeds = L.reeds.map(([x, z, w]) => ({ x, z, w, blades: Array.from({ length: Math.round(w * 9) }, (_, k) => ({ dx: (k / (w * 9) - .5) * w, h: .9 + Math.abs(Math.sin(k * 7.7 + z)) * 1.1, lean: Math.sin(k * 3.1) * .12 })) }));
    shots = L.shots; got = []; frame = null; aim = null; state = 'aim'; ripples = [];
    paintHud(); hint.textContent = 'Pull back from the camera, aim, let go.'; hint.style.opacity = 1;
    tell(L.n, 'Level ' + (i + 1) + ' of ' + LV.length, 1600);
  }
  function paintHud(){ hud.innerHTML = '<div><b>' + got.length + ' / ' + birds.length + '</b><span>photographed</span></div><div><b>' + shots + '</b><span>shots left</span></div>'; }
  // the camera on screen: where you pull from
  const anchor = () => ({ x: W / 2, y: H - Math.max(120, H * .17) });
  function velocity(a){ const dx = a.x - anchor().x, dy = a.y - anchor().y, len = Math.min(Math.hypot(dx, dy), 160), k = len / 160; if (len < 18) return null;
    const yaw = cl(-dx / 160 * .55, -.6, .6), v = 5 + k * 10, el = cl(.18 + (dy / 160) * .55, .05, .75);
    return { x: Math.sin(yaw) * Math.cos(el) * v, y: Math.sin(el) * v, z: Math.cos(yaw) * Math.cos(el) * v, yaw }; }

  /* scene */
  const sunAt = () => ({ x: 9, y: 4.2, z: 120 });
  const TREES = Array.from({ length: 46 }, (_, i) => ({ x: -90 + i * 4 + Math.sin(i * 5.3) * 2, z: 80 + Math.abs(Math.sin(i * 2.1)) * 20, h: 6 + Math.abs(Math.sin(i * 1.3)) * 10, palm: i % 4 === 1 }));
  function scene(t){
    const hy = horizon(), s = sunAt(), sp = P(s.x, s.y, s.z);
    const gs = c.createLinearGradient(0, 0, 0, hy); gs.addColorStop(0, '#163E4C'); gs.addColorStop(.45, '#B86A4B'); gs.addColorStop(.85, '#FFB061'); gs.addColorStop(1, '#FFD9A0'); c.fillStyle = gs; c.fillRect(0, 0, W, hy + 1);
    if (sp){ const r = 26 * sp.k / 6; const gl = c.createRadialGradient(sp.x, sp.y, 4, sp.x, sp.y, W * .7); gl.addColorStop(0, '#FFE7A8cc'); gl.addColorStop(1, '#FFD87300'); c.fillStyle = gl; c.fillRect(0, 0, W, hy);
      c.fillStyle = '#FFE08A'; c.beginPath(); c.arc(sp.x, sp.y, Math.max(22, r), 0, T); c.fill(); }
    // far hammock: one soft canopy line, cypress domes and a few palms
    const zf = 70; c.fillStyle = '#2A2A25'; c.beginPath(); let first = true;
    for (let x = -80; x <= 80; x += 1.5){ const h = 2.6 + Math.sin(x * .9) * .35 + Math.sin(x * 2.3 + 1) * .25 + Math.abs(Math.sin(x * .17)) * 1.4, p = P(x, h, zf); if (!p) continue; first ? c.moveTo(p.x, p.y) : c.lineTo(p.x, p.y); first = false; }
    const e1 = P(80, 0, zf), e0 = P(-80, 0, zf); if (e1 && e0){ c.lineTo(e1.x, e1.y); c.lineTo(e0.x, e0.y); c.closePath(); c.fill(); }
    TREES.forEach(tr => { if (!tr.palm) return; const b = P(tr.x, 0, zf - 4), tp = P(tr.x + .8, 5 + tr.h * .35, zf - 4); if (!b || !tp) return;
      c.strokeStyle = '#23231F'; c.lineWidth = Math.max(1, .3 * b.k); c.beginPath(); c.moveTo(b.x, b.y); c.quadraticCurveTo(b.x + .4 * b.k, (b.y + tp.y) / 2, tp.x, tp.y); c.stroke();
      c.lineWidth = Math.max(1, .22 * b.k); for (let k = 0; k < 7; k++){ const a = k / 7 * T; c.beginPath(); c.moveTo(tp.x, tp.y); c.quadraticCurveTo(tp.x + Math.cos(a) * 1.4 * b.k, tp.y - .6 * b.k, tp.x + Math.cos(a) * 2.4 * b.k, tp.y + 1.1 * b.k); c.stroke(); } });
    // haze where the trees meet the water
    const hz2 = horizon(), gh = c.createLinearGradient(0, hz2 - 30, 0, hz2 + 4); gh.addColorStop(0, '#FFC88200'); gh.addColorStop(1, '#FFC882aa'); c.fillStyle = gh; c.fillRect(0, hz2 - 30, W, 34);
    // water
    const gw = c.createLinearGradient(0, hy, 0, H); gw.addColorStop(0, '#E8A061'); gw.addColorStop(.18, '#7C6A55'); gw.addColorStop(1, '#0E3A3A'); c.fillStyle = gw; c.fillRect(0, hy, W, H - hy);
    // the sun's path on the water
    if (sp){ for (let i = 0; i < 26; i++){ const z = 110 - i * 4.2, p = P(s.x * z / s.z, 0, z); if (!p) continue; const w = (2 + i * .5) * p.k * .5 * (1 + .3 * Math.sin(t * 2 + i * 1.7)); c.fillStyle = 'rgba(255,214,140,' + (.55 - i * .015) + ')'; c.fillRect(p.x - w / 2, p.y, w, Math.max(1, .06 * p.k)); } }
    // ripple lines
    c.strokeStyle = 'rgba(255,220,170,.12)'; c.lineWidth = 1; for (let z = 3; z < 60; z *= 1.22){ const a = P(-30, 0, z + Math.sin(t + z) * .3), b = P(30, 0, z); if (a && b){ c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); } }
  }
  function drawReeds(r, t){
    r.blades.forEach(b => { const p0 = P(r.x + b.dx, 0, r.z), p1 = P(r.x + b.dx + b.lean + Math.sin(t * 1.3 + b.dx * 3) * .05, b.h, r.z); if (!p0 || !p1) return;
      c.strokeStyle = '#1D2D22'; c.lineWidth = Math.max(1, .05 * p0.k); c.beginPath(); c.moveTo(p0.x, p0.y); c.quadraticCurveTo(p0.x, (p0.y + p1.y) / 2, p1.x, p1.y); c.stroke();
      if (b.h > 1.6){ c.fillStyle = '#4A3420'; c.beginPath(); c.ellipse(p1.x, p1.y + .12 * p0.k, .04 * p0.k, .14 * p0.k, 0, 0, T); c.fill(); } });
  }
  function wader(b, p, t, refl){
    if (!H6) return; const k = b.sp.h / 758 * p.k;
    c.save(); c.translate(p.x, p.y); if (refl){ c.scale(1, -.6); c.globalAlpha = .28; } c.scale(k * b.flip, k);
    c.translate(-HR.fit.x, -905); if (!calm && !refl) c.rotate(Math.sin(t * 1.2 + b.ph) * .015);
    c.fillStyle = b.sp.col; c.strokeStyle = b.sp.col; c.lineWidth = 16; c.fill(H6[0]); c.fill(H6[1]); c.stroke(H6[2]);
    c.lineWidth = 6; c.strokeStyle = '#00000033'; c.stroke(H6[3]); c.stroke(H6[4]); c.restore();
  }
  function flier(b, p, t){
    const k = b.sp.h * p.k, fl = Math.sin(t * 7 + b.ph); c.save(); c.translate(p.x, p.y); c.scale(b.flip, 1);
    c.fillStyle = b.sp.col; c.beginPath(); c.moveTo(-k, -fl * k * .5); c.quadraticCurveTo(-k * .4, -k * .15, 0, 0); c.quadraticCurveTo(k * .4, -k * .15, k, -fl * k * .5); c.quadraticCurveTo(k * .4, k * .1, 0, k * .14); c.quadraticCurveTo(-k * .4, k * .1, -k, -fl * k * .5); c.fill();
    c.beginPath(); c.ellipse(k * .1, k * .05, k * .3, k * .09, 0, 0, T); c.fill(); if (b.s === 'kite'){ c.beginPath(); c.moveTo(-k * .15, k * .05); c.lineTo(-k * .55, k * .3); c.lineTo(-k * .25, k * .08); c.fill(); }
    c.restore();
  }
  function bird(b, t){
    const p = P(b.x, b.y, b.z); if (!p) return;
    if (!b.sp.fly){ const r = P(b.x, 0, b.z); wader(b, r, t, true); wader(b, r, t, false); }
    else flier(b, p, t);
    if (b.got){ c.strokeStyle = '#FFD873'; c.lineWidth = 2; const s = b.sp.h * p.k * .9; c.beginPath(); c.arc(p.x, p.y - (b.sp.fly ? 0 : s * .55), s * .75 + 4 * Math.sin(t * 4), 0, T); c.stroke(); }
  }
  function drawFrame(f, t){
    const p = P(f.x, f.y, f.z); if (!p) return; const w = .9 * p.k, h = .6 * p.k, L = Math.min(w, h) * .35;
    c.save(); c.translate(p.x, p.y); c.rotate(f.spin); c.strokeStyle = f.hit ? '#FFD873' : '#fff'; c.lineWidth = Math.max(2, p.k * .04); c.lineCap = 'round';
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([sx, sy]) => { c.beginPath(); c.moveTo(sx * w / 2, sy * h / 2 - sy * L); c.lineTo(sx * w / 2, sy * h / 2); c.lineTo(sx * w / 2 - sx * L, sy * h / 2); c.stroke(); });
    c.fillStyle = '#FF9E3D'; c.beginPath(); c.arc(0, 0, Math.max(2, p.k * .03), 0, T); c.fill(); c.restore();
    const g0 = P(f.x, 0, f.z); if (g0 && f.y > 0){ c.fillStyle = '#0000002a'; c.beginPath(); c.ellipse(g0.x, g0.y, .4 * g0.k, .08 * g0.k, 0, 0, T); c.fill(); }
  }
  function camButton(t){
    const a = anchor(), o = aim ? Math.min(1, Math.hypot(aim.x - a.x, aim.y - a.y) / 160) : 0, at = aim || a;
    // slingshot band
    if (aim){ c.strokeStyle = '#FFD873aa'; c.lineWidth = 3; c.beginPath(); c.moveTo(a.x - 34, a.y); c.lineTo(at.x, at.y); c.lineTo(a.x + 34, a.y); c.stroke(); }
    c.save(); c.translate(at.x, at.y);
    c.fillStyle = '#072624e6'; c.beginPath(); c.roundRect(-34, -24, 68, 48, 14); c.fill();
    c.fillStyle = '#FF9E3D'; c.beginPath(); c.arc(0, 0, 16, 0, T); c.fill();
    c.fillStyle = '#072624'; c.beginPath(); for (let i = 0; i < 6; i++){ const r = 4 + (1 - o) * 7, a2 = i / 6 * T + o * 1.4; i ? c.lineTo(Math.cos(a2) * r, Math.sin(a2) * r) : c.moveTo(Math.cos(a2) * r, Math.sin(a2) * r); } c.fill();
    c.restore();
  }
  function preview(){
    if (!aim) return; const v = velocity(aim); if (!v) return; let x = START.x, y = START.y, z = START.z, vy = v.y;
    for (let i = 1; i < 26; i++){ const dt = .05; x += v.x * dt; z += v.z * dt; vy -= g * dt; y += vy * dt; if (y < 0) break; const p = P(x, y, z); if (!p) continue;
      c.fillStyle = 'rgba(255,255,255,' + (.9 - i * .03) + ')'; c.beginPath(); c.arc(p.x, p.y, Math.max(1.5, p.k * .04), 0, T); c.fill(); }
  }
  function step(dt, t){
    const want = aim ? (velocity(aim) || { yaw: 0 }).yaw * .45 : frame ? Math.atan2(frame.x, Math.max(4, frame.z)) * .3 : 0;
    camYaw = lerp(camYaw, want, dt * 3); cam.yaw = -camYaw; cam.x = Math.sin(camYaw) * -.6; cam.y = 2.3; cam.z = 0; cam.pitch = .1; cam.hz = .38; cam.fk = 1.55;
    birds.forEach(b => { if (b.sp.fly){ b.x += b.flip * -1.1 * dt * (b.got ? 1.8 : 1); if (b.x < -14) b.x = 14; if (b.x > 14) b.x = -14; b.y += Math.sin(t + b.ph) * .2 * dt; }
      if (b.flee){ b.fx += dt; b.x = lerp(b.x, b.flee.x, dt * 1.5); b.z = lerp(b.z, b.flee.z, dt * 1.5); if (b.fx > 2.5) b.flee = null; } });
    if (frame && !frame.done){
      const f = frame; f.vy -= g * dt; f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt; f.spin += dt * .4;
      for (const r of reeds){ if (Math.abs(f.z - r.z) < .4 && Math.abs(f.x - r.x) < r.w / 2 && f.y < 1.9){ f.done = true; tell('Reeds in the way', '', 1000); buzz(25); break; } }
      if (!f.done) birds.forEach(b => { if (b.got) return; const cy = b.y + (b.sp.fly ? 0 : b.sp.h * .55); if (Math.hypot(f.x - b.x, (f.y - cy) * 1.2, f.z - b.z) < 1.05){ b.got = true; f.hit = true; got.push(b.sp.n); flash = 1; buzz([12, 30, 12]); tell(b.sp.n, f.combo++ ? 'Combo, ' + f.combo + ' in one shot' : 'In the frame', 1300); paintHud(); } });
      if (f.y <= 0 && !f.done){ f.done = true; ripples.push({ x: f.x, z: f.z, t: 0 });
        birds.forEach(b => { if (!b.got && b.skit && !b.sp.fly && Math.hypot(b.x - f.x, b.z - f.z) < 4){ b.flee = { x: b.x + (b.x > f.x ? 3 : -3), z: b.z + 3 }; b.fx = 0; b.skit = false; tell('Flushed it', 'Skittish birds move when you miss close', 1500); } }); }
      if (f.z > 60) f.done = true;
      if (f.done) setTimeout(next, 900);
    }
    ripples.forEach(r => r.t += dt); ripples = ripples.filter(r => r.t < 2); flash = Math.max(0, flash - dt * 3);
  }
  function next(){
    frame = null;
    if (got.length === birds.length || shots === 0){ state = 'over'; const n = got.length, all = birds.length, st = n === all ? 3 : n >= all - 1 ? 2 : n ? 1 : 0;
      stars[lv] = Math.max(stars[lv] || 0, st); localStorage.setItem('gp:gh', JSON.stringify(stars));
      card.innerHTML = '<h2>' + (st === 3 ? 'Every bird' : n ? n + ' of ' + all : 'No keepers') + '</h2><div class="st">' + '★'.repeat(st) + '<i>' + '★'.repeat(3 - st) + '</i></div>' +
        (n ? '<div class="sheet">' + got.map(x => '<span>' + x + '</span>').join('') + '</div>' : '<p>Aim for the space just over a bird.</p>') +
        (lv < LV.length - 1 && st ? '<button id="nx">Next: ' + LV[lv + 1].n + '</button>' : '') + '<button class="sec" id="rp">Try this one again</button>';
      end.classList.add('on'); const nx = $('#nx'); if (nx) nx.onclick = () => { end.classList.remove('on'); load(lv + 1); }; $('#rp').onclick = () => { end.classList.remove('on'); load(lv); };
    } else state = 'aim';
  }
  return {
    start(){ document.body.className = 'marsh'; load(0); },
    down(d){ if (state !== 'aim') return; const a = anchor(); if (Math.hypot(d.x0 - a.x, d.y0 - a.y) > 90){ hint.textContent = 'Start on the camera, then pull back'; hint.style.opacity = 1; return; } aim = { x: d.x, y: d.y }; hint.style.opacity = 0; },
    move(d){ if (aim) aim = { x: d.x, y: d.y }; },
    up(){ if (!aim) return; const v = velocity(aim); aim = null; if (!v) return; shots--; paintHud(); state = 'fly'; buzz(8);
      frame = { x: START.x, y: START.y, z: START.z, vx: v.x, vy: v.y, vz: v.z, spin: 0, done: false, hit: false, combo: 0 }; },
    cancel(){ aim = null; },
    frame(dt, t){ step(dt, t); scene(t);
      const items = [...reeds.map(r => ({ z: r.z, d: () => drawReeds(r, t) })), ...birds.map(b => ({ z: b.z, d: () => bird(b, t) })), ...ripples.map(r => ({ z: r.z, d: () => { const p = P(r.x, 0, r.z); if (!p) return; c.strokeStyle = 'rgba(255,230,190,' + (1 - r.t / 2) + ')'; c.lineWidth = 1.5; c.beginPath(); c.ellipse(p.x, p.y, (.3 + r.t * 1.2) * p.k, (.08 + r.t * .3) * p.k, 0, 0, T); c.stroke(); } }))];
      if (frame) items.push({ z: frame.z, d: () => drawFrame(frame, t) });
      items.sort((a, b) => b.z - a.z).forEach(i => i.d());
      if (state === 'aim') { preview(); camButton(t); }
      if (flash){ c.fillStyle = 'rgba(255,255,255,' + flash * .5 + ')'; c.fillRect(0, 0, W, H); }
      // soft vignette, like a viewfinder
      const v = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .35, W / 2, H / 2, Math.max(W, H) * .75); v.addColorStop(0, '#0000'); v.addColorStop(1, '#0000004d'); c.fillStyle = v; c.fillRect(0, 0, W, H);
    },
  };
})();

/* ---------- switch and loop ---------- */
const GAMES = { chains: putt, marsh };
function pick(name){
  document.querySelectorAll('.pick button').forEach(b => b.setAttribute('aria-selected', b.dataset.g === name));
  const b = document.querySelector('.pick [data-g="' + name + '"]'), i = document.querySelector('.pick i'); i.style.left = b.offsetLeft + 'px'; i.style.width = b.offsetWidth + 'px';
  end.classList.remove('on'); game = GAMES[name]; game.start(); history.replaceState(null, '', '#' + name);
}
document.querySelectorAll('.pick button').forEach(b => b.onclick = () => pick(b.dataset.g));
if (window.self !== window.top) document.querySelector('.pick').style.display = 'none';
function loop(n){ const dt = last ? Math.min(.05, (n - last) / 1000) : .016; last = n; if (game){ c.clearRect(0, 0, W, H); game.frame(dt, n / 1000); } requestAnimationFrame(loop); }
(document.fonts ? document.fonts.ready : Promise.resolve()).then(() => { pick(location.hash === '#marsh' ? 'marsh' : 'chains'); requestAnimationFrame(loop); });
window.GP = { putt, marsh, cam, P };
})();
