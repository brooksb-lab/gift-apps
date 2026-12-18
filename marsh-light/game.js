// Marsh Light: Golden Hour. Pull back the camera and let the focus frame fly.
// Wherever its arc crosses a bird, that is a photo. Branches and reeds block the shot,
// skittish birds move if you miss close by, and one shot through several birds is a combo.
// Eight levels named for her spots. Stars and best scores are kept on the phone.
(function(){
const B = window.Base, KEY = 'ml:snap';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch(e){ return {}; } };
const save = s => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch(e){} };

/* ---------- birds ---------- */
// kind: wader, swim, spread, fly. Colors are simple field marks.
const SP = {
  egret:   { n:'Great Egret', kind:'wader', body:'#FFFFFF', neck:'#FFFFFF', head:'#FFFFFF', bill:'#F2C230', legs:'#222', size:1.1 },
  snowy:   { n:'Snowy Egret', kind:'wader', body:'#FFFFFF', neck:'#FFFFFF', head:'#FFFFFF', bill:'#222', legs:'#222', feet:'#F2C230', size:0.85, crest:true },
  heron:   { n:'Great Blue Heron', kind:'wader', body:'#7C8FA3', neck:'#A9B4BE', head:'#E9ECEF', bill:'#D9A441', legs:'#5B4B3A', size:1.25, stripe:true },
  tri:     { n:'Tricolored Heron', kind:'wader', body:'#5E7290', neck:'#7C6C8E', head:'#5E7290', bill:'#5A6E7E', legs:'#C9A86A', size:0.9, belly:'#FFFFFF' },
  spoon:   { n:'Roseate Spoonbill', kind:'wader', body:'#F28CB1', neck:'#FBD3E0', head:'#DDE8D0', bill:'#B9A98A', legs:'#C0405A', size:0.95, bill2:'spoon', wing:'#E0436F' },
  ibis:    { n:'White Ibis', kind:'wader', body:'#FFFFFF', neck:'#FFFFFF', head:'#FFFFFF', bill:'#E65B4F', legs:'#E65B4F', size:0.85, bill2:'curve', tips:true },
  stork:   { n:'Wood Stork', kind:'wader', body:'#FFFFFF', neck:'#8B8F8A', head:'#6E716C', bill:'#6E6A5E', legs:'#55524C', size:1.15, bill2:'stout', wing:'#222' },
  anhinga: { n:'Anhinga', kind:'spread', body:'#1F2622', wing:'#2B332E', spots:'#D8DCD3', bill:'#D9A441', size:1 },
  galli:   { n:'Purple Gallinule', kind:'swim', body:'#4B4FA6', back:'#3F7D5A', bill:'#E2453A', tip:'#F2C230', shield:'#9EC3E6', size:1 },
  osprey:  { n:'Osprey', kind:'fly', body:'#FFFFFF', wing:'#4E3B2C', size:1.1 },
  kite:    { n:'Swallow-tailed Kite', kind:'fly', body:'#FFFFFF', wing:'#1F2622', size:1.05, fork:true },
};

/* ---------- levels ----------
   Units: x 0..1 across, y 0..1 down. Water line at 0.86. Camera at left.
   post: [x, top]  branch: [x1, x2, y]  reeds: [x, top, w]  bird: { s, x, y, alt? (skittish: moves here), fly? } */
