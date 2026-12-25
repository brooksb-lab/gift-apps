// Upcoming disc golf tournaments for Chains, from PDGA's public event search and
// Disc Golf Scene's Florida list (which also has local unsanctioned events, the venue,
// and how many have signed up). Disc Golf Scene asks crawlers for 20 s between pages;
// we read one page a day.
// Runs in the deploy (daily on a schedule). Keeps every Florida event, leagues included,
// with where it is and a rough drive time from home, and links it to a course in
// disc-golf/data.js when one is within 15 miles. Writes JSON to stdout.
// If PDGA can't be reached, reuses the events.json that is live now (FALLBACK_URL),
// so a bad day never empties the list.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = {}; vm.createContext(ctx);
vm.runInContext(readFileSync(new URL('../disc-golf/data.js', import.meta.url), 'utf8') + ';this.COURSES=COURSES;this.HOME=HOME;', ctx);
const { COURSES, HOME } = ctx;
const UA = { 'User-Agent': 'gift-apps event list (github.com/brooksb-lab/gift-apps)' };
const MONTHS = ['january','february','march','april','may','june','july','august','september','october','november','december'];
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
const miles = (a, b) => {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
};
const ENT = { amp: '&', quot: '"', lt: '<', gt: '>', nbsp: ' ', apos: "'", rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…' };
const unent = s => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => e[0] !== '#' ? (ENT[e.toLowerCase()] ?? m) : String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)));
const text = h => unent(h.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

// "December 19, 2026" | "January 1 - 2, 2027" | "November 15 - December 20, 2026" | "December 30, 2026 - January 2, 2027"
function parseDates(s){
  s = s.toLowerCase().replace(/\s+/g, ' ').trim();
  const mi = m => MONTHS.indexOf(m) + 1;
  let m;
  if ((m = s.match(/^([a-z]+) (\d+), (\d{4}) - ([a-z]+) (\d+), (\d{4})$/))) return [`${m[3]}-${pad(mi(m[1]))}-${pad(m[2])}`, `${m[6]}-${pad(mi(m[4]))}-${pad(m[5])}`];
  if ((m = s.match(/^([a-z]+) (\d+) - ([a-z]+) (\d+), (\d{4})$/))) return [`${m[5]}-${pad(mi(m[1]))}-${pad(m[2])}`, `${m[5]}-${pad(mi(m[3]))}-${pad(m[4])}`];
  if ((m = s.match(/^([a-z]+) (\d+) - (\d+), (\d{4})$/))) return [`${m[4]}-${pad(mi(m[1]))}-${pad(m[2])}`, `${m[4]}-${pad(mi(m[1]))}-${pad(m[3])}`];
  if ((m = s.match(/^([a-z]+) (\d+), (\d{4})$/))) return [`${m[3]}-${pad(mi(m[1]))}-${pad(m[2])}`, null];
  return null;
}

async function get(url, ms = 20000){
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { headers: UA, signal: c.signal }); if (!r.ok) throw new Error(r.status + ' ' + url); return r; }
  finally { clearTimeout(t); }
}

