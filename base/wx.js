// Weather bar and live map weather, shared by both apps.
// B.wx.start({home, key}) loads one real hourly forecast from Open-Meteo (free, no key): 7 days back, 15 ahead, kept on the phone.
// B.wx.bar({...}) runs a glass bar at the top of the map: drag for any hour, day arrows, a row of days, a way back to now.
// B.wx.rain(gm, ...) and B.wx.wind(gm, ...) draw the hour on the map, under the pins.
(function(){
const B = window.Base = window.Base || {};
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), lerp = (a, b, t) => a + (b - a) * t;
const H0 = 5, H1 = 21, N = H1 - H0, DMIN = -7, DMAX = 15; // the bar runs 5 AM to 9 PM, so June sunsets fit
let HOME = null, LOC = null, KEY = 'wx', D = null, DAY = 0, base = '', subs = [], VER = 0;
// The bar follows an open place card: LOC is that place, or home. Other places' forecasts stay in memory only.
const MEM = {}, lk = p => p.lat.toFixed(2) + ',' + p.lon.toFixed(2), atHome = () => !LOC || LOC === HOME;
const ping = () => subs.forEach(f => f());
const dayDate = d => { const x = B.parse(base); x.setDate(x.getDate() + d); return x; }, dayStr = d => B.ymd(dayDate(d));
const nowH = () => { const n = new Date(); return n.getHours() + n.getMinutes() / 60; };

/* ---------- the forecast ---------- */
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch(e){ return null; } }, save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){} };
async function json(url){ const c = new AbortController(), t = setTimeout(() => c.abort(), 9000); try { const r = await fetch(url, { signal: c.signal }); if (!r.ok) throw new Error(r.status); return await r.json(); } finally { clearTimeout(t); } }
let busy = false;
async function load(){
  if (busy || !LOC) return; if (D && Date.now() - D.at < 36e5 && D.day === base) return; busy = true; const P = LOC;
  try {
    const j = await json('https://api.open-meteo.com/v1/forecast?latitude=' + P.lat.toFixed(2) + '&longitude=' + P.lon.toFixed(2) + '&hourly=temperature_2m,precipitation_probability,precipitation,wind_speed_10m,wind_direction_10m,weather_code&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto&past_days=7&forecast_days=16');
    const h = j.hourly, r = a => a.map(v => v == null ? null : Math.round(v * 10) / 10);
    const nd = { at: Date.now(), day: base, d0: h.time[0].slice(0, 10), t: r(h.temperature_2m), p: r(h.precipitation_probability), q: r(h.precipitation), w: r(h.wind_speed_10m), a: r(h.wind_direction_10m), c: h.weather_code };
    MEM[lk(P)] = nd; if (P === HOME) save(KEY, nd);
    if (P === LOC){ D = nd; VER++; ping(); }
  } catch(e){} finally { busy = false; if (P !== LOC) load(); }
}
// Point the bar at a place ({ lat, lon, name }), or back at home with null.
function focus(p){
  const n = p && isFinite(p.lat) && isFinite(p.lon) && !(HOME && lk(p) === lk(HOME)) ? { lat: +p.lat, lon: +p.lon, name: String(p.name || '') } : HOME;
  if (n === LOC || (n && LOC && n !== HOME && LOC !== HOME && lk(n) === lk(LOC) && n.name === LOC.name)) return;
  LOC = n; const m = MEM[lk(n)]; D = m && (n === HOME || (m.day === base && Date.now() - m.at < 3 * 36e5)) ? m : null; VER++; ping(); load();
}
const idx = d => D ? Math.round((dayDate(d) - B.parse(D.d0)) / 864e5) * 24 : -1;
const at = (a, h, d) => { const i0 = idx(d); if (i0 < 0) return null; const t = clamp(h, 0, 23), i = Math.floor(t), x = a[i0 + i], y = a[i0 + Math.min(23, i + 1)]; return x == null ? null : y == null ? x : lerp(x, y, t - i); };
const dirAt = (h, d) => { const i0 = idx(d); if (i0 < 0) return null; const i = Math.floor(clamp(h, 0, 23)), x = D.a[i0 + i], y = D.a[i0 + Math.min(23, i + 1)]; if (x == null) return null; return y == null ? x : x + (((y - x) % 360 + 540) % 360 - 180) * (h - i); };
const sunH = d => { const s = LOC && B.weather.sun(dayStr(d), LOC.lat, LOC.lon), f = ms => { const x = new Date(ms); return x.getHours() + x.getMinutes() / 60; }; return s ? { rise: f(s.rise), set: f(s.set) } : { rise: 7, set: 18 }; };
const kindOf = (code, night) => code == null ? null : code >= 80 && code <= 82 || code >= 51 && code <= 57 ? 'showers' : code >= 61 ? 'rain' : code >= 2 ? 'partly' : night ? 'night' : 'sun';
// Everything about one hour. Null fields mean no forecast. Past days have rain that fell instead of a chance.
function get(h, d = DAY){
  const t = at(D ? D.t : [], h, d); if (t == null) return { none: true, kind: null };
  const s = sunH(d), i = idx(d) + Math.round(clamp(h, 0, 23)), w = at(D.w, h, d), p = at(D.p, h, d), q = at(D.q, h, d);
  return { temp: Math.round(t), rain: p == null ? null : Math.round(p / 5) * 5, wet: q || 0, wind: Math.round(w), windx: w, dir: dirAt(h, d), kind: kindOf(D.c[i], h < s.rise - .3 || h > s.set + .3) };
}
function daySum(d){
  let hi = -99, r = 0, q = 0, code = 0; for (let h = 6; h <= 20; h++){ const t = at(D ? D.t : [], h, d); if (t == null) continue; hi = Math.max(hi, t); r = Math.max(r, at(D.p, h, d) || 0); q += at(D.q, h, d) || 0; code = Math.max(code, D.c[idx(d) + h] || 0); }
  if (hi === -99) return { none: true, kind: 'partly' };
  const past = d < 0; return { hi: Math.round(hi), wind: Math.round(at(D.w, 14, d)), kind: past ? (q > 1 ? 'rain' : q > .2 ? 'showers' : code >= 2 ? 'partly' : 'sun') : r >= 55 ? 'rain' : r >= 30 ? 'showers' : code >= 2 ? 'partly' : 'sun' };
}
const wk = (d, o) => dayDate(d).toLocaleDateString('en-US', o);
const dayName = (d, short) => d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : d === -1 ? 'Yesterday' : short ? wk(d, { weekday: 'short' }) : wk(d, { weekday: 'short' }) + ' ' + dayDate(d).getDate();
const time = h => { const m = Math.round(h * 60 / 5) * 5, H = Math.floor(m / 60) % 24; return (H % 12 || 12) + ':' + String(m % 60).padStart(2, '0') + (H < 12 ? ' AM' : ' PM'); };

