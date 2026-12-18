// Chains: Tee Off. Nine short holes seen from above. Pick a disc from his own bag and swipe to throw.
// Each disc flies by its flight numbers (speed, glide, turn, fade) for a right-handed backhand,
// and today's real wind at home pushes it. Trees knock it down, water costs a stroke,
// inside 10 ft is a tap-in. Best round is kept on the phone. Putting practice lives here too.
(function(){
const B = window.Base, KEY = 'dg:tee';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch(e){ return {}; } };
const save = s => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch(e){} };

/* Holes in feet. Tee at 0,0, the basket is up the screen (negative y). trees: [x,y,r]. water: [x,y,w,h]. path: fairway bends. */
const HOLES = [
  { par:3, bk:[0,-250], path:[[0,-120]], trees:[[-55,-90,16],[60,-140,18],[-50,-200,15],[45,-235,14]] },
  { par:3, bk:[-80,-265], path:[[5,-150]], trees:[[-55,-150,22],[-30,-185,16],[40,-210,18],[-125,-230,16]] },
  { par:3, bk:[0,-210], water:[[-130,-150,260,80]], trees:[[70,-240,15],[-60,-250,14]] },
  { par:4, bk:[120,-410], path:[[0,-220],[60,-330]], trees:[[-50,-180,18],[45,-170,14],[-10,-300,20],[110,-280,16],[170,-370,16],[60,-430,15]] },
  { par:3, bk:[10,-185], water:[[-120,-170,90,70],[55,-175,90,60]], trees:[[0,-110,10]] },
  { par:3, bk:[0,-300], trees:[[-38,-60,12],[38,-80,12],[-36,-120,13],[38,-150,12],[-38,-190,12],[37,-220,13],[-37,-255,12],[38,-280,12]] },
  { par:4, bk:[-30,-450], path:[[60,-160],[-60,-320]], trees:[[-40,-130,20],[90,-240,16],[0,-250,18],[-110,-300,16],[20,-370,18],[-70,-430,13]] },
  { par:3, bk:[70,-230], trees:[[45,-185,16],[-40,-140,18],[110,-150,14]] },
  { par:3, bk:[25,-330], water:[[-170,-300,110,260]], trees:[[70,-120,16],[90,-260,14],[-10,-220,12]] },
];
const DEFAULTS = [
  { name:'Destroyer', speed:12, glide:5, turn:-1, fade:3, color:'#E8682A' },
  { name:'Leopard', speed:6, glide:5, turn:-2, fade:1, color:'#F3C14B' },
  { name:'Buzzz', speed:5, glide:4, turn:-1, fade:1, color:'#2E5E8E' },
  { name:'Aviar', speed:2, glide:3, turn:0, fade:1, color:'#F2F0EA' },
];

let el, cv, ctx, W, H, raf, last;
let wind = { mph: 0, dir: null, live: false };
let sess = 0, hi, hole, lie, prevLie, strokes, card, disc, discs, fly, drag, msg, msgAt, view, done;

function setup(){
  el = document.createElement('div'); el.className = 'game tee';
  el.innerHTML =
    '<div class="ghead"><button class="x" id="gx" aria-label="Close"><svg width="14" height="14" viewBox="0 0 14 14" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 2l10 10M12 2 2 12"/></svg></button>'+
    '<div class="gt" id="gtitle">Tee Off</div><div class="gbest" id="gscore"></div></div>'+
    '<div class="gstage"><canvas id="gcv"></canvas><div class="gwind" id="gwind"></div><div class="gover" id="gover"></div></div>'+
    '<div class="discrow" id="discrow"></div>';
  document.body.appendChild(el);
  cv = el.querySelector('#gcv'); ctx = cv.getContext('2d');
  el.querySelector('#gx').onclick = () => { if (hole && !done) menu(); else close(); };
  cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move);
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', () => drag = null);
  window.addEventListener('resize', () => { size(); if (hole) fit(); });
}
function size(){
  if (!el || !el.classList.contains('on')) return;
  const r = cv.getBoundingClientRect(), d = window.devicePixelRatio || 1;
  W = r.width; H = r.height; cv.width = W * d; cv.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0);
}
function open(){
  if (!el) setup();
  el.classList.add('on'); document.body.classList.add('gaming');
  void el.offsetHeight; size(); menu(); getWind();
}
function close(){ el.classList.remove('on'); document.body.classList.remove('gaming'); cancelAnimationFrame(raf); hole = null; sess++; }

