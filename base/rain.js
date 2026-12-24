// Shared base: rain alert for planned outings and rounds. No push notifications:
// it looks when the app opens, when it comes back to the front, and every 30 minutes
// while it is open. A plan with rain likely in its time window gets a pill on the map
// and a line on its card. If the rain is new since the last look, a toast says so too.
// Forecast: Open-Meteo hourly, through B.weather.hours (cached 3 hours, works offline from cache).
// Warnings: National Weather Service active alerts at the spot, for plans up to 3 days out.
(function(){
const B = window.Base = window.Base || {};
const esc = s => B.esc(s);

// When in the day the plan is, for a plan with no set time. Hours are local to the place, end not included.
const WHEN = [
  ['early', 'Sunrise'], ['morning', 'Morning'], ['midday', 'Midday'], ['afternoon', 'Afternoon'], ['late', 'Sunset'], ['day', 'Any time'],
];
const WET = c => c >= 51 && c <= 99 && !(c >= 71 && c <= 77) && c !== 85 && c !== 86; // drizzle, rain, showers, storms
const STORM = c => c >= 95;

function localHour(ms, tz){
  try { return +new Date(ms).toLocaleString('en-US', { hour: 'numeric', hour12: false, timeZone: tz }) % 24; } catch(e){ return new Date(ms).getHours(); }
}
async function span(p){
  // A set time (tee time or outing time, HH:MM) means about three hours from then.
  const t = /^(\d{2}):(\d{2})$/.exec(p.time || '');
  if (t){ const h = +t[1]; return [h, Math.min(24, h + 3)]; }
  let rise = 7, set = 18;
  const s = B.weather.sun(p.date, p.lat, p.lon);
  if (s){ const tz = B.weather.tz ? await B.weather.tz(p.lat, p.lon) : Intl.DateTimeFormat().resolvedOptions().timeZone; rise = localHour(s.rise, tz); set = localHour(s.set, tz); }
  return ({ early: [rise - 1, rise + 2], morning: [7, 11], midday: [11, 14], afternoon: [13, 17], late: [set - 2, set + 1], day: [rise, set + 1] })[p.when] || [rise, set + 1];
}
const hr = h => (h % 12 || 12) + (h < 12 ? ' am' : ' pm');
const DAYS_AHEAD = 7;

// National Weather Service warnings at the spot (api.weather.gov, free, no key, US only), kept 15 minutes.
// Only warnings that matter for being outside, and only their name and end time are shown.
const NWS_KINDS = /flood|thunderstorm|tornado|tropical|hurricane|storm surge|lightning|high wind|wind advisory|gale|dense fog|rip current|marine|special weather/i;
async function nws(lat, lon){
  if (!(lat > 17 && lat < 72 && lon > -180 && lon < -64)) return [];
  const k = 'nws:' + lat.toFixed(2) + ',' + lon.toFixed(2);
  try { const hit = JSON.parse(localStorage.getItem(k)); if (hit && Date.now() - hit.at < 15 * 60e3) return hit.v; } catch(e){}
  try {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 8000);
    const r = await fetch('https://api.weather.gov/alerts/active?point=' + lat.toFixed(4) + ',' + lon.toFixed(4), { signal: c.signal }).finally(() => clearTimeout(t));
    if (!r.ok) return [];
    const j = await r.json();
    const v = (j.features || []).map(f => f && f.properties || {}).filter(x => x.event && NWS_KINDS.test(x.event) && x.status !== 'Test' && x.messageType !== 'Cancel')
      .map(x => ({ ev: String(x.event).slice(0, 60), sev: x.severity || '', from: x.onset || x.effective || null, to: x.ends || x.expires || null }));
    try { localStorage.setItem(k, JSON.stringify({ at: Date.now(), v })); } catch(e){}
    return v;
  } catch(e){ return []; }
}
// A warning counts for a plan when it is in force at some point on the plan's day.
function warnFor(list, date){
  const d0 = B.parse(date).getTime(), d1 = d0 + 864e5;
  const on = list.filter(x => (!x.from || Date.parse(x.from) < d1) && (!x.to || Date.parse(x.to) > d0));
  const rank = x => (/warning/i.test(x.ev) ? 3 : /watch/i.test(x.ev) ? 2 : 1) + (x.sev === 'Extreme' ? 2 : x.sev === 'Severe' ? 1 : 0);
  return on.sort((a, b) => rank(b) - rank(a))[0] || null;
}
const until = w => { if (!w || !w.to) return ''; const t = new Date(w.to); return ' until ' + t.toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: t.getMinutes() ? '2-digit' : undefined }); };