/* ---------- pictures ---------- */
const g = d => '<svg class="wxg" viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
const SF = 'style="fill:var(--sunf);stroke:none"', RF = 'style="stroke:var(--rain)"', CLOUD = 'M8 20.5h10.6a4.4 4.4 0 0 0 .5-8.8 6 6 0 0 0-11.5 1.6A3.6 3.6 0 0 0 8 20.5z';
const GLYPH = {
  sun: g('<circle cx="13" cy="13" r="4.6" ' + SF + '/><path d="M13 3.4v2.2M13 20.4v2.2M3.4 13h2.2M20.4 13h2.2M6.2 6.2l1.6 1.6M18.2 18.2l1.6 1.6M6.2 19.8l1.6-1.6M18.2 7.8l1.6-1.6"/>'),
  night: g('<path d="M18.6 16.4A7.6 7.6 0 0 1 9.6 7.4a7.6 7.6 0 1 0 9 9z" ' + SF + '/>'),
  partly: g('<circle cx="9.6" cy="9" r="3.6" ' + SF + '/><path d="M9.6 2.8v1.4M3.4 9h1.4M5.2 4.6l1 1"/><path d="M10 22h8.4a3.6 3.6 0 0 0 .4-7.2 5 5 0 0 0-9.6 1.4A2.9 2.9 0 0 0 10 22z" style="fill:var(--glassfill)"/>'),
  showers: g('<path d="' + CLOUD + '" transform="translate(0 -3)"/><path d="M10 21l-.8 2M14 21l-.8 2" ' + RF + '/>'),
  rain: g('<path d="' + CLOUD + '" transform="translate(0 -3.6)"/><path d="M8.6 20.6l-1 2.4M12.6 20.6l-1 2.4M16.6 20.6l-1 2.4" ' + RF + '/>') };
const CH = d => '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="' + d + '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const navHTML = '<span class="dnav"><button class="dp" aria-label="Previous day">' + CH('M7.5 2.5 4 6l3.5 3.5') + '</button><button class="dl" aria-haspopup="true" aria-expanded="false">Today</button><button class="dn" aria-label="Next day">' + CH('M4.5 2.5 8 6l-3.5 3.5') + '</button></span>';
const nowHTML = '<button class="nowp" aria-label="Back to now">Now</button>';
const pct = h => (clamp(h, H0, H1) - H0) / N * 100, ky = w => 22 - Math.min(w || 0, 24) / 24 * 18;
// The hour strip along the bottom of the bar: chance of rain as bars, or wind as a curve with arrows.
function strip(kind){
  const s = sunH(DAY), lab = '<div class="hlab">' + [[6, '6 AM'], [9, '9'], [12, 'Noon'], [15, '3'], [18, '6 PM']].map(x => '<span style="left:' + pct(x[0]) + '%">' + x[1] + '</span>').join('') + '</div>';
  if (kind === 'rain'){
    let bars = ''; for (let i = 0; i <= N * 2; i++){ const h = H0 + i / 2, w = get(h), r = w.none ? 0 : w.rain == null || DAY < 0 ? Math.min(1, w.wet / 3) : w.rain / 100; bars += '<i class="rb' + (r < .05 ? ' z' : '') + '" style="left:' + pct(h) + '%;--r:' + r.toFixed(2) + '" data-h="' + h + '"></i>'; }
    const gold = (a, b) => '<i class="gold" style="left:' + pct(a) + '%;width:' + (pct(b) - pct(a)) + '%"></i>';
    return '<div class="hstrip rain"><div class="bars">' + bars + '</div><div class="base">' + gold(s.rise, s.rise + 1) + gold(s.set - 1, s.set) + '</div><i class="knob"></i>' + lab + '</div>';
  }
  if (get(12).none) return '<div class="hstrip wind"><div class="base"></div><i class="knob"></i>' + lab + '</div>';
  let line = ''; for (let i = 0; i <= N * 4; i++) line += (i ? 'L' : 'M') + (i / N / 4 * 300).toFixed(1) + ' ' + ky(get(H0 + i / 4).windx).toFixed(1);
  let arr = ''; for (let h = 6; h <= 20; h += 2) arr += '<i class="wa" style="left:' + pct(h) + '%;--d:' + Math.round(get(h).dir + 180) + 'deg"><svg viewBox="0 0 10 10"><path d="M5 1.2v7.6M2.4 3.8 5 1.2l2.6 2.6" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg></i>';
  return '<div class="hstrip wind"><svg class="wcurve" viewBox="0 0 300 24" preserveAspectRatio="none"><path class="wf" d="' + line + 'L300 24L0 24Z"/><path class="wl" d="' + line + '" vector-effect="non-scaling-stroke"/></svg><div class="arrows">' + arr + '</div><div class="base"></div><i class="knob"></i>' + lab + '</div>';
}