async function getWind(){
  try {
    const hrs = await B.weather.hours(HOME.lat, HOME.lon, B.today());
    const h = hrs && hrs.find(x => x.h === new Date().getHours());
    if (h) wind = { mph: h.wind, dir: h.dir, live: true };
  } catch(e){}
  showWind();
}
function showWind(){
  const w = el.querySelector('#gwind');
  if (!wind.live){ w.innerHTML = '<b>Calm</b>'; return; }
  w.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" style="transform:rotate('+((wind.dir + 180) % 360)+'deg)"><path d="M12 3l5 9h-3.5v9h-3v-9H7z" fill="currentColor"/></svg><b>'+wind.mph+'</b> mph';
}
// The tee faces north. Wind pushes the disc toward where it blows.
const windVec = () => { if (!wind.live) return [0, 0]; const a = (wind.dir + 180) * Math.PI / 180; return [Math.sin(a) * wind.mph, -Math.cos(a) * wind.mph]; };

/* ---------- menu ---------- */
function menu(){
  cancelAnimationFrame(raf); hole = null; done = false; sess++;
  el.querySelector('#gtitle').textContent = 'Tee Off';
  const p = load();
  el.querySelector('#gscore').textContent = p.best != null ? 'Best ' + rel(p.best) : '';
  el.querySelector('#discrow').innerHTML = '';
  const bag = myBag(), mine = bag !== DEFAULTS;
  const o = el.querySelector('#gover');
  o.innerHTML = '<div class="tmenu"><div class="tcard"><div class="tbig">9 holes</div><p>Swipe up from the disc to throw. Your discs fly by their real flight numbers, in today\'s wind at home.</p>'+
    '<p class="tsmall">' + (mine ? 'Throwing from your bag: ' + bag.map(d => B.esc(d.name)).join(', ') + '.' : 'Add discs to your Bag and they show up here. Until then: Destroyer, Leopard, Buzzz, Aviar.') + '</p>'+
    '<button class="btn pri" id="tgo">Tee off</button></div>'+
    '<button class="tcard tputt" id="tputt"><b>Putting practice</b><span>Streaks from 10 ft back, in the same wind</span></button>'+
    (p.rounds ? '<p class="tsmall center">' + p.rounds + ' round' + (p.rounds > 1 ? 's' : '') + ' played</p>' : '') + '</div>';
  o.classList.add('on');
  o.querySelector('#tgo').onclick = () => { card = []; startHole(0); };
  o.querySelector('#tputt').onclick = () => { close(); window.DGPutt && window.DGPutt.open(); };
}
const rel = n => n === 0 ? 'E' : n > 0 ? '+' + n : String(n);

function myBag(){
  let list = [];
  try { list = (window.DG && window.DG.store ? window.DG.store.all('discs') : []).filter(d => d && d.name && d.inBag !== false && d.speed); } catch(e){}
  if (!list.length) return DEFAULTS;
  return list.map(d => ({ name: d.name, speed: +d.speed, glide: +d.glide || 4, turn: +d.turn || 0, fade: +d.fade || 0, color: d.color || '#E8682A' }))
    .sort((a, b) => b.speed - a.speed).slice(0, 6);
}

