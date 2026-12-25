// Marsh Light: sightings and her life list.
// Every sighting is saved with its place, time and the weather at that place and hour,
// so later we can see what conditions bring the birds. Species names come from
// Palm Beach County iNaturalist records (birds.js), with iNaturalist search online for anything else.
(function(){
const B = window.Base, { $, esc, MS, MF, ymd, fmtDay, toast } = B;
let C; // context from app.js: { store, allSpots, spotById, openSpot, HOME }
const COL = 'sightings';
const BIRDS = (window.BIRDS || []).map(r => ({ n: r[0], sci: r[1], id: r[2], recs: r[3], m: String(r[4] || '').split('').map(Number), photo: r[5], credit: r[6] }));
const byName = new Map(BIRDS.map(b => [b.n.toLowerCase(), b]));
const birdOf = name => byName.get(String(name || '').toLowerCase()) || null;
// Animals that aren't birds, and the other things she shoots.
const ANIMALS = (window.ANIMALS || []).map(a => ({ n: a[0], sci: a[1], grp: a[2], id: a[3], photo: a[4], credit: a[5], animal: true }));
const aName = new Map(ANIMALS.map(a => [a.n.toLowerCase(), a]));
const animalOf = name => aName.get(String(name || '').toLowerCase()) || null;
const infoOf = name => birdOf(name) || animalOf(name);
const SCENES = ['Rocket launch', 'Train', 'Sunrise', 'Sunset', 'Moon', 'Storm', 'Wildflowers', 'Landscape'];
const GRP = { Mammalia: 'mammal', Reptilia: 'reptile', Amphibia: 'frog', Insecta: 'bug', Arachnida: 'bug', Actinopterygii: 'sea', Mollusca: 'sea', Animalia: 'sea' };
const KIND = { bird: ['Bird', 'Start typing: spoonbill'], animal: ['Animal', 'Alligator, manatee, butterfly'], other: ['What did you shoot?', 'Rocket launch, train, sunrise'] };
const small = (u, size) => String(u || '').replace('/medium.', '/' + (size || 'small') + '.');
const CUR_M = new Date().getMonth();
// Migration from the month pattern (0-9 per month, 9 = its best month).
// Arriving: here this month, absent the two months before. Leaving: here now, gone within two months.
const COMMON = BIRDS.filter(b => b.recs >= 25);
const arrivingIn = m => COMMON.filter(b => b.m[m] >= 3 && b.m[(m + 11) % 12] === 0 && b.m[(m + 10) % 12] <= 1);
const leavingAfter = m => COMMON.filter(b => b.m[m] >= 3 && b.m[(m + 1) % 12] <= 1 && b.m[(m + 2) % 12] === 0);

/* ---------- data ---------- */
function clean(d){
  if (!d || typeof d.species !== 'string' || !d.species.trim() || typeof d.date !== 'string') return null;
  return { doc: d.id, species: d.species.trim().slice(0, 120), sci: String(d.sci || '').slice(0, 120), count: Math.max(1, Math.min(9999, +d.count || 1)),
    spot: String(d.spot || ''), spotName: String(d.spotName || '').slice(0, 120), lat: +d.lat || null, lon: +d.lon || null,
    kind: KIND[d.kind] ? d.kind : 'bird', grp: String(d.grp || '').slice(0, 20), shot: d.shot === true, // older sightings are birds with no photo mark
    date: d.date, time: typeof d.time === 'string' ? d.time : '', note: String(d.note || '').slice(0, 1000), wx: d.wx && typeof d.wx === 'object' ? d.wx : null, created: +d.created || 0 };
}
const all = () => C.store.all(COL).map(clean).filter(Boolean).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
// Life list: one entry per species, with the first time she saw it.
function lifeList(kind = 'bird'){
  const m = new Map();
  all().filter(s => s.kind === kind).reverse().forEach(s => {
    const k = s.species.toLowerCase();
    if (!m.has(k)) m.set(k, { species: s.species, sci: s.sci, first: s, n: 0, birds: 0, shot: false });
    const e = m.get(k); e.n++; e.birds += s.count; e.shot = e.shot || s.shot; e.last = s;
  });
  return [...m.values()].sort((a, b) => (b.first.date + b.first.time).localeCompare(a.first.date + a.first.time));
}
const onList = name => lifeList().some(e => e.species.toLowerCase() === String(name).toLowerCase());
const placeName = s => { const p = s.spot && C.spotById(s.spot); return p ? (p.short || p.name) : s.spotName || 'Somewhere else'; };

/* ---------- weather at the time and place of a sighting ---------- */
const WX = { 0:'Clear', 1:'Mostly clear', 2:'Partly cloudy', 3:'Cloudy', 45:'Fog', 48:'Fog', 51:'Drizzle', 53:'Drizzle', 55:'Drizzle', 61:'Light rain', 63:'Rain', 65:'Heavy rain', 80:'Showers', 81:'Showers', 82:'Downpours', 95:'Storms', 96:'Storms', 99:'Storms' };
async function weatherAt(lat, lon, date, time){
  if (lat == null || lon == null) return null;
  const days = Math.round((B.parse(date) - B.parse(B.today())) / 864e5);
  if (days > 15) return null;
  const host = days < -80 ? 'https://archive-api.open-meteo.com/v1/archive' : 'https://api.open-meteo.com/v1/forecast';
  try {
    const r = await fetch(host + '?latitude=' + lat + '&longitude=' + lon + '&hourly=temperature_2m,wind_speed_10m,wind_direction_10m,cloud_cover,precipitation,weather_code,pressure_msl' +
      '&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch&timezone=auto&start_date=' + date + '&end_date=' + date);
    const j = await r.json(), H = j.hourly; if (!H || !H.time) return null;
    const h = Math.min(23, Math.max(0, parseInt((time || '12').slice(0, 2), 10) || 12));
    return { t: Math.round(H.temperature_2m[h]), wind: Math.round(H.wind_speed_10m[h]), dir: H.wind_direction_10m[h], cloud: H.cloud_cover[h],
      rain: H.precipitation[h], code: H.weather_code[h], label: WX[H.weather_code[h]] || '', hpa: Math.round(H.pressure_msl[h]), at: h };
  } catch(e){ return null; }
}
const wxLine = w => w ? [w.t != null ? w.t + '°' : '', w.label, w.wind != null ? 'wind ' + w.wind + ' mph' : ''].filter(Boolean).join(' · ') : '';

/* ---------- photo cards ---------- */
// A photo from the web, with a quiet placeholder behind it for when there's no signal.
const pic = (u, size) => '<span class="pic">' + (u ? '<img src="' + esc(small(u, size)) + '" alt="" loading="lazy" decoding="async" onerror="this.remove()">' : '') + '</span>';
const LEVEL = b => b.recs == null ? '' : b.recs >= 700 ? 'Common' : b.recs >= 200 ? 'Less common' : 'Rare';
const bcard = (n, have, sub) => { const b = infoOf(n); return '<button class="bcard' + (have ? ' have' : '') + '" data-sp="' + esc(n) + '">' + pic(b && b.photo) + '<span class="bn">' + esc(n) + '</span>' + (sub ? '<span class="bs">' + sub + '</span>' : '') + '</button>'; };
const strip = cards => '<div class="strip">' + cards.join('') + '</div>';

/* ---------- news ---------- */
const newsStrip = () => B.news && B.news.all().length ? '<div class="sec"><h3>Field news<button class="nmore" id="nall">See all</button></h3>' + strip(B.news.mix(8).map(x => B.news.card(x, 'tile'))) + '</div>' : '';
function openNews(cat){
  B.sheet.open('<div class="shead"><div style="flex:1"><h2>Field news</h2><div class="meta">Birds, wild Florida, launches and photography</div></div>' + B.X + '</div><div id="nfeed"></div>', b => {
    B.news.view(b.querySelector('#nfeed'), { state: { cat } });
  });
}

/* ---------- Subjects page: birds, wildlife, scenic light and launches, with goals and news under All ---------- */
let query = '', kind = 'all';
const KINDS = [['all', 'All'], ['bird', 'Birds'], ['wild', 'Wildlife'], ['scene', 'Scenic'], ['launch', 'Launches']];
const sg = d => '<svg viewBox="0 0 120 120" aria-hidden="true">' + d + '</svg>';
const ART = {
  shore: sg('<circle cx="60" cy="70" r="26" fill="var(--gold)"/><path d="M0 70h120" stroke="currentColor" stroke-width="2.5"/><path d="M20 64h80M30 64v18M50 64v18M70 64v18M90 64v18" stroke="currentColor" stroke-width="3.5"/>'),
  lagoon: sg('<path d="M0 58q30-10 60 0t60 0V120H0z" fill="currentColor" opacity=".9"/><path d="M80 30l14 28H66z" fill="currentColor"/><circle cx="30" cy="34" r="8" fill="var(--gold)"/>'),
  cypress: sg('<path d="M30 90V40M30 50l-10 6M30 58l10-6M62 90V30M62 42l-12 8M62 52l12-8M94 90V48M94 58l-8 6" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path d="M0 92h120" stroke="currentColor" stroke-width="3"/><circle cx="84" cy="30" r="9" fill="var(--gold)"/>'),
  launch: sg('<path d="M20 110C40 80 58 46 74 14" stroke="var(--gold)" stroke-width="3" fill="none" stroke-dasharray="1 7" stroke-linecap="round"/><path d="M74 14l5 3-3 9-6-3z" fill="#fff"/><circle cx="96" cy="22" r="1.4" fill="#fff"/><circle cx="16" cy="30" r="1" fill="#fff"/><circle cx="40" cy="18" r="1.2" fill="#fff"/><path d="M0 104h120" stroke="#fff" stroke-width="1.5" opacity=".4"/>')
};
// Scenic light at real places, with today's (or tomorrow's) real times. What: which light suits the place.
const VISTAS = [['macarthur', 'shore', 'rise', 'over the ocean'], ['snook', 'lagoon', 'blue', 'across the lagoon'], ['lox', 'cypress', 'gold', 'on the marsh'], ['grassy', 'cypress', 'fog', 'on the water'], ['jds', 'shore', 'gold', 'on the river']];
const WILD = [['mammal', 'Mammals'], ['reptile', 'Reptiles'], ['frog', 'Frogs'], ['sea', 'In the water'], ['bug', 'Butterflies and bugs']];
function sceneRows(n){
  const now = Date.now(), t = ms => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return VISTAS.map(([id, art, what, tail]) => {
    const s = C.spotById(id); if (!s) return '';
    const at = d => { const x = B.weather.sun(B.ymd(new Date(now + d * 864e5)), s.lat, s.lon); return x && (what === 'rise' ? [x.rise, 'Sunrise'] : what === 'blue' ? [x.rise - 28 * 6e4, 'Blue hour'] : what === 'fog' ? [x.rise + 10 * 6e4, 'First light'] : [x.set - 36e5, 'Golden light']); };
    let d = 0, x = at(0); if (x && x[0] < now){ d = 1; x = at(1); } if (!x) return '';
    const when = new Date(x[0]), w = B.wx.get(when.getHours() + when.getMinutes() / 60, d);
    return '<button class="row srow" data-scene="' + esc(id) + '"><span class="art">' + ART[art] + '</span><span class="tx"><span class="t">' + esc(s.short || s.name) + '</span><br><span class="s">' + x[1] + ' ' + (d ? 'tomorrow ' : '') + t(x[0]) + ' ' + tail + (w.rain >= 30 ? ' · ' + w.rain + '% rain' : '') + '</span></span></button>';
  }).filter(Boolean).slice(0, n).join('');
}
function launchCard(l){
  return '<button class="launch" data-launch="' + esc(l.id) + '"><span class="lsky">' + ART.launch + '</span><span class="lt"><small>Next launch from the Cape</small><b>' + esc(l.name) + '</b><span>' + esc(window.MLLaunch.whenLine(l)) + '</span></span></button>';
}
function render(){
  const el = $('#birds'); if (!el) return;
  const life = lifeList(), sights = all(), year = String(new Date().getFullYear()), on = k => kind === k || kind === 'all', only = k => kind === k;
  const yr = new Set(sights.filter(s => s.kind === 'bird' && s.date.startsWith(year)).map(s => s.species.toLowerCase())).size;
  const animals = lifeList('animal'), others = lifeList('other'), shots = new Set(sights.filter(s => s.shot).map(s => s.species.toLowerCase())).size;
  const have = new Set(life.concat(animals).map(e => e.species.toLowerCase()));
  // Migration this month, from the county records: arriving, leaving soon, and worth looking for.
  const arriving = arrivingIn(CUR_M).slice(0, 10), leaving = leavingAfter(CUR_M).slice(0, 10);
  const lookFor = COMMON.filter(b => b.m[CUR_M] >= 6 && !have.has(b.n.toLowerCase())).sort((a, b) => b.recs - a.recs).slice(0, 10);
  const chip = b => bcard(b.n, have.has(b.n.toLowerCase()), LEVEL(b));
  const q = query.trim().toLowerCase(), listed = q && only('bird') ? life.filter(e => e.species.toLowerCase().includes(q)) : life;
  const shown = only('bird') ? listed : life.slice(0, 6);
  const more = (k, n) => kind === 'all' ? '<button class="nmore" data-kind="' + k + '">See all' + (n ? ' ' + n : '') + '</button>' : '';
  const line = (e, s) => '<button class="row lrow" data-sp="' + esc(e.species) + '">' + pic((infoOf(e.species) || {}).photo, 'square') + '<span class="tx"><span class="t">' + esc(e.species) + '</span>' + (e.shot ? camIcon : '') + '<br><span class="s">' + s + '</span></span><span class="dt">' + (e.n > 1 ? e.n + 'x' : '') + '</span></button>';
  const last = e => fmtDay(e.last.date) + ' · ' + esc(placeName(e.last));
  const own = (xs, t) => xs.length ? '<div class="sec"><h3>' + t + '<span class="cnt">' + xs.length + '</span></h3><div class="list">' + xs.map(e => line(e, last(e))).join('') + '</div></div>' : '';
  const L = window.MLLaunch, ups = L ? L.upcoming() : [], byName = n => ANIMALS.find(a => a.n === n);
  const mix = ['American Alligator', 'West Indian Manatee', 'River Otter', 'Gopher Tortoise', 'Bottlenose Dolphin', 'Green Iguana', 'Bobcat', 'Zebra Longwing'].map(byName).filter(Boolean);
  const wcard = a => bcard(a.n, have.has(a.n.toLowerCase()), have.has(a.n.toLowerCase()) ? 'On your list' : '');
  const birds = '<div class="sec"><h3>Birds in ' + MF[CUR_M] + more('bird') + '</h3>' +
      (lookFor.length ? '<div class="grp">Here now, not on your list yet</div>' + strip(lookFor.map(chip)) : '') +
      (only('bird') && arriving.length ? '<div class="grp">Arriving</div>' + strip(arriving.map(chip)) : '') +
      (only('bird') && leaving.length ? '<div class="grp">Leaving soon</div>' + strip(leaving.map(chip)) : '') +
      (only('bird') ? '<div class="note" style="margin-top:8px">From Palm Beach County records on iNaturalist.</div>' : '') + '</div>';
  const list = '<div class="sec"><h3>Your life list' + (life.length > 6 ? more('bird', life.length) : '') + '</h3>' +
      (only('bird') && life.length > 6 ? '<input class="bsearch" id="bq" type="search" placeholder="Find a bird" value="' + esc(query) + '">' : '') +
      (life.length ? '<div class="list">' + shown.map(e => line(e, 'First seen ' + fmtDay(e.first.date) + ' · ' + esc(placeName(e.first)))).join('') + (shown.length ? '' : '<div class="empty">No match.</div>') + '</div>'
        : '<div class="empty">Every bird you log goes here. The first one starts your life list.</div>') + '</div>';
  const wild = kind === 'all' ? '<div class="sec"><h3>Wildlife' + more('wild') + '</h3>' + strip(mix.map(wcard)) + '</div>'
    : own(animals, 'Seen so far') + WILD.map(([g, t]) => '<div class="sec"><h3>' + t + '</h3>' + strip(ANIMALS.filter(a => a.grp === g).map(wcard)) + '</div>').join('');
  const scene = '<div class="sec"><h3>Scenic light' + more('scene') + '</h3><div class="list">' + sceneRows(kind === 'all' ? 3 : 9) + '</div></div>' + (only('scene') ? own(others, 'Also logged') : '');
  const rockets = !ups.length ? (only('launch') ? '<div class="empty">No launches listed right now. The list updates every day.</div>' : '') :
    launchCard(ups[0]) + (only('launch') && ups.length > 1 ? '<div class="sec"><h3>Coming up</h3><div class="list">' + ups.slice(1).map(L.row).join('') + '</div><div class="note">' + L.checked() + 'Times slip often. Check again the night before.</div></div>' : '');
  el.innerHTML =
    '<div class="phead"><h1>Subjects</h1><button class="round" id="backup" aria-label="Backup and sharing"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M7 18.5h10.5a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.4 9.1 4.7 4.7 0 0 0 7 18.5z"/></svg></button></div>' +
    '<div class="kinds" role="group" aria-label="Show">' + KINDS.map(([k, n]) => '<button class="kind' + (k === kind ? ' on' : '') + '" data-kind="' + k + '" aria-pressed="' + (k === kind) + '">' + n + '</button>').join('') + '</div>' +
    (kind === 'all' || kind === 'bird' ? '<div class="bhead"><div><div class="bbig">' + life.length + '</div><div class="bsub">' + (life.length === 1 ? 'bird' : 'birds') + ' on your life list</div></div>' +
      '<div class="bstat"><b>' + sights.length + '</b> sighting' + (sights.length === 1 ? '' : 's') + '<br><b>' + shots + '</b> photographed<br><b>' + yr + '</b> in ' + year + '</div></div>' +
    '<button class="idcta" id="bid"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l1.6-2.5h6.8L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.6"/></svg><span><b>Identify a bird</b><small>From a photo, even with no signal</small></span></button>' : '') +
    (kind === 'launch' ? '' : '<button class="btn blog" id="blog">Log a sighting</button>') +
    (kind === 'all' ? list + '<div id="goals"></div>' : '') +
    (on('launch') ? rockets : '') + (on('bird') ? birds : '') + (only('bird') ? list : '') + (on('wild') ? wild : '') + (on('scene') ? scene : '') +
    (kind === 'all' ? newsStrip() : '');
  const nall = el.querySelector('#nall'); if (nall) nall.onclick = () => openNews('all');
  const lg = el.querySelector('#blog'); if (lg) lg.onclick = () => openForm({});
  const id = el.querySelector('#bid'); if (id) id.onclick = () => window.MLId.pickPhoto();
  el.querySelector('#backup').onclick = () => C.openData();
  el.querySelectorAll('[data-sp]').forEach(b => b.onclick = () => openSpecies(b.dataset.sp));
  el.querySelectorAll('[data-kind]').forEach(b => b.onclick = () => show(b.dataset.kind));
  el.querySelectorAll('[data-scene]').forEach(b => b.onclick = () => C.openSpot(b.dataset.scene));
  if (L) L.bind(el);
  if (kind === 'all' && window.MLGoals) window.MLGoals.render();
  const bq = el.querySelector('#bq');
  if (bq) bq.oninput = () => { query = bq.value; const pos = bq.selectionStart; render(); const n = $('#bq'); n.focus(); n.setSelectionRange(pos, pos); };
}
// Change the filter. to: an element to scroll to, so Goals can be opened straight.
function show(k, to){
  kind = k; if (B.tabs.current() !== 'birds') B.tabs.go('birds'); else render();
  const el = $('#birds'), t = to && el.querySelector(to); el.scrollTop = t ? t.offsetTop - 70 : 0;
  const row = el.querySelector('.kinds'), c = el.querySelector('.kind.on'); if (row && c) row.scrollLeft = c.offsetLeft - 60;
}

// For the calendar: who arrives and who leaves around home in month m (0-11).
function migration(m){
  const arr = arrivingIn(m).slice(0, 12), lv = leavingAfter(m).slice(0, 12);
  if (!arr.length && !lv.length) return '';
  const have = new Set(lifeList().map(e => e.species.toLowerCase()));
  const chip = b => bcard(b.n, have.has(b.n.toLowerCase()), LEVEL(b));
  return '<div class="sec"><h3>Birds in ' + MF[m] + '</h3>' +
    (arr.length ? '<div class="grp">Arriving</div>' + strip(arr.map(chip)) : '') +
    (lv.length ? '<div class="grp">Last chance before they leave</div>' + strip(lv.map(chip)) : '') +
    '<div class="note" style="margin-top:8px">Around Palm Beach County, from iNaturalist records.</div></div>';
}

/* ---------- one species ---------- */
function monthBars(b){
  if (!b) return '';
  return '<div class="mbars">' + b.m.map((v, i) => '<div class="' + (i === CUR_M ? 'now' : '') + '"><i style="height:' + Math.max(6, v / 9 * 100) + '%"></i><span>' + B.ML[i] + '</span></div>').join('') + '</div>' +
    '<div class="note">When it\'s around Palm Beach County, from ' + b.recs.toLocaleString() + ' iNaturalist records.</div>';
}
function openSpecies(name){
  const b = infoOf(name), mine = all().filter(s => s.species.toLowerCase() === name.toLowerCase());
  B.sheet.open('<div class="shead"><div style="flex:1"><h2>' + esc(b ? b.n : name) + '</h2><div class="meta"><i>' + esc(b ? b.sci : (mine[0] && mine[0].sci) || '') + '</i></div></div>' + B.X + '</div>' +
    (b && b.photo && navigator.onLine !== false ? '<figure class="bphoto"><img src="' + esc(b.photo) + '" alt="' + esc(b.n) + '" loading="lazy" onerror="this.parentNode.remove()"><figcaption>' + esc(b.credit) + '</figcaption></figure>' : '') +
    (b && b.m ? monthBars(b) : '') + '<div id="where"></div>' +
    '<div class="grp">Your sightings</div>' +
    (mine.length ? '<div class="list">' + mine.map(sRow).join('') + '</div>' : '<div class="empty">Not on your list yet.</div>') +
    B.notes.html('bird:' + String(b ? b.n : name).toLowerCase(), 'Where to find it, how it behaves, settings that worked') +
    '<div class="acts"><button class="btn pri" id="slog">Log ' + (mine.length ? 'another' : 'a sighting') + '</button></div>',
    bd => {
      B.notes.bind(bd);
      bd.querySelector('#slog').onclick = () => openForm({ species: b ? b.n : name, kind: mine[0] ? mine[0].kind : b && b.animal ? 'animal' : 'bird' });
      whereSeen(b ? b.n : name);
      bd.querySelectorAll('[data-s]').forEach(r => r.onclick = () => openSighting(r.dataset.s));
    });
}
// Where it was reported lately: the closest eBird hotspots, opening her place on the map when one is there.
async function whereSeen(name){
  await ebirdReady;
  const el = document.getElementById('where'); if (!el) return;
  const k = name.toLowerCase();
  const xs = hotspots.map(h => ({ h, o: h.obs.find(o => o[0].toLowerCase() === k), d: B.miles(C.HOME, h) })).filter(x => x.o && x.d < 160).sort((a, b) => a.d - b.d).slice(0, 4);
  if (!xs.length) return;
  const at = xs.map(x => C.allSpots().map(s => ({ s, d: B.miles(s, x.h) })).filter(y => y.d < 1.5).sort((a, b) => a.d - b.d)[0]);
  el.innerHTML = '<div class="grp">Seen lately</div><div class="list">' + xs.map((x, i) => '<button class="row" data-w="' + i + '"><span class="tx"><span class="t">' + esc(at[i] ? at[i].s.name : x.h.n) + '</span><br><span class="s">' +
    Math.max(1, Math.round(x.d)) + ' mi' + (x.o[2] > 1 ? ' · ' + x.o[2] + ' counted' : '') + '</span></span><span class="dt">' + fmtDay(x.o[1]) + '</span></button>').join('') + '</div><div class="note ebnote">Reports from <a href="https://ebird.org" target="_blank" rel="noopener">eBird</a>, last two weeks.</div>';
  el.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { const i = +b.dataset.w;
    if (at[i]){ B.sheet.close(); B.tabs.go('mapview'); setTimeout(() => C.openSpot(at[i].s.id, true), 300); }
    else window.open(B.directions(xs[i].h.lat, xs[i].h.lon), '_blank', 'noopener'); });
}
const camIcon = '<svg class="cam" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-label="Photographed"><path d="M4 8h3l1.6-2.5h6.8L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.6"/></svg>';
const sRow = s => '<button class="row" data-s="' + esc(s.doc) + '"><span class="tx"><span class="t">' + (s.shot ? camIcon : '') + '</span><span class="t"><span class="t">' + esc(placeName(s)) + (s.count > 1 ? ' · ' + s.count : '') + '</span><br><span class="s">' + esc(wxLine(s.wx) || (s.note ? s.note.slice(0, 60) : '')) + '</span></span><span class="dt">' + fmtDay(s.date) + '</span></button>';
function openSighting(doc){
  const s = all().find(x => x.doc === doc); if (!s) return;
  B.sheet.open('<div class="shead"><div style="flex:1"><h2>' + esc(s.species) + (s.count > 1 ? ' × ' + s.count : '') + '</h2><div class="meta">' + fmtDay(s.date, true) + (s.time ? ', ' + hm(s.time) : '') + ' · ' + esc(placeName(s)) + '</div></div>' + B.X + '</div>' +
    (s.wx ? '<div class="wxsnap"><b>' + (s.wx.t != null ? s.wx.t + '°' : '') + '</b><span>' + esc(s.wx.label || '') + '</span><span>Wind ' + s.wx.wind + ' mph' + (s.wx.dir != null ? ' from the ' + B.weather.compass(s.wx.dir) : '') + '</span><span>Clouds ' + s.wx.cloud + '%</span></div>' : '') +
    (s.note ? '<p class="p">' + esc(s.note) + '</p>' : '') +
    '<button class="shotbtn' + (s.shot ? ' on' : '') + '" id="sshot" aria-pressed="' + s.shot + '">' + camIcon + '<span><b>' + (s.shot ? 'You got the photo' : 'I got the photo') + '</b><small>' + (s.shot ? 'Counts for goals and badges. Tap to undo.' : 'Tap to count it for goals and badges') + '</small></span></button>' +
    '<div class="acts"><button class="btn" id="sed">Edit</button><button class="btn warn" id="srm">Remove</button></div>',
    bd => {
      bd.querySelector('#sshot').onclick = () => { const on = !s.shot; if (!C.store.put(COL, s.doc, { shot: on })) return;
        openSighting(doc); if (on) window.MLGoals.after({ ...s, shot: true }, 400); };
      bd.querySelector('#sed').onclick = () => openForm(s);
      bd.querySelector('#srm').onclick = () => { B.sheet.close(); B.removeWithUndo(C.store, COL, s.doc, 'Sighting'); };
    });
}
const hm = t => { const [h, m] = t.split(':').map(Number); return (h % 12 || 12) + ':' + String(m).padStart(2, '0') + (h < 12 ? ' am' : ' pm'); };

/* ---------- log or edit a sighting ---------- */
// Nearest place within 2 miles of where she's standing, if the phone will say.
function nearestSpot(lat, lon){
  let best = null, bd = 2;
  C.allSpots().forEach(s => { const d = B.miles({ lat, lon }, s); if (d < bd){ bd = d; best = s; } });
  return best;
}
function spotOpts(sel){
  const xs = C.allSpots().slice().sort((a, b) => B.miles(C.HOME, a) - B.miles(C.HOME, b));
  return '<option value="">Somewhere else</option>' + xs.map(s => '<option value="' + esc(s.id) + '"' + (s.id === sel ? ' selected' : '') + '>' + esc(s.name) + '</option>').join('');
}
function openForm(init){
  const now = new Date(), edit = !!init.doc;
  const st = { kind: KIND[init.kind] ? init.kind : 'bird', grp: init.grp || '', shot: !!init.shot, species: init.species || '', sci: init.sci || '', count: init.count || 1, spot: init.spot || '', lat: init.lat || null, lon: init.lon || null,
    date: init.date || ymd(now), time: init.time || String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0'), note: init.note || '' };
  // From an older photo: where it was taken if the photo knows, otherwise she picks. Where she is now would be wrong.
  const away = init.fromPhoto && st.date !== B.today();
  let F = null, inat = {}, asked = '';
  const words = q => q.split(/\s+/), match = (b, q) => words(q).every(w => b.n.toLowerCase().split(/[\s-]+/).some(x => x.startsWith(w)) || b.n.toLowerCase().includes(q));
  const row = (b, s) => ({ k: b, n: b.n, s: s || b.sci, icon: pic(b.photo, 'square') });
  const search = t => {
    const q = t.trim().toLowerCase();
    if (q.length < 2){ const near = st.spot && C.spotById(st.spot); return COMMON.filter(b => b.m[CUR_M] >= 3).sort((a, b) => b.recs - a.recs).slice(0, 5).map(b => row(b, near ? 'Seen around here this month' : 'Common in ' + MF[CUR_M])); }
    let hits = BIRDS.filter(b => match(b, q)).sort((a, b) => (b.recs || 0) - (a.recs || 0)).slice(0, 5).map(b => row(b));
    hits = hits.concat(ANIMALS.filter(a => match(a, q)).slice(0, 3).map(a => row(a, 'Animal')));
    (inat[q] || []).forEach(x => { if (!hits.some(h => h.n === x.n)) hits.push(row(x, x.animal ? 'Animal' : x.sci)); });
    // Few local matches: ask iNaturalist (a trip, a rarity, a critter).
    if (hits.length < 3 && !inat[q] && asked !== q && navigator.onLine !== false){ asked = q;
      fetch('https://api.inaturalist.org/v1/taxa/autocomplete?per_page=10&rank=species&locale=en&q=' + encodeURIComponent(q)).then(r => r.json()).then(j => {
        inat[q] = (j.results || []).filter(x => x.preferred_common_name && (x.iconic_taxon_name === 'Aves' || GRP[x.iconic_taxon_name])).slice(0, 5).map(x => ({ n: x.preferred_common_name.replace(/^./, c => c.toUpperCase()), sci: x.name, animal: x.iconic_taxon_name !== 'Aves', grp: GRP[x.iconic_taxon_name] || '' }));
        if (F && !F.picked && F.input.value.trim().toLowerCase() === q) F.list(); }).catch(() => {}); }
    return hits.slice(0, 7);
  };
  const spotName = () => { const p = st.spot && C.spotById(st.spot); return p ? esc(p.short || p.name) : st.lat != null ? 'Where you were' : 'Somewhere else'; };
  F = B.findForm({ title: edit ? 'Edit sighting' : 'What did you see?', ph: 'Bird, animal or anything', d: st, value: st.species, picked: edit || !!st.species, saveText: edit ? 'Save' : 'Save',
    search,
    free: (q, xs) => xs.some(x => x.n.toLowerCase() === q.toLowerCase()) ? null : { k: null, n: 'Use “' + q + '”', s: 'A rocket, a train, a sunrise, anything', name: q, icon: window.MLS ? MLS.IC.Star : '' },
    pick(b, d, F){ if (b){ d.species = b.n; d.sci = b.sci || ''; d.kind = b.animal ? 'animal' : 'bird'; d.grp = b.grp || ''; } else { d.species = F.input.value.trim(); d.sci = ''; d.grp = ''; const k = infoOf(d.species); d.kind = k ? (k.animal ? 'animal' : 'bird') : 'other'; } },
    rows: d => '<button type="button" class="shot" id="sshot" aria-pressed="' + d.shot + '"><svg viewBox="0 0 60 60" aria-hidden="true"></svg><span><b>' + (d.shot ? 'Got it' : 'I got the photo') + '</b><small>Counts toward your goals and badges</small></span></button>' +
      '<div class="rowf"><span>How many</span><div class="stepr"><button type="button" id="cm" aria-label="One fewer">−</button><b id="cv">' + d.count + '</b><button type="button" id="cp" aria-label="One more">+</button></div></div>' +
      B.fold('Where', spotName(), '<select id="sp" class="rsel" aria-label="Where">' + spotOpts(d.spot) + '</select><div class="note" id="sloc"></div>', { id: 'swhere' }) +
      '<div class="rowf"><span>When</span><b class="when"><input type="date" id="sd" value="' + d.date + '" max="' + B.today() + '" aria-label="Day"><input type="time" id="st" value="' + d.time + '" aria-label="Time"></b></div>' +
      B.textRow('note', 'Note', d.note, 'Pair feeding in the shallows', { max: 1000 }),
    wire(rest, F){ if (!F.picked) return;
      const shot = rest.querySelector('#sshot'), sv = shot.querySelector('svg'); if (window.MLS) MLS.iris(sv, st.shot ? .28 : .75);
      shot.onclick = () => { st.shot = !st.shot; shot.setAttribute('aria-pressed', st.shot); shot.querySelector('b').textContent = st.shot ? 'Got it' : 'I got the photo'; if (window.MLS) MLS.shutter(sv, st.shot); };
      const setC = n => { st.count = Math.max(1, Math.min(9999, n)); rest.querySelector('#cv').textContent = st.count; };
      rest.querySelector('#cm').onclick = () => setC(st.count - 1); rest.querySelector('#cp').onclick = () => setC(st.count + 1);
      const sp = rest.querySelector('#sp'), loc = rest.querySelector('#sloc'), wv = () => { rest.querySelector('#swhere .v').innerHTML = spotName(); };
      sp.onchange = () => { st.spot = sp.value; if (st.spot){ st.lat = null; st.lon = null; loc.textContent = ''; wv(); B.unfold(rest.querySelector('#swhere'), false); } else here(); };
      rest.querySelector('#sd').onchange = e => { st.date = e.target.value; }; rest.querySelector('#st').onchange = e => { st.time = e.target.value; };
      // New sighting with no place given: use where she is, if she's at one of her spots.
      const here = () => {
        if (!navigator.geolocation) return;
        loc.textContent = 'Finding where you are…';
        navigator.geolocation.getCurrentPosition(p => {
          st.lat = +p.coords.latitude.toFixed(5); st.lon = +p.coords.longitude.toFixed(5);
          const n = nearestSpot(st.lat, st.lon);
          if (n && !sp.value){ sp.value = n.id; st.spot = n.id; loc.textContent = ''; }
          else loc.textContent = 'Saved with where you are now.';
          if (sp.isConnected) wv();
        }, () => { loc.textContent = ''; }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
      };
      if (!edit && !st.spot && st.lat != null && !F.located){ F.located = true; const n = nearestSpot(st.lat, st.lon); if (n){ sp.value = n.id; st.spot = n.id; wv(); } else loc.textContent = 'Saved with where the photo was taken.'; }
      else if (!edit && !st.spot && !away && !F.located){ F.located = true; here(); }
    },
    ready: (d, F) => !F.picked || !d.species.trim() ? (d.kind === 'animal' ? 'Which animal?' : 'Which bird?') : !d.date ? 'Pick a day' : '',
    save(d, btn){
      st.species = st.species.trim(); st.note = st.note.trim();
      // A gator typed under Bird is still a gator.
      const known = infoOf(st.species); if (known){ st.species = known.n; st.sci = known.sci; st.kind = known.animal ? 'animal' : 'bird'; st.grp = known.grp || ''; }
      const isNew = !edit && st.kind === 'bird' && !onList(st.species);
      const p = st.spot ? C.spotById(st.spot) : null;
      const rec = { kind: st.kind, grp: st.grp, shot: st.shot, species: st.species, sci: st.sci, count: st.count, spot: st.spot, spotName: p ? p.name : '', lat: p ? p.lat : st.lat, lon: p ? p.lon : st.lon,
        date: st.date, time: st.time, note: st.note.slice(0, 1000) };
      if (!edit) rec.created = Date.now();
      const changedWhen = !edit || init.date !== rec.date || init.time !== rec.time || init.spot !== rec.spot;
      if (changedWhen) rec.wx = null;
      const id = C.store.put(COL, edit ? init.doc : null, rec);
      if (!id) return;
      B.saved(btn, () => {
        B.sheet.close(); B.tabs.go('birds');
        if (isNew) celebrate(st.species, lifeList().length); else toast(edit ? 'Saved' : 'Logged');
        window.MLGoals.after(rec, isNew ? 3500 : 700);
      });
      if (changedWhen) weatherAt(rec.lat, rec.lon, rec.date, rec.time).then(wx => { if (wx && C.store.get(COL, id)) C.store.put(COL, id, { wx }); });
    } });
}

/* ---------- a new bird for the life list ---------- */
function celebrate(name, n){
  const el = document.createElement('div'); el.className = 'lifer';
  el.innerHTML = '<div class="lcard"><div class="lnum">#' + n + '</div><div class="lnew">New for your life list</div><div class="lname">' + esc(name) + '</div></div>';
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('on'));
  try {
    const a = new (window.AudioContext || window.webkitAudioContext)();
    [659, 784, 988, 1319].forEach((f, i) => { const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + i * 0.1;
      o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.07, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.55); });
  } catch(e){}
  const done = () => { el.classList.remove('on'); setTimeout(() => el.remove(), 500); };
  el.onclick = done; setTimeout(done, 3200);
}

/* ---------- on a spot card ---------- */
// Her own sightings at this place, and what others have seen near it lately (iNaturalist, online only).
function spotBlock(s){
  const mine = all().filter(x => x.spot === s.id && x.kind !== 'other');
  const sp = new Set(mine.map(x => x.species));
  return '<div class="grp">Birds here</div>' +
    (mine.length ? '<p class="p" style="margin-top:0">You\'ve logged <b>' + sp.size + '</b> species here: ' + esc([...sp].slice(0, 6).join(', ')) + (sp.size > 6 ? '…' : '') + '</p>' : '') +
    '<div id="recent"></div>' +
    '<div class="acts" style="margin-top:8px"><button class="btn" id="loghere">Log a sighting</button><button class="btn" id="goalhere">Set photo goals</button></div>';
}
// eBird hotspots, from ebird.json (written by scripts/fetch-ebird.mjs in the daily deploy).
let hotspots = [], ebirdAt = '', ebirdTerms = '';
const ebirdReady = fetch('ebird.json').then(r => r.ok ? r.json() : null).then(j => {
  if (!j) return;
  ebirdAt = String(j.fetched || ''); ebirdTerms = /^https:/.test(j.terms || '') ? j.terms : '';
  hotspots = (j.hotspots || []).filter(h => h && /^L\d+$/.test(h.id) && isFinite(h.lat) && Array.isArray(h.obs));
}).catch(() => {});
const hotspotNear = (s, within = 3) => hotspots.map(h => ({ h, d: B.miles(s, h) })).filter(x => x.d <= within).sort((a, b) => a.d - b.d).map(x => x.h);
// Every species reported at the hotspots around a place, newest first.
function reported(s, within){
  const m = new Map();
  hotspotNear(s, within).slice(0, 3).forEach(h => h.obs.forEach(o => { const c = m.get(o[0]); if (!c || c.date < o[1]) m.set(o[0], { n: o[0], date: o[1], count: o[2], at: h }); }));
  return [...m.values()].sort((a, b) => b.date.localeCompare(a.date));
}
async function spotRecent(s){
  await ebirdReady;
  const el = document.getElementById('recent'); if (!el || C.selected() !== s.id) return;
  const hs = hotspotNear(s), seenNow = reported(s);
  if (seenNow.length){
    const have = new Set(lifeList().map(e => e.species.toLowerCase())), top = hs[0];
    // Birds she hasn't got come first, then the freshest reports.
    const xs = seenNow.slice().sort((a, b) => have.has(a.n.toLowerCase()) - have.has(b.n.toLowerCase()) || b.date.localeCompare(a.date));
    const chips = list => list.map(o => '<button class="bchip' + (have.has(o.n.toLowerCase()) ? ' have' : '') + '" data-sp="' + esc(o.n) + '">' + esc(o.n) + '</button>').join('');
    const withPic = xs.filter(o => (infoOf(o.n) || {}).photo).slice(0, 10);
    el.innerHTML = '<div class="ebhead"><b>' + seenNow.length + ' species</b> reported here in the last two weeks</div>' + strip(withPic.map(o => bcard(o.n, have.has(o.n.toLowerCase()), fmtDay(o.date)))) +
      '<div class="bchips" id="ebchips"><button class="bchip more" id="ebmore">See all ' + xs.length + '</button></div>' +
      '<div class="note ebnote">Data from <a href="https://ebird.org/hotspot/' + esc(top.id) + '" target="_blank" rel="noopener">eBird, ' + esc(top.n) + '</a>' + (ebirdAt ? ', updated ' + fmtDay(ymd(new Date(ebirdAt))) : '') +
      (ebirdTerms ? '. <a href="' + esc(ebirdTerms) + '" target="_blank" rel="noopener">Terms</a>' : '') + '</div>';
    const bind = () => el.querySelectorAll('[data-sp]').forEach(b => b.onclick = () => openSpecies(b.dataset.sp));
    const more = el.querySelector('#ebmore'); if (more) more.onclick = () => { el.querySelector('#ebchips').innerHTML = chips(xs); bind(); };
    bind(); return;
  }
  if (navigator.onLine === false) return;
  const d1 = ymd(new Date(Date.now() - 30 * 864e5));
  try {
    const j = await (await fetch('https://api.inaturalist.org/v1/observations?iconic_taxa=Aves&quality_grade=research,needs_id&order_by=observed_on&per_page=60&locale=en&d1=' + d1 +
      '&lat=' + s.lat + '&lng=' + s.lon + '&radius=2')).json();
    const cur = document.getElementById('recent'); if (!cur) return;
    const seen = new Map();
    (j.results || []).forEach(o => { const n = o.taxon && o.taxon.preferred_common_name; if (n && o.taxon.rank === 'species' && !seen.has(n)) seen.set(n, o.observed_on); });
    if (!seen.size) return;
    const have = new Set(lifeList().map(e => e.species.toLowerCase()));
    cur.innerHTML = '<div class="note" style="margin:0 0 6px">Seen nearby in the last 30 days, on iNaturalist</div><div class="bchips">' +
      [...seen.keys()].slice(0, 12).map(n => '<button class="bchip' + (have.has(n.toLowerCase()) ? ' have' : '') + '" data-sp="' + esc(n) + '">' + esc(n) + '</button>').join('') + '</div>';
    cur.querySelectorAll('[data-sp]').forEach(b => b.onclick = () => openSpecies(b.dataset.sp));
  } catch(e){}
}
function bindSpot(s, bd){
  const b = bd.querySelector('#loghere'); if (b) b.onclick = () => openForm({ spot: s.id });
  const g = bd.querySelector('#goalhere'); if (g) g.onclick = () => window.MLGoals.openTrip({ spot: s.id });
  spotRecent(s);
}

window.MLSight = {
  init(ctx){ C = ctx; C.store.onChange(() => { if (B.tabs.current() === 'birds') render(); }); },
  all, birdOf, animalOf, infoOf, pic, small, BIRDS, ANIMALS, openSighting, reported, ebirdReady, migration, render, show, openForm, openSpecies, spotBlock, bindSpot, count: () => all().length, lifeCount: () => lifeList().length,
};
})();
