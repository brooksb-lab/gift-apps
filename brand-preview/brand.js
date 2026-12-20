// The two opening animations, drawn on a canvas so Safari can't cut a moving shape at an edge.
(function(){
const T = Math.PI * 2, clamp = x => Math.max(0, Math.min(1, x)), seg = (t, a, b) => clamp((t - a) / (b - a));
const out = x => 1 - Math.pow(1 - x, 3), outQ = x => 1 - Math.pow(1 - x, 5), io = x => x < .5 ? 4*x*x*x : 1 - Math.pow(-2*x + 2, 3) / 2;

/* ---------- Chains: a real basket in inches, through a low camera ---------- */
const CAM = { y:25, z:62, f:1440, cx:512, cy:936 };
const P = p => { const d = CAM.z - p[2]; return [CAM.cx + p[0]*CAM.f/d, CAM.cy - (p[1]-CAM.y)*CAM.f/d]; };
const arc = (r, y, a, b, n = 48) => Array.from({ length:n+1 }, (_, i) => { const t = a + (b-a)*i/n; return [r*Math.cos(t), y, r*Math.sin(t)]; });
const trace = (c, ps, close) => { c.beginPath(); ps.forEach((p, i) => { const q = P(p); i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); }); if (close) c.closePath(); };
const B = { r:11.2, y0:51.5, y1:55.6 }, C = { r:13, y0:24.5, y1:32.5 }, A = d => d*Math.PI/180;
const HIT = .95;
function pill(c, w, h){ const r = h/2, x = w/2 - r; c.beginPath(); c.moveTo(-x, -r); c.lineTo(x, -r); c.arc(x, 0, r, -Math.PI/2, Math.PI/2); c.lineTo(-x, r); c.arc(-x, 0, r, Math.PI/2, Math.PI*1.5); c.closePath(); }
function chain(c, a, r0, r1, yb, w, push, swing, color){
  const n = 26, q = [];
  for (let i = 0; i <= n; i++){
    const t = i/n, y = B.y0 + .3 - (B.y0 - yb)*t, r = r1 + (r0-r1)*Math.pow(1-t, 1.55), g = Math.exp(-Math.pow((y-41.8)/4.6, 2)), s = Math.sin(Math.PI*t);
    q.push(P([r*Math.cos(a) + push*g + swing*s, y, r*Math.sin(a) - Math.abs(push)*g*1.2]));
  }
  const L = [0]; for (let i = 1; i < q.length; i++) L.push(L[i-1] + Math.hypot(q[i][0]-q[i-1][0], q[i][1]-q[i-1][1]));
  const at = s => { let i = 1; while (i < n && L[i] < s) i++; const k = (s-L[i-1])/(L[i]-L[i-1]); return [q[i-1][0]+(q[i][0]-q[i-1][0])*k, q[i-1][1]+(q[i][1]-q[i-1][1])*k]; };
  const len = w*2.25, step = len*.74, end = L[n]; c.fillStyle = c.strokeStyle = color; c.lineWidth = w*.3;
  for (let s = len/2, j = 0; s < end; s += step, j++){
    const a0 = at(Math.max(0, s-2)), b0 = at(Math.min(end, s+2)), m = at(s);
    c.save(); c.translate(m[0], m[1]); c.rotate(Math.atan2(b0[1]-a0[1], b0[0]-a0[0]));
    if (j % 2){ pill(c, len, w*.32); c.fill(); } else { pill(c, len, w); c.stroke(); }
    c.restore();
  }
}
const BACK = [200,235,270,305,340], FRONT = [[172,2],[138,4.6],[106,2.6],[74,.9],[42,.3],[8,0]];
function drawDisc(c, d){
  const e = (r, dy) => Array.from({ length:61 }, (_, i) => { const t = i/60*T, x = r*Math.cos(t), z = r*Math.sin(t); return [d.x + x*Math.cos(d.tilt), d.y + dy + x*Math.sin(d.tilt) - z*Math.sin(d.roll), d.z + z*Math.cos(d.roll)]; });
  c.lineJoin = 'round';
  trace(c, e(7, 0), true); c.fillStyle = c.strokeStyle = '#B93A0A'; c.lineWidth = 16; c.fill(); c.stroke();
  const a = P([d.x-7, d.y+3, d.z]), b = P([d.x+7, d.y-3, d.z]), g = c.createLinearGradient(a[0], a[1], b[0], b[1]); g.addColorStop(0, '#FF8A3C'); g.addColorStop(1, '#F2541B');
  trace(c, e(7, .95), true); c.fillStyle = c.strokeStyle = g; c.lineWidth = 14; c.fill(); c.stroke();
  trace(c, e(4.76, 1.15), true); c.globalAlpha = .75; c.fillStyle = '#FF9A52'; c.fill(); c.globalAlpha = 1;
}
function drawChains(c, W, H, t){
  const s = Math.min(W*.98, H*.48)/1024, ox = W/2 - 512*s, oy = H*.13, unit = (x, y) => [ox + x*s, oy + y*s];
  const bg = c.createRadialGradient(W/2, H*.36, 0, W/2, H*.36, H*.75); bg.addColorStop(0, '#1F6A48'); bg.addColorStop(.5, '#0F3F2C'); bg.addColorStop(1, '#07231A');
  c.fillStyle = bg; c.fillRect(0, 0, W, H);
  const h = t - HIT, up = outQ(seg(t, 0, .7)), ring = h > 0 ? Math.exp(-2.1*h) : 0;
  const gy = unit(0, 1270)[1];
  // ground: the pole stands on it
  const hill = (dy, col) => { c.beginPath(); c.moveTo(0, gy+dy+H*.05); c.quadraticCurveTo(W/2, gy+dy-H*.05, W, gy+dy+H*.05); c.lineTo(W, H); c.lineTo(0, H); c.closePath(); c.fillStyle = col; c.fill(); };
  hill(-H*.03, '#0D3B29');
  c.save(); c.translate(ox, oy + (1-up)*H*.06); c.scale(s, s); c.globalAlpha = up; c.lineCap = 'round';
  c.translate(512, 1290); c.rotate(h > 0 ? Math.sin(h*17)*.012*Math.exp(-3*h) : 0); c.translate(-512, -1290);
  // back of the basket
  trace(c, [...arc(B.r, B.y0, Math.PI, T), ...arc(B.r, B.y1, T, Math.PI)], true); c.fillStyle = '#1E4A36'; c.fill();
  c.fillStyle = '#A9C4B2'; c.fillRect(490, 180, 44, 1120);
  BACK.forEach((d, i) => chain(c, A(d), 10.2, 1.6, 33.5, 20, 0, ring*1.5*Math.sin(h*13 + i*.7), '#5E9A78'));
  c.strokeStyle = '#3F7A5B'; c.lineWidth = 9; for (let i = 0; i < 9; i++){ const a = Math.PI + Math.PI*i/8; trace(c, [[C.r*Math.cos(a), C.y1, C.r*Math.sin(a)], [C.r*Math.cos(a), C.y0, C.r*Math.sin(a)]]); c.stroke(); }
  trace(c, arc(C.r, C.y1, Math.PI, T)); c.strokeStyle = '#5E9A78'; c.lineWidth = 13; c.stroke();
  c.restore();
  // disc: in from over your shoulder, off the left edge, hyzer into the chains
  const rest = { x:-5.6, y:42.4, z:4.5, tilt:.1, roll:-.2 };
  const stage = fn => { c.save(); c.translate(ox, oy); c.scale(s, s); fn(); c.restore(); };
  if (t > .2) stage(() => {
    const k = seg(t, .2, HIT), u = k, v = 1-u;
    if (h < 0){
      const at = q => ({ x:-46*(1-q) + rest.x*q - 9*Math.sin(Math.PI*q), y:rest.y - 8*(1-q) + 13*Math.sin(Math.PI*q)*(1-.35*q), z:rest.z + 20*(1-q), tilt:.1 + .5*(1-q), roll:-.2 - .25*(1-q) });
      for (let i = 5; i > 0; i--){ const q = u - i*.028; if (q > 0){ c.globalAlpha = .05*(6-i)*.6; drawDisc(c, at(q)); c.globalAlpha = 1; } }
      drawDisc(c, at(u));
    } else drawDisc(c, { x:rest.x + 2.6*Math.sin(Math.min(h*15, Math.PI))*Math.exp(-2*h) + ring*.5*Math.sin(h*13), y:rest.y + .5*Math.sin(h*16)*ring, z:rest.z, tilt:.1 + .16*Math.sin(h*14)*ring, roll:rest.roll });
  });
  c.save(); c.translate(ox, oy + (1-up)*H*.06); c.scale(s, s); c.globalAlpha = up; c.lineCap = 'round';
  c.translate(512, 1290); c.rotate(h > 0 ? Math.sin(h*17)*.012*Math.exp(-3*h) : 0); c.translate(-512, -1290);
  const open = h > 0 ? outQ(clamp(h/.16)) : 0;
  FRONT.forEach(([d, p], i) => chain(c, A(d), 10.6, 2, 33.2, 29.5, p*open*(1 + .7*ring*Math.cos(h*15)), ring*2.4*Math.sin(h*13 + i*.55), '#F4F6EE'));
  trace(c, [...arc(B.r, B.y0, 0, Math.PI), ...arc(B.r, B.y1, Math.PI, 0)], true);
  const l = P([-B.r, B.y0, 0])[0], r = P([B.r, B.y0, 0])[0], g = c.createLinearGradient(l, 0, r, 0); g.addColorStop(0, '#FFC93D'); g.addColorStop(.5, '#FFE07A'); g.addColorStop(1, '#F0A91E'); c.fillStyle = g; c.fill();
  c.lineJoin = 'round'; c.strokeStyle = '#F4F6EE'; c.lineWidth = 20; for (let i = 0; i < 9; i++){ const a = A(3 + 174*i/8); trace(c, [[C.r*Math.cos(a), C.y1, C.r*Math.sin(a)], [C.r*Math.cos(a), C.y0, C.r*Math.sin(a)]]); c.stroke(); }
  trace(c, arc(C.r, C.y0, 0, T), true); c.lineWidth = 22; c.stroke();
  trace(c, arc(C.r, C.y1, 0, Math.PI)); c.lineWidth = 38; c.stroke();
  c.restore();
  hill(0, '#0A2E21');
}

/* ---------- Marsh Light ---------- */
const H6 = window.HERON.paths.map(d => new Path2D(d));
const mix = (a, b, k) => { const h = s => [1,3,5].map(i => parseInt(s.slice(i, i+2), 16)), x = h(a), y = h(b); return 'rgb(' + x.map((v, i) => Math.round(v + (y[i]-v)*k)).join(',') + ')'; };
function drawMarsh(c, W, H, t){
  const s = Math.min(W*1.06, H*.56)/1024, ox = W/2 - 512*s, oy = H*.14, HR = window.HERON, R = HR.sun, F = HR.fit, fx = x => 512 + (x-F.x)*F.k, fy = y => 512 + (y-F.y)*F.k, wl = oy + HR.water*s;
  const k = io(seg(t, .1, 1.5)), warm = seg(t, .4, 1.7);
  const bg = c.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, mix('#061F22', '#0E3A3A', warm)); bg.addColorStop(wl/H*.98, mix('#0A3032', '#1B6058', warm)); bg.addColorStop(wl/H, mix('#08282A', '#10453F', warm)); bg.addColorStop(1, '#061F1E');
  c.fillStyle = bg; c.fillRect(0, 0, W, H);
  const sy = 512 + (1-k)*740;
  c.save(); c.beginPath(); c.rect(0, 0, W, wl); c.clip(); c.translate(ox, oy); c.scale(s, s);
  const gl = c.createRadialGradient(512, sy, 340, 512, sy, 860); gl.addColorStop(0, 'rgba(255,158,61,' + .34*k + ')'); gl.addColorStop(1, 'rgba(255,158,61,0)'); c.fillStyle = gl; c.fillRect(-1200, -1200, 3400, 3400);
  const g = c.createLinearGradient(0, sy-R, 0, sy+R); g.addColorStop(0, '#FFD873'); g.addColorStop(.5, '#FF9E3D'); g.addColorStop(1, '#EE5A36'); c.fillStyle = g; c.beginPath(); c.arc(512, sy, R, 0, T); c.fill();
  c.restore();
  c.save(); c.translate(ox, oy); c.scale(s, s); c.lineCap = 'round'; c.strokeStyle = '#F2703A';
  // light on the water
  HR.bars.forEach(([y, h, w], i) => { const q = out(seg(t, .75 + i*.14, 1.55 + i*.14)), br = 1 - .03*(1 + Math.sin(t*1.9 + i*1.4)), x = 4*Math.sin(t*1.3 + i*2), half = (w - h/2)*q*br; if (q <= 0) return; c.globalAlpha = q; c.strokeStyle = ['#F2673A','#EF5F38','#EE5A36'][i]; c.lineWidth = h; c.beginPath(); c.moveTo(512 + x - half, y); c.lineTo(512 + x + half, y); c.stroke(); });
  // rings where the legs stand
  [[420,900],[522,902]].forEach(([x, y], i) => { for (let j = 0; j < 2; j++){ const a = t - .9 - j*1.5 - i*.35; if (a < 0) continue; const q = (a % 3)/3; c.globalAlpha = .5*(1-q)*Math.min(1, q*8); c.strokeStyle = '#FFD9A0'; c.lineWidth = 5; c.beginPath(); c.ellipse(fx(x), fy(y), 18 + 150*q, 4 + 24*q, 0, 0, T); c.stroke(); } });
  c.globalAlpha = 1; c.fillStyle = c.strokeStyle = '#082B29';
  c.translate(512, 512); c.scale(F.k, F.k); c.translate(-F.x, -F.y);
  // heron: legs planted, the body breathes
  c.lineWidth = 15; c.lineJoin = 'round'; c.stroke(H6[2]);
  c.save(); const br = Math.sin(t*1.7)*.005; c.translate(460, 660); c.rotate(br + (1-out(seg(t, .5, 1.6)))*.05); c.translate(-460, -660);
  c.fill(H6[0]); c.fill(H6[1]);
  c.strokeStyle = '#FF9A3F'; [7, 5.5, 4.5].forEach((w, i) => { const q = out(seg(t, 1 + i*.12, 1.7 + i*.12)); if (!q) return; c.lineWidth = w; c.setLineDash([320*q, 400]); c.stroke(H6[3+i]); }); c.setLineDash([]);
  c.globalAlpha = k; c.fillStyle = '#FFD873'; c.beginPath(); const bl = t % 4.2 > 4.05 ? .15 : 1; c.ellipse(622, 172, 6.5, 6.5*bl, 0, 0, T); c.fill();
  c.restore(); c.restore();
}

