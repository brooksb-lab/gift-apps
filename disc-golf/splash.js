// Chains opening: a real basket in inches, seen through a low camera. The disc flies in and the chains catch it.
(function(){
const { T, clamp, seg, out, outQ, io } = window.Splash;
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

window.Splash.run({ draw: drawChains, end: 2.35, word: w => [
  ...[...w.querySelectorAll('.l')].map((n, i) => [n, [{ transform:'translateY(170px)' }, { transform:'none' }], 900 + i*45, 620, 'cubic-bezier(.16,1,.3,1)']),
  [w.querySelector('.dk'), [{ transform:'translate(-420px,-60px) rotate(-30deg)', opacity:0 }, { opacity:1, offset:.3 }, { transform:'none', opacity:1 }], 1350, 520, 'cubic-bezier(.2,.9,.25,1.15)'] ] });
})();