async function pdgaEvents(){
  const today = new Date(), until = new Date(Date.now() + 200 * 864e5);
  const base = 'https://www.pdga.com/tour/search?State%5B%5D=FL&date_filter%5Bmin%5D%5Bdate%5D=' + ymd(today) + '&date_filter%5Bmax%5D%5Bdate%5D=' + ymd(until);
  const out = [], seen = new Set();
  for (let page = 0; page < 20; page++){
    const html = await (await get(base + (page ? '&page=' + page : ''))).text();
    const rows = [...html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(m => m[1]).filter(r => /\/tour\/event\/\d+/.test(r));
    for (const r of rows){
      const cells = [...r.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map(m => text(m[1]));
      const id = (r.match(/\/tour\/event\/(\d+)/) || [])[1];
      if (!id || cells.length < 8 || seen.has(id)) continue;
      seen.add(id);
      const [name, , cls, tier, , , loc, when] = cells;
      out.push({ id, name, cls, tier, loc, when });
    }
    const before = out.length;
    for (const x of out.slice(0, before)) seen.add(x.id);
    if (process.env.DEBUG) console.error('page', page, 'rows', rows.length, 'total', out.length);
    if (!rows.length || !html.includes('page=' + (page + 1))) break;
    await new Promise(r => setTimeout(r, 800));
  }
  return out;
}

// Disc Golf Scene: "Sat, Dec 19, 2026" | "Fri-Sun, Jan 22-24, 2027" | "Thu-Sat, Dec 31-Jan 2, 2027"
const MS3 = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
function parseDgsDate(s){
  const m3 = x => MS3.indexOf(x.toLowerCase().slice(0, 3)) + 1;
  let m;
  s = s.replace(/^[A-Za-z]+(-[A-Za-z]+)?,\s*/, '').trim();
  if ((m = s.match(/^([A-Za-z]+) (\d+)-([A-Za-z]+) (\d+), (\d{4})$/))){
    const y2 = +m[5], y1 = m3(m[1]) > m3(m[3]) ? y2 - 1 : y2;
    return [`${y1}-${pad(m3(m[1]))}-${pad(m[2])}`, `${y2}-${pad(m3(m[3]))}-${pad(m[4])}`];
  }
  if ((m = s.match(/^([A-Za-z]+) (\d+)-(\d+), (\d{4})$/))) return [`${m[4]}-${pad(m3(m[1]))}-${pad(m[2])}`, `${m[4]}-${pad(m3(m[1]))}-${pad(m[3])}`];
  if ((m = s.match(/^([A-Za-z]+) (\d+), (\d{4})$/))) return [`${m[3]}-${pad(m3(m[1]))}-${pad(m[2])}`, null];
  return null;
}
async function dgsEvents(){
  const html = await (await get('https://www.discgolfscene.com/tournaments/Florida')).text();
  const out = [];
  for (const m of html.matchAll(/<div class="tournament-list list-record[^"]*">([\s\S]*?)<\/a>\s*<\/div>/g)){
    const r = m[1];
    const url = (r.match(/href="(https:\/\/www\.discgolfscene\.com\/tournaments\/[^"]+)"/) || [])[1];
    const name = text((r.match(/<span class="name">([\s\S]*?)<\/span>/) || [])[1] || '');
    const infos = [...r.matchAll(/<span class="info">([\s\S]*?)<\/span>\s*(?=<span class="info"|<\/span>)/g)].map(x => x[1]);
    const first = text(infos[0] || '');
    const parts = first.split('·').map(x => x.trim());
    const when = parts[parts.length - 1], label = parts.length > 1 ? parts[0] : '';
    const bs = [...r.matchAll(/<i class="far fa-([a-z-]+)[^"]*"><\/i><b>([\s\S]*?)<\/b>/g)].map(x => [x[1], text(x[2])]);
    const get1 = k => (bs.find(x => x[0] === k) || [])[1] || '';
    const d = parseDgsDate(when);
    if (!url || !name || !d) continue;
    const tier = (label.match(/\b([ABC]|XA|XB|XC)-tier/) || [])[1] || (/major/i.test(label) ? 'M' : '');
    out.push({ url, name, start: d[0], end: d[1], venue: get1('map'), city: get1('map-marker-alt').replace(/\s*,\s*FL$/i, '').trim(),
      players: parseInt(get1('user-group'), 10) || null, format: get1('clipboard-list'), tier, pdga: /pdga/i.test(label) });
  }
  return out;
}

// Disc Golf Scene's weekly leagues in Florida (Dec 25: Dad plays local leagues; PDGA's search leaves them out).
async function dgsLeagues(){
  const html = await (await get('https://www.discgolfscene.com/leagues/Florida')).text();
  const out = [], seen = new Set(), yr = new Date().getUTCFullYear();
  for (const m of html.matchAll(/<a[^>]+href="(https:\/\/www\.discgolfscene\.com\/league\/(\d+)\/([a-z0-9-]+))"[^>]*>([\s\S]*?)<\/a>/g)){
    const [, url, id, slug, inner] = m; if (seen.has(id)) continue;
    const t = text(inner); if (!/, FL\b/.test(t)) continue;
    let name = text((inner.match(/<span class="name">([\s\S]*?)<\/span>/) || [])[1] || '');
    if (!name || !t.startsWith(name)){ const k = t.search(new RegExp('\\b' + slug.split('-').slice(-1)[0] + '\\b', 'i')); name = k >= 0 ? t.slice(0, k + slug.split('-').slice(-1)[0].length) : slug.replace(/-/g, ' '); }
    const city = ((t.slice(name.length).match(/^\s*(.+?), FL/) || [])[1] || '').trim();
    const range = (t.match(/, FL · (.+?\b(?:\d{4}|'\d\d))/) || [])[1] || '';
    const ys = [...range.matchAll(/(\d{4})|'(\d\d)/g)].map(x => x[1] ? +x[1] : 2000 + +x[2]), end = ys.length ? ys[ys.length - 1] : yr;
    const when = t.match(/\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun) at (\d{1,2}:\d\d ?[ap]m)/i);
    const fmt = (t.match(/\b(Singles|Doubles|Mixed|Bag Tag|Team|Putting)\b/i) || [])[1] || '';
    if (!name || !city || end < yr || out.some(x => x.name === name && x.city === city)) continue;
    seen.add(id); out.push({ id: 'dgsl-' + id, name, url, city, day: when ? when[1] : '', time: when ? when[2].replace(' ', '') : '', format: fmt, pdga: /\bPDGA\b/.test(t) });
  }
  return out;
}

const geoCache = new Map();
async function geocode(city){
  const key = city.toLowerCase();
  if (geoCache.has(key)) return geoCache.get(key);
  let hit = null;
  // "Ft. Lauderdale" finds nothing; try the spelled-out name too (Dec 25: Winter Entry at Easterlin was dropped for this).
  const FIX = { 'green acres': 'Greenacres', 'foral city': 'Floral City' }; // typos and spellings seen on the listings
  if (FIX[city.toLowerCase()]) city = FIX[city.toLowerCase()];
  const tries = [...new Set([city, city.replace(/\bFt\.?\s/i, 'Fort ').replace(/\bSt\.?\s/i, 'Saint ').replace(/\bPt\.?\s/i, 'Port ').replace(/\bMt\.?\s/i, 'Mount '), city.replace(/\bSt\.?\s/i, 'St. ')])];
  for (const name of tries){
    try {
      const j = await (await get('https://geocoding-api.open-meteo.com/v1/search?count=10&language=en&country_code=US&name=' + encodeURIComponent(name))).json();
      // Several towns share a name; take the biggest one in Florida.
      hit = (j.results || []).filter(x => x.admin1 === 'Florida').sort((a, b) => (b.population || 0) - (a.population || 0))[0] || null;
      if (hit){ hit = { lat: hit.latitude, lon: hit.longitude }; break; }
    } catch(e){}
  }
  geoCache.set(key, hit);
  return hit;
}

const STOP = new Set(['park','disc','golf','course','dgc','the','at','of','and','regional','recreation','area','preserve','village','center','community','north','south','east','west','memorial','presents','open','classic','flex','start','annual','tournament','presented','by','championship','series']);
const words = s => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !STOP.has(w));

async function place(base, city, venue){
  let at = await geocode(city);
  if (!at){ // no town match: use the course itself when its name is in the venue or event name
    const ew = new Set(words(venue + ' ' + base.name)), c = COURSES.find(c => words(c.name).some(w => ew.has(w)));
    if (c) at = { lat: c.lat, lon: c.lon }; else { console.error('events: no place for ' + base.name + ' (' + city + ')'); return null; }
  }
  const near = COURSES.map(c => ({ c, mi: miles(at, c) })).filter(x => x.mi <= 15).sort((a, b) => a.mi - b.mi);
  // A course counts as the venue only when its own name shows up in the venue or event name.
  const ew = new Set(words(venue + ' ' + base.name));
  const named = near.find(x => words(x.c.name).some(w => ew.has(w)));
  const mi = miles(HOME, at);
  // Drive time: the course's own when we know the venue, else straight-line miles at highway pace with detours.
  const drive = named ? named.c.drive : Math.max(10, Math.round(mi * 1.25 / 55 * 60 / 5) * 5);
  return Object.assign(base, { city, course: named ? named.c.id : null, near: near.length ? near[0].c.id : null,
    lat: +(named ? named.c.lat : at.lat).toFixed(4), lon: +(named ? named.c.lon : at.lon).toFixed(4), mi: Math.round(mi), drive });
}
const same = (a, b) => a.start === b.start && (a.city.toLowerCase() === b.city.toLowerCase() || [...new Set(words(a.name))].filter(w => words(b.name).includes(w)).length >= 2);

async function build(){
  const raw = await pdgaEvents();
  let scene = [];
  try { scene = await dgsEvents(); } catch(e){ console.error('Disc Golf Scene skipped: ' + e.message); }
  const today = ymd(new Date());
  const events = [];
  for (const e of raw){
    // Leagues and winter series are kept now (Dec 25: Dad was looking for one), marked as leagues.
    const d = parseDates(e.when); if (!d) continue;
    const city = e.loc.split(',')[0].trim();
    const ev = { id: e.id, name: e.name, url: 'https://www.pdga.com/tour/event/' + e.id, pdgaUrl: 'https://www.pdga.com/tour/event/' + e.id,
      start: d[0], end: d[1] || undefined, tier: e.tier, cls: e.cls };
    const ds = scene.find(x => same(x, { start: d[0], city, name: e.name }));
    if (ds){ ds.used = true; Object.assign(ev, { url: ds.url, venue: ds.venue, players: ds.players, format: ds.format }); }
    const p = await place(ev, city, ev.venue || ''); if (p) events.push(p);
  }
  // Local events PDGA doesn't list.
  for (const x of scene){
    if (x.used || (x.end || x.start) < today || x.start > ymd(new Date(Date.now() + 400 * 864e5)) || !x.city) continue;
    if (/membership/i.test(x.name)) continue;
    const lg = /league|weekly|series|doubles night|bag tag/i.test(x.name);
    const ev = { id: 'dgs-' + x.url.split('/').pop().slice(0, 60), name: x.name, url: x.url, start: x.start, end: x.end || undefined,
      tier: lg ? 'L' : x.tier, cls: x.pdga ? 'PDGA' : 'Local', venue: x.venue, players: x.players, format: x.format };
    const p = await place(ev, x.city, x.venue); if (p) events.push(p);
  }
  events.sort((a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name));
  try { for (const l of await dgsLeagues()){ const p = await place(l, l.city, ''); if (p) LEAGUES.push(p); } LEAGUES.sort((a, b) => a.drive - b.drive || a.name.localeCompare(b.name)); }
  catch(e){ console.error('Disc Golf Scene leagues skipped: ' + e.message); }
  return events;
}
const LEAGUES = [];

let events = null, note = '';
try { events = await build(); } catch(e){ note = 'PDGA fetch failed: ' + e.message; }
if (!events || !events.length){
  try {
    const live = await (await get(process.env.FALLBACK_URL || 'https://brooks-gifts.vercel.app/disc-golf/events.json')).json();
    const today = ymd(new Date());
    events = (live.events || []).filter(e => (e.end || e.start) >= today);
    note = (note ? note + '; ' : '') + 'kept the live list';
    process.stdout.write(JSON.stringify({ fetched: live.fetched, source: 'PDGA', events }) + '\n');
    console.error('events: ' + events.length + ' (' + note + ')');
    process.exit(0);
  } catch(e){ events = []; note += '; no live list either'; }
}
process.stdout.write(JSON.stringify({ fetched: new Date().toISOString(), source: 'PDGA', events, leagues: LEAGUES }) + '\n');
console.error('events: ' + events.length + ', leagues: ' + LEAGUES.length + (note ? ' (' + note + ')' : ''));