/* ---------- the bar ---------- */
// el holds navHTML, nowHTML, .wxi, .skydeg and an empty .hstrip. paint(h, w, now) writes the app's own words.
function bar({ el, kind, paint, onNow, label }){
  let hour = clamp(nowH(), H0, H1), live = true, sp = null, idle = 0, lastK = null, open = false, mt = 0;
  const q = s => el.querySelector(s), lab = q('.dl'), nowb = q('.nowp');
  const row = document.createElement('div'); row.className = 'dayrow lg ' + kind; row.setAttribute('role', 'listbox'); row.setAttribute('aria-label', 'Pick a day'); el.after(row);
  const msg = document.createElement('div'); msg.className = 'wmsg'; msg.innerHTML = '<b aria-live="polite"></b><button hidden>Undo</button>'; el.append(msg);
  const isNow = () => live && DAY === 0;
  function draw(h){
    hour = clamp(h, H0, H1); const n = isNow(), w = get(n ? nowH() : hour); // before 5 AM the knob waits at the start, but the numbers are still right now's
    const k = q('.knob'); k.style.left = pct(hour) + '%'; if (kind === 'wind') k.style.setProperty('--ky', (w.none ? 0 : ky(w.windx) - 22) + 'px');
    el.querySelectorAll('.rb').forEach(b => b.classList.toggle('past', +b.dataset.h < hour - .01));
    q('.skydeg').textContent = w.none ? '' : w.temp + '°';
    if (w.kind !== lastK){ q('.wxi').innerHTML = w.kind ? GLYPH[w.kind] : ''; lastK = w.kind; }
    lab.textContent = dayName(DAY); q('.dp').disabled = DAY <= DMIN; q('.dn').disabled = DAY >= DMAX; nowb.classList.toggle('on', !n);
    paint(hour, w, n);
    el.setAttribute('aria-valuenow', hour.toFixed(1)); el.setAttribute('aria-valuetext', dayName(DAY) + ' ' + time(hour) + ', ' + (w.none ? 'no forecast' : label(w)));
  }
  const restrip = () => { q('.hstrip').outerHTML = strip(kind); };
  const glide = h => { if (sp) sp.stop(); sp = B.spring(hour * 100, h * 100, v => draw(v / 100), { k: 110, c: 20 }); };
  const toNow = () => { const d = DAY; DAY = 0; live = true; if (d){ restrip(); marks(); ping(); } glide(clamp(nowH(), H0, H1)); };
  function days(){
    let h = ''; for (let d = DMIN; d <= DMAX; d++){ const m = daySum(d); h += '<button class="dch" role="option" data-d="' + d + '"><small>' + dayName(d, true) + '</small><span class="dg">' + (m.none ? '' : GLYPH[m.kind]) + '</span><b>' + (m.none ? '·' : kind === 'wind' ? m.wind + '<i>mph</i>' : m.hi + '°') + '</b><em>' + dayDate(d).getDate() + '</em></button>'; }
    row.innerHTML = h + '<label class="dch cal"><small>Date</small><span class="dg">' + CH('M2 3.5h8v6.5H2zM2 5.5h8M4 2v2.5M8 2v2.5') + '</span><b>···</b><input type="date" aria-label="Pick a date" min="' + dayStr(DMIN) + '" max="' + dayStr(DMAX) + '" value="' + dayStr(DAY) + '"></label>';
    row.querySelectorAll('[data-d]').forEach(c => c.onclick = () => { setDay(+c.dataset.d); setTimeout(() => toggle(false), 140); });
    row.querySelector('input').onchange = e => { if (!e.target.value) return; setDay(Math.round((B.parse(e.target.value) - B.parse(base)) / 864e5)); toggle(false); }; marks();
  }
  const marks = () => row.querySelectorAll('[data-d]').forEach(c => { const on = +c.dataset.d === DAY; c.classList.toggle('sel', on); c.setAttribute('aria-selected', on); });
  function setDay(d){ d = clamp(d, DMIN, DMAX); if (d === DAY) return; DAY = d; live = d === 0 && Math.abs(hour - nowH()) < .1; idle = Date.now(); restrip(); draw(hour); marks(); ping(); lab.classList.remove('sl'); lab.offsetWidth; lab.classList.add('sl'); }
  function toggle(v){ open = v == null ? !open : v; lab.setAttribute('aria-expanded', open); row.classList.toggle('on', open); if (open){ row.style.top = (el.offsetTop > innerHeight / 2 ? el.offsetTop - row.offsetHeight - 8 : el.offsetTop + el.offsetHeight + 8) + 'px'; const s = row.querySelector('.sel'); if (s) row.scrollLeft = s.offsetLeft - row.clientWidth / 2 + s.offsetWidth / 2; } }
  el.querySelectorAll('.dnav,.nowp,.wmsg button').forEach(x => x.addEventListener('pointerdown', e => e.stopPropagation()));
  q('.dp').onclick = () => setDay(DAY - 1); q('.dn').onclick = () => setDay(DAY + 1); lab.onclick = () => toggle(); nowb.onclick = () => { toggle(false); toNow(); };
  document.addEventListener('pointerdown', e => { if (open && !row.contains(e.target) && !el.contains(e.target)) toggle(false); }, true);
  // Drag for any hour. A tap goes back to now; a tap when it's already now opens the app's own card.
  let dn = null, mv = false;
  el.addEventListener('pointerdown', e => { if (sp) sp.stop(); dn = { x: e.clientX, h: hour }; mv = false; try { el.setPointerCapture(e.pointerId); } catch(_){} });
  el.addEventListener('pointermove', e => { if (!dn) return; const dx = e.clientX - dn.x; if (!mv && Math.abs(dx) > 5){ mv = true; el.classList.add('drag'); toggle(false); } if (!mv) return; live = false; draw(dn.h + dx / (el.offsetWidth - 40) * N); });
  ['pointerup', 'pointercancel'].forEach(t => el.addEventListener(t, e => { if (!dn) return; dn = null; idle = Date.now(); el.classList.remove('drag'); if (mv || t === 'pointercancel') return; if (open) return toggle(false); if (isNow()) onNow && onNow(); else toNow(); }));
  el.addEventListener('keydown', e => { if (e.target !== el) return; const k = { ArrowRight: .5, ArrowUp: .5, ArrowLeft: -.5, ArrowDown: -.5 }[e.key]; if (k){ e.preventDefault(); live = false; idle = Date.now(); draw(hour + k); } else if (e.key === 'Enter'){ isNow() ? onNow && onNow() : toNow(); } });
  // Messages take the bar's words for a moment. Undo gets a real button.
  const say = (text, o) => { const b = msg.querySelector('button'), run = o && o.run; msg.querySelector('b').textContent = text; b.hidden = !run; b.textContent = o && o.action || 'Undo'; el.classList.add('saying'); const end = () => el.classList.remove('saying'); b.onclick = () => { clearTimeout(mt); end(); run(); }; clearTimeout(mt); mt = setTimeout(end, run ? 5000 : 2800); return true; };
  const fresh = () => { restrip(); days(); lastK = null; draw(live ? nowH() : hour); };
  let seen = -1; subs.push(() => { if (seen !== VER){ seen = VER; fresh(); } });
  // Left alone, it goes back to now. A new day starts the row again.
  const tick = () => { if (document.visibilityState !== 'visible') return; if (base !== B.today()){ base = B.today(); DAY = 0; live = true; fresh(); } load(); if (dn || open) return; if (!isNow() && Date.now() - idle > 12e4) toNow(); else if (isNow()) draw(nowH()); };
  setInterval(tick, 3e4); addEventListener('online', () => { failAt = 0; tick(); }); document.addEventListener('visibilitychange', () => { if (document.visibilityState !== 'visible') return; if (Date.now() - idle > 6e5 && !isNow()) toNow(); tick(); });
  fresh();
  return { say, draw, toNow, setDay, hour: () => hour, isNow, close: () => toggle(false), refresh: fresh };
}