const WATER = 0.86;
const LEVELS = [
  { name:'Wakodahatchee', sky:['#F6D7A7','#F9EBD2'], shots:3,
    post:[[0.62,0.6],[0.84,0.5]], birds:[{ s:'egret', x:0.62, y:0.6 }, { s:'heron', x:0.84, y:0.5 }] },
  { name:'Green Cay', sky:['#BFD9E6','#EAF2F0'], shots:3,
    reeds:[[0.44,0.62,0.06]], post:[[0.8,0.42]], birds:[{ s:'spoon', x:0.62, y:WATER }, { s:'ibis', x:0.8, y:0.42 }] },
  { name:'Peaceful Waters', sky:['#C9DDC0','#F1F0DE'], shots:4,
    branch:[[0.6,0.9,0.3]], reeds:[[0.66,0.74,0.04]], birds:[{ s:'anhinga', x:0.76, y:0.3 }, { s:'galli', x:0.5, y:WATER }, { s:'snowy', x:0.86, y:WATER }] },
  { name:'Loxahatchee', sky:['#9FC3DB','#E3EEF0'], shots:3,
    post:[[0.72,0.55]], birds:[{ s:'stork', x:0.72, y:0.55 }, { s:'osprey', x:0.5, y:0.22, fly:{ x1:0.3, x2:0.95, sp:0.12 } }] },
  { name:'Grassy Waters', sky:['#F3C9A0','#F7E6CF'], shots:2, note:'Line them up.',
    branch:[[0.5,0.95,0.44]], birds:[{ s:'ibis', x:0.58, y:0.44 }, { s:'ibis', x:0.72, y:0.44 }, { s:'ibis', x:0.86, y:0.44 }] },
  { name:'"Ding" Darling', sky:['#F0B9A6','#F7E2D3'], shots:4, note:'Spoonbills spook easily.',
    branch:[[0.48,0.66,0.36]], post:[[0.88,0.48]], birds:[{ s:'spoon', x:0.6, y:WATER, alt:[0.78, WATER] }, { s:'spoon', x:0.72, y:WATER, alt:[0.52, WATER] }, { s:'heron', x:0.88, y:0.48 }] },
  { name:'Corkscrew Swamp', sky:['#B7CBB0','#E5ECD8'], shots:4,
    branch:[[0.55,0.98,0.22],[0.4,0.54,0.1],[0.72,0.98,0.48]], birds:[{ s:'stork', x:0.64, y:0.22 }, { s:'stork', x:0.9, y:0.22 }, { s:'tri', x:0.86, y:0.48 }] },
  { name:'Golden hour', sky:['#F2A65A','#F8DDB0'], shots:5, note:'The light is perfect. Make it count.',
    post:[[0.46,0.68],[0.88,0.4]], branch:[[0.62,0.85,0.3]], reeds:[[0.7,0.7,0.05]],
    birds:[{ s:'egret', x:0.46, y:0.68 }, { s:'spoon', x:0.6, y:WATER, alt:[0.82, WATER] }, { s:'anhinga', x:0.74, y:0.3 }, { s:'heron', x:0.88, y:0.4 }, { s:'kite', x:0.6, y:0.12, fly:{ x1:0.25, x2:0.95, sp:0.16 } }] },
];

/* ---------- state ---------- */
let el, cv, ctx, W, H, S, raf, last;
let sess = 0, L, li, birds, shots, score, frame, drag, trail, prevTrail, photos, flash, pops, endT, combo, done;

function setup(){
  el = document.createElement('div'); el.className = 'game snap';
  el.innerHTML =
    '<div class="ghead"><button class="x" id="gx" aria-label="Close"><svg width="14" height="14" viewBox="0 0 14 14" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 2l10 10M12 2 2 12"/></svg></button>'+
    '<div class="gt" id="gtitle">Golden Hour</div><div class="gbest" id="gscore"></div></div>'+
    '<div class="gstage"><canvas id="gcv"></canvas><div class="gover" id="gover"></div></div>';
  document.body.appendChild(el);
  cv = el.querySelector('#gcv'); ctx = cv.getContext('2d');
  el.querySelector('#gx').onclick = () => { if (L && !el.querySelector('#gover').classList.contains('on')) menu(); else close(); };
  cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move);
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', () => drag = null);
  window.addEventListener('resize', size);
}
function size(){
  if (!el || !el.classList.contains('on')) return;
  const r = cv.getBoundingClientRect(); const d = window.devicePixelRatio || 1;
  W = r.width; H = r.height; S = Math.min(W / 375, H / 640);
  cv.width = W * d; cv.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0);
}
function open(){
  if (!el) setup();
  el.classList.add('on'); document.body.classList.add('gaming');
  void el.offsetHeight; size(); menu();
}
function close(){ el.classList.remove('on'); document.body.classList.remove('gaming'); cancelAnimationFrame(raf); L = null; }

/* ---------- level picker ---------- */
function menu(){
  cancelAnimationFrame(raf); L = null; sess++;
  const p = load(), lv = p.lv || {};
  el.querySelector('#gtitle').textContent = 'Golden Hour';
  const total = Object.values(lv).reduce((a, x) => a + (x.stars || 0), 0);
  el.querySelector('#gscore').textContent = total ? '★ ' + total + ' / ' + LEVELS.length * 3 : '';
  const o = el.querySelector('#gover');
  o.innerHTML = '<div class="gmenu"><p class="gintro">Pull the camera back and let go. Wherever the frame flies past a bird, that\'s a photo.</p><div class="glevels">' +
    LEVELS.map((x, i) => {
      const r = lv[i] || {}, open = i === 0 || (lv[i - 1] && lv[i - 1].stars);
      return '<button class="glv' + (open ? '' : ' lock') + '" data-i="' + i + '"' + (open ? '' : ' disabled') + ' style="--a:' + x.sky[0] + ';--b:' + x.sky[1] + '">' +
        '<span class="gn">' + (i + 1) + '</span><b>' + B.esc(x.name) + '</b><span class="gst">' + (open ? '★★★'.slice(0, r.stars || 0).padEnd(3, '☆') : 'Locked') + '</span></button>';
    }).join('') + '</div></div>';
  o.classList.add('on');
  o.querySelectorAll('.glv').forEach(b => b.onclick = () => start(+b.dataset.i));
}

