// Upcoming disc golf tournaments for Chains, from PDGA's public event search.
// Runs in the deploy (daily on a schedule). Keeps Florida events within about
// 15 miles of a course in disc-golf/data.js and writes them as JSON to stdout.
// If PDGA can't be reached, reuses the events.json that is live now (FALLBACK_URL),
// so a bad day never empties the list.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ctx = {}; vm.createContext(ctx);
vm.runInContext(readFileSync(new URL('../disc-golf/data.js', import.meta.url), 'utf8') + ';this.COURSES=COURSES;this.HOME=HOME;', ctx);
const { COURSES } = ctx;
const UA = { 'User-Agent': 'gift-apps event list (github.com/brooksb-lab/gift-apps)' };
const MONTHS = ['january','february','march','april','may','june','july','august','september','october','november','december'];
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
const miles = (a, b) => {
  const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLon = (b.lon - a.lon) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLon / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.sqrt(h));
};
const unent = s => s.replace(/&amp;/g, '&').replace(/&#0?39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ');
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

const geoCache = new Map();
async function geocode(city){
  const key = city.toLowerCase();
  if (geoCache.has(key)) return geoCache.get(key);
  let hit = null;
  try {
    const j = await (await get('https://geocoding-api.open-meteo.com/v1/search?count=10&language=en&country_code=US&name=' + encodeURIComponent(city))).json();
    // Several towns share a name; take the biggest one in Florida.
    hit = (j.results || []).filter(x => x.admin1 === 'Florida').sort((a, b) => (b.population || 0) - (a.population || 0))[0] || null;
    if (hit) hit = { lat: hit.latitude, lon: hit.longitude };
  } catch(e){}
  geoCache.set(key, hit);
  return hit;
}

const STOP = new Set(['park','disc','golf','course','dgc','the','at','of','and','regional','recreation','area','preserve','village','center','community','north','south','east','west','memorial','presents','open','classic','flex','start','annual','tournament','presented','by','championship','series']);
const words = s => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w.length > 2 && !STOP.has(w));

async function build(){
  const raw = await pdgaEvents();
  const events = [];
  for (const e of raw){
    if (/^L$/i.test(e.tier)) continue; // leagues
    const d = parseDates(e.when); if (!d) continue;
    const city = e.loc.split(',')[0].trim();
    const at = await geocode(city); if (!at) continue;
    const near = COURSES.map(c => ({ c, mi: miles(at, c) })).filter(x => x.mi <= 15).sort((a, b) => a.mi - b.mi);
    if (!near.length) continue;
    // A course counts as the venue only when its own name shows up in the event name.
    const ew = new Set(words(e.name));
    const named = near.find(x => words(x.c.name).some(w => ew.has(w)));
    events.push({ id: e.id, name: e.name, url: 'https://www.pdga.com/tour/event/' + e.id, start: d[0], end: d[1] || undefined,
      city, tier: e.tier, cls: e.cls, course: named ? named.c.id : null, near: near[0].c.id });
  }
  events.sort((a, b) => a.start.localeCompare(b.start) || a.name.localeCompare(b.name));
  return events;
}

let events = null, note = '';
try { events = await build(); } catch(e){ note = 'PDGA fetch failed: ' + e.message; }
if (!events || !events.length){
  try {
    const live = await (await get(process.env.FALLBACK_URL || 'https://brooksb-lab.github.io/gift-apps/disc-golf/events.json')).json();
    const today = ymd(new Date());
    events = (live.events || []).filter(e => (e.end || e.start) >= today);
    note = (note ? note + '; ' : '') + 'kept the live list';
    process.stdout.write(JSON.stringify({ fetched: live.fetched, source: 'PDGA', events }) + '\n');
    console.error('events: ' + events.length + ' (' + note + ')');
    process.exit(0);
  } catch(e){ events = []; note += '; no live list either'; }
}
process.stdout.write(JSON.stringify({ fetched: new Date().toISOString(), source: 'PDGA', events }) + '\n');
console.error('events: ' + events.length + (note ? ' (' + note + ')' : ''));