/* ---------- player ---------- */
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
window.Brand = { chainsAt:.95, marshAt:1.15, play(el, kind){
  const cv = el.querySelector('canvas'), w = el.querySelector('.wm'), draw = kind === 'chains' ? drawChains : drawMarsh;
  const r = cv.getBoundingClientRect(), W = cv.clientWidth, H = cv.clientHeight, dpr = Math.min(3, devicePixelRatio || 1), c = cv.getContext('2d');
  cv.width = W*dpr; cv.height = H*dpr; cancelAnimationFrame(el._raf); el._an && el._an.forEach(a => a.cancel()); el._an = [];
  const paint = t => { c.setTransform(dpr, 0, 0, dpr, 0, 0); c.globalAlpha = 1; draw(c, W, H, t); };
  if (still()){ paint(60.3); return; }
  const go = (n, kf, delay, dur, ease) => { if (n) el._an.push(n.animate(kf, { delay, duration:dur, easing:ease, fill:'backwards' })); };
  if (kind === 'chains'){
    w.querySelectorAll('.l').forEach((n, i) => go(n, [{ transform:'translateY(170px)' }, { transform:'none' }], 900 + i*45, 620, 'cubic-bezier(.16,1,.3,1)'));
    go(w.querySelector('.dk'), [{ transform:'translate(-420px,-60px) rotate(-30deg)', opacity:0 }, { opacity:1, offset:.3 }, { transform:'none', opacity:1 }], 1350, 520, 'cubic-bezier(.2,.9,.25,1.15)');
  } else {
    w.querySelectorAll('.l').forEach((n, i) => go(n, [{ opacity:0, transform:'translateY(.22em)', filter:'blur(5px)' }, { opacity:1, transform:'none', filter:'blur(0)' }], 1100 + i*50, 800, 'cubic-bezier(.16,1,.3,1)'));
    go(w.querySelector('.sun'), [{ transform:'translateY(.62em) scale(.3)', opacity:0 }, { opacity:1, offset:.2 }, { transform:'none', opacity:1 }], 1800, 800, 'cubic-bezier(.2,.9,.25,1.1)');
  }
  const t0 = performance.now(); let seen = true;
  const loop = n => { const t = Math.max(0, (n-t0)/1000); if (!cv.isConnected || (kind === 'chains' && t > 5)){ paint(60.3); return; } if (cv.offsetParent !== null || el.classList.contains('full')) paint(t); el._raf = requestAnimationFrame(loop); };
  el._raf = requestAnimationFrame(loop);
} };
})();