/* ---------- play ---------- */
const sx = x => x * W, sy = y => y * H;
const cam = () => ({ x: W * 0.13, y: H * 0.70 });
const G = () => 0.95 * H, VMAX = () => 1.2 * H, PULL = () => 105 * S;

function start(i){
  li = i; L = LEVELS[i]; sess++;
  birds = L.birds.map((b, k) => ({ ...SP[b.s], id: b.s, x: b.x, y: b.y, alt: b.alt, fly: b.fly, dir: -1, ph: k * 1.7, shot: false, gone: 0, moving: null }));
  shots = L.shots; score = 0; frame = null; drag = null; trail = []; prevTrail = []; photos = []; flash = 0; pops = []; endT = 0; done = false;
  el.querySelector('#gtitle').textContent = L.name;
  hud();
  const o = el.querySelector('#gover'); o.classList.remove('on'); o.innerHTML = '';
  if (L.note) pop(L.note, W / 2, H * 0.16, '#22302A', 2200);
  last = performance.now(); cancelAnimationFrame(raf); loop();
}
function hud(){ el.querySelector('#gscore').textContent = score ? score.toLocaleString() : ''; }

const at = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
function down(e){
  if (!L || frame || done || shots <= 0) return;
  const p = at(e), c = cam();
  if (Math.hypot(p.x - c.x, p.y - c.y) > 80 * S + 30) return;
  try { cv.setPointerCapture(e.pointerId); } catch(err){}
  drag = { x: c.x, y: c.y };
}
function move(e){
  if (!drag) return;
  const p = at(e), c = cam(); let dx = p.x - c.x, dy = p.y - c.y; const d = Math.hypot(dx, dy), m = PULL();
  if (d > m){ dx *= m / d; dy *= m / d; }
  drag = { x: c.x + dx, y: c.y + dy };
}
function up(){
  if (!drag) return;
  const c = cam(), dx = c.x - drag.x, dy = c.y - drag.y, d = Math.hypot(dx, dy); drag = null;
  if (d < 14 * S) return;
  launch(dx / PULL(), dy / PULL());
}
function launch(px, py){
  const v = VMAX();
  frame = { x: cam().x, y: cam().y, vx: px * v, vy: py * v, t: 0, hits: 0, near: new Set() };
  shots--; prevTrail = trail; trail = []; combo = 0; tone('whoosh');
}

// Where the frame would go: a few dots, enough to aim without solving it for her.
function preview(){
  const c = cam(), dx = c.x - drag.x, dy = c.y - drag.y, v = VMAX();
  let x = c.x, y = c.y, vx = dx / PULL() * v, vy = dy / PULL() * v; const pts = [];
  for (let i = 0; i < 40; i++){ const dt = 1 / 60; vy += G() * dt; x += vx * dt; y += vy * dt; if (i % 4 === 3) pts.push([x, y]); }
  return pts.slice(0, 6);
}

/* ---------- world ---------- */
function rects(){
  const r = [], s = S;
  (L.post || []).forEach(([x, t]) => r.push({ x: sx(x) - 6 * s, y: sy(t) + 2, w: 12 * s, h: sy(WATER) - sy(t), k: 'post' }));
  (L.branch || []).forEach(([a, b, y]) => r.push({ x: sx(a), y: sy(y), w: sx(b) - sx(a), h: 9 * s, k: 'branch' }));
  (L.reeds || []).forEach(([x, t, w]) => r.push({ x: sx(x), y: sy(t), w: sx(w), h: sy(WATER) - sy(t), k: 'reeds' }));
  return r;
}
// The point a bird is photographed at, and how big the target is.
function target(b){
  const s = S * (b.size || 1);
  if (b.kind === 'swim') return { x: sx(b.x), y: sy(b.y) - 8 * s, r: 20 * s };
  if (b.kind === 'fly') return { x: b.px, y: b.py, r: 26 * s };
  if (b.kind === 'spread') return { x: sx(b.x), y: sy(b.y) - 30 * s, r: 28 * s };
  return { x: sx(b.x), y: sy(b.y) - 42 * s, r: 26 * s };
}

