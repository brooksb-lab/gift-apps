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
  B.sheet.open('<div class="shead"><div style="flex:1"><h2>Field news</h2><div class="meta">Birds, wild Florida and photography</div></div>' + B.X + '</div><div id="nfeed"></div>', b => {
    const el = b.querySelector('#nfeed'), show = c => { el.innerHTML = B.news.feed(c); B.news.wire(el, show); };
    show(cat);
  });
}

/* ---------- Birds page ---------- */
let query = '';
function render(){
  const el = $('#birds'); if (!el) return;
  const life = lifeList(), sights = all(), year = String(new Date().getFullYear());
  const yr = new Set(sights.filter(s => s.kind === 'bird' && s.date.startsWith(year)).map(s => s.species.toLowerCase())).size;
  const have = new Set(life.map(e => e.species.toLowerCase()));
  // Migration this month, from the county records: arriving, leaving soon, and worth looking for.
  const arriving = arrivingIn(CUR_M).slice(0, 10), leaving = leavingAfter(CUR_M).slice(0, 10);
  const lookFor = COMMON.filter(b => b.m[CUR_M] >= 6 && !have.has(b.n.toLowerCase())).sort((a, b) => b.recs - a.recs).slice(0, 10);
  const chip = b => bcard(b.n, have.has(b.n.toLowerCase()), LEVEL(b));
  const animals = lifeList('animal'), others = lifeList('other'), shots = new Set(sights.filter(s => s.shot).map(s => s.species.toLowerCase())).size;
  const q = query.trim().toLowerCase();
  const shown = q ? life.filter(e => e.species.toLowerCase().includes(q)) : life;
  el.innerHTML =
    '<div class="bhead"><div><div class="bbig">' + life.length + '</div><div class="bsub">species on your life list</div></div>' +
      '<div class="bstat"><b>' + sights.length + '</b> sightings<br><b>' + shots + '</b> photographed<br><b>' + yr + '</b> in ' + year + '</div></div>' +
    '<button class="idcta" id="bid"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l1.6-2.5h6.8L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.6"/></svg><span><b>Identify a bird</b><small>From a photo, even with no signal</small></span></button>' +
    '<button class="btn blog" id="blog">Log a sighting</button>' +
    newsStrip() +
    '<div class="sec"><h3>' + MF[CUR_M] + ' around home</h3>' +
      (lookFor.length ? '<div class="grp">Here now, not on your list yet</div>' + strip(lookFor.map(chip)) : '') +
      (arriving.length ? '<div class="grp">Arriving</div>' + strip(arriving.map(chip)) : '') +
      (leaving.length ? '<div class="grp">Leaving soon</div>' + strip(leaving.map(chip)) : '') +
      '<div class="note" style="margin-top:8px">From Palm Beach County records on iNaturalist.</div></div>' +
    '<div class="sec"><h3>Your life list</h3>' +
      (life.length > 6 ? '<input class="bsearch" id="bq" type="search" placeholder="Find a bird" value="' + esc(query) + '">' : '') +
      (life.length ? '<div class="list">' + shown.map(e =>
        '<button class="row lrow" data-sp="' + esc(e.species) + '">' + pic((infoOf(e.species) || {}).photo, 'square') + '<span class="tx"><span class="t">' + esc(e.species) + '</span>' + (e.shot ? camIcon : '') + '<br><span class="s">First seen ' + fmtDay(e.first.date) + ' · ' + esc(placeName(e.first)) + '</span></span>' +
        '<span class="dt">' + (e.n > 1 ? e.n + 'x' : '') + '</span></button>').join('') + (shown.length ? '' : '<div class="empty">No match.</div>') + '</div>'
        : '<div class="empty">Every bird you log goes here. The first one starts your life list.</div>') +
    '</div>' +
    [[animals, 'Other animals'], [others, 'Everything else']].map(([xs, t]) => xs.length ? '<div class="sec"><h3>' + t + '<span class="cnt">' + xs.length + '</span></h3><div class="list">' + xs.map(e =>
      '<button class="row lrow" data-sp="' + esc(e.species) + '">' + pic((infoOf(e.species) || {}).photo, 'square') + '<span class="tx"><span class="t">' + esc(e.species) + '</span>' + (e.shot ? camIcon : '') + '<br><span class="s">' + fmtDay(e.last.date) + ' · ' + esc(placeName(e.last)) + '</span></span><span class="dt">' + (e.n > 1 ? e.n + 'x' : '') + '</span></button>').join('') + '</div></div>' : '').join('');
  const nall = el.querySelector('#nall'); if (nall) nall.onclick = () => openNews('all');
  el.querySelector('#blog').onclick = () => openForm({});
  el.querySelector('#bid').onclick = () => window.MLId.pickPhoto();
  el.querySelectorAll('[data-sp]').forEach(b => b.onclick = () => openSpecies(b.dataset.sp));
  const bq = el.querySelector('#bq');
  if (bq) bq.oninput = () => { query = bq.value; const pos = bq.selectionStart; render(); const n = $('#bq'); n.focus(); n.setSelectionRange(pos, pos); };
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
    '<div class="acts"><button class="btn pri" id="slog">Log ' + (mine.length ? 'another' : 'a sighting') + '</button></div>',
    bd => {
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
  B.sheet.open('<div class="shead"><h2>' + (edit ? 'Edit sighting' : 'Log a sighting') + '</h2>' + B.X + '</div>' +
    '<div class="kseg" id="skind">' + [['bird', 'Bird'], ['animal', 'Animal'], ['other', 'Something else']].map(k => '<button data-k="' + k[0] + '">' + k[1] + '</button>').join('') + '</div>' +
    '<label class="field"><span id="slab"></span><input id="ss" autocomplete="off" autocapitalize="words" value="' + esc(st.species) + '"></label>' +
    '<div class="sugs" id="ssug"></div>' +
    '<button class="shotbtn" id="sshot">' + camIcon + '<span><b>I got the photo</b><small>Counts for goals and badges</small></span></button>' +
    '<div class="field"><span>How many</span><div class="stepper"><button id="cm" aria-label="One fewer">−</button><b id="cv">' + st.count + '</b><button id="cp" aria-label="One more">+</button></div></div>' +
    '<label class="field"><span>Where</span><select id="sp">' + spotOpts(st.spot) + '</select></label><div class="note" id="sloc"></div>' +
    '<div class="frow"><label class="field"><span>Day</span><input type="date" id="sd" value="' + st.date + '" max="' + B.today() + '"></label>' +
    '<label class="field"><span>Time</span><input type="time" id="st" value="' + st.time + '"></label></div>' +
    '<label class="field"><span>Note (optional)</span><input id="sn" value="' + esc(st.note) + '" placeholder="Pair feeding in the shallows"></label>' +
    '<div class="acts"><button class="btn pri" id="ssave">Save</button></div>',
    bd => {
      const inp = bd.querySelector('#ss'), sug = bd.querySelector('#ssug');
      let t = 0;
      const shotB = bd.querySelector('#sshot'), paintShot = () => { shotB.classList.toggle('on', st.shot); shotB.setAttribute('aria-pressed', st.shot); };
      shotB.onclick = () => { st.shot = !st.shot; paintShot(); }; paintShot();
      const setKind = k => { st.kind = k; bd.querySelectorAll('#skind button').forEach(b => b.classList.toggle('on', b.dataset.k === k));
        bd.querySelector('#slab').textContent = KIND[k][0]; inp.placeholder = KIND[k][1]; };
      const scenes = () => { sug.innerHTML = '<div class="bchips">' + SCENES.map(x => '<button class="bchip">' + x + '</button>').join('') + '</div>';
        sug.querySelectorAll('button').forEach(b => b.onclick = () => { inp.value = st.species = b.textContent; sug.innerHTML = ''; }); };
      setKind(st.kind); if (st.kind === 'other' && !st.species) scenes();
      bd.querySelectorAll('#skind button').forEach(b => b.onclick = () => { setKind(b.dataset.k); t++; sug.innerHTML = ''; st.grp = ''; if (st.kind === 'other' && !inp.value.trim()) scenes(); else show(); });
      const show = async () => {
        const my = ++t;
        if (st.kind === 'other'){ st.species = inp.value.trim(); st.sci = ''; if (!st.species) scenes(); else sug.innerHTML = ''; return; }
        const q = inp.value.trim().toLowerCase(); st.species = inp.value.trim(); st.sci = (infoOf(st.species) || {}).sci || '';
        const animals = st.kind === 'animal', POOL = animals ? ANIMALS : BIRDS;
        if (q.length < 2 || infoOf(q)){ sug.innerHTML = ''; return; }
        const words = q.split(/\s+/);
        let hits = POOL.filter(b => words.every(w => b.n.toLowerCase().split(/[\s-]+/).some(x => x.startsWith(w)) || b.n.toLowerCase().includes(q)))
          .sort((a, b) => (b.recs || 0) - (a.recs || 0)).slice(0, 6).map(b => ({ n: b.n, sci: b.sci, grp: b.grp, photo: b.photo }));
        const paint = () => {
          sug.innerHTML = hits.slice(0, 6).map((h, i) => '<button data-i="' + i + '">' + pic(h.photo, 'square') + '<span>' + esc(h.n) + '<small>' + esc(h.sci) + '</small></span></button>').join('');
          sug.querySelectorAll('button').forEach(b => b.onclick = () => { const h = hits[+b.dataset.i]; inp.value = h.n; st.species = h.n; st.sci = h.sci; st.grp = h.grp || ''; sug.innerHTML = ''; t++; });
        };
        paint();
        // Few local matches: ask iNaturalist for birds from anywhere (a trip, a rarity).
        if (hits.length < 3 && navigator.onLine !== false){
          try {
            const j = await (await fetch('https://api.inaturalist.org/v1/taxa/autocomplete?per_page=10&iconic_taxa=' + (animals ? Object.keys(GRP).join(',') : 'Aves') + '&rank=species&locale=en&q=' + encodeURIComponent(q))).json();
            if (my !== t) return;
            (j.results || []).filter(x => x.preferred_common_name && (x.iconic_taxon_name === 'Aves') !== animals).forEach(x => { if (!hits.some(h => h.n === x.preferred_common_name)) hits.push({ n: x.preferred_common_name, sci: x.name, grp: GRP[x.iconic_taxon_name] || '' }); });
            paint();
          } catch(e){}
        }
      };
      inp.oninput = show;
      const setC = n => { st.count = Math.max(1, Math.min(9999, n)); bd.querySelector('#cv').textContent = st.count; };
      bd.querySelector('#cm').onclick = () => setC(st.count - 1);
      bd.querySelector('#cp').onclick = () => setC(st.count + 1);
      const sp = bd.querySelector('#sp'), loc = bd.querySelector('#sloc');
      sp.onchange = () => { st.spot = sp.value; if (st.spot){ st.lat = null; st.lon = null; loc.textContent = ''; } else here(); };
      // New sighting with no place given: use where she is, if she's at one of her spots.
      const here = () => {
        if (!navigator.geolocation) return;
        loc.textContent = 'Finding where you are…';
        navigator.geolocation.getCurrentPosition(p => {
          st.lat = +p.coords.latitude.toFixed(5); st.lon = +p.coords.longitude.toFixed(5);
          const n = nearestSpot(st.lat, st.lon);
          if (n && !sp.value){ sp.value = n.id; st.spot = n.id; loc.textContent = ''; }
          else loc.textContent = 'Saved with where you are now.';
        }, () => { loc.textContent = ''; }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
      };
      // From an older photo: where it was taken if the photo knows, otherwise she picks. Where she is now would be wrong.
      const away = init.fromPhoto && st.date !== B.today();
      if (!edit && !st.spot && st.lat != null){
        const n = nearestSpot(st.lat, st.lon);
        if (n){ sp.value = n.id; st.spot = n.id; } else loc.textContent = 'Saved with where the photo was taken.';
      } else if (!edit && !st.spot && !away) here();
      bd.querySelector('#ssave').onclick = () => {
        st.species = inp.value.trim(); st.date = bd.querySelector('#sd').value; st.time = bd.querySelector('#st').value; st.note = bd.querySelector('#sn').value.trim();
        if (!st.species) return toast(st.kind === 'bird' ? 'Which bird?' : st.kind === 'animal' ? 'Which animal?' : 'What was it?');
        if (!st.date) return toast('Pick a day');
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
        B.sheet.close(); B.tabs.go('birds');
        if (isNew) celebrate(st.species, lifeList().length); else toast(edit ? 'Saved' : 'Logged');
        window.MLGoals.after(rec, isNew ? 3500 : 700);
        if (changedWhen) weatherAt(rec.lat, rec.lon, rec.date, rec.time).then(wx => { if (wx && C.store.get(COL, id)) C.store.put(COL, id, { wx }); });
      };
    });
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
  all, birdOf, animalOf, infoOf, pic, small, BIRDS, ANIMALS, openSighting, reported, ebirdReady, migration, render, openForm, openSpecies, spotBlock, bindSpot, count: () => all().length, lifeCount: () => lifeList().length,
};
})();
