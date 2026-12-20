// Marsh Light: photo goals. Each season has 12 subjects to photograph, each week has three small
// challenges, and any trip can have its own list, picked from what eBird says is there.
// Badges are worked out from her sightings, so there's nothing extra to save. Only trips are stored ("goals").
(function(){
const B = window.Base, { $, esc, ymd, parse, fmtDay, toast } = B;
const COL = 'goals', TODAY = B.today();
let C;
const S = () => window.MLSight.all();

/* ---------- seasons ---------- */
// Twelve each: what's around Palm Beach County then, from common to a real find. Names match birds.js and animals.js.
const SEASONS = [
  { k: 'winter', t: 'Winter', from: 12, line: 'Painted Buntings are in, the ducks are down, manatees crowd the warm water.',
    x: ['Great Egret', 'Wood Stork', 'Palm Warbler', 'Blue-winged Teal', 'Roseate Spoonbill', 'Painted Bunting', 'American Kestrel', 'Belted Kingfisher', 'Sora', 'Snail Kite', 'American Alligator', 'West Indian Manatee'] },
  { k: 'spring', t: 'Spring', from: 3, line: 'Nests are full, Swallow-tailed Kites are back, turtles start coming ashore.',
    x: ['Great Blue Heron', 'Purple Gallinule', 'Sandhill Crane', 'Black-necked Stilt', 'Least Bittern', 'Swallow-tailed Kite', 'Purple Martin', 'Burrowing Owl', 'Barred Owl', 'Osprey', 'Gopher Tortoise', 'Loggerhead Sea Turtle'] },
  { k: 'summer', t: 'Summer', from: 6, line: 'Early mornings, storm light, whistling-ducks and terns with chicks.',
    x: ['Tricolored Heron', 'Green Heron', 'Limpkin', 'Black-bellied Whistling-Duck', 'Yellow-crowned Night Heron', 'Brown Pelican', 'Least Tern', 'Magnificent Frigatebird', 'Common Nighthawk', 'Green Sea Turtle', 'Halloween Pennant', 'Zebra Longwing'] },
  { k: 'fall', t: 'Fall', from: 9, line: 'Migration. Warblers in the trees, falcons over the beach, monarchs passing through.',
    x: ['Sanderling', 'Black-and-white Warbler', 'Northern Parula', 'American Redstart', 'Belted Kingfisher', 'Ruby-throated Hummingbird', 'Merlin', 'Black-throated Blue Warbler', 'Peregrine Falcon', 'Reddish Egret', 'Monarch', 'White-tailed Deer'] },
];
const TIERS = [[4, 'First Light'], [8, 'Golden Hour'], [12, 'Full Season']];
function seasonOf(ds){
  const [y, m] = ds.split('-').map(Number), i = m === 12 || m < 3 ? 0 : m < 6 ? 1 : m < 9 ? 2 : 3, s = SEASONS[i], y0 = i === 0 && m < 3 ? y - 1 : y;
  return { ...s, id: s.k + '-' + y0, start: y0 + '-' + String(s.from).padStart(2, '0') + '-01',
    end: ymd(new Date(y0, s.from + 2, 0)), title: s.t + ' ' + (i === 0 ? y0 + '–' + String(y0 + 1).slice(2) : y0) };
}
// 'shot' when photographed, 'seen' when only logged, '' when neither, among the given sightings.
const state = (xs, name) => { const k = name.toLowerCase(), m = xs.filter(s => s.species.toLowerCase() === k); return m.some(s => s.shot) ? 'shot' : m.length ? 'seen' : ''; };
const within = (xs, a, b) => xs.filter(s => s.date >= a && s.date <= b);
function seasonProgress(se, all){
  const xs = within(all, se.start, se.end), st = se.x.map(n => ({ n, st: state(xs, n) })), got = st.filter(t => t.st === 'shot').length;
  return { targets: st, got, next: TIERS.find(t => got < t[0]) };
}

/* ---------- this week ---------- */
const is = {
  owl: n => /\bowl\b|-owl\b/i.test(n),
  raptor: n => /\b(hawk|kite|eagle|osprey|falcon|merlin|kestrel|harrier|vulture|caracara|owl)\b|-(owl|hawk)\b/i.test(n),
  wader: n => /heron|egret|ibis|stork|spoonbill|bittern|limpkin|crane\b/i.test(n),
  water: n => /duck|teal|shoveler|pintail|wigeon|gadwall|mallard|merganser|scaup|goose|grebe|coot|gallinule|swamphen|cormorant|anhinga|loon/i.test(n),
  song: n => /warbler|parula|redstart|ovenbird|yellowthroat|waterthrush|bunting|gnatcatcher|vireo|kinglet|wren\b|hummingbird|sparrow|goldfinch|oriole|tanager/i.test(n),
  shore: n => /sandpiper|plover|sanderling|dunlin|yellowlegs|willet|dowitcher|\btern\b|gull|skimmer|stilt|avocet|turnstone|killdeer|oystercatcher|pelican|frigatebird/i.test(n),
};
const uniq = xs => new Set(xs.map(s => s.species.toLowerCase())).size;
const birds = xs => xs.filter(s => s.kind === 'bird');
const spots = xs => new Set(xs.map(s => s.spot).filter(Boolean)).size;
// [id, title, icon, (this week's photos, everything before this week) => [have, need]]
const WEEK = [
  ['early', 'A photo before 8:30 in the morning', 'sun', w => [w.filter(s => s.time && s.time < '08:30').length, 1]],
  ['late', 'A photo in the last light, after 4:30', 'sun', w => [w.filter(s => s.time >= '16:30').length, 1]],
  ['three', 'Photograph 3 different birds', 'camera', w => [uniq(birds(w)), 3]],
  ['five', 'Photograph 5 different birds', 'camera', w => [uniq(birds(w)), 5]],
  ['new', 'A bird you haven\'t photographed before', 'star', (w, old) => { const o = new Set(old.map(s => s.species.toLowerCase())); return [birds(w).filter(s => !o.has(s.species.toLowerCase())).length, 1]; }],
  ['two', 'Photos from 2 different places', 'pin', w => [spots(w), 2]],
  ['wader', '2 kinds of heron, egret or ibis', 'heron', w => [uniq(birds(w).filter(s => is.wader(s.species))), 2]],
  ['raptor', 'A hawk, osprey, eagle or owl', 'eye', w => [birds(w).filter(s => is.raptor(s.species)).length, 1]],
  ['water', 'A duck, coot or gallinule on the water', 'wave', w => [birds(w).filter(s => is.water(s.species)).length, 1]],
  ['song', 'Something small: a warbler, wren or bunting', 'leaf', w => [birds(w).filter(s => is.song(s.species)).length, 1]],
  ['animal', 'An animal that isn\'t a bird', 'paw', w => [w.filter(s => s.kind === 'animal').length, 1]],
  ['scene', 'A sunrise, a moon, a storm or a launch', 'moon', w => [w.filter(s => s.kind === 'other').length, 1]],
  ['pair', 'Two or more of the same bird in one frame', 'heron', w => [birds(w).filter(s => s.count > 1).length, 1]],
];
const weekStart = ds => { const d = parse(ds); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return ymd(d); };
const addDays = (ds, n) => { const d = parse(ds); d.setDate(d.getDate() + n); return ymd(d); };
// The same three for everyone in a given week, never the same kind twice.
function weekPick(start){
  let h = 0; for (const c of start) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const pool = WEEK.slice(), out = [];
  while (out.length < 3){ h = (h * 1103515245 + 12345) >>> 0; const g = pool.splice((h >>> 8) % pool.length, 1)[0];
    if ((g[0] === 'five' && out.some(o => o[0] === 'three')) || (g[0] === 'three' && out.some(o => o[0] === 'five'))) continue; out.push(g); }
  return out;
}
function weekProgress(start, shots){
  const w = within(shots, start, addDays(start, 6)), old = shots.filter(s => s.date < start);
  return weekPick(start).map(g => { const [c, n] = g[3](w, old); return { id: g[0], t: g[1], ic: g[2], c: Math.min(c, n), n, done: c >= n }; });
}

/* ---------- trips ---------- */
function cleanTrip(d){
  if (!d || typeof d.name !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(d.start || '') || !/^\d{4}-\d\d-\d\d$/.test(d.end || '') || !Array.isArray(d.targets)) return null;
  const targets = d.targets.map(t => String(t && t.n || t || '').slice(0, 80)).filter(Boolean).slice(0, 30);
  return targets.length ? { doc: d.id, name: d.name.slice(0, 80) || 'Trip', spot: String(d.spot || ''), start: d.start, end: d.end, targets } : null;
}
const trips = () => C.store.all(COL).map(cleanTrip).filter(Boolean).sort((a, b) => a.start.localeCompare(b.start));
function tripProgress(g, all){
  const p = g.spot && C.spotById(g.spot);
  const xs = within(all, g.start, g.end).filter(s => !p || s.spot === g.spot || s.lat == null || B.miles(s, p) < 20);
  const st = g.targets.map(n => ({ n, st: state(xs, n) })), got = st.filter(t => t.st === 'shot').length;
  return { targets: st, got, done: got === st.length };
}
const when = g => g.start === g.end ? fmtDay(g.start) : B.fmtRange(g);

/* ---------- badges ---------- */
function stats(){
  const all = S(), shots = all.filter(s => s.shot), b = birds(shots), names = new Set(shots.map(s => s.species.toLowerCase()));
  const kind = f => uniq(b.filter(s => f(s.species))), an = shots.filter(s => s.kind === 'animal'), grp = g => uniq(an.filter(s => s.grp === g));
  const scene = re => shots.filter(s => s.kind === 'other' && re.test(s.species)).length;
  const weeks = [...new Set(shots.map(s => weekStart(s.date)))].filter(w => weekProgress(w, shots).every(g => g.done)).length;
  const se = [...new Set(shots.map(s => seasonOf(s.date).id))].map(id => { const s = shots.find(x => seasonOf(x.date).id === id); return seasonProgress(seasonOf(s.date), all).got; });
  return { shots: shots.length, species: uniq(b), kind, an: uniq(an), grp, scene, has: n => names.has(n.toLowerCase()) ? 1 : 0, turtle: an.filter(s => /sea turtle/i.test(s.species)).length,
    places: spots(shots), early: shots.filter(s => s.time && s.time < '07:30').length, nests: C.places().filter(p => p.kind === 'nest').length, weeks,
    tier: n => se.filter(g => g >= n).length, trips: trips().filter(g => tripProgress(g, all).done).length };
}
// [id, name, what it takes, icon, color, stats => [have, need]]
const BADGES = [
  ['first', 'First Frame', 'Photograph your first bird', 'camera', 'sun', s => [s.species, 1]],
  ['b10', 'Ten Feathers', '10 kinds of bird photographed', 'feather', 'sun', s => [s.species, 10]],
  ['b25', 'Field Regular', '25 kinds of bird photographed', 'feather', 'marsh', s => [s.species, 25]],
  ['b50', 'Half a Hundred', '50 kinds of bird photographed', 'feather', 'sky', s => [s.species, 50]],
  ['b100', 'The Hundred', '100 kinds of bird photographed', 'feather', 'rose', s => [s.species, 100]],
  ['wade', 'Wading In', '6 kinds of heron, egret, ibis or stork', 'heron', 'marsh', s => [s.kind(is.wader), 6]],
  ['raptor', 'Sharp Eyes', '5 kinds of raptor', 'eye', 'ember', s => [s.kind(is.raptor), 5]],
  ['duck', 'Water Line', '5 kinds of duck, coot or grebe', 'wave', 'sky', s => [s.kind(is.water), 5]],
  ['song', 'Small and Fast', '5 kinds of warbler or other songbird', 'leaf', 'marsh', s => [s.kind(is.song), 5]],
  ['shore', 'Tideline', '5 kinds of shorebird, gull or tern', 'wave', 'sun', s => [s.kind(is.shore), 5]],
  ['owl', 'Night Shift', 'Photograph an owl', 'moon', 'night', s => [s.kind(is.owl), 1]],
  ['pink', 'Pretty in Pink', 'Photograph a Roseate Spoonbill', 'heron', 'rose', s => [s.has('Roseate Spoonbill'), 1]],
  ['paint', 'All the Colors', 'Photograph a Painted Bunting', 'star', 'rose', s => [s.has('Painted Bunting'), 1]],
  ['gator', 'Keep Your Distance', 'Photograph an alligator', 'paw', 'marsh', s => [s.has('American Alligator'), 1]],
  ['manatee', 'Sea Cow', 'Photograph a manatee', 'wave', 'sky', s => [s.has('West Indian Manatee'), 1]],
  ['turtle', 'Turtle Watch', 'Photograph a sea turtle', 'wave', 'marsh', s => [s.turtle, 1]],
  ['mammal', 'Fur', '4 kinds of mammal', 'paw', 'ember', s => [s.grp('mammal'), 4]],
  ['bug', 'Macro', '4 kinds of butterfly, dragonfly or other bug', 'leaf', 'rose', s => [s.grp('bug'), 4]],
  ['wild', 'Whole Marsh', '12 kinds of animal that aren\'t birds', 'paw', 'night', s => [s.an, 12]],
  ['launch', 'Liftoff', 'Photograph a rocket launch', 'rocket', 'night', s => [s.scene(/launch|rocket/i), 1]],
  ['train', 'Right on Time', 'Photograph a train', 'train', 'ember', s => [s.scene(/train|brightline/i), 1]],
  ['moon', 'Moonrise', 'Photograph the moon', 'moon', 'sky', s => [s.scene(/moon/i), 1]],
  ['dawn', 'Early Light', '10 photos before 7:30 in the morning', 'sun', 'sun', s => [s.early, 10]],
  ['place5', 'Getting Around', 'Photos from 5 different places', 'pin', 'marsh', s => [s.places, 5]],
  ['place15', 'Well Traveled', 'Photos from 15 different places', 'pin', 'ember', s => [s.places, 15]],
  ['nest', 'Nest Keeper', 'Save 3 nests to the map', 'nest', 'sun', s => [s.nests, 3]],
  ['week', 'Good Week', 'Finish all three weekly goals', 'check', 'marsh', s => [s.weeks, 1]],
  ['week8', 'In the Habit', 'Finish 8 good weeks', 'check', 'ember', s => [s.weeks, 8]],
  ['trip', 'Worth the Drive', 'Finish a trip list', 'pin', 'rose', s => [s.trips, 1]],
  ['s4', 'First Light', '4 of 12 in any season', 'sun', 'sun', s => [s.tier(4), 1]],
  ['s8', 'Golden Hour', '8 of 12 in any season', 'sun', 'ember', s => [s.tier(8), 1]],
  ['s12', 'Full Season', 'All 12 in any season', 'sun', 'rose', s => [s.tier(12), 1]],
];
const IC = {
  camera: '<path d="M4 8h3l1.6-2.5h6.8L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.6"/>',
  feather: '<path d="M20 4c-6-.5-12 2.5-12 9.5V16h2.5C17.5 16 20.5 10 20 4zM4 20l9-9M9.5 14.5H14"/>',
  heron: '<path d="M9 21v-5.5M13 21v-5.5M5 15.5c4 .8 9 .5 11-2.5 1.4-2.1-.8-3.6-.8-5.6C15.2 5.7 14.2 4 12.5 4c-1.3 0-2 .9-2 1.9L6 7.5l4.700.3c.3 2.2 2 2.9 1 4.2-1.3 1.7-4.2 1-6.7 3.5z"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3.2"/>',
  wave: '<path d="M2.5 9c2 0 2.5-1.8 4.75-1.8S10 9 12 9s2.5-1.8 4.75-1.8S19.5 9 21.5 9M2.5 13.5c2 0 2.5-1.8 4.75-1.8s2.75 1.8 4.75 1.8 2.5-1.8 4.75-1.8 2.75 1.8 4.75 1.8M2.5 18c2 0 2.5-1.8 4.75-1.8S10 18 12 18s2.5-1.8 4.75-1.8S19.5 18 21.5 18"/>',
  leaf: '<path d="M5 19C4 10 9 4.5 20 4c.5 10-5 16-13 14M5 20c1.5-5 4.5-8.5 9-10.5"/>',
  moon: '<path d="M20 14.5A8.5 8.5 0 1 1 9.5 4 7 7 0 0 0 20 14.5z"/>',
  star: '<path d="m12 3 2.7 5.6 6.100.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  paw: '<ellipse cx="12" cy="16" rx="4.3" ry="3.6"/><circle cx="6" cy="11" r="1.8"/><circle cx="9.7" cy="6.8" r="1.8"/><circle cx="14.3" cy="6.8" r="1.8"/><circle cx="18" cy="11" r="1.8"/>',
  rocket: '<path d="M12 3c3 2.2 4.5 5.3 4.5 9L15 16H9l-1.5-4C7.5 8.3 9 5.2 12 3zM7.5 11 5 14v4l4-2M16.5 11l2.5 3v4l-4-2M12 18.5V21"/><circle cx="12" cy="9.5" r="1.5"/>',
  train: '<rect x="6" y="3.5" width="12" height="13.5" rx="3"/><path d="M6 11h12M8 21l1.5-4M16 21l-1.5-4M9 14h.01M15 14h.01M12 3.5V11"/>',
  sun: '<circle cx="12" cy="13" r="4"/><path d="M12 4.5V6M4.5 13H3M21 13h-1.5M6.3 7.3l1 1M17.7 7.3l-1 1M2.5 20h19"/>',
  pin: '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  nest: '<path d="M3.5 13h17c-.5 4-4 6.5-8.5 6.5S4 17 3.5 13zM8 13c0-2.5 1-4.5 2.3-4.5S12.5 10.5 12.5 13M12 10c.6-1.7 1.5-2.5 2.3-2.5 1.5 0 2.2 2.5 2.2 5.5"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
};
const icon = (k, sz) => '<svg width="' + (sz || 22) + '" height="' + (sz || 22) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + IC[k] + '</svg>';
// A badge looks like a postage stamp's round cousin: a scalloped seal.
const SEAL = (() => { let d = ''; const n = 24; for (let i = 0; i <= n * 2; i++){ const a = i / (n * 2) * 2 * Math.PI, r = i % 2 ? 47 : 43.5; d += (i ? 'L' : 'M') + (50 + r * Math.cos(a)).toFixed(1) + ' ' + (50 + r * Math.sin(a)).toFixed(1); } return d + 'Z'; })();
const seal = (b, on, sz) => '<span class="seal ' + b[4] + (on ? ' on' : '') + '" style="--z:' + (sz || 64) + 'px"><svg viewBox="0 0 100 100" aria-hidden="true"><path d="' + SEAL + '" stroke-linejoin="round"/><circle cx="50" cy="50" r="36"/></svg>' + icon(b[3], Math.round((sz || 64) * .42)) + '</span>';

/* ---------- telling her ---------- */
const KEY = 'ml:badges';
const earnedNow = () => { const s = stats(); return BADGES.filter(b => { const [c, n] = b[5](s); return c >= n; }).map(b => b[0]).concat(trips().filter(g => tripProgress(g, S()).done).map(g => 'trip:' + g.doc)); };
function check(quiet){
  const got = earnedNow(); let seen = null;
  try { seen = JSON.parse(localStorage.getItem(KEY)); } catch(e){}
  const first = !Array.isArray(seen), fresh = first ? [] : got.filter(id => !seen.includes(id));
  // Once told, never told again, even if a sighting is later removed and added back.
  try { localStorage.setItem(KEY, JSON.stringify([...new Set((first ? [] : seen).concat(got))])); } catch(e){}
  const show = fresh.filter(id => !id.startsWith('trip:'));
  if (quiet || !show.length) return false;
  const b = BADGES.find(x => x[0] === show[0]);
  const el = document.createElement('div'); el.className = 'lifer unlock2'; el.setAttribute('role', 'status');
  el.innerHTML = '<div class="lcard">' + seal(b, true, 132) + '<div class="lnew">New badge</div><div class="lname">' + esc(b[1]) + '</div><div class="ldesc">' + esc(b[2]) + '</div>' +
    (show.length > 1 ? '<div class="ldesc">and ' + (show.length - 1) + ' more on your Goals page</div>' : '') + '</div>';
  document.body.appendChild(el); requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
  const done = () => { el.classList.remove('on'); setTimeout(() => el.remove(), 500); };
  el.onclick = done; setTimeout(done, 4200);
  return true;
}
// After she logs something: say which list it counted for, then any new badge.
function after(rec, wait){
  setTimeout(() => {
    if (check()) return;
    if (!rec.shot) return;
    const all = S(), k = rec.species.toLowerCase(), se = seasonOf(rec.date), hit = xs => xs.some(n => n.toLowerCase() === k);
    const g = trips().find(g => hit(g.targets) && rec.date >= g.start && rec.date <= g.end);
    if (g){ const p = tripProgress(g, all); return toast(g.name + ': ' + p.got + ' of ' + g.targets.length); }
    if (hit(se.x)) toast(rec.species + ': ' + seasonProgress(se, all).got + ' of 12 for ' + se.t.toLowerCase());
  }, wait || 0);
}

/* ---------- the page ---------- */
// The marsh at the top of the page, in the season's light.
const reeds = (() => { let s = ''; for (let i = 0; i < 34; i++){ const x = i * 11.5 + (i * 37 % 9), h = 26 + (i * 53 % 34), b = (i * 29 % 13) - 6; s += '<path d="M' + x + ' 130Q' + x + ' ' + (130 - h * .6) + ' ' + (x + b) + ' ' + (130 - h) + '"/>'; if (i % 4 === 1) s += '<ellipse cx="' + (x + b) + '" cy="' + (126 - h) + '" rx="2" ry="7"/>'; } return s; })();
const scene = k => '<svg class="scn ' + k + '" viewBox="0 0 375 130" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><circle class="sun" cx="292" cy="64" r="25"/><path class="hill" d="M0 92c50-14 90-4 140-9s90-15 140-7 70 4 95 1v53H0z"/><path class="wtr" d="M0 104h375v26H0z"/><g class="fly"><path d="M70 40q7-6 12 0q6-6 13 0M98 52q5-4 9 0q4-4 9 0M52 56q4-3 7 0q3-3 7 0"/></g><g class="reed">' + reeds + '</g></svg>';
const target = (t, sub) => { const b = window.MLSight.infoOf(t.n);
  return '<button class="tgt ' + t.st + '" data-sp="' + esc(t.n) + '">' + window.MLSight.pic(b && b.photo) + (t.st === 'shot' ? '<span class="stamp">' + icon('check', 16) + '</span>' : t.st === 'seen' ? '<span class="stamp seen">' + icon('eye', 14) + '</span>' : '') +
    '<b>' + esc(t.n) + '</b></button>'; };
function render(){
  const el = $('#goals'); if (!el) return;
  const all = S(), shots = all.filter(s => s.shot), se = seasonOf(TODAY), sp = seasonProgress(se, all), ws = weekStart(TODAY), wk = weekProgress(ws, shots);
  const st = stats(), got = new Set(BADGES.filter(b => { const [c, n] = b[5](st); return c >= n; }).map(b => b[0]));
  const left = Math.round((parse(se.end) - parse(TODAY)) / 864e5), T = trips();
  const live = T.filter(g => g.end >= TODAY), past = T.filter(g => g.end < TODAY).reverse().slice(0, 4);
  const planned = C.plans().filter(p => p.date >= TODAY && p.spot && C.spotById(p.spot) && !live.some(g => g.spot === p.spot && p.date >= g.start && p.date <= g.end)).sort((a, b) => a.date.localeCompare(b.date))[0];
  const tcard = g => { const p = tripProgress(g, all); return '<button class="trip' + (p.done ? ' done' : '') + '" data-trip="' + esc(g.doc) + '"><span class="tphotos">' + p.targets.slice(0, 4).map(t => '<i class="' + t.st + '">' + window.MLSight.pic((window.MLSight.infoOf(t.n) || {}).photo, 'square') + '</i>').join('') + '</span>' +
    '<span class="tx"><span class="t">' + esc(g.name) + '</span><span class="s">' + when(g) + (g.start > TODAY ? '' : g.end < TODAY ? '' : ' · on now') + '</span></span><span class="tc"><b>' + p.got + '</b>/' + g.targets.length + '</span></button>'; };
  el.innerHTML =
    '<div class="phead"><h1>Goals</h1><button class="round" id="backup" aria-label="Backup and sharing"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M7 18.5h10.5a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.4 9.1 4.7 4.7 0 0 0 7 18.5z"/></svg></button></div>' +
    '<div class="season ' + se.k + '">' + scene(se.k) + '<div class="stx"><span class="k">' + esc(se.title) + '</span><div class="num"><b data-count="' + sp.got + '">' + sp.got + '</b><span>of 12 photographed</span></div>' +
      '<div class="pips">' + sp.targets.slice().sort((a, b) => (b.st === 'shot') - (a.st === 'shot')).map((t, i) => '<i class="' + (t.st === 'shot' ? 'on' : '') + (i === 3 || i === 7 ? ' mark' : '') + '" style="--i:' + i + '"></i>').join('') + '</div>' +
      '<p>' + (sp.next ? (sp.next[0] - sp.got) + ' more for <b>' + sp.next[1] + '</b>' : '<b>Full Season.</b> All twelve') + ' · ' + (left > 0 ? left + ' days left' : 'last day') + '</p></div></div>' +
    '<p class="sline">' + esc(se.line) + '</p>' +
    '<div class="tgrid">' + sp.targets.map(t => target(t)).join('') + '</div>' +
    '<div class="sec"><h3>This week<span class="cnt">' + wk.filter(g => g.done).length + ' of 3</span></h3><div class="list">' + wk.map(g =>
      '<div class="row wk' + (g.done ? ' done' : '') + '"><span class="wi">' + icon(g.done ? 'check' : g.ic, 20) + '</span><span class="tx"><span class="t">' + esc(g.t) + '</span></span><span class="dt">' + (g.n > 1 || g.done ? (g.done ? 'Done' : g.c + ' of ' + g.n) : '') + '</span></div>').join('') + '</div><div class="note">Three new ones every Monday.</div></div>' +
    '<div class="sec"><h3>Trips</h3>' + live.map(tcard).join('') +
      (planned ? '<button class="trip sugg" id="tplan"><span class="wi">' + icon('pin', 20) + '</span><span class="tx"><span class="t">' + esc(C.spotById(planned.spot).name) + '</span><span class="s">You\'re going ' + fmtDay(planned.date) + '. Pick what to photograph.</span></span></button>' : '') +
      (!live.length && !planned ? '<div class="empty">Going somewhere? Make a list of what to photograph there, picked from what people are seeing now.</div>' : '') +
      '<button class="btn" id="tnew">New trip list</button>' + (past.length ? '<div class="grp">Past trips</div>' + past.map(tcard).join('') : '') + '</div>' +
    '<div class="sec"><h3>Badges<span class="cnt">' + got.size + ' of ' + BADGES.length + '</span></h3><div class="badges">' +
      BADGES.slice().sort((a, b) => got.has(b[0]) - got.has(a[0])).map(b => { const [c, n] = b[5](st), on = got.has(b[0]);
        return '<button class="badge' + (on ? ' on' : '') + '" data-b="' + b[0] + '">' + seal(b, on) + '<b>' + esc(b[1]) + '</b><small>' + (on ? 'Earned' : n > 1 ? Math.min(c, n) + ' of ' + n : 'Not yet') + '</small></button>'; }).join('') + '</div></div>';
  el.querySelector('#backup').onclick = C.openData;
  el.querySelector('#tnew').onclick = () => openTrip({});
  const tp = el.querySelector('#tplan'); if (tp) tp.onclick = () => openTrip({ spot: planned.spot, start: planned.date, end: planned.date });
  el.querySelectorAll('[data-sp]').forEach(b => b.onclick = () => window.MLSight.openSpecies(b.dataset.sp));
  el.querySelectorAll('[data-trip]').forEach(b => b.onclick = () => showTrip(b.dataset.trip));
  el.querySelectorAll('[data-b]').forEach(b => b.onclick = () => openBadge(b.dataset.b));
}
function openBadge(id){
  const b = BADGES.find(x => x[0] === id), [c, n] = b[5](stats()), on = c >= n;
  B.sheet.open('<div class="shead"><div style="flex:1"></div>' + B.X + '</div><div class="bdetail">' + seal(b, on, 148) + '<h2>' + esc(b[1]) + '</h2><p>' + esc(b[2]) + '</p>' +
    (on ? '<span class="badge2">Earned</span>' : '<div class="meter"><i style="width:' + Math.round(Math.min(c, n) / n * 100) + '%"></i></div><p class="small">' + Math.min(c, n) + ' of ' + n + '</p>') + '</div>');
}

/* ---------- a trip list ---------- */
function showTrip(doc){
  const g = trips().find(x => x.doc === doc); if (!g) return;
  const p = tripProgress(g, S()), s = g.spot && C.spotById(g.spot);
  B.sheet.open('<div class="shead"><div style="flex:1"><h2>' + esc(g.name) + '</h2><div class="meta">' + when(g) + (s && s.name !== g.name ? ' · ' + esc(s.name) : '') + '</div></div>' + B.X + '</div>' +
    '<div class="meter big"><i style="width:' + Math.round(p.got / g.targets.length * 100) + '%"></i></div><p class="p" style="margin-top:8px">' + (p.done ? '<b>You got them all.</b>' : '<b>' + p.got + ' of ' + g.targets.length + '</b> photographed') + '</p>' +
    '<div class="tgrid">' + p.targets.map(t => target(t)).join('') + '</div>' +
    (s ? '<div class="acts"><button class="btn" id="gmap">Show on map</button><a class="btn" href="' + B.directions(s.lat, s.lon, s.mine ? null : s.name + ', ' + s.area) + '" target="_blank" rel="noopener">Directions</a></div>' : '') +
    '<div class="acts"><button class="btn" id="ged">Edit</button><button class="btn warn" id="grm">Remove</button></div>',
    b => {
      b.querySelectorAll('[data-sp]').forEach(x => x.onclick = () => window.MLSight.openSpecies(x.dataset.sp));
      const m = b.querySelector('#gmap'); if (m) m.onclick = () => { B.sheet.close(); B.tabs.go('mapview'); setTimeout(() => C.openSpot(s.id, true), 300); };
      b.querySelector('#ged').onclick = () => openTrip(g);
      b.querySelector('#grm').onclick = () => { B.sheet.close(); B.removeWithUndo(C.store, COL, g.doc, 'Trip list'); };
    });
}
// What's worth going after there: reported lately and not photographed yet first, then the less common.
function ideas(s, start){
  const have = new Set(S().filter(x => x.shot).map(x => x.species.toLowerCase())), m = +start.slice(5, 7) - 1, L = window.MLSight;
  const rep = s ? L.reported(s, 6) : [], home = !s || B.miles(C.HOME, s) < 60;
  const local = L.BIRDS.filter(b => b.m[m] >= 5 && b.recs >= 60).sort((a, b) => b.recs * b.m[m] - a.recs * a.m[m]).slice(0, 40).map(b => ({ n: b.n }));
  const names = [], add = xs => xs.forEach(o => { if (!names.includes(o.n)) names.push(o.n); });
  const draw = n => { const b = L.birdOf(n); return (have.has(n.toLowerCase()) ? 100 : 0) + (b ? (b.photo ? 0 : 20) + Math.abs(Math.log10(b.recs + 1) - 2.6) * 10 : 14) - (is.wader(n) || is.raptor(n) ? 6 : 0); };
  add(rep.slice().sort((a, b) => draw(a.n) - draw(b.n)).slice(0, 24));
  if (names.length < 12 && home) add(local);
  return { names: names.slice(0, 24).concat(['American Alligator'].filter(n => home && !names.includes(n))), live: rep.length > 0 };
}
function openTrip(init){
  const g = { doc: init.doc || null, name: init.name || '', spot: init.spot || '', start: init.start || B.nextSaturday(), end: init.end || init.start || B.nextSaturday() };
  const on = new Set(init.targets || []); let touched = !!init.doc, shown = [];
  const spotsBy = C.allSpots().filter(s => s.kind !== 'food' && s.kind !== 'train').sort((a, b) => B.miles(C.HOME, a) - B.miles(C.HOME, b));
  B.sheet.open('<div class="shead"><h2>' + (g.doc ? 'Edit trip list' : 'New trip list') + '</h2>' + B.X + '</div>' +
    '<label class="field"><span>Where</span><select id="gs"><option value="">Anywhere</option>' + spotsBy.map(s => '<option value="' + esc(s.id) + '"' + (s.id === g.spot ? ' selected' : '') + '>' + esc(s.name) + '</option>').join('') + '</select></label>' +
    '<div class="frow"><label class="field"><span>From</span><input type="date" id="ga" value="' + g.start + '"></label><label class="field"><span>To</span><input type="date" id="gb" value="' + g.end + '"></label></div>' +
    '<label class="field"><span>Name (optional)</span><input id="gn" value="' + esc(g.name) + '" placeholder="Merritt Island weekend"></label>' +
    '<div class="field"><span id="gh">What to photograph</span><div class="tgrid picks" id="gt"></div></div>' +
    '<div class="addrow"><input id="gx" placeholder="Add your own" autocapitalize="words" list="gxl"><button class="btn small" id="gxa">Add</button></div><datalist id="gxl">' + window.MLSight.BIRDS.slice(0, 200).concat(window.MLSight.ANIMALS).map(b => '<option value="' + esc(b.n) + '">').join('') + '</datalist>' +
    '<div class="acts stick"><button class="btn pri" id="gsave"></button></div>',
    b => {
      const q = s => b.querySelector(s);
      const count = () => q('#gsave').textContent = on.size ? 'Save ' + on.size + ' to photograph' : 'Pick at least one';
      const paint = () => {
        q('#gt').innerHTML = shown.map(n => { const i = window.MLSight.infoOf(n); return '<button class="tgt pickable' + (on.has(n) ? ' shot' : '') + '" data-n="' + esc(n) + '" aria-pressed="' + on.has(n) + '">' + window.MLSight.pic(i && i.photo) + '<span class="stamp">' + icon('check', 16) + '</span><b>' + esc(n) + '</b></button>'; }).join('');
        q('#gt').querySelectorAll('[data-n]').forEach(x => x.onclick = () => { const n = x.dataset.n; touched = true; if (on.has(n)) on.delete(n); else if (on.size < 30) on.add(n); else return toast('30 is the most'); x.classList.toggle('shot', on.has(n)); x.setAttribute('aria-pressed', on.has(n)); count(); });
        count();
      };
      const fill = async () => {
        await window.MLSight.ebirdReady; if (!document.body.contains(q('#gt'))) return;
        const s = g.spot && C.spotById(g.spot), it = ideas(s, g.start);
        if (!touched){ on.clear(); it.names.slice(0, 6).forEach(n => on.add(n)); }
        shown = [...on, ...it.names.filter(n => !on.has(n))];
        q('#gh').textContent = it.live ? 'What to photograph, from eBird reports there these two weeks' : 'What to photograph';
        paint();
      };
      q('#gs').onchange = () => { g.spot = q('#gs').value; fill(); };
      q('#ga').onchange = () => { g.start = q('#ga').value || g.start; if (q('#gb').value < g.start) q('#gb').value = g.end = g.start; fill(); };
      q('#gb').onchange = () => { g.end = q('#gb').value || g.start; };
      const own = () => { const v = q('#gx').value.trim().slice(0, 80); if (!v) return; const i = window.MLSight.infoOf(v), n = i ? i.n : v; touched = true; if (on.size < 30) on.add(n); if (!shown.includes(n)) shown.unshift(n); q('#gx').value = ''; paint(); };
      q('#gxa').onclick = own; q('#gx').onkeydown = e => { if (e.key === 'Enter'){ e.preventDefault(); own(); } };
      q('#gsave').onclick = () => {
        g.start = q('#ga').value; g.end = q('#gb').value || g.start;
        if (!g.start) return toast('Pick the days');
        if (g.end < g.start) return toast('The last day is before the first');
        if (!on.size) return toast('Pick at least one to photograph');
        const s = g.spot && C.spotById(g.spot), name = q('#gn').value.trim() || (s ? s.short || s.name : 'Trip');
        const id = C.store.put(COL, g.doc, { name: name.slice(0, 80), spot: g.spot, spotName: s ? s.name : '', start: g.start, end: g.end, targets: [...on], ...(g.doc ? {} : { created: Date.now() }) });
        if (id){ B.sheet.close(); B.tabs.go('goals'); toast(g.doc ? 'Saved' : 'Trip list ready'); check(true); }
      };
      fill();
    });
}

window.MLGoals = { init(ctx){ C = ctx; check(true); C.store.onChange(() => { if (B.tabs.current() === 'goals') render(); }); }, render, after, openTrip, showTrip, _test: { SEASONS, WEEK, BADGES, seasonOf, weekPick, weekStart, stats } };
})();
