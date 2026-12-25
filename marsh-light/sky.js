// Marsh Light: the icon set, the camera iris, the sky along the top of the map and the water bars under the tabs.
(function(){
const B = window.Base, { $, $$, clamp: cl, lerp } = B, T = Math.PI * 2, SUN = 'style="fill:var(--accent);stroke:none"';
const fine = d => '<svg class="ic" viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
const IC = {
  Map: fine('<path d="M13 17.6S7 12.4 7 8.2a6 6 0 0 1 12 0c0 4.2-6 9.4-6 9.4z"/><path d="M2.6 21.4q2.6-2 5.2 0t5.2 0 5.2 0 5.2 0"/><circle cx="13" cy="8.2" r="2.1" ' + SUN + '/>'),
  Birds: fine('<path d="M10 24l.8-6.2M13.6 24l-.4-6.6M3 20c2.4-5 5.6-7.4 9-8.4 2.4-.8 2-2.6 1.2-4.4C12 4.4 14 2.6 16.2 2.8c1.6.2 2.4 1 2.8 2l5 1.4-5.2.6c-1.6.6-1.6 1.8-1.2 3.4.8 3.6-1 6.4-5 7.4-3.4.8-6.6.6-9.6 2.4z"/><circle cx="16.4" cy="5.2" r="1.1" ' + SUN + '/>'),
  Calendar: fine('<path d="M2.6 18h20.8M6.6 18a6.4 6.4 0 0 1 12.8 0M13 7.4V4M5.6 10.6 3.4 8.6M20.4 10.6l2.2-2M7 22h12"/><path d="M9.6 18a3.4 3.4 0 0 1 6.8 0z" ' + SUN + '/>'),
  Goals: fine('<circle cx="13" cy="10" r="7.4"/><path d="M8.4 16 6.6 24l6.4-3.4L19.4 24l-1.8-8"/><circle cx="13" cy="10" r="2.8" ' + SUN + '/>'),
  Camera: fine('<path d="M3 8.4h4.6l2-3.4h6.8l2 3.4H23v12.8H3z"/><circle cx="13" cy="14.4" r="4.2"/><circle cx="13" cy="14.4" r="1.6" ' + SUN + '/>'),
  Nest: fine('<path d="M3 13.6c1 6 5 8.6 10 8.6s9-2.6 10-8.6M3 13.6q10 4 20 0M5.6 17.6q7.4 3 14.8 0"/><ellipse cx="10.4" cy="10.4" rx="2.4" ry="3.2"/><ellipse cx="15.8" cy="10.4" rx="2.4" ry="3.2" ' + SUN + '/>'),
  Turtle: fine('<path d="M4.6 16a8.2 7.4 0 0 1 16.4 0zM21 14.8c1.4-2 3.4-1.2 3.2.4-.2 1.2-1.4 1.6-3.2 1.4M7 16l-1.8 4M18 16l1.6 4M4.6 16l-2 .8"/><path d="M10.4 15.6 12.8 11l2.4 4.6z" ' + SUN + '/>'),
  Launch: fine('<path d="M13 2.4c3.2 3 4 7 3.4 12.6H9.6C9 9.4 9.8 5.4 13 2.4zM9.6 11.4 6 15.6v3.2l3.8-2M16.4 11.4l3.6 4.2v3.2l-3.8-2"/><path d="M11.2 18h3.6L13 24z" ' + SUN + '/>'),
  Train: fine('<path d="M6 3h14v14H6zM6 11h14M9 21l-3 3M17 21l3 3M6 17l-1 3h16l-1-3"/><circle cx="9.5" cy="14" r="1.3" ' + SUN + '/><circle cx="16.5" cy="14" r="1.3" ' + SUN + '/>'),
  Point: fine('<path d="M13 24S5.6 16.6 5.6 10.6a7.4 7.4 0 0 1 14.8 0C20.4 16.6 13 24 13 24z"/><circle cx="13" cy="10.6" r="2.6" ' + SUN + '/>'),
  Food: fine('<path d="M7.4 3v6.4a2.6 2.6 0 0 0 5.2 0V3M10 3v20M18.6 23V3c-3 1.6-4 6-3.4 11h3.4"/>'),
  Star: fine('<path d="M13 3v5M13 18v5M3 13h5M18 13h5M6 6l3.4 3.4M16.6 16.6 20 20M20 6l-3.4 3.4M9.4 16.6 6 20"/><circle cx="13" cy="13" r="2" ' + SUN + '/>'),
  Go: fine('<path d="M3 12.4 23 3l-9.4 20-2.4-8.2z"/>'),
  Plan: fine('<path d="M4 6h18v17H4zM4 11h18M9 3v5M17 3v5"/><circle cx="13" cy="17" r="2" ' + SUN + '/>'),
  List: fine('<path d="M9 6h14M9 13h14M9 20h14"/><circle cx="4" cy="6" r="1.8" ' + SUN + '/><circle cx="4" cy="13" r="1.8" ' + SUN + '/><circle cx="4" cy="20" r="1.8" ' + SUN + '/>'),
  Layers: fine('<path d="M13 3 2.5 9 13 15l10.5-6z"/><path d="M2.5 15 13 21l10.5-6"/>'),
  Play: fine('<path d="M7 4v18l15-9z"/>'),
  Edit: fine('<path d="M4 22l1.2-5.6L17.6 4l4.4 4.4L9.6 20.8z"/><path d="M14.5 7l4.5 4.5"/>'),
  Trash: fine('<path d="M3 7h20M10 7V3h6v4M5.5 7l1.3 16h12.4l1.3-16"/>'),
  Phone: fine('<path d="M8 2.5h10v21H8zM11.5 20h3"/>'),
  Web: fine('<circle cx="13" cy="13" r="10"/><path d="M3 13h20M13 3c-6 6-6 14 0 20M13 3c6 6 6 14 0 20"/>'),
  Season: fine('<circle cx="13" cy="13" r="5"/><path d="M13 2.5v3M13 20.5v3M2.5 13h3M20.5 13h3M5.6 5.6l2.1 2.1M18.3 18.3l2.1 2.1M20.4 5.6l-2.1 2.1M7.7 18.3l-2.1 2.1"/><circle cx="13" cy="13" r="2.2" ' + SUN + '/>'),
  Rain: fine('<path d="M8 16.500h10.600a4.400 4.400 0 0 0 .500-8.800 6 6 0 0 0-11.500 1.600A3.600 3.600 0 0 0 8 16.500z"/><path d="M8.600 20l-1 2.600M13 20l-1 2.600M17.400 20l-1 2.600" style="stroke:var(--accent)"/>'),
  Subjects: fine('<path d="M3 8V4.6A1.6 1.6 0 0 1 4.6 3H8M18 3h3.4A1.6 1.6 0 0 1 23 4.6V8M23 18v3.4a1.6 1.6 0 0 1-1.6 1.6H18M8 23H4.6A1.6 1.6 0 0 1 3 21.4V18"/><path d="M7.4 16.4c1.6-2.6 3.4-3.6 5.6-4 1.4-.3 1.2-1.4.8-2.4-.6-1.4.5-2.4 1.7-2.3 1 .1 1.4.6 1.6 1.2l2.6.8-2.8.4c-.8.4-.8 1-.6 1.9.4 2-.6 3.6-2.8 4.2-2 .5-3.8.4-5.6 1.4z"/><circle cx="15" cy="9" r=".9" ' + SUN + '/>'),
  Gear: fine('<path d="M4 9.6h18v12.2H4zM9 9.6V6.8a1.6 1.6 0 0 1 1.6-1.6h4.8A1.6 1.6 0 0 1 17 6.8v2.8"/><circle cx="13" cy="15.6" r="3.4"/><circle cx="13" cy="15.6" r="1.3" ' + SUN + '/>'),
  Home: fine('<path d="M3 12 13 3l10 9M6 10v13h14V10"/><path d="M11 23v-6h4v6" style="stroke:var(--accent)"/>'),
  Globe: fine('<circle cx="13" cy="13" r="10"/><path d="M3 13h20M13 3c-5 6-5 14 0 20M13 3c5 6 5 14 0 20"/>'),
};

/* ---------- the camera iris: open from 0 to 1 ---------- */
function iris(svg, open, plus){
  const R = 28, r = 3 + open * 20, rot = -.5 + open * 1.3, v = i => [30 + r * Math.cos(rot + i * T / 6), 30 + r * Math.sin(rot + i * T / 6)];
  let h = '<circle cx="30" cy="30" r="' + R + '" fill="#2E8C8A"/>', hole = '';
  for (let i = 0; i < 6; i++){
    const a = v(i), b = v(i + 1), dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, px = a[0] - 30, py = a[1] - 30, Bq = px * ux + py * uy, C = px * px + py * py - R * R, t = -Bq + Math.sqrt(Math.max(0, Bq * Bq - C));
    hole += (i ? 'L' : 'M') + a[0].toFixed(1) + ' ' + a[1].toFixed(1);
    h += '<path d="M' + a[0].toFixed(1) + ' ' + a[1].toFixed(1) + 'L' + (a[0] + ux * t).toFixed(1) + ' ' + (a[1] + uy * t).toFixed(1) + '" stroke="#1B5F5D" stroke-width="1.2" opacity=".55"/>';
  }
  svg.innerHTML = h + '<path d="' + hole + 'Z" fill="#1E1024"/><circle cx="30" cy="30" r="' + R + '" fill="none" stroke="#A8EAE4" stroke-width="2"/>';
  svg._o = open;
}
const irisTo = (svg, to, plus, o) => new Promise(ok => { if (svg._s) svg._s.stop(); svg._s = B.spring((svg._o || 0) * 100, to * 100, x => iris(svg, cl(x / 100, 0, 1.02), plus), { k: 260, c: 24, done: ok, ...o }); });
// The shutter: closes, a flash, opens a little. Used by "I got the photo".
function shutter(svg, on){
  if (!on) return irisTo(svg, .75);
  return irisTo(svg, 0, false, { k: 900, c: 50 }).then(() => { const f = document.createElement('div'); f.className = 'flash'; document.body.append(f); if (!B.calm()) f.classList.add('go'); setTimeout(() => f.remove(), 600); return irisTo(svg, .28); });
}

/* ---------- the sky: light from first light to dusk, as the real sun moves today at home ---------- */
// Colors keyed to an "average December day" clock, where golden hours are 7:04 to 8:04 and 4:32 to 5:32.
const SKY = [[6.2,'#0B2433','#2C4F5C','#8fa6b4'],[7.2,'#2F6480','#FFB061','#ffd9ab'],[8.6,'#4586A6','#F5DDAE','#fff1d6'],[12,'#2E7FA9','#A3D3E0','#ffffff'],[15.4,'#3A84A8','#CFE0CE','#fffaea'],[16.8,'#2D6079','#FFA64A','#ffd092'],[17.5,'#1D4358','#EE5A36','#f0a685'],[18.2,'#0B2433','#2C4F5C','#8196a5']];
const hex = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)), mix = (a, b, k) => { const x = hex(a), y = hex(b); return 'rgb(' + x.map((v, i) => Math.round(lerp(v, y[i], k))).join(',') + ')'; };
const skyAt = h => { h = cl(h, 6.2, 18.2); let i = 0; while (i < SKY.length - 2 && SKY[i + 1][0] < h) i++; const a = SKY[i], b = SKY[i + 1], k = (h - a[0]) / (b[0] - a[0]); return [1, 2, 3].map(j => mix(a[j], b[j], k)); };
const RISE = 7.07, SET = 17.53, HR = 36e5;
const clock = ms => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
let HOME = null;
const wx = B.wx, gold = h => { const s = wx.sunH(wx.day); return (h >= s.rise && h <= s.rise + 1) || (h >= s.set - 1 && h <= s.set); };
// The hour on the bar to the color clock: the real sunrise and sunset of the day it shows.
const toH = h => { const s = wx.sunH(wx.day); return RISE + (h - s.rise) / (s.set - s.rise) * (SET - RISE); };
const phase = h => { const s = wx.sunH(wx.day); return h < s.rise - 1 ? 'Before dawn' : h < s.rise ? 'First light' : h <= s.rise + 1 ? 'Golden hour' : h < 11 ? 'Morning light' : h < 14.5 ? 'High sun' : h < s.set - 1 ? 'Afternoon light' : h <= s.set ? 'Golden hour' : h < s.set + .6 ? 'Blue hour' : 'Night'; };
// The next light worth knowing about, in a few words.
const next = h => { const s = wx.sunH(wx.day), t = x => wx.time(x).replace(/ [AP]M/, ''); return h < s.rise ? 'sunrise ' + t(s.rise) : h <= s.rise + 1 ? 'golden to ' + t(s.rise + 1) : h < s.set - 1 ? 'golden ' + t(s.set - 1) : h <= s.set ? 'sunset ' + t(s.set) : ''; };