function step(dt){
  // flyers
  birds.forEach(b => {
    if (b.fly && !b.shot){ b.ph += dt; const f = b.fly, span = f.x2 - f.x1, u = (b.ph * f.sp / span) % 2, tt = u < 1 ? u : 2 - u;
      b.dir = u < 1 ? 1 : -1; b.px = sx(f.x1 + span * tt); b.py = sy(b.y) + Math.sin(b.ph * 2.2) * 10 * S; }
    if (b.moving){ const m = b.moving; m.t += dt / 0.7; const e = Math.min(1, m.t);
      b.x = m.x0 + (m.x1 - m.x0) * e; b.y = m.y0 + (m.y1 - m.y0) * e - Math.sin(e * Math.PI) * 0.12; if (e >= 1) b.moving = null; }
    if (b.shot) b.gone += dt;
  });
  if (!frame) return;
  const f = frame, R = 11 * S, sub = 4;
  for (let k = 0; k < sub; k++){
    const d = dt / sub; f.vy += G() * d; f.x += f.vx * d; f.y += f.vy * d; f.t += d;
    // birds first, so a bird in front of a branch still counts
    for (const b of birds){
      if (b.shot || b.moving) continue;
      const t = target(b), dist = Math.hypot(f.x - t.x, f.y - t.y);
      if (dist < t.r + R) capture(b, 1 - dist / (t.r + R));
      else if (dist < t.r + R + 55 * S) f.near.add(b);
    }
    for (const r of rects()){
      const cx = Math.max(r.x, Math.min(f.x, r.x + r.w)), cy = Math.max(r.y, Math.min(f.y, r.y + r.h));
      if (Math.hypot(f.x - cx, f.y - cy) < R){ stop(r.k === 'reeds' ? 'Reeds in the way' : r.k === 'branch' ? 'Branch in the way' : 'Blocked'); return; }
    }
    if (f.y > sy(WATER) - 2) return stop(f.hits ? '' : 'Splash');
    if (f.x > W + 20 || f.x < -20 || f.y > H + 20) return stop(f.hits ? '' : 'Missed');
    if (k === 0) trail.push([f.x, f.y]);
  }
}
function capture(b, q){
  b.shot = true; frame.hits++; combo++;
  const sharp = q > 0.55, pts = Math.round((300 + 200 * q) * combo);
  score += pts; hud(); flash = 1;
  photos.push({ id: b.id, n: b.n, sharp, q, sky: L.sky });
  const t = target(b);
  pop((combo > 1 ? 'Combo x' + combo + '  ' : '') + (sharp ? 'Tack sharp! ' : '') + '+' + pts, t.x, t.y - 34 * S, combo > 1 ? '#9A5A17' : '#3E6A56', 1300);
  b.fx = t.x; b.fy = t.y;
  tone('shutter');
}
function stop(why){
  const f = frame; frame = null;
  // skittish birds that the frame passed close to move to their other spot
  f.near.forEach(b => { if (!b.shot && b.alt && !b.moving){ b.moving = { t: 0, x0: b.x, y0: b.y, x1: b.alt[0], y1: b.alt[1] }; b.alt = [b.x, b.y]; pop('Spooked!', sx(b.x), sy(b.y) - 70 * S, '#BF5F3E', 1000); } });
  if (why) pop(why, f.x, Math.min(f.y, sy(WATER) - 20 * S), '#6E7C74', 900);
  const k = sess; setTimeout(() => { if (k === sess) check(); }, 700);
}
function check(){
  if (done || !L) return;
  const left = birds.filter(b => !b.shot).length;
  if (!left) return finish(true);
  if (shots <= 0 && !frame) return finish(false);
}
function finish(won){
  done = true;
  const p = load(); p.lv = p.lv || {};
  let stars = 0, bonus = 0;
  if (won){
    bonus = shots * 1000; score += bonus; hud();
    const avg = photos.reduce((a, x) => a + x.q, 0) / photos.length;
    stars = 1 + (shots > 0 ? 1 : 0) + (avg > 0.5 ? 1 : 0);
    tone('win');
  }
  const r = p.lv[li] || {}, newBest = won && score > (r.best || 0);
  if (won) p.lv[li] = { stars: Math.max(stars, r.stars || 0), best: Math.max(score, r.best || 0), at: B.today() };
  p.plays = (p.plays || 0) + 1; save(p);
  const k = sess; setTimeout(() => { if (k === sess) sheet(won, stars, bonus, newBest); }, 900);
}