// One plan: { id, lat, lon, date, time (HH:MM, optional), when (optional), name }. Gives null when there's no forecast,
// else { level: 0 dry, 1 a chance, 2 likely; pop, from, to, storm }.
async function check(p){
  if (!p || !isFinite(p.lat) || !isFinite(p.lon) || !p.date) return null;
  const days = Math.round((B.parse(p.date) - B.parse(B.today())) / 864e5);
  if (days < 0 || days > DAYS_AHEAD) return null;
  const [hours, warns] = await Promise.all([B.weather.hours(p.lat, p.lon, p.date), days <= 3 ? nws(p.lat, p.lon) : Promise.resolve([])]);
  const warn = warnFor(warns, p.date);
  let [a, z] = await span(p);
  if (days === 0){ const now = new Date().getHours(); a = Math.max(a, now); }
  const win = (hours || []).filter(x => x.h >= a && x.h < z);
  if (!win.length) return warn ? { level: 2, rain: 0, pop: null, from: null, to: null, storm: false, warn, win: [a, z] } : null;
  const wet = win.filter(x => (x.pop || 0) >= 55 || (WET(x.code) && (x.pop || 0) >= 35));
  const pop = Math.max(...win.map(x => x.pop || 0));
  const level = wet.length ? 2 : pop >= 35 ? 1 : 0;
  const hit = wet.length ? wet : win.filter(x => (x.pop || 0) >= 35);
  return { level: warn ? 2 : level, rain: level, pop, from: hit.length ? hit[0].h : null, to: hit.length ? hit[hit.length - 1].h + 1 : null, storm: win.some(x => STORM(x.code) && (x.pop || 0) >= 30), warn, win: [a, z] };
}
function rainWords(r){
  if (!r || !r.rain) return '';
  const when = r.from != null ? (r.to - r.from <= 1 ? 'around ' + hr(r.from) : hr(r.from) + ' to ' + hr(r.to)) : '';
  const what = r.storm ? 'Storms' : r.rain === 2 ? 'Rain likely' : 'A chance of rain';
  return what + (when ? ' ' + when : '') + ', ' + r.pop + '%';
}
const warnWords = r => r && r.warn ? r.warn.ev + until(r.warn) + ', from the National Weather Service' : '';
function words(p, r){ return [warnWords(r), rainWords(r)].filter(Boolean).join('. '); }

// A line for a plan's own card. Fills the element with the given id.
async function slot(p, id){
  const r = await check(p), el = document.getElementById(id); if (!el) return;
  if (!r){ el.innerHTML = ''; return; }
  const rw = rainWords(r);
  el.innerHTML = r.level ? (r.warn ? '<div class="tip rainline l2 warn"><b>Weather warning.</b> ' + esc(warnWords(r)) + '.</div>' : '') +
    (rw ? '<div class="tip rainline l' + r.rain + '"><b>' + (r.rain === 2 ? 'Rain alert.' : 'Keep an eye on the sky.') + '</b> ' + esc(rw) + ' in your window.' + (r.rain === 2 ? ' Another time of day may stay dry.' : '') + '</div>' : '')
    : '<div class="note rainline l0">No rain in the forecast for your window.</div>';
}

