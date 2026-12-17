// Chains: Putt. Flick the disc at the basket. Today's real wind at home pushes it.
// Each make moves you back 3 ft. A miss ends the streak. Best streak is kept on the phone.
(function(){
const B = window.Base, KEY = 'dg:putt';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch(e){ return {}; } };
const save = s => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch(e){} };

let el, cv, ctx, W, H, dpr, raf;
let wind = { mph: 0, dir: null, live: false };
let st, fly, drag, msg, msgAt;

function setup(){
  el = document.createElement('div'); el.className = 'game putt';
  el.innerHTML =
    '<div class="ghead"><button class="x" id="gx" aria-label="Close"><svg width="14" height="14" viewBox="0 0 14 14" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 2l10 10M12 2 2 12"/></svg></button>'+
    '<div class="gt">Putt</div><div class="gbest" id="gbest"></div></div>'+
    '<div class="gbar"><div><b id="gdist">10 ft</b><span>distance</span></div><div><b id="gstreak">0</b><span>streak</span></div><div id="gwind"><b>…</b><span>wind</span></div></div>'+
    '<canvas id="gcv"></canvas><div class="ghint" id="ghint">Flick the disc up at the basket</div>';
  document.body.appendChild(el);
  cv = el.querySelector('#gcv'); ctx = cv.getContext('2d');
  el.querySelector('#gx').onclick = close;
  cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', move);
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', () => drag = null);
  window.addEventListener('resize', size);
}

function size(){
  if (!el) return;
  const r = cv.getBoundingClientRect(); dpr = window.devicePixelRatio || 1;
  W = r.width; H = r.height; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

async function getWind(){
  wind = { mph: 0, dir: null, live: false };
  try {
    const hrs = await B.weather.hours(HOME.lat, HOME.lon, B.today());
    const h = hrs && hrs.find(x => x.h === new Date().getHours());
    if (h) wind = { mph: h.wind, gust: h.gust, dir: h.dir, live: true };
  } catch(e){}
  showWind();
}
function showWind(){
  const w = el.querySelector('#gwind');
  if (!wind.live){ w.innerHTML = '<b>Calm</b><span>offline</span>'; return; }
  const to = (wind.dir + 180) % 360;
  w.innerHTML = '<b><svg width="16" height="16" viewBox="0 0 24 24" style="vertical-align:-2px;transform:rotate('+to+'deg)"><path d="M12 3l5 9h-3.5v9h-3v-9H7z" fill="currentColor"/></svg> '+wind.mph+' mph</b><span>right now at home</span>';
}
// You face north. Cross: + pushes right. Head: + is into your face.
const cross = () => wind.live ? wind.mph * Math.sin((wind.dir + 180) * Math.PI / 180) : 0;
const head = () => wind.live ? -wind.mph * Math.cos((wind.dir + 180) * Math.PI / 180) : 0;

function open(){
  if (!el) setup();
  const s = load();
  st = { dist: 10, streak: 0, best: s.best || 0, plays: s.plays || 0, newBest: false };
  fly = null; drag = null; msg = '';
  el.classList.add('on'); document.body.classList.add('gaming');
  requestAnimationFrame(() => { size(); hud(); loop(); });
  getWind();
}
function close(){
  el.classList.remove('on'); document.body.classList.remove('gaming');
  cancelAnimationFrame(raf);
}
function hud(){
  el.querySelector('#gdist').textContent = st.dist + ' ft';
  el.querySelector('#gstreak').textContent = st.streak;
  el.querySelector('#gbest').textContent = st.best ? 'Best ' + st.best : '';
}

// Layout: the thrower stands at the bottom, the basket near the top.
const basketY = () => H * 0.24, startY = () => H * 0.80;
const pxPerFt = () => (startY() - basketY()) / st.dist;

const at = e => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, t: performance.now() }; };
function down(e){
  if (fly) return;
  const p = at(e), dx = p.x - W/2, dy = p.y - startY();
  if (Math.hypot(dx, dy) > 90) return;
  try { cv.setPointerCapture(e.pointerId); } catch(err){}
  drag = { pts: [p] };
  el.querySelector('#ghint').classList.add('off');
}
function move(e){ if (drag) drag.pts.push(at(e)); }
function up(e){
  if (!drag) return;
  const pts = drag.pts, last = pts[pts.length - 1], now = performance.now();
  let first = pts[0];
  for (const p of pts) if (now - p.t <= 90){ first = p; break; }
  const dt = Math.max(16, last.t - first.t), vx = (last.x - first.x) / dt, vy = (last.y - first.y) / dt;
  drag = null;
  if (vy > -0.25) return; // not a flick up
  throwIt(vx, -vy);
}

function throwIt(vx, vup){
  // About 1.1 px/ms carries 10 ft, 3.3 px/ms carries 30 ft. Wind adds drift and changes carry.
  let carry = vup * 9 * (1 - head() * 0.006);
  const aim = Math.atan2(vx, vup);
  const lat = Math.tan(aim) * carry + cross() * 0.0075 * carry;
  carry = Math.max(2, carry);
  const D = st.dist, tolLong = 1.6 + D * 0.06, tolShort = 1.2 + D * 0.05, half = 1.15;
  let res;
  if (Math.abs(lat) <= half && carry >= D - tolShort && carry <= D + tolLong) res = 'in';
  else if (Math.abs(lat) <= half + 0.6 && carry >= D - tolShort && carry <= D + tolLong + 1) res = 'cage';
  else res = 'miss';
  const endFt = res === 'in' ? D : carry;
  fly = { t0: performance.now(), dur: 520 + Math.min(500, D * 12), lat: res === 'in' ? lat * 0.4 : lat, endFt, res, carry, rawLat: lat };
}