/* ---------- a hole ---------- */
function startHole(i){
  sess++; hi = i; hole = HOLES[i]; lie = [0, 0]; prevLie = [0, 0]; strokes = 0; fly = null; drag = null; msg = ''; done = false;
  discs = myBag(); disc = discs[0];
  el.querySelector('#gover').classList.remove('on');
  el.querySelector('#gtitle').textContent = 'Hole ' + (i + 1) + ' · Par ' + hole.par;
  hud(); fit(); pickDisc(true);
  say(dist() + ' ft');
  last = performance.now(); cancelAnimationFrame(raf); loop();
}
const dist = () => Math.round(Math.hypot(hole.bk[0] - lie[0], hole.bk[1] - lie[1]));
function hud(){
  const tot = card.reduce((a, c) => a + c.s - c.p, 0);
  el.querySelector('#gscore').textContent = (card.length ? rel(tot) + ' · ' : '') + 'Throw ' + (strokes + 1);
}
// Pick the disc for the distance: putter inside 60 ft, otherwise the one whose reach fits best.
function pickDisc(auto){
  const d = dist();
  if (auto){
    const reach = x => reachOf(x);
    disc = d < 60 ? discs[discs.length - 1] : discs.slice().sort((a, b) => Math.abs(reach(a) * 0.85 - d) - Math.abs(reach(b) * 0.85 - d))[0];
  }
  el.querySelector('#discrow').innerHTML = discs.map((x, k) => '<button class="dchip' + (x === disc ? ' on' : '') + '" data-k="' + k + '"><i style="background:' + x.color + '"></i><span>' + B.esc(x.name) + '<small>' + x.speed + ' ' + x.glide + ' ' + x.turn + ' ' + x.fade + '</small></span></button>').join('');
  el.querySelectorAll('.dchip').forEach(b => b.onclick = () => { disc = discs[+b.dataset.k]; pickDisc(false); });
}
const reachOf = d => (120 + d.speed * 22) * (1 + ((d.glide || 4) - 4) * 0.04);

/* ---------- view: fit the whole hole ---------- */
function fit(){
  const xs = [0, hole.bk[0]], ys = [0, hole.bk[1]];
  (hole.trees || []).forEach(t => { xs.push(t[0]); ys.push(t[1]); });
  const minX = Math.min(...xs) - 60, maxX = Math.max(...xs) + 60, minY = Math.min(...ys) - 50, maxY = 40;
  const sc = Math.min(W / (maxX - minX), H / (maxY - minY));
  view = { sc, ox: W / 2 - (minX + maxX) / 2 * sc, oy: H - 30 - maxY * sc };
}
const px = (x, y) => [view.ox + x * view.sc, view.oy + y * view.sc];
const ft = (sx, sy) => [(sx - view.ox) / view.sc, (sy - view.oy) / view.sc];

/* ---------- throwing ---------- */
const at = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, t: performance.now() }; };
function down(e){
  if (!hole || fly || done) return;
  const p = at(e), [lx, ly] = px(lie[0], lie[1]);
  if (Math.hypot(p.x - lx, p.y - ly) > 90) return;
  try { cv.setPointerCapture(e.pointerId); } catch(err){}
  drag = { pts: [p] };
}
function move(e){ if (drag) drag.pts.push(at(e)); }
function up(){
  if (!drag) return;
  const pts = drag.pts, a = pts[pts.length - 1], now = performance.now(); let b = pts[0];
  for (const q of pts) if (now - q.t <= 100){ b = q; break; }
  const dt = Math.max(16, a.t - b.t), vx = (a.x - b.x) / dt, vy = (a.y - b.y) / dt; drag = null;
  if (vy > -0.2) return;
  throwIt(Math.atan2(vx, -vy), Math.min(1, Math.hypot(vx, vy) / 2.6));
}