/* ---------- on the map ---------- */
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const noise = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), a = x - xi, b = y - yi, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), u), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v); };
// Runs draw(L, now, dt) at most fps times a second while the map is in view and nothing covers it.
function loop(gm, fps, active, draw){
  const L = gm.canvas(); let last = 0;
  const f = n => { requestAnimationFrame(f); if (n - last < 1000 / fps - 2 || document.hidden || !active()) return; const dt = Math.min(80, n - (last || n)); last = n; if (L.place()) draw(L, n, dt); };
  requestAnimationFrame(f); return L;
}
// Forecast rain: a grid of real points around home for the day on the bar. The edges are roughened so it reads as rain, not tiles.
const GX = 6, GY = 7, GS = .2; let grid = {}, want = '', gt = 0, failAt = 0;
const gkey = d => KEY + ':g:' + dayStr(d);
// Rain is weighed by its odds, so a downpour at 10% shows lightly.
async function loadGrid(){
  if (Date.now() - failAt < 6e4) return; const d = DAY, k = dayStr(d); if (want === k && grid[k]) return; want = k; const hit = grid[k] || read(gkey(d)); if (hit) grid[k] = hit; if (hit && Date.now() - hit.at < 2 * 36e5) return;
  clearTimeout(gt); gt = setTimeout(async () => { try {
    const la = [], lo = []; for (let j = 0; j < GY; j++) for (let i = 0; i < GX; i++){ la.push((HOME.lat + (j - (GY - 1) / 2) * GS).toFixed(2)); lo.push((HOME.lon + (i - (GX - 1) / 2) * GS).toFixed(2)); }
    const r = await json('https://api.open-meteo.com/v1/forecast?latitude=' + la + '&longitude=' + lo + '&hourly=precipitation,precipitation_probability&timezone=auto&start_date=' + k + '&end_date=' + k);
    grid[k] = { at: Date.now(), q: r.map(x => x.hourly.precipitation.map((v, i) => { const p = x.hourly.precipitation_probability[i]; return Math.round(Math.min(v || 0, 8) * (k < base || p == null ? 1 : Math.pow(p / 100, .8)) * 100) / 100; })) }; for (const n of Object.keys(localStorage)) if (n.startsWith(KEY + ':g:') && n.slice(-10) < base) localStorage.removeItem(n); save(gkey(d), grid[k]);
  } catch(e){ want = ''; failAt = Date.now(); } }, 450);
}
const RAMP = [[.3, [111, 209, 204], 0], [.42, [111, 209, 204], .3], [.62, [46, 160, 154], .42], [.85, [46, 120, 150], .52], [1.05, [80, 70, 150], .6], [1.3, [110, 58, 128], .66]];
const col = v => { if (v < RAMP[0][0]) return null; for (let i = 1; i < RAMP.length; i++) if (v < RAMP[i][0]){ const a = RAMP[i - 1], b = RAMP[i], t = (v - a[0]) / (b[0] - a[0]); return [lerp(a[1][0], b[1][0], t), lerp(a[1][1], b[1][1], t), lerp(a[1][2], b[1][2], t), lerp(a[2], b[2], t)]; } return [...RAMP[5][1], .66]; };
function rain(gm, { on, hour, active }){
  const small = document.createElement('canvas'), sx = small.getContext('2d'); let clear = true, fade = 0; loadGrid(); subs.push(loadGrid);
  const L0 = loop(gm, 14, active, (L, n) => {
    const R = 4, w = Math.ceil(L.W / R), h = Math.ceil(L.H / R), G = grid[dayStr(DAY)], hr = clamp(hour(), 0, 23), i0 = Math.floor(hr), i1 = Math.min(23, i0 + 1), z = L.zoom(); let vals = null, top = 0;
    if (G && z > 7.6) vals = G.q.map(a => { const v = lerp(a[i0], a[i1], hr - i0); top = Math.max(top, v); return v; });
    fade += ((on() && top > .04 ? 1 : 0) - fade) * .3;
    if (fade < .03){ if (!clear){ L.c.setTransform(1, 0, 0, 1, 0, 0); L.c.clearRect(0, 0, L.cv.width, L.cv.height); clear = true; } return; } if (!vals) return; clear = false;
    if (small.width !== w || small.height !== h){ small.width = w; small.height = h; }
    // where the grid's corners sit on screen
    const a = L.xy(HOME.lat + (GY - 1) / 2 * GS, HOME.lon - (GX - 1) / 2 * GS), b = L.xy(HOME.lat - (GY - 1) / 2 * GS, HOME.lon + (GX - 1) / 2 * GS), o = L.xy(HOME.lat, HOME.lon), k = 2 ** (z - 10), tm = B.calm() ? 0 : n / 1000;
    const img = sx.createImageData(w, h), d = img.data, dk = B.dark && B.dark() ? 1.1 : 1;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++){
      const X = i * R, Y = j * R, mx = (X - o.x) / k, my = (Y - o.y) / k, wob = noise(mx / 46, my / 46) - .5, wob2 = noise(mx / 46 + 40, my / 46 + 9) - .5;
      const u = (X - a.x) / (b.x - a.x) * (GX - 1) + wob * 1.5, v = (b.y - Y) / (b.y - a.y) * (GY - 1) + wob2 * 1.5; if (u < 0 || v < 0 || u > GX - 1 || v > GY - 1) continue;
      const x0 = Math.min(GX - 2, Math.floor(u)), y0 = Math.min(GY - 2, Math.floor(v)), ss = t => t * t * (3 - 2 * t), fx = ss(u - x0), fy = ss(v - y0), p = y0 * GX + x0, q = lerp(lerp(vals[p], vals[p + 1], fx), lerp(vals[p + GX], vals[p + GX + 1], fx), fy);
      if (q < .04) continue; const edge = Math.min(1, u * 2, v * 2, (GX - 1 - u) * 2, (GY - 1 - v) * 2);
      const s = (.42 + .3 * Math.log10(q * 10)) * (.5 + 1.0 * (noise(mx / 34 + tm * .06, my / 34) * .65 + noise(mx / 12, my / 12 + tm * .05) * .35)), c = col(Math.floor(s * 7) / 7 + .04); if (!c) continue;
      const m = (j * w + i) * 4; d[m] = c[0]; d[m + 1] = c[1]; d[m + 2] = c[2]; d[m + 3] = c[3] * 255 * fade * edge * dk;
    }
    sx.putImageData(img, 0, 0); const c = L.c; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, L.cv.width, L.cv.height); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(small, 0, 0, w * R * L.dpr, h * R * L.dpr);
  }); L0.cv.style.filter = 'blur(2px)';
}
// Wind: fine streaks drifting the way it blows, faster and longer as it picks up.
function wind(gm, { on, hour, active, ink }){
  const P = Array.from({ length: 170 }, () => ({ x: Math.random(), y: Math.random(), age: Math.random() * 80, life: 90 + Math.random() * 90 })); let fade = 0, po = null, pz = 0, held = '';
  const step = (L, o, w, t, k) => { const c = L.c, W = L.W, H = L.H, to = (w.dir + 180) * Math.PI / 180, sp = (.25 + w.windx / 12) * k, rgb = ink();
    c.globalCompositeOperation = 'destination-out'; c.fillStyle = 'rgba(0,0,0,' + (.045 * k) + ')'; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over'; c.lineWidth = .9; c.lineCap = 'round';
    for (const p of P){ const X = p.x * W, Y = p.y * H, a = to + (noise((X - o.x) / 160, (Y - o.y) / 160 + t / 9000) - .5) * 1.3, x = X + Math.sin(a) * sp * 1.6, y = Y - Math.cos(a) * sp * 1.6;
      c.strokeStyle = 'rgba(' + rgb + ',' + (Math.sin(Math.PI * Math.min(1, p.age / p.life)) * .38 * fade).toFixed(3) + ')'; c.beginPath(); c.moveTo(X, Y); c.lineTo(x, y); c.stroke(); p.x = x / W; p.y = y / H; p.age += k;
      if (p.age > p.life || p.x < -.05 || p.x > 1.05 || p.y < -.05 || p.y > 1.05){ p.x = Math.random(); p.y = Math.random(); p.age = 0; } } };
  loop(gm, 30, active, (L, n, dt) => {
    const o = L.xy(HOME.lat, HOME.lon), z = L.zoom(), c = L.c, w = get(hour()), show = on() && !w.none; c.setTransform(L.dpr, 0, 0, L.dpr, 0, 0);
    const wipe = () => { c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, L.W, L.H); };
    if (B.calm()){ const k = [show, Math.round(hour() * 2), DAY, Math.round(o.x), Math.round(o.y), z, ink()].join(); if (k === held) return; held = k; wipe(); if (show){ fade = 1; for (let i = 0; i < 40; i++) step(L, o, w, 0, 1); } return; }
    if (z !== pz) wipe(); else if (po && (Math.abs(po.x - o.x) > .1 || Math.abs(po.y - o.y) > .1)){ c.globalCompositeOperation = 'copy'; c.drawImage(L.cv, o.x - po.x, o.y - po.y, L.W, L.H); } // old streaks move with the map
    po = o; pz = z; fade += ((show ? 1 : 0) - fade) * .12; if (fade < .01){ wipe(); return; } if (!w.none) step(L, o, w, n, Math.max(1, dt) / 16);
  });
}