/* ---------- the sky bar ---------- */
const sky = $('#skyb'); let hr = 12, onLight = null, bar = null;
sky.innerHTML = '<div class="skyfill"></div><div class="skyrow"><b class="skyh"></b><span class="skyw"><span class="wxi"></span><b class="skydeg"></b></span></div>' +
  '<div class="skysub"><span class="skyl">' + wx.navHTML + '<span class="skytime"></span></span><span class="skyr"><span class="skyr2"></span>' + wx.nowHTML + '</span></div><div class="hstrip"><i class="knob"></i></div>';
const q = s => sky.querySelector(s), lum = c => c.match(/\d+/g).reduce((a, v, k) => a + v * [.3, .59, .11][k], 0) / 255;
function light(h, w, now){
  hr = h; const s = skyAt(toH(h)), g = gold(h);
  document.documentElement.style.setProperty('--tint', s[2]); $('#map').classList.toggle('golden', g);
  q('.skyfill').style.background = 'linear-gradient(100deg,' + s[0] + ',' + s[1] + ')';
  // Words go dark or light by what the glass really shows: the tint over the map behind it.
  sky.classList.toggle('lit', (lum(s[0]) + lum(s[1])) / 4 + (B.dark() ? .1 : .93) / 2 > .6);
  q('.skyh').textContent = phase(h); q('.skytime').textContent = now ? next(h) : wx.time(h);
  const pl = wx.place, at = pl.home ? '' : pl.name.length > 18 ? pl.name.slice(0, 17).trim() + '…' : pl.name; // a place card is open: its weather, by name
  q('.skyr2').textContent = w.none ? (wx.ready ? '' : 'No forecast yet') : wx.day < 0 ? (at ? at + ' · ' : '') + (w.wet > .1 ? 'Rained' : 'Dry') : w.rain >= 10 ? (at ? at + ' · ' : '') + w.rain + '% rain' : at || (now ? 'Near home' : '');
  if (onLight) onLight(h, g);
}
B.say = (text, o) => !bar || sky.classList.contains('off') || B.tabs.current() !== 'mapview' || text.length > (o && o.run ? 26 : 40) ? false : bar.say(text, o);
if (B.onDark) B.onDark(() => bar && bar.draw(bar.hour()));