// Right-handed backhand: turn (negative) drifts right early, fade (positive) hooks left at the end.
function throwIt(aim, pw){
  const d = disc, putting = dist() <= 66 && d === discs[discs.length - 1];
  const [wx, wy] = windVec();
  const fx = Math.sin(aim), fy = -Math.cos(aim);           // forward, in feet space
  const rx = -fy, ry = fx;                                // to the right
  const head = -(wx * fx + wy * fy), cross = wx * rx + wy * ry;
  let D = putting ? pw * 75 : reachOf(d) * pw * (1 - head * 0.008);
  const turnK = putting ? 0 : -(d.turn || 0) * 7 * Math.pow(pw, 2) * D / 300 * (1 + head * 0.03);
  const fadeK = putting ? 0 : (d.fade || 0) * 10 * D / 300;
  const pts = [];
  for (let k = 0; k <= 40; k++){
    const u = k / 40, s = Math.min(1, Math.max(0, (u - 0.15) / 0.6)), sm = s * s * (3 - 2 * s);
    const side = turnK * sm - fadeK * Math.pow(u, 3) + cross * 0.22 * u * D / 100;
    const fwd = D * u;
    pts.push([lie[0] + fx * fwd + rx * side, lie[1] + fy * fwd + ry * side]);
  }
  // cut the flight short at the first tree
  let end = pts.length - 1, hitTree = false;
  for (let k = 2; k < pts.length && !hitTree; k++){
    for (const t of hole.trees || []) if (Math.hypot(pts[k][0] - t[0], pts[k][1] - t[1]) < t[2]){ end = k; hitTree = true; break; }
  }
  // a putt or approach that crosses the chains low enough
  let chains = -1;
  for (let k = 0; k <= end; k++){
    const dd = Math.hypot(pts[k][0] - hole.bk[0], pts[k][1] - hole.bk[1]);
    if (dd < 2.6 && (k / 40 > 0.6 || putting)){ chains = k; break; }
  }
  if (chains >= 0) end = chains;
  strokes++; prevLie = lie.slice();
  fly = { pts: pts.slice(0, end + 1), t0: performance.now(), dur: 500 + Math.min(1300, D * 3), hitTree, chains: chains >= 0 };
  tone('throw');
}
function landed(){
  const f = fly, p = f.pts[f.pts.length - 1]; fly = null;
  if (f.chains){ lie = hole.bk.slice(); return holed(); }
  if (inWater(p)){ strokes++; lie = prevLie.slice(); say('Splash. Penalty stroke'); tone('miss'); hud(); pickDisc(true); return; }
  lie = p;
  const d = dist();
  if (f.hitTree) say('Tree! ' + d + ' ft to go');
  else say(d <= 10 ? 'Tap in' : d + ' ft to go');
  if (d <= 10){ strokes++; done = true; const k = sess; setTimeout(() => { if (k !== sess) return; lie = hole.bk.slice(); holed(); }, 650); return; }
  hud(); pickDisc(true);
}
const inWater = p => (hole.water || []).some(w => p[0] > w[0] && p[0] < w[0] + w[2] && p[1] > w[1] && p[1] < w[1] + w[3]);
function holed(){
  const r = strokes - hole.par;
  const word = strokes === 1 ? 'ACE!' : r <= -2 ? 'Eagle!' : r === -1 ? 'Birdie!' : r === 0 ? 'Par' : r === 1 ? 'Bogey' : '+' + r;
  say(word); tone(r < 0 ? 'big' : 'chains');
  if (r < 0 && window.DGcelebrate) window.DGcelebrate(word, strokes === 1 ? 60 : 30);
  card.push({ p: hole.par, s: strokes }); hud();
  done = true;
  const k = sess; setTimeout(() => { if (k !== sess) return; if (hi + 1 < HOLES.length) startHole(hi + 1); else finish(); }, 1600);
}
function finish(){
  const tot = card.reduce((a, c) => a + c.s - c.p, 0), p = load();
  const newBest = p.best == null || tot < p.best;
  p.rounds = (p.rounds || 0) + 1; if (newBest) p.best = tot; p.last = B.today(); save(p);
  el.querySelector('#discrow').innerHTML = '';
  el.querySelector('#gtitle').textContent = 'Tee Off';
  const o = el.querySelector('#gover');
  o.innerHTML = '<div class="tmenu"><div class="tcard center"><div class="tbig">' + rel(tot) + '</div><p>' + card.reduce((a, c) => a + c.s, 0) + ' throws on a par ' + card.reduce((a, c) => a + c.p, 0) + (newBest && p.rounds > 1 ? '. New best!' : '.') + '</p>'+
    '<div class="tcardrow">' + card.map((c, i) => '<div><span>' + (i + 1) + '</span><b class="' + (c.s < c.p ? 'u' : c.s > c.p ? 'o' : '') + '">' + c.s + '</b></div>').join('') + '</div>'+
    '<button class="btn pri" id="tgo">Play again</button><button class="btn" id="tmn">Done</button></div></div>';
  o.classList.add('on');
  o.querySelector('#tgo').onclick = () => { card = []; startHole(0); };
  o.querySelector('#tmn').onclick = menu;
}
function say(t){ msg = t; msgAt = performance.now(); }