/* ---------- contact sheet ---------- */
function sheet(won, stars, bonus, newBest){
  const o = el.querySelector('#gover');
  const tiles = photos.map((ph, i) => '<figure><canvas data-i="' + i + '" width="150" height="150"></canvas><figcaption>' + B.esc(ph.n) + '<span>' + (ph.sharp ? 'Sharp' : 'A little soft') + '</span></figcaption></figure>').join('');
  const nextOk = won && li + 1 < LEVELS.length;
  o.innerHTML = '<div class="gend2">' +
    (won ? '<div class="gstars">' + '★★★'.slice(0, stars) + '<i>' + '★★★'.slice(stars) + '</i></div><h3>' + (newBest ? 'New best' : 'Nice shooting') + '</h3>'
         : '<h3>The birds won this one</h3><p class="gsub2">' + birds.filter(b => !b.shot).length + ' got away. Try again.</p>') +
    '<div class="gsc">' + score.toLocaleString() + (bonus ? '<small> incl. ' + bonus.toLocaleString() + ' for shots left</small>' : '') + '</div>' +
    (photos.length ? '<div class="gsheet">' + tiles + '</div>' : '') +
    '<div class="gbtns">' + (nextOk ? '<button class="btn pri" id="gnx">Next spot</button>' : '') +
    '<button class="btn' + (nextOk ? '' : ' pri') + '" id="grp">' + (won ? 'Play again' : 'Try again') + '</button><button class="btn" id="gmn">All spots</button></div></div>';
  o.classList.add('on');
  o.querySelectorAll('canvas').forEach(c => portrait(c, photos[+c.dataset.i]));
  const n = o.querySelector('#gnx'); if (n) n.onclick = () => start(li + 1);
  o.querySelector('#grp').onclick = () => start(li);
  o.querySelector('#gmn').onclick = menu;
}
function portrait(c, ph){
  const x = c.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 150);
  g.addColorStop(0, ph.sky[0]); g.addColorStop(1, ph.sky[1]); x.fillStyle = g; x.fillRect(0, 0, 150, 150);
  x.fillStyle = 'rgba(62,106,86,.25)'; x.fillRect(0, 118, 150, 32);
  const sp = SP[ph.id], s = 1.2 / (sp.size || 1);
  if (!ph.sharp) x.filter = 'blur(1.2px)';
  const b = { ...sp, dir: -1, ph: 0.6 };
  if (sp.kind === 'fly') drawBird(x, b, 75, 70, s, 0.3);
  else if (sp.kind === 'swim') drawBird(x, b, 75, 112, s * 1.3, 0);
  else drawBird(x, b, 66, sp.kind === 'spread' ? 118 : 132, s, 0);
  x.filter = 'none';
}