/* ---------- the + is a camera shutter: it closes and opens on a tap, then the menu comes up ---------- */
const plus = $('#plus');
plus.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg><svg class="shut" viewBox="-50 -50 100 100" aria-hidden="true">' +
  [0, 60, 120, 180, 240, 300].map(a => '<g transform="rotate(' + a + ')"><g class="bl"><path d="M-80 0H80V-90H-80Z"/><path class="ed" d="M-80 0H80"/></g></g>').join('') + '</svg>';
const snap = then => { if (B.calm()) return then(); if (plus.classList.contains('snap')) return; plus.classList.add('snap'); setTimeout(then, 230); setTimeout(() => plus.classList.remove('snap'), 520); };

/* ---------- a spot's hero: the sky at this hour, the sun, and the heron standing in it ---------- */
function hero(cvs, opt){
  const H6 = window.HERON && window.HERON.paths.map(p => new Path2D(p)), F = window.HERON && window.HERON.fit; let t0 = performance.now(), raf = 0;
  const draw = n => {
    if (!cvs.isConnected){ cancelAnimationFrame(raf); return; }
    const q = B.canvas(cvs); if (!q) { raf = requestAnimationFrame(draw); return; }
    const { c, w, h } = q, t = (n - t0) / 1000, s = skyAt(toH(wx.nowH())), hz = h * .74;
    const g = c.createLinearGradient(0, 0, 0, hz); g.addColorStop(0, s[0]); g.addColorStop(1, s[1]); c.fillStyle = g; c.fillRect(0, 0, w, h);
    const sx = w * .75, sy = hz - 62, gg = c.createRadialGradient(sx, sy, 20, sx, sy, 170); gg.addColorStop(0, 'rgba(255,216,115,.8)'); gg.addColorStop(1, 'rgba(255,216,115,0)'); c.fillStyle = gg; c.fillRect(0, 0, w, hz);
    c.save(); c.beginPath(); c.rect(0, 0, w, hz); c.clip(); c.fillStyle = '#FFD873'; c.beginPath(); c.arc(sx, sy, 78, 0, T); c.fill(); c.restore();
    const wg = c.createLinearGradient(0, hz, 0, h); wg.addColorStop(0, s[0]); wg.addColorStop(1, '#1E1024'); c.fillStyle = wg; c.fillRect(0, hz, w, h - hz);
    c.lineCap = 'round'; [0, 1, 2].forEach(i => { const hw = [56, 38, 18][i] + (B.calm() ? 0 : 3 * Math.sin(t * 1.8 + i * 1.4)); c.strokeStyle = '#FFB75A'; c.lineWidth = 5 - i; c.beginPath(); c.moveTo(sx - hw, hz + 9 + i * 11); c.lineTo(sx + hw, hz + 9 + i * 11); c.stroke(); });
    if (H6){ const k = .165; c.save(); c.translate(sx + 2, hz + 24); c.scale(k, k); c.translate(-F.x, -905); c.rotate(B.calm() ? 0 : Math.sin(t * 1.5) * .004); c.fillStyle = c.strokeStyle = '#082B29'; c.lineWidth = 17; c.fill(H6[0]); c.fill(H6[1]); c.stroke(H6[2]); c.restore(); }
    if (!B.calm() && document.visibilityState === 'visible') raf = requestAnimationFrame(draw);
  };
  raf = requestAnimationFrame(draw);
}

window.MLS = { IC, snap, iris, irisTo, shutter, hero, skyAt, gold,
  start(home, onNow){ HOME = home; wx.start({ home, key: 'ml:wx' }); bar = wx.bar({ el: sky, kind: 'rain', paint: light, onNow, label: w => phase(hr) + ', ' + w.temp + ' degrees' + (w.rain == null ? '' : ', ' + w.rain + '% chance of rain') }); },
  hour: () => bar ? bar.hour() : wx.nowH(),
  onLight(f){ onLight = f; },
  hide(on){ sky.classList.toggle('off', on); if (bar) bar.close(); },
  isGold: () => gold(hr) };
})();
