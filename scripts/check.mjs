// Sanity checks on app data. Runs in the deploy before publishing.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
let fail = 0;
const bad = m => { console.error('FAIL', m); fail++; };

const ctx = {}; vm.createContext(ctx);
vm.runInContext(readFileSync('marsh-light/data.js', 'utf8') + ';this.SPOTS=SPOTS;this.EVENTS=EVENTS;this.HOME=HOME;', ctx);
const { SPOTS, EVENTS } = ctx;
if (SPOTS.length !== 45) bad('expected 45 spots, got ' + SPOTS.length);
const ids = new Set();
for (const s of SPOTS){
  if (ids.has(s.id)) bad('duplicate id ' + s.id); ids.add(s.id);
  if (!(s.lat > 20 && s.lat < 50 && s.lon > -125 && s.lon < -66)) bad('odd coords ' + s.id);
  if (!['home','fl','us'].includes(s.region)) bad('region ' + s.id);
  if (!s.months.length || s.months.some(m => m < 1 || m > 12)) bad('months ' + s.id);
  if (!s.name || !s.see || !s.tip) bad('missing text ' + s.id);
}
for (const e of EVENTS){
  if (e.spot && !ids.has(e.spot)) bad('event ' + e.id + ' points at missing spot ' + e.spot);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(e.start) || (e.end && e.end < e.start)) bad('dates ' + e.id);
  if ((e.end || e.start) > '2027-05-31') bad('event past May 2027 ' + e.id);
}
console.log(`marsh-light: ${SPOTS.length} spots, ${EVENTS.length} events, last ${EVENTS.map(e => e.end || e.start).sort().pop()}`);
process.exit(fail ? 1 : 0);