/* ---------- drawing ---------- */
function loop(){
  raf = requestAnimationFrame(loop);
  const now = performance.now(), dt = Math.min(0.033, (now - last) / 1000); last = now;
  if (!L || !W) return;
  step(dt); draw(dt);
}
function draw(dt){
  const c = ctx, s = S;
  const g = c.createLinearGradient(0, 0, 0, sy(WATER)); g.addColorStop(0, L.sky[0]); g.addColorStop(1, L.sky[1]);
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  // far treeline
  c.fillStyle = 'rgba(62,106,86,.28)'; c.beginPath(); c.moveTo(0, sy(WATER));
  for (let x = 0; x <= W; x += 18 * s) c.lineTo(x, sy(WATER) - 26 * s - Math.sin(x * 0.05) * 8 * s - Math.sin(x * 0.013) * 14 * s);
  c.lineTo(W, sy(WATER)); c.fill();
  // water
  const w = c.createLinearGradient(0, sy(WATER), 0, H); w.addColorStop(0, '#7FA9A4'); w.addColorStop(1, '#4D7C74');
  c.fillStyle = w; c.fillRect(0, sy(WATER), W, H - sy(WATER));
  c.strokeStyle = 'rgba(255,255,255,.25)'; c.lineWidth = 1.5;
  for (let i = 0; i < 6; i++){ const y = sy(WATER) + 10 * s + i * 12 * s, o = (performance.now() / 60 + i * 40) % (W + 60) - 30; c.beginPath(); c.moveTo(o, y); c.lineTo(o + 26 * s, y); c.stroke(); }
  // obstacles
  for (const r of rects()){
    if (r.k === 'post'){ c.fillStyle = '#7A5B3E'; c.fillRect(r.x, r.y, r.w, r.h); c.fillStyle = '#93714F'; c.fillRect(r.x, r.y, r.w, 4 * s); }
    else if (r.k === 'branch'){
      c.fillStyle = '#6B4E35'; rr(c, r.x, r.y, r.w, r.h, r.h / 2); c.fill();
      c.fillStyle = 'rgba(70,120,80,.85)';
      for (let x = r.x + 10 * s; x < r.x + r.w; x += 22 * s){ c.beginPath(); c.ellipse(x, r.y - 2 * s, 9 * s, 5 * s, -0.4, 0, 7); c.fill(); }
    } else {
      c.strokeStyle = '#6E8F4E'; c.lineWidth = 2.5 * s; c.lineCap = 'round';
      for (let x = r.x; x <= r.x + r.w; x += 5 * s){ const sw = Math.sin(performance.now() / 700 + x) * 4 * s; c.beginPath(); c.moveTo(x, sy(WATER)); c.quadraticCurveTo(x, r.y + r.h * 0.4, x + sw, r.y + (x * 7 % 13) * s); c.stroke(); }
      c.lineCap = 'butt';
    }
  }
  // birds
  for (const b of birds){
    if (b.shot){
      if (b.gone > 1.6) continue;
      c.globalAlpha = Math.max(0, 1 - b.gone / 1.6);
      drawBird(c, { ...b, kind: 'fly', wing: b.wing || b.back || b.body, dir: 1 }, b.fx + b.gone * 120 * s, b.fy - b.gone * 160 * s, s * (b.size || 1), b.gone * 6);
      c.globalAlpha = 1; continue;
    }
    if (b.kind === 'fly') drawBird(c, b, b.px, b.py, s * b.size, b.ph * 6);
    else drawBird(c, b, sx(b.x), sy(b.y), s * (b.size || 1), b.ph += dt);
  }
  // last shot's path, like footprints
  c.fillStyle = 'rgba(255,255,255,.55)';
  prevTrail.forEach(([x, y], i) => { if (i % 3 === 0){ c.beginPath(); c.arc(x, y, 2 * s, 0, 7); c.fill(); } });
  // camera on its tripod
  const cm = cam();
  c.strokeStyle = '#3B3B38'; c.lineWidth = 3 * s;
  c.beginPath(); c.moveTo(cm.x, cm.y + 14 * s); c.lineTo(cm.x - 16 * s, sy(WATER) + 6 * s); c.moveTo(cm.x, cm.y + 14 * s); c.lineTo(cm.x + 14 * s, sy(WATER) + 6 * s); c.moveTo(cm.x, cm.y + 14 * s); c.lineTo(cm.x, sy(WATER) + 8 * s); c.stroke();
  // band from tripod to the pulled frame
  if (drag){
    c.strokeStyle = 'rgba(40,40,40,.55)'; c.lineWidth = 2 * s; c.beginPath(); c.moveTo(cm.x, cm.y); c.lineTo(drag.x, drag.y); c.stroke();
    c.fillStyle = 'rgba(255,255,255,.85)'; preview().forEach(([x, y], i) => { c.beginPath(); c.arc(x, y, (3.2 - i * 0.35) * s, 0, 7); c.fill(); });
  }
  drawCamera(c, cm.x, cm.y, s);
  // focus frame
  const fp = frame ? { x: frame.x, y: frame.y, a: frame.t * 5 } : drag ? { x: drag.x, y: drag.y, a: 0 } : shots > 0 && !done ? { x: cm.x, y: cm.y - 30 * s, a: 0 } : null;
  if (fp) drawFrame(c, fp.x, fp.y, s, fp.a);
  // shots left
  c.fillStyle = 'rgba(255,253,248,.75)'; rr(c, 8 * s, 6 * s, 14 * s + shots * 24 * s, 26 * s, 13 * s); if (shots) c.fill();
  for (let i = 0; i < shots; i++) drawFrame(c, 22 * s + i * 24 * s, 19 * s, s * 0.7, 0);
  // pops
  pops = pops.filter(p => performance.now() - p.t < p.d);
  for (const p of pops){ const a = 1 - (performance.now() - p.t) / p.d; c.globalAlpha = Math.min(1, a * 2.5); c.fillStyle = p.col;
    c.font = '700 ' + Math.round(17 * s) + 'px ' + getComputedStyle(document.documentElement).getPropertyValue('--font-ui'); c.textAlign = 'center';
    c.fillText(p.txt, Math.max(80 * s, Math.min(W - 80 * s, p.x)), p.y - (1 - a) * 20 * s); }
  c.globalAlpha = 1; c.textAlign = 'left';
  if (flash > 0){ c.fillStyle = 'rgba(255,255,255,' + flash * 0.7 + ')'; c.fillRect(0, 0, W, H); flash = Math.max(0, flash - dt * 6); }
  if (!frame && !drag && !done && shots === L.shots && !L.note){
    c.fillStyle = 'rgba(34,48,42,.7)'; c.font = '600 ' + Math.round(15 * s) + 'px system-ui'; c.textAlign = 'center';
    c.fillText('Pull the camera back, then let go', W / 2, sy(WATER) + 46 * s); c.textAlign = 'left';
  }
}
function pop(txt, x, y, col, d){ pops.push({ txt, x, y, col, d, t: performance.now() }); }
function rr(c, x, y, w, h, r){ c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function drawCamera(c, x, y, s){
  c.fillStyle = '#2E2E2B'; rr(c, x - 17 * s, y - 11 * s, 34 * s, 22 * s, 5 * s); c.fill();
  c.fillStyle = '#2E2E2B'; c.fillRect(x - 6 * s, y - 15 * s, 12 * s, 5 * s);
  c.fillStyle = '#555'; c.beginPath(); c.arc(x + 4 * s, y, 8 * s, 0, 7); c.fill();
  c.fillStyle = '#9EC3E6'; c.beginPath(); c.arc(x + 4 * s, y, 4 * s, 0, 7); c.fill();
}
function drawFrame(c, x, y, s, a){
  const h = 11 * s, l = 5 * s;
  c.save(); c.translate(x, y); c.rotate(a); c.strokeStyle = '#D88A35'; c.lineWidth = 2.6 * s; c.lineCap = 'round';
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([i, j]) => { c.beginPath(); c.moveTo(i * h, j * h + -j * l); c.lineTo(i * h, j * h); c.lineTo(i * h - i * l, j * h); c.stroke(); });
  c.fillStyle = '#D88A35'; c.beginPath(); c.arc(0, 0, 1.8 * s, 0, 7); c.fill();
  c.restore();
}
// Birds face left, toward her camera, unless flying the other way.
function drawBird(c, b, x, y, s, t){
  c.save(); c.translate(x, y); c.scale(s * (b.dir || -1), s); c.lineCap = 'round';
  if (b.kind === 'wader'){
    const bob = Math.sin((t || 0) * 1.5) * 1.2;
    c.strokeStyle = b.legs; c.lineWidth = 2.4;
    c.beginPath(); c.moveTo(-3, 0); c.lineTo(-4, -30); c.moveTo(4, 0); c.lineTo(1, -30); c.stroke();
    if (b.feet){ c.strokeStyle = b.feet; c.beginPath(); c.moveTo(-6, 0); c.lineTo(0, 0); c.moveTo(2, 0); c.lineTo(8, 0); c.stroke(); }
    c.fillStyle = b.body; c.strokeStyle = 'rgba(0,0,0,.12)'; c.lineWidth = 1;
    c.beginPath(); c.ellipse(-4, -38, 17, 10, -0.25, 0, 7); c.fill(); c.stroke();
    if (b.belly){ c.fillStyle = b.belly; c.beginPath(); c.ellipse(0, -34, 9, 5, -0.25, 0, 7); c.fill(); }
    if (b.wing){ c.fillStyle = b.wing; c.beginPath(); c.ellipse(-10, -37, 10, 5, -0.3, 0, 7); c.fill(); }
    if (b.tips){ c.fillStyle = '#222'; c.beginPath(); c.ellipse(-19, -33, 4, 2.5, -0.3, 0, 7); c.fill(); }
    c.strokeStyle = b.neck; c.lineWidth = b.id === 'stork' ? 7 : 5.5;
    c.beginPath(); c.moveTo(7, -42); c.quadraticCurveTo(17 + bob, -56, 9, -68 + bob); c.stroke();
    c.fillStyle = b.head; c.beginPath(); c.arc(11, -70 + bob, b.id === 'stork' ? 6 : 5, 0, 7); c.fill();
    if (b.stripe){ c.strokeStyle = '#222'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(8, -73 + bob); c.lineTo(15, -73 + bob); c.stroke(); }
    if (b.crest){ c.strokeStyle = '#FFF'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(7, -72 + bob); c.lineTo(2, -76 + bob); c.stroke(); }
    c.fillStyle = '#222'; c.beginPath(); c.arc(13, -71 + bob, 1, 0, 7); c.fill();
    c.strokeStyle = b.bill; c.lineWidth = b.bill2 === 'stout' ? 4 : 2.4;
    c.beginPath(); c.moveTo(15, -70 + bob);
    if (b.bill2 === 'curve' || b.bill2 === 'stout') c.quadraticCurveTo(27, -70 + bob, 30, -60 + bob); else c.lineTo(b.bill2 === 'spoon' ? 27 : 32, -68 + bob);
    c.stroke();
    if (b.bill2 === 'spoon'){ c.fillStyle = b.bill; c.beginPath(); c.ellipse(29, -68 + bob, 4.5, 3, 0, 0, 7); c.fill(); }
  } else if (b.kind === 'swim'){
    c.fillStyle = b.back; c.beginPath(); c.ellipse(-2, -8, 15, 8, 0, Math.PI, 0); c.fill();
    c.fillStyle = b.body; c.beginPath(); c.ellipse(4, -10, 8, 6, 0, 0, 7); c.fill();
    c.beginPath(); c.arc(10, -18, 5, 0, 7); c.fill();
    c.fillStyle = b.shield; c.beginPath(); c.ellipse(14, -22, 2, 3, 0, 0, 7); c.fill();
    c.fillStyle = b.bill; c.beginPath(); c.moveTo(14, -19); c.lineTo(21, -17); c.lineTo(14, -15); c.fill();
    c.fillStyle = b.tip; c.beginPath(); c.arc(20, -17, 1.4, 0, 7); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(11, -19, 1.1, 0, 7); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 1.2; c.beginPath(); c.moveTo(-18, 0); c.lineTo(16, 0); c.stroke();
  } else if (b.kind === 'spread'){
    const fl = Math.sin((t || 0) * 0.8) * 2;
    c.fillStyle = b.wing;
    c.beginPath(); c.moveTo(-2, -40); c.quadraticCurveTo(-30, -60 - fl, -40, -34); c.quadraticCurveTo(-22, -36, -2, -24); c.fill();
    c.beginPath(); c.moveTo(2, -40); c.quadraticCurveTo(30, -60 - fl, 40, -34); c.quadraticCurveTo(22, -36, 2, -24); c.fill();
    c.fillStyle = b.spots; for (let i = 0; i < 6; i++){ c.beginPath(); c.arc(-30 + i * 3.5, -44 + i * 1.5, 1.2, 0, 7); c.arc(30 - i * 3.5, -44 + i * 1.5, 1.2, 0, 7); c.fill(); }
    c.fillStyle = b.body; c.beginPath(); c.ellipse(0, -26, 6, 15, 0, 0, 7); c.fill();
    c.fillRect(-4, -12, 8, 12);
    c.strokeStyle = b.body; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -40); c.quadraticCurveTo(6, -50, 2, -56); c.stroke();
    c.beginPath(); c.arc(3, -58, 3.5, 0, 7); c.fill();
    c.strokeStyle = b.bill; c.lineWidth = 1.8; c.beginPath(); c.moveTo(5, -58); c.lineTo(16, -56); c.stroke();
  } else {
    // flying
    const fl = Math.sin(t || 0) * 12;
    c.fillStyle = b.wing || '#F4F4F0'; c.strokeStyle = 'rgba(0,0,0,.15)'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(-4, -2); c.quadraticCurveTo(-8, -20 - fl, -2, -30 - fl * 1.6); c.quadraticCurveTo(4, -14, 6, -2); c.fill(); c.stroke();
    c.beginPath(); c.moveTo(-4, 2); c.quadraticCurveTo(-8, 18 + fl * 0.4, -4, 24 + fl * 0.6); c.quadraticCurveTo(4, 12, 6, 2); c.fill();
    c.fillStyle = b.body; c.beginPath(); c.ellipse(0, 0, 18, 5.5, 0, 0, 7); c.fill(); c.stroke();
    c.beginPath(); c.arc(17, -1, 4.5, 0, 7); c.fill();
    if (b.fork){ c.strokeStyle = '#1F2622'; c.lineWidth = 2; c.beginPath(); c.moveTo(-16, 0); c.lineTo(-30, -6); c.moveTo(-16, 0); c.lineTo(-30, 6); c.stroke(); }
    if (b.id === 'osprey'){ c.strokeStyle = '#4E3B2C'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(14, -2); c.lineTo(22, -1); c.stroke(); }
    c.fillStyle = '#222'; c.beginPath(); c.moveTo(21, -2); c.lineTo(26, 0); c.lineTo(21, 1); c.fill();
  }
  c.restore();
}