function finish(){
  const f = fly, D = st.dist;
  st.plays++;
  if (f.res === 'in'){
    st.streak++; st.dist = Math.min(66, D + 3);
    if (st.streak > st.best){ st.best = st.streak; st.newBest = true; }
    msg = st.streak % 5 === 0 ? st.streak + ' in a row!' : ['Chains!', 'Money.', 'Clean.', 'Drained it.'][st.streak % 4];
    tone(st.streak % 5 === 0 ? 2 : 1);
  } else {
    const parts = [];
    const off = f.carry - D;
    if (f.res === 'cage') parts.push('Hit the cage');
    else {
      if (off < -(1.2 + D * 0.05)) parts.push('Short ' + Math.round(-off) + ' ft');
      else if (off > 0) parts.push('Long ' + Math.round(off) + ' ft');
      if (Math.abs(f.rawLat) > 1.15) parts.push((f.rawLat > 0 ? 'right ' : 'left ') + Math.round(Math.abs(f.rawLat)) + ' ft');
    }
    msg = parts.join(', ') || 'Spit out';
    if (st.newBest) { setTimeout(() => window.DGcelebrate && window.DGcelebrate('Best ' + st.best, 40), 300); }
    tone(0);
    st.streak = 0; st.dist = 10; st.newBest = false;
  }
  msgAt = performance.now();
  save({ best: st.best, plays: st.plays, last: B.today() });
  hud(); fly = null;
}

function tone(level){
  try {
    const a = tone.a = tone.a || new (window.AudioContext || window.webkitAudioContext)();
    const notes = level === 0 ? [196] : level === 2 ? [659, 880, 1175] : [880, 1320];
    notes.forEach((f, i) => {
      const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + i * 0.07;
      o.type = level === 0 ? 'triangle' : 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.07, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + (level ? 0.5 : 0.25));
      o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.55);
    });
  } catch(e){}
}

/* ---------- drawing ---------- */
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
function loop(){
  raf = requestAnimationFrame(loop);
  if (!W) return;
  const pri = css('--pri'), acc = css('--accent');
  ctx.clearRect(0, 0, W, H);
  // grass, with distance lines every 10 ft
  const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#CFDDC4'); g.addColorStop(1, '#9DBB8A');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1; ctx.font = '600 11px ' + css('--font-ui'); ctx.fillStyle = 'rgba(30,50,35,.45)';
  ctx.setLineDash([4, 6]);
  const ppf = pxPerFt();
  for (let ft = 10; ft < st.dist; ft += 10){
    const y = basketY() + ft * ppf; ctx.beginPath(); ctx.moveTo(16, y); ctx.lineTo(W - 16, y); ctx.stroke(); ctx.fillText(ft + ' ft', 18, y - 4);
  }
  ctx.setLineDash([]);
  // circle 1 ring hint at 33 ft
  drawBasket(W/2, basketY(), Math.max(0.55, 1.25 - st.dist / 90), pri);
  // flight
  let dx = W/2, dy = startY(), sc = 1;
  if (fly){
    const p = Math.min(1, (performance.now() - fly.t0) / fly.dur), e = 1 - Math.pow(1 - p, 2.2);
    const yEnd = startY() - fly.endFt * ppf, xEnd = W/2 + fly.lat * ppf;
    dx = W/2 + (xEnd - W/2) * e; dy = startY() + (yEnd - startY()) * e - Math.sin(p * Math.PI) * 26;
    sc = 1 - 0.45 * e * Math.min(1, fly.endFt / Math.max(10, st.dist));
    if (p >= 1) finish();
  }
  drawDisc(dx, dy, sc, acc);
  // drag trail
  if (drag && drag.pts.length > 1){
    ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.beginPath();
    drag.pts.slice(-12).forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)); ctx.stroke();
  }
  // message
  if (msg){
    const age = performance.now() - msgAt, a = Math.max(0, 1 - Math.max(0, age - 900) / 500);
    if (a > 0){ ctx.globalAlpha = a; ctx.fillStyle = '#1C2620'; ctx.font = '700 30px ' + css('--font-display'); ctx.textAlign = 'center';
      ctx.fillText(msg, W/2, H * 0.52 - Math.min(20, age / 40)); ctx.textAlign = 'left'; ctx.globalAlpha = 1; }
  }
}
function drawBasket(x, y, s, pri){
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = 'rgba(0,0,0,.15)'; ctx.beginPath(); ctx.ellipse(0, 62, 30, 7, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#8B9590'; ctx.fillRect(-3, -46, 6, 108);
  ctx.fillStyle = '#F3C14B'; ctx.beginPath(); ctx.ellipse(0, -46, 30, 7, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = '#C9CFCB'; ctx.lineWidth = 1.6;
  for (let i = -5; i <= 5; i++){ ctx.beginPath(); ctx.moveTo(i * 5.4, -44); ctx.quadraticCurveTo(i * 2.2, -20, i * 3.8, 6); ctx.stroke(); }
  ctx.fillStyle = pri; ctx.beginPath(); ctx.moveTo(-32, 6); ctx.lineTo(32, 6); ctx.lineTo(26, 30); ctx.lineTo(-26, 30); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1;
  for (let i = -24; i <= 24; i += 8){ ctx.beginPath(); ctx.moveTo(i, 7); ctx.lineTo(i * 0.82, 29); ctx.stroke(); }
  ctx.restore();
}
function drawDisc(x, y, s, acc){
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(0, 14, 26, 6, 0, 0, 7); ctx.fill();
  ctx.fillStyle = acc; ctx.beginPath(); ctx.ellipse(0, 0, 28, 11, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(0, -1, 17, 6, 0, 0, 7); ctx.stroke();
  ctx.restore();
}

window.DGPutt = { open, _test: { throwIt, finish, st: () => st, fly: () => fly } };
})();