// The pill on the map, and the toast when rain is new. o: { ns, plans: () => [...], open: id => ..., foot: element }
function watch(o){
  const KEY = o.ns + ':rain';
  const seen = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch(e){ return {}; } };
  const keep = v => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch(e){} };
  let busy = false, last = 0;
  async function run(force){
    if (busy || (!force && Date.now() - last < 10 * 60e3)) return;
    busy = true; last = Date.now();
    try {
      const list = (o.plans() || []).filter(p => p && p.date >= B.today()).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 8);
      const out = [];
      for (const p of list){ const r = await check(p); if (r) out.push({ p, r }); }
      const was = seen(), now = {};
      // A hidden alert stays hidden while the rain stays likely; it comes back if the rain clears and returns.
      // A new Weather Service warning counts as new too, even when rain was already likely.
      const wk = r => r.warn ? r.warn.ev : '';
      out.forEach(x => { const w = was[x.p.id]; now[x.p.id] = { l: x.r.level, d: x.p.date, w: wk(x.r), x: !!(x.r.level === 2 && w && w.l === 2 && (w.w || '') === wk(x.r) && w.x) }; });
      // New since the last look: a toast, once.
      const fresh = out.filter(x => x.r.level === 2 && (!was[x.p.id] || was[x.p.id].l < 2 || (wk(x.r) && (was[x.p.id].w || '') !== wk(x.r))));
      if (fresh.length){ const f = fresh[0], t = f.r.warn ? f.r.warn.ev + until(f.r.warn) : rainWords(f.r).replace(/^Storms/, 'Storms in the forecast').replace(/^Rain/, 'rain');
        B.toast(f.p.name + ', ' + B.fmtDay(f.p.date) + ': ' + t, { action: 'See', run: () => o.open(f.p.id) }); }
      keep(now);
      paint(out.filter(x => x.r.level === 2 && !(now[x.p.id] && now[x.p.id].x)), now);
    } finally { busy = false; }
  }
  function paint(alerts, now){
    const foot = typeof o.foot === 'function' ? o.foot() : o.foot;
    let el = document.getElementById('rainpill');
    if (!foot) return;
    if (!el){ el = document.createElement('div'); el.id = 'rainpill'; el.className = 'rainwrap'; foot.prepend(el); }
    if (!alerts.length){ el.innerHTML = ''; return; }
    const a = alerts[0];
    el.innerHTML = '<button class="nowpill rainpill" type="button"><span class="ni" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 15a4.5 4.5 0 0 1-.4-9 6 6 0 0 1 11.3 1.6A3.8 3.8 0 0 1 17.5 15z"/><path d="M8.5 18l-1 2.5M12.5 18l-1 2.5M16.5 18l-1 2.5"/></svg></span>' +
      '<span><b>' + (a.r.warn ? esc(a.r.warn.ev) : (a.r.storm ? 'Storms' : 'Rain') + ' on ' + esc(B.fmtDay(a.p.date))) + '</b>' + esc(a.p.name) + ', ' +
        esc(a.r.warn ? B.fmtDay(a.p.date) + until(a.r.warn).replace(/^ until/, ', in force until') : rainWords(a.r).replace(/^(Storms|Rain likely|A chance of rain) ?/, '').replace(/^, /, '')) + (alerts.length > 1 ? ' · and ' + (alerts.length - 1) + ' more' : '') + '</span></button>' +
      '<button class="rainx" type="button" aria-label="Hide the rain alert">×</button>';
    el.querySelector('.rainpill').onclick = () => o.open(a.p.id);
    el.querySelector('.rainx').onclick = () => { alerts.forEach(x => { if (now[x.p.id]) now[x.p.id].x = true; }); keep(now); el.innerHTML = ''; };
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') run(); });
  setInterval(() => { if (document.visibilityState === 'visible') run(true); }, 30 * 60e3);
  setTimeout(() => run(true), 2500);
  return { run: () => run(true) };
}

B.rain = { WHEN, check, words, slot, watch, nws, whenRow: (cur) => B.pickRow('when', 'When', WHEN, cur || 'day', 'Any time') };
})();