/* ---------- sound ---------- */
function tone(kind){
  try {
    const a = tone.a = tone.a || new (window.AudioContext || window.webkitAudioContext)(), t = a.currentTime;
    if (kind === 'shutter'){
      const n = a.createBuffer(1, a.sampleRate * 0.09, a.sampleRate), d = n.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3) * (i < d.length * 0.4 || i > d.length * 0.55 ? 1 : 0.2);
      const s = a.createBufferSource(), g = a.createGain(); s.buffer = n; g.gain.value = 0.35; s.connect(g).connect(a.destination); s.start(t);
      return;
    }
    const notes = kind === 'win' ? [523, 659, 784, 1047] : [330];
    notes.forEach((f, i) => {
      const o = a.createOscillator(), g = a.createGain(), tt = t + i * 0.09;
      o.type = 'sine'; o.frequency.setValueAtTime(f, tt); if (kind === 'whoosh') o.frequency.exponentialRampToValueAtTime(140, tt + 0.25);
      g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(kind === 'whoosh' ? 0.03 : 0.07, tt + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.35);
      o.connect(g).connect(a.destination); o.start(tt); o.stop(tt + 0.4);
    });
  } catch(e){}
}

window.MLGame = { open, _test: { start, launch, step, state: () => ({ birds, shots, score, frame, done, photos }), levels: LEVELS } };
})();
