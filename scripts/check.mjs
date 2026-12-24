// Sanity checks on app data. Runs in the deploy before publishing.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
let fail = 0;
const bad = m => { console.error('FAIL', m); fail++; };

const ctx = {}; vm.createContext(ctx);
vm.runInContext(readFileSync('marsh-light/data.js', 'utf8') + ';this.SPOTS=SPOTS;this.EVENTS=EVENTS;this.HOME=HOME;', ctx);
const { SPOTS, EVENTS } = ctx;
if (SPOTS.length !== 52) bad('expected 52 spots, got ' + SPOTS.length);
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
// Every season target needs a photo and a name that matches the bird or animal list, or it can never be ticked off.
const w = {}; w.window = w; vm.createContext(w);
for (const f of ['birds', 'animals']) vm.runInContext(readFileSync('marsh-light/' + f + '.js', 'utf8') + (f === 'birds' ? ';window.B_=typeof BIRDS==="undefined"?window.BIRDS:BIRDS' : ';window.A_=typeof ANIMALS==="undefined"?window.ANIMALS:ANIMALS'), w);
const known = new Set([...w.B_, ...w.A_].map(x => Array.isArray(x) ? x[0] : x.name));
const seasons = [...readFileSync('marsh-light/goals.js', 'utf8').matchAll(/^    x: \[(.+)\] \},$/gm)].map(m => [...m[1].matchAll(/'([^']+)'/g)].map(n => n[1]));
if (seasons.length !== 4) bad('expected 4 seasons, got ' + seasons.length);
for (const s of seasons){ if (s.length !== 12 || new Set(s).size !== 12) bad('a season needs 12 different targets'); for (const n of s) if (!known.has(n)) bad('season target not in the lists: ' + n); }
console.log(`marsh-light: ${SPOTS.length} spots, ${EVENTS.length} events, last ${EVENTS.map(e => e.end || e.start).sort().pop()}`);

const dg = {}; vm.createContext(dg);
vm.runInContext(readFileSync('disc-golf/data.js', 'utf8') + ';this.COURSES=COURSES;this.HOME=HOME;', dg);
const cids = new Set();
for (const c of dg.COURSES){
  if (cids.has(c.id)) bad('duplicate course ' + c.id); cids.add(c.id);
  if (!(c.lat > 24.5 && c.lat < 28.6 && c.lon > -82.2 && c.lon < -79.9)) bad('odd coords ' + c.id);
  if (!c.name || !c.city || !(c.holes > 0) || typeof c.note !== 'string') bad('missing text ' + c.id);
  if (c.drive <= 60 && !c.note) bad('courses within an hour need a note ' + c.id);
  if (!(c.drive > 0 && c.drive <= 130)) bad('drive time past two hours ' + c.id);
  if (!c.layouts.length || c.layouts.some(l => !l.n || !(l.ft > 0))) bad('layouts ' + c.id);
}
if (dg.COURSES.length < 40) bad('expected at least 40 courses, got ' + dg.COURSES.length);
console.log(`disc-golf: ${dg.COURSES.length} courses, farthest ${Math.max(...dg.COURSES.map(c => c.drive))} min`);
// AI console: every tool the relay may propose has a handler in that app, and every schema is well formed.
const ai = {}; ai.globalThis = ai; vm.createContext(ai);
vm.runInContext(readFileSync('base/ai-tools.js', 'utf8'), ai);
for (const app of ['marsh-light', 'disc-golf']){
  const tools = ai.AITools[app] && ai.AITools[app].tools, code = readFileSync(app + '/ai.js', 'utf8');
  if (!tools || !tools.length) { bad('no AI tools for ' + app); continue; }
  for (const t of tools){
    const sch = t.input_schema;
    if (!/^[a-z_]{3,40}$/.test(t.name) || !t.description) bad('AI tool name or description ' + app + ' ' + t.name);
    if (!sch || sch.type !== 'object' || sch.additionalProperties !== false || JSON.stringify(Object.keys(sch.properties).sort()) !== JSON.stringify([...sch.required].sort())) bad('AI tool schema ' + app + ' ' + t.name);
    if (!['undo_changes', 'redo_changes'].includes(t.name) && !code.includes("'" + t.name + "'")) bad('AI tool with no handler in ' + app + '/ai.js: ' + t.name);
    if (/delete|remove/.test(t.name)) bad('AI tools may not delete: ' + t.name);
  }
}
process.exit(fail ? 1 : 0);
