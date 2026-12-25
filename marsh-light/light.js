// Marsh Light: today's light. The sun's path at home, when the golden hour is, and a small
// painted marsh whose sky follows the real time of day. All worked out on the phone, no signal needed.
(function(){
const B = window.Base, { esc } = B, H = 36e5;
const t = ms => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const wait = ms => { const m = Math.max(1, Math.round(ms / 6e4)); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' hr' + (m % 60 ? ' ' + m % 60 + ' min' : ''); };
function now(at, ms){
  const n = ms || Date.now(), s = B.weather.sun(B.ymd(new Date(n)), at.lat, at.lon), m = B.weather.sun(B.ymd(new Date(n + 24 * H)), at.lat, at.lon);
  if (!s || !m) return null;
  const { rise, set } = s, o = { rise, set, n, k: (n - rise) / (set - rise) };
  // sky: night, dawn, day, dusk
  o.sky = n < rise - H * .8 || n > set + H * .8 ? 'night' : n < rise + H ? 'dawn' : n > set - H ? 'dusk' : 'clear';
  if (n < rise - H * .5){ o.t = 'First light ' + t(rise); o.s = 'in ' + wait(rise - n); }
  else if (n < rise + H){ o.t = 'Golden light now'; o.s = 'until ' + t(rise + H); o.on = true; }
  else if (n < set - H){ o.t = 'Golden light ' + t(set - H); o.s = 'in ' + wait(set - H - n); }
  else if (n < set + H * .3){ o.t = 'Golden light now'; o.s = n < set ? 'sun sets ' + t(set) : 'last color'; o.on = true; }
  else { o.t = 'First light ' + t(m.rise); o.s = 'tomorrow'; }
  return o;
}
// A low arc from sunrise to sunset with the golden ends drawn in gold, and the sun where it is now.
function arc(o){
  const X = k => 20 + k * 300, Y = k => 92 - Math.sin(Math.max(0, Math.min(1, k)) * Math.PI) * 70, g = H / (o.set - o.rise);
  const path = (a, b) => { let d = ''; for (let i = 0; i <= 24; i++){ const k = a + (b - a) * i / 24; d += (i ? 'L' : 'M') + X(k).toFixed(1) + ' ' + Y(k).toFixed(1); } return d; };
  const up = o.k >= 0 && o.k <= 1;
  return '<svg class="arc" viewBox="0 0 340 112" aria-hidden="true"><path class="base" d="' + path(0, 1) + '"/><path class="gold" d="' + path(0, g) + '"/><path class="gold" d="' + path(1 - g, 1) + '"/><path class="hz" d="M0 92h340"/>' +
    (up ? '<g style="transform:translate(' + X(o.k).toFixed(1) + 'px,' + Y(o.k).toFixed(1) + 'px)"><circle class="halo" r="17"/><circle class="sn" r="8"/></g>' : '') + '</svg>';
}
function card(at){
  const o = now(at); if (!o) return '';
  return '<div class="light ' + o.sky + '"><div class="lt"><b>' + o.t + '</b><span>' + o.s + '</span></div>' + arc(o) +
    '<div class="lends"><span><b>' + t(o.rise) + '</b>golden to ' + t(o.rise + H) + '</span><span><b>' + t(o.set) + '</b>golden from ' + t(o.set - H) + '</span></div></div>';
}
// On the map: one line that says when to be out there. Tap for the whole day.
function pill(el, at){
  const paint = () => { const o = now(at); if (!o) return; el.innerHTML = '<span class="ni sky ' + o.sky + '"><i></i></span><span><b>' + o.t + '</b>' + o.s + '</span>'; el.classList.toggle('gold', !!o.on); };
  paint(); setInterval(() => { if (document.visibilityState === 'visible') paint(); }, 6e4); document.addEventListener('visibilitychange', paint);
  el.onclick = () => open(at);
}
function open(at){
  {
    const wk = [1, 2, 3, 4, 5, 6].map(d => { const ms = Date.now() + d * 24 * H, s = B.weather.sun(B.ymd(new Date(ms)), at.lat, at.lon); return s ? '<div class="row"><span class="tx"><span class="t">' + B.fmtDay(B.ymd(new Date(ms))) + '</span></span><span class="dt">' + t(s.rise) + ' to ' + t(s.rise + H) + '<br>' + t(s.set - H) + ' to ' + t(s.set) + '</span></div>' : ''; }).join('');
    B.sheet.open('<div class="shead"><div style="flex:1"><h2>Today\'s light</h2><div class="meta">At home. A few minutes different at other places.</div></div>' + B.X + '</div>' + card(at) + '<div class="grp">Golden light this week</div><div class="list">' + wk + '</div>');
  };
}
// Painted band at the top of a place card. Its sky matches the time of day, its ground matches the place.
const R = (i, a, b) => ((i * 7919 + a * 104729) % 1000) / 1000 * b;
function ground(k){
  let s = '';
  if (k === 'beach') return '<path class="g2" d="M0 66q90-8 188 0t187-2v40H0z"/><path class="g1" d="M0 80q94 10 190 2t185 2v20H0z"/><path class="ln" d="M20 72h46M120 70h30M220 73h52M306 70h34"/>';
  if (k === 'woods'){ for (let i = 0; i < 22; i++){ const x = i * 18 + R(i, 1, 10), h = 34 + R(i, 2, 34); s += '<path d="M' + x + ' 96V' + (96 - h) + '" style="stroke-width:' + (2 + R(i, 3, 3)).toFixed(1) + '"/><ellipse cx="' + x + '" cy="' + (96 - h) + '" rx="' + (9 + R(i, 4, 8)).toFixed(0) + '" ry="' + (9 + R(i, 5, 9)).toFixed(0) + '"/>'; } return '<g class="tr">' + s + '</g><path class="g1" d="M0 88q188-8 375 0v16H0z"/>'; }
  for (let i = 0; i < 40; i++){ const x = i * 9.6 + R(i, 1, 8), h = 14 + R(i, 2, 30), b = R(i, 3, 12) - 6; s += '<path d="M' + x.toFixed(1) + ' 104q0-' + (h * .6).toFixed(0) + ' ' + b.toFixed(1) + '-' + h.toFixed(0) + '"/>'; }
  return '<path class="g2" d="M0 70q60-10 130-5t130-4 115 3v40H0z"/><path class="wt" d="M0 80h375v24H0z"/><g class="rd">' + s + '</g>';
}
function band(at, k){
  const o = now(at); if (!o) return '';
  const up = o.k > 0 && o.k < 1, x = up ? 34 + o.k * 240 : 270, y = up ? 66 - Math.sin(o.k * Math.PI) * 44 : 24;
  return '<div class="band ' + o.sky + '"><svg viewBox="0 0 375 104" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><circle class="' + (up ? 'sn' : 'mn') + '" cx="' + x.toFixed(0) + '" cy="' + y.toFixed(0) + '" r="' + (up ? 15 : 10) + '"/>' + ground(k) + '</svg></div>';
}
// For the full weather card: what the next morning (or this evening) means for birds and photos.
// F is B.wxSheet.shape(): hourly arrays in the place's own time.
function birding(F){
  const { h, i0 } = F, now = h.time[i0], hNow = +now.slice(11, 13), ymd = now.slice(0, 10);
  const tom = new Date(ymd + 'T12:00'); tom.setDate(tom.getDate() + 1);
  const morning = hNow < 10, day = morning ? ymd : B.ymd(tom), when = morning ? (hNow < 6 ? 'This morning' : 'The rest of this morning') : 'Tomorrow morning';
  const ix = []; h.time.forEach((t, i) => { if (t.slice(0, 10) === day && +t.slice(11, 13) >= Math.max(6, morning ? hNow : 6) && +t.slice(11, 13) <= 10) ix.push(i); });
  if (!ix.length) return '';
  const avg = k => ix.reduce((m, i) => m + (h[k][i] || 0), 0) / ix.length, max = k => Math.max(...ix.map(i => h[k][i] || 0));
  const wind = Math.round(avg('wind_speed_10m')), gust = Math.round(max('wind_gusts_10m')), pop = Math.round(max('precipitation_probability')), cloud = Math.round(avg('cloud_cover'));
  const dir = B.weather.compass(h.wind_direction_10m[ix[0]]), p0 = h.pressure_msl[ix[0]], pb = h.pressure_msl[Math.max(0, ix[0] - 12)];
  const rainBefore = h.precipitation.slice(Math.max(0, ix[0] - 12), ix[0]).reduce((m, x) => m + (x || 0), 0);
  const lines = [];
  lines.push(wind < 8 ? 'Calm, about ' + wind + ' mph. Birds are out and feeding, and still water gives clean reflections.' : wind < 15 ? 'A breeze, about ' + wind + ' mph from the ' + dir + '. Look in sheltered spots, behind trees and on the calm side of ponds.' : 'Windy, ' + wind + ' mph with gusts to ' + gust + '. Small birds stay low; herons, egrets and hawks still show, and a monopod helps.');
  if (pop >= 50) lines.push('Rain is likely (' + pop + '%). The hour right after it clears is often the busiest, and a lens cover is worth packing.');
  else if (pop >= 25) lines.push('A chance of showers (' + pop + '%). Keep the lens cover handy.');
  if (rainBefore >= .1 && pop < 40) lines.push('Rain clears before then, so birds come out to dry off and feed.');
  if ((/N/.test(dir) && p0 - pb > 1.5) || (p0 - pb > 2.5)) lines.push('A front is passing, with the pressure rising and wind from the ' + dir + '. That can bring new birds in, so it\'s worth an early look.');
  lines.push(cloud > 75 ? 'Overcast, so the light is soft and even all morning. Good for white birds without blown highlights.' : cloud > 35 ? 'Some clouds, which can make a colorful sunrise.' : 'Clear sky, so the golden hour will be the best light.');
  return '<div class="wxs-read"><b>' + when + ' for birds</b>' + lines.map(esc).join(' ') + '</div>';
}
window.MLLight = { now, card, pill, open, band, birding, _test: { now } };
})();
