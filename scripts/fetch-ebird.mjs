// What birders reported lately at eBird hotspots, for Marsh Light.
// Runs in every deploy (daily) with EBIRD_KEY from the Actions secrets and writes JSON to stdout.
// The key never reaches the site: only this small extract does. eBird's terms: non-commercial, credit eBird,
// pass the same terms on (the app links them). If eBird can't be reached, the list that is live now is kept.
// Output: { fetched, terms, hotspots: [{ id, n, lat, lon, sp, obs: [[name, 'YYYY-MM-DD', count|0]] }] }
import fs from 'node:fs';
import vm from 'node:vm';
const KEY = process.env.EBIRD_KEY || '', API = process.env.EBIRD_API || 'https://api.ebird.org/v2/';
const LIVE = process.env.FALLBACK_URL || 'https://brooksb-lab.github.io/gift-apps/marsh-light/ebird.json';
const TERMS = 'https://www.birds.cornell.edu/home/ebird-api-terms-of-use/';
const BACK = 14, NEAR_HOME = 45, MAX_HOME = 50, AT_PLACE = 3;
const file = f => fs.readFileSync(new URL('../marsh-light/' + f, import.meta.url), 'utf8');
const ctx = { window: {} }; vm.createContext(ctx);
vm.runInContext(file('data.js') + '\n;window.S=SPOTS;window.H=HOME;', ctx); vm.runInContext(file('birds.js'), ctx);
const { S: SPOTS, H: HOME, BIRDS } = ctx.window;
const ours = new Map(BIRDS.map(b => [b[1], b[0]]));
const miles = (a, b) => { const r = Math.PI / 180, h = Math.sin((b.lat - a.lat) * r / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2; return 7917.6 * Math.asin(Math.sqrt(h)); };
const get = async path => {
  for (let i = 0; ; i++){
    try {
      const r = await fetch(API + path, { headers: { 'X-eBirdApiToken': KEY, 'User-Agent': 'gift-apps bird list' }, signal: AbortSignal.timeout(20000) });
      if (r.ok) return await r.json();
      const e = new Error('eBird ' + r.status); e.stop = r.status === 401 || r.status === 403; throw e;
    } catch(e){ if (e.stop || i >= 2) throw e; await new Promise(ok => setTimeout(ok, 1500 * (i + 1))); }
  }
};
const spot = h => ({ id: h.locId, n: String(h.locName || '').slice(0, 90), lat: +(+h.lat).toFixed(4), lon: +(+h.lng).toFixed(4), sp: h.numSpeciesAllTime || 0 });

async function build(){
  if (!KEY) throw new Error('no EBIRD_KEY');
  const fl = (await get('ref/hotspot/US-FL?fmt=json')).map(spot), pick = new Map();
  fl.filter(h => miles(HOME, h) <= NEAR_HOME).sort((a, b) => b.sp - a.sp).slice(0, MAX_HOME).forEach(h => pick.set(h.id, h));
  for (const s of SPOTS){
    const from = s.region === 'us' ? (await get('ref/hotspot/geo?fmt=json&dist=5&lat=' + s.lat + '&lng=' + s.lon)).map(spot) : fl;
    // The busiest hotspot right around the place, not merely the closest pin.
    const h = from.filter(x => miles(s, x) <= AT_PLACE).sort((a, b) => b.sp - a.sp)[0];
    if (h) pick.set(h.id, h);
  }
  const out = [], todo = [...pick.values()]; let failed = 0;
  await Promise.all([0, 1, 2].map(async () => { for (let h; (h = todo.shift());){
    try {
      const obs = await get('data/obs/' + h.id + '/recent?back=' + BACK);
      const rows = obs.filter(o => o.comName && !/ sp\.|\/| x /.test(o.comName)).map(o => [ours.get(o.sciName) || String(o.comName).slice(0, 60), String(o.obsDt).slice(0, 10), o.howMany || 0]);
      if (rows.length) out.push({ ...h, obs: rows.slice(0, 120) });
    } catch(e){ if (e.stop) throw e; failed++; }
  }}));
  if (!out.length || failed > pick.size / 3) throw new Error(failed + ' of ' + pick.size + ' hotspots failed');
  return out.sort((a, b) => b.sp - a.sp);
}
let res;
try { res = { fetched: new Date().toISOString(), terms: TERMS, hotspots: await build() }; console.error(res.hotspots.length + ' eBird hotspots, ' + res.hotspots.reduce((a, h) => a + h.obs.length, 0) + ' recent species rows'); }
catch(e){
  try { const r = await fetch(LIVE, { signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error(r.status); res = await r.json(); console.error('eBird failed (' + e.message + '), kept the live list'); }
  catch(x){ res = { fetched: null, terms: TERMS, hotspots: [] }; console.error('eBird failed (' + e.message + '), no live list either'); }
}
process.stdout.write(JSON.stringify(res) + '\n');