B.wx = { H0, H1, navHTML, nowHTML, GLYPH, get, daySum, sunH, time, dayName, bar, rain, wind, nowH, load, focus,
  get day(){ return DAY; }, get date(){ return dayStr(DAY); }, get ready(){ return !!D; }, on(f){ subs.push(f); },
  // Where the bar's weather is for: { lat, lon, name, home }.
  get place(){ const p = LOC || HOME || {}; return { lat: p.lat, lon: p.lon, name: atHome() ? 'Home' : p.name, home: atHome() }; },
  start({ home, key }){ HOME = LOC = home; KEY = key; base = B.today(); D = read(KEY); if (D && D.at < Date.now() - 5 * 864e5) D = null; if (D) MEM[lk(HOME)] = D; load(); } };
})();

// The full weather card, opened by a tap on the bar: now, the next 24 hours, 10 days, and tiles for
// feels like, wind, rain, UV, humidity, pressure, visibility, sun and moon (Open-Meteo, the same free source).
// The app puts its own block first (light and birding for Marsh Light, throwing and course conditions for Chains).
// B.wxSheet.open({ ns, place:{ lat, lon, name, home }, kind:'rain'|'wind', lead(F) -> html or Promise, acts, after(root) })
(function(){
const B = window.Base, esc = s => B.esc(s), mem = {};
const LBL = [[0,'Clear'],[1,'Mostly clear'],[2,'Partly cloudy'],[3,'Cloudy'],[45,'Fog'],[48,'Fog'],[51,'Light drizzle'],[53,'Drizzle'],[55,'Drizzle'],[56,'Freezing drizzle'],[57,'Freezing drizzle'],[61,'Light rain'],[63,'Rain'],[65,'Heavy rain'],[66,'Freezing rain'],[67,'Freezing rain'],[71,'Light snow'],[73,'Snow'],[75,'Heavy snow'],[77,'Snow'],[80,'Showers'],[81,'Showers'],[82,'Heavy showers'],[85,'Snow showers'],[86,'Snow showers'],[95,'Thunderstorms'],[96,'Thunderstorms'],[99,'Thunderstorms']];
const label = c => (LBL.find(x => x[0] === c) || [0, ''])[1];
const kind = (c, night) => c == null ? 'partly' : c >= 80 && c <= 82 || c >= 51 && c <= 57 ? 'showers' : c >= 61 ? 'rain' : c >= 2 ? 'partly' : night ? 'night' : 'sun';
const hm = s => { const H = +s.slice(11, 13), M = s.slice(14, 16); return (H % 12 || 12) + ':' + M + (H < 12 ? ' AM' : ' PM'); };
const hh = s => { const H = +s.slice(11, 13); return H === 12 ? 'Noon' : (H % 12 || 12) + (H < 12 ? ' AM' : ' PM'); };
const hrs = s => +s.slice(11, 13) + +s.slice(14, 16) / 60;
const compass = d => B.weather.compass(d);
async function data(lat, lon, ns){
  const k = lat.toFixed(2) + ',' + lon.toFixed(2), sk = ns + ':wxfull:' + k;
  let hit = mem[k]; if (!hit) try { hit = JSON.parse(localStorage.getItem(sk)); } catch(e){}
  if (hit && Date.now() - hit.at < 30 * 6e4) return hit;
  const H = 'temperature_2m,apparent_temperature,precipitation_probability,precipitation,weather_code,wind_speed_10m,wind_gusts_10m,wind_direction_10m,cloud_cover,visibility,uv_index,relative_humidity_2m,pressure_msl,is_day';
  try {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 10000);
    const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=' + lat.toFixed(3) + '&longitude=' + lon.toFixed(3) +
      '&current=temperature_2m,apparent_temperature,relative_humidity_2m,dew_point_2m,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,visibility,uv_index,precipitation,is_day' +
      '&hourly=' + H + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant,uv_index_max,sunrise,sunset' +
      '&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&timezone=auto&past_days=2&forecast_days=10', { signal: c.signal }).finally(() => clearTimeout(t));
    if (!r.ok) throw new Error(r.status);
    const j = await r.json(); hit = { at: Date.now(), j }; mem[k] = hit;
    try { for (const n of Object.keys(localStorage)) if (n.startsWith(ns + ':wxfull:') && n !== sk) localStorage.removeItem(n); localStorage.setItem(sk, JSON.stringify(hit)); } catch(e){}
    return hit;
  } catch(e){ return hit || null; }
}
// Everything worked out once, for the app's own block and the tiles.
function shape(j){
  const h = j.hourly, d = j.daily, c = j.current || {}, now = (c.time || '').slice(0, 13);
  let i0 = h.time.findIndex(t => t.slice(0, 13) === now); if (i0 < 0) i0 = h.time.findIndex(t => t >= c.time) || 0;
  const sum = (a, b) => { let s = 0; for (let i = Math.max(0, a); i < Math.min(h.time.length, b); i++) s += h.precipitation[i] || 0; return Math.round(s * 100) / 100; };
  const today = d.time.indexOf(now.slice(0, 10)), t0 = today < 0 ? 0 : today;
  const pr = h.pressure_msl, trend = pr[i0] != null && pr[i0 - 3] != null ? pr[i0] - pr[i0 - 3] : 0;
  return { j, h, d, c, i0, t0, past24: sum(i0 - 24, i0), past48: sum(i0 - 48, i0), next24: sum(i0, i0 + 24), trend,
    sunrise: d.sunrise[t0], sunset: d.sunset[t0], label: label(c.weather_code), night: c.is_day === 0 };
}
// The moon, worked out on the phone.
function moon(ms){
  const f = (((ms / 864e5 + 2440587.5 - 2451550.1) / 29.530588853) % 1 + 1) % 1, lit = Math.round((1 - Math.cos(2 * Math.PI * f)) / 2 * 100);
  const name = f < .03 || f > .97 ? 'New moon' : f < .22 ? 'Waxing crescent' : f < .28 ? 'First quarter' : f < .47 ? 'Waxing gibbous' : f < .53 ? 'Full moon' : f < .72 ? 'Waning gibbous' : f < .78 ? 'Last quarter' : 'Waning crescent';
  const toFull = Math.round(((.5 - f + 1) % 1) * 29.53), toNew = Math.round(((1 - f) % 1) * 29.53);
  const r = 15, x = Math.cos(2 * Math.PI * f) * r, sweep = f < .5 ? 1 : 0, big = f < .25 || f > .75 ? 0 : 1;
  const svg = '<svg class="wxs-moon" viewBox="-18 -18 36 36" aria-hidden="true"><circle r="15" class="dk"/><path class="lt" d="M0 -15A15 15 0 0 ' + sweep + ' 0 15A' + Math.abs(x).toFixed(2) + ' 15 0 0 ' + (big ? sweep : 1 - sweep) + ' 0 -15Z"/></svg>';
  return { f, lit, name, svg, next: toFull <= toNew ? 'Full moon in ' + (toFull || 'under a') + (toFull === 1 ? ' day' : ' days') : 'New moon in ' + toNew + (toNew === 1 ? ' day' : ' days') };
}
const uvWord = u => u < 3 ? 'Low' : u < 6 ? 'Moderate' : u < 8 ? 'High' : u < 11 ? 'Very high' : 'Extreme';
const visWord = mi => mi >= 9 ? 'Clear view' : mi >= 5 ? 'Good' : mi >= 2 ? 'Some haze' : 'Poor, fog or haze';
const arrow = d => '<svg class="wxs-arr" viewBox="0 0 20 20" style="rotate:' + Math.round((d || 0) + 180) + 'deg" aria-hidden="true"><path d="M10 2v15M5 7l5-5 5 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const tile = (t, big, sub, wide, extra) => '<div class="wxs-t' + (wide ? ' w' : '') + '"><small>' + t + '</small><b>' + big + '</b>' + (extra || '') + (sub ? '<span>' + sub + '</span>' : '') + '</div>';
function html(F, o){
  const { h, d, c, i0, t0 } = F, G = B.wx.GLYPH, wind = o.kind === 'wind';
  // the next 24 hours, with sunrise and sunset dropped in where they fall
  let hr = '';
  const sunAt = [[F.sunrise, 'Sunrise'], [F.sunset, 'Sunset'], [d.sunrise[t0 + 1], 'Sunrise']].filter(x => x[0]);
  for (let i = i0; i < Math.min(h.time.length, i0 + 25); i++){
    const t = h.time[i], k = kind(h.weather_code[i], h.is_day[i] === 0), p = h.precipitation_probability[i];
    hr += '<div class="wxs-h' + (i === i0 ? ' now' : '') + '"><small>' + (i === i0 ? 'Now' : hh(t)) + '</small>' + G[k] + '<b>' + Math.round(h.temperature_2m[i]) + '°</b>' +
      (wind ? '<em>' + Math.round(h.wind_speed_10m[i]) + '<i> mph</i></em>' : '<em class="' + (p >= 20 ? 'r' : '') + '">' + (p >= 20 ? p + '%' : '') + '</em>') + '</div>';
    sunAt.forEach(s => { if (s[0] > t && s[0] <= (h.time[i + 1] || '') && i + 1 < i0 + 25) hr += '<div class="wxs-h sun"><small>' + hm(s[0]) + '</small>' + (s[1] === 'Sunrise' ? G.sun : G.night) + '<b>' + s[1] + '</b><em></em></div>'; });
  }
  // ten days, with the temperature range drawn against the whole stretch
  const n = Math.min(10, d.time.length - t0), lo = Math.min(...d.temperature_2m_min.slice(t0, t0 + n)), hi = Math.max(...d.temperature_2m_max.slice(t0, t0 + n)), span = Math.max(1, hi - lo);
  let days = '';
  for (let i = t0; i < t0 + n; i++){
    const a = d.temperature_2m_min[i], b = d.temperature_2m_max[i], p = d.precipitation_probability_max[i], dn = i === t0 ? 'Today' : new Date(d.time[i] + 'T12:00').toLocaleDateString('en-US', { weekday: 'short' });
    days += '<div class="wxs-d"><b>' + dn + '</b><span class="g">' + G[kind(d.weather_code[i])] + '</span><span class="p">' + (wind ? Math.round(d.wind_speed_10m_max[i]) + ' mph' : p >= 20 ? p + '%' : '') + '</span><span class="lo">' + Math.round(a) + '°</span>' +
      '<span class="rg"><i style="left:' + ((a - lo) / span * 100).toFixed(1) + '%;right:' + ((hi - b) / span * 100).toFixed(1) + '%"></i>' + (i === t0 && c.temperature_2m != null ? '<u style="left:' + ((c.temperature_2m - lo) / span * 100).toFixed(1) + '%"></u>' : '') + '</span><span class="hi">' + Math.round(b) + '°</span></div>';
  }
  // the tiles
  let nextRain = ''; for (let i = i0; i < i0 + 24 && i < h.time.length; i++) if ((h.precipitation_probability[i] || 0) >= 40){ nextRain = 'Likely from ' + hh(h.time[i]); break; }
  let uvPeak = i0; for (let i = i0; i < i0 + 14 && i < h.time.length; i++) if ((h.uv_index[i] || 0) > (h.uv_index[uvPeak] || 0)) uvPeak = i;
  const uv = c.uv_index != null ? c.uv_index : h.uv_index[i0], vis = (c.visibility != null ? c.visibility : h.visibility[i0]) / 1609.34, inhg = (c.pressure_msl || 0) * .02953;
  const day = (hrs(F.sunset) - hrs(F.sunrise)), m = moon(Date.now()), gust = Math.round(c.wind_gusts_10m || 0), wv = Math.round(c.wind_speed_10m || 0), feels = Math.round(c.apparent_temperature), temp = Math.round(c.temperature_2m);
  const tiles = tile('Feels like', feels + '°', feels > temp + 2 ? 'Humid, so it feels warmer' : feels < temp - 2 ? 'The wind makes it feel cooler' : 'Close to the real temperature') +
    tile('Wind', wv + '<i> mph</i>', (gust > wv + 3 ? 'Gusts to ' + gust + ' mph' : 'Steady') + ' from the ' + compass(c.wind_direction_10m), false, arrow(c.wind_direction_10m)) +
    tile('Rain', (F.past24 < .01 ? '0' : F.past24.toFixed(2)) + '<i> in</i>', 'in the last 24 hours. ' + (nextRain || (F.next24 >= .05 ? F.next24.toFixed(2) + ' in expected in the next day' : 'None expected in the next day'))) +
    tile('UV index', Math.round(uv) + '<i> ' + uvWord(uv) + '</i>', (h.uv_index[uvPeak] || 0) >= 3 ? 'Highest around ' + hh(h.time[uvPeak]) : 'Low the rest of the day') +
    tile('Humidity', Math.round(c.relative_humidity_2m) + '%', 'Dew point ' + Math.round(c.dew_point_2m) + '°') +
    tile('Pressure', inhg.toFixed(2) + '<i> in</i>', F.trend > .8 ? 'Rising' : F.trend < -.8 ? 'Falling' : 'Steady') +
    tile('Visibility', (vis >= 10 ? '10+' : vis.toFixed(vis < 3 ? 1 : 0)) + '<i> mi</i>', visWord(vis)) +
    tile('Clouds', Math.round(c.cloud_cover) + '%', c.cloud_cover > 80 ? 'Overcast, soft light' : c.cloud_cover > 35 ? 'Some clouds' : 'Mostly open sky') +
    tile('Sun', hm(F.sunrise).replace(' AM', '') + '<i> rise</i>', 'Sets ' + hm(F.sunset) + '. ' + Math.floor(day) + ' hr ' + Math.round(day % 1 * 60) + ' min of daylight') +
    tile('Moon', m.lit + '%', m.name + '. ' + m.next, false, m.svg);
  return '<div class="wxs-now"><span class="wxs-g">' + G[kind(c.weather_code, F.night)] + '</span><b>' + temp + '°</b><span class="wxs-nl"><b>' + esc(F.label) + '</b><small>H ' + Math.round(d.temperature_2m_max[t0]) + '°  L ' + Math.round(d.temperature_2m_min[t0]) + '°</small></span></div>' +
    '<div id="wxlead"></div>' +
    '<div class="mlabel">Next 24 hours</div><div class="strip wxs-hours">' + hr + '</div>' +
    '<div class="mlabel">10 days</div><div class="wxs-days">' + days + '</div>' +
    '<div class="wxs-tiles">' + tiles + '</div><div class="note">Forecast from Open-Meteo, updated about every 30 minutes.</div>';
}
B.wxSheet = {
  data, shape, moon, label,
  async open(o){
    const p = o.place, title = p.home ? 'Weather at home' : p.name, X = B.X || '';
    // The weather bar stays at the bottom and the sheet rises out of it, so it never jumps to the top for this sheet.
    if (!B.sheet._wx){ B.sheet._wx = 1; const open0 = B.sheet.open; B.sheet.open = function(){ document.body.classList.remove('wxsheet'); return open0.apply(this, arguments); };
      new MutationObserver(() => { if (!document.body.classList.contains('sheeton')) document.body.classList.remove('wxsheet'); }).observe(document.body, { attributes: true, attributeFilter: ['class'] }); }
    B.sheet.open('<div class="shead"><div style="flex:1"><h2>' + esc(title) + '</h2><div class="meta">' + (o.meta || 'Checking the forecast…') + '</div></div>' + X + '</div><div id="wxsbody" class="wxs"><div class="wind loading">Checking the forecast…</div></div>' + (o.acts || ''), root => { if (o.after) o.after(root); });
    document.body.classList.add('wxsheet');
    const hit = await data(p.lat, p.lon, o.ns || 'wx'), el = document.getElementById('wxsbody');
    if (!el) return;
    if (!hit){ el.innerHTML = '<p class="p">The full forecast needs a signal. Try again in a minute.</p>'; return; }
    let F; try { F = shape(hit.j); } catch(e){ el.innerHTML = '<p class="p">The forecast didn\'t come through. Try again in a minute.</p>'; return; }
    el.innerHTML = html(F, o);
    const meta = document.querySelector('#sheethead .meta'); if (meta && !o.meta) meta.textContent = (p.home ? 'Near home' : 'At this place') + ', updated ' + new Date(hit.at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    if (o.lead) try { const x = await o.lead(F), L = document.getElementById('wxlead'); if (L && x) L.innerHTML = x; } catch(e){ console.error(e); }
  },
};
})();