/* ---------- drawing ---------- */
function loop(){
  raf = requestAnimationFrame(loop);
  if (!hole || !W) return;
  draw();
}
function draw(){
  const c = ctx, sc = view.sc;
  c.fillStyle = '#8FB07A'; c.fillRect(0, 0, W, H);
  // mowed fairway from tee through the bends to the basket
  const route = [[0, 0], ...(hole.path || []), hole.bk].map(p => px(p[0], p[1]));
  c.strokeStyle = '#A9C792'; c.lineWidth = 70 * sc; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); route.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.stroke();
  c.strokeStyle = 'rgba(255,255,255,.07)'; c.lineWidth = 40 * sc; c.stroke();
  // circle 1 around the basket
  const [bx, by] = px(hole.bk[0], hole.bk[1]);
  c.strokeStyle = 'rgba(255,255,255,.45)'; c.setLineDash([4, 5]); c.lineWidth = 1.2; c.beginPath(); c.arc(bx, by, 33 * sc, 0, 7); c.stroke(); c.setLineDash([]);
  // water
  for (const w of hole.water || []){
    const [x, y] = px(w[0], w[1]); c.fillStyle = '#6FA3B5'; rr(c, x, y, w[2] * sc, w[3] * sc, 14 * sc); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = 1.5; c.stroke();
  }
  // tee pad
  const [tx, ty] = px(0, 0); c.fillStyle = '#C9BFA9'; rr(c, tx - 8 * sc, ty - 4 * sc, 16 * sc, 22 * sc, 3 * sc); c.fill();
  // basket
  c.fillStyle = 'rgba(0,0,0,.18)'; c.beginPath(); c.arc(bx + 2, by + 2, Math.max(6, 4 * sc), 0, 7); c.fill();
  c.fillStyle = '#F3C14B'; c.beginPath(); c.arc(bx, by, Math.max(6, 4 * sc), 0, 7); c.fill();
  c.strokeStyle = '#7C8580'; c.lineWidth = 1.5; c.stroke();
  // trees, shadow first
  for (const t of hole.trees || []){ const [x, y] = px(t[0], t[1]); c.fillStyle = 'rgba(30,50,30,.25)'; c.beginPath(); c.arc(x + 4, y + 5, t[2] * sc, 0, 7); c.fill(); }
  for (const t of hole.trees || []){
    const [x, y] = px(t[0], t[1]), r = t[2] * sc;
    c.fillStyle = '#3F6B45'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    c.fillStyle = '#4F8255'; c.beginPath(); c.arc(x - r * 0.25, y - r * 0.25, r * 0.65, 0, 7); c.fill();
  }
  // flight
  let dp = px(lie[0], lie[1]), h = 0;
  if (fly){
    const p = Math.min(1, (performance.now() - fly.t0) / fly.dur), e = 1 - Math.pow(1 - p, 1.6), n = fly.pts.length - 1, k = e * n, i = Math.floor(k), fr = k - i;
    const a = fly.pts[i], b = fly.pts[Math.min(n, i + 1)];
    dp = px(a[0] + (b[0] - a[0]) * fr, a[1] + (b[1] - a[1]) * fr); h = Math.sin(p * Math.PI);
    c.strokeStyle = 'rgba(255,255,255,.6)'; c.lineWidth = 2; c.beginPath();
    fly.pts.slice(0, i + 1).forEach((q, j) => { const [x, y] = px(q[0], q[1]); j ? c.lineTo(x, y) : c.moveTo(x, y); }); c.lineTo(dp[0], dp[1]); c.stroke();
    if (p >= 1) landed();
  }
  // disc with its shadow
  c.fillStyle = 'rgba(0,0,0,.22)'; c.beginPath(); c.ellipse(dp[0] + 2 + h * 10, dp[1] + 3 + h * 14, 7, 4, 0, 0, 7); c.fill();
  const r = 7 + h * 4;
  c.fillStyle = disc.color; c.beginPath(); c.arc(dp[0], dp[1] - h * 16, r, 0, 7); c.fill();
  c.strokeStyle = disc.color === '#F2F0EA' ? '#9A9A92' : 'rgba(255,255,255,.6)'; c.lineWidth = 1.5; c.beginPath(); c.arc(dp[0], dp[1] - h * 16, r * 0.6, 0, 7); c.stroke();
  // aim line while swiping
  if (drag && drag.pts.length > 1){
    const a = drag.pts[0], b = drag.pts[drag.pts.length - 1];
    c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
  }
  if (!fly && !drag && !done && strokes === 0 && hi === 0){
    c.fillStyle = 'rgba(20,35,25,.75)'; c.font = '600 14px ' + font(); c.textAlign = 'center';
    c.fillText('Swipe up from the disc', dp[0], dp[1] + 34); c.textAlign = 'left';
  }
  if (msg){
    const age = performance.now() - msgAt, a = Math.max(0, 1 - Math.max(0, age - 1100) / 500);
    if (a > 0){ c.globalAlpha = a; c.fillStyle = '#1C2620'; c.font = '700 28px ' + font('--font-display'); c.textAlign = 'center';
      c.fillText(msg, W / 2, 44); c.textAlign = 'left'; c.globalAlpha = 1; }
  }
}
const font = (v = '--font-ui') => getComputedStyle(document.documentElement).getPropertyValue(v);
function rr(c, x, y, w, h, r){ r = Math.min(r, w / 2, h / 2); c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

function tone(kind){
  try {
    const a = tone.a = tone.a || new (window.AudioContext || window.webkitAudioContext)(), t = a.currentTime;
    const notes = kind === 'big' ? [659, 880, 1175, 1568] : kind === 'chains' ? [988, 1319, 1175] : kind === 'miss' ? [196] : [520];
    notes.forEach((f, i) => {
      const o = a.createOscillator(), g = a.createGain(), tt = t + i * (kind === 'chains' ? 0.04 : 0.08);
      o.type = kind === 'miss' ? 'triangle' : 'sine'; o.frequency.setValueAtTime(f, tt);
      if (kind === 'throw') o.frequency.exponentialRampToValueAtTime(180, tt + 0.3);
      g.gain.setValueAtTime(0.0001, tt); g.gain.exponentialRampToValueAtTime(kind === 'throw' ? 0.025 : 0.06, tt + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.4);
      o.connect(g).connect(a.destination); o.start(tt); o.stop(tt + 0.45);
    });
  } catch(e){}
}

window.DGTee = { open, _test: { startHole, throwIt, landed, st: () => ({ hi, lie, strokes, fly, disc, card, done }), holes: HOLES, setDisc: k => { disc = discs[k]; }, discs: () => discs } };
})();
