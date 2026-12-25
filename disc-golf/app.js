// Chains. Disc golf courses near home on the shared base: Google Map, course cards,
// favorites, planned rounds with wind-first weather, saved on the phone, "Send to Brooks".
(function(){
const B = window.Base, { $, $$, esc, MF, ymd, parse, fmtDay, nextSaturday, miles, toast } = B;
const CFG = window.APP_CONFIG || {}, { IC: ICO, flip, tlab } = window.DGB, DGB = window.DGB;
const NOW = new Date(), TODAY = ymd(NOW);
B.watchDay(() => ymd(new Date()));

const store = B.createStore({ app: 'disc-golf', ns: 'dg', collections: ['favs', 'courses', 'rounds', 'discs', 'notes'] });
B.notes.init(store);
const cloud = B.cloud.setup(store, { app: 'disc-golf', ns: 'dg' });
let mine = [], stops = [], rounds = [], favs = new Set(), events = [], eventsAt = null, results = [], pdgaNum = '', player = null;
let calMode = 'events', evReach = 120, evOnMap = false, divs = {}, ma60 = localStorage.getItem('dg:ma60') === '1';
let favOnly = false, selId = null, picking = false, gm = null, satOn = false;

/* ---------- data helpers ---------- */
function cleanCourse(d){
  const lat = +d.lat, lon = +d.lon;
  if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  const holes = Math.max(0, Math.min(36, parseInt(d.holes, 10) || 0));
  return { id:'u_'+d.id, doc:d.id, mine:true, name:String(d.name||'Untitled').slice(0,80), city:String(d.city||'').slice(0,80),
    note:String(d.note||'').slice(0,600), holes, lat, lon, layouts:[], amen:[],
    drive: Math.round(miles(HOME, { lat, lon }) * 1.5 + 5) };
}
// Anything he saves that isn't a course.
const STOPS = {
  food:  { t:'Restaurant', i:'Food', ph:'What\'s good there' },
  shop:  { t:'Disc shop', i:'Shop', ph:'Big used bin, open late on Fridays' },
  stay:  { t:'Place to stay', i:'Stay', ph:'Ten minutes from the first tee' },
  other: { t:'Something else', i:'Place', ph:'Open space for field work, quiet in the morning' },
};
function cleanStop(d){
  const c = cleanCourse(d); if (!c) return null;
  return { ...c, id:'p_'+d.id, stop:true, holes:0, kind: STOPS[d.kind] ? d.kind : 'other', addr:String(d.addr||'').slice(0,160),
    web: /^https?:\/\//.test(d.web || '') ? String(d.web).slice(0,300) : '', phone:String(d.phone||'').slice(0,30) };
}
// A card: par per hole, s = Dad's throws per hole. With friends, p = player names
// (p[0] is Dad) and o = { '1': [...], '2': [...], '3': [...] } for the others' throws.
const MAXP = 6; // Dad plus up to five friends on one card
const cleanThrows = (a, n) => Array.from({ length: n }, (_, i) => a && a[i] != null ? Math.max(1, Math.min(15, +a[i] || 0)) || null : null);
function cleanCard(c){
  if (!c || !Array.isArray(c.par) || !Array.isArray(c.s)) return null;
  const n = Math.min(36, c.par.length);
  const out = { par: c.par.slice(0, n).map(x => Math.max(2, Math.min(6, +x || 3))), s: cleanThrows(c.s, n) };
  if (Array.isArray(c.p) && c.p.length > 1){
    out.p = c.p.slice(0, MAXP).map(x => String(x || '').slice(0, 20) || 'Player');
    out.o = {};
    for (let k = 1; k < out.p.length; k++) out.o[k] = cleanThrows(c.o && c.o[k], n);
  }
  return out;
}
const throwsOf = (card, k) => k ? (card.o && card.o[k]) || [] : card.s;
function totalsOf(card, k){
  let strokes = 0, par = 0, played = 0;
  throwsOf(card, k).forEach((x, i) => { if (x){ strokes += x; par += card.par[i]; played++; } });
  return { strokes, rel: strokes - par, played };
}
const copyCard = card => { const c = { par: card.par.slice(), s: card.s.slice() }; if (card.p){ c.p = card.p.slice(); c.o = {}; Object.keys(card.o).forEach(k => c.o[k] = card.o[k].slice()); } return c; };
function cardTotals(card){
  let strokes = 0, par = 0, played = 0;
  card.s.forEach((x, i) => { if (x){ strokes += x; par += card.par[i]; played++; } });
  return { strokes, rel: strokes - par, played };
}
const relText = n => n === 0 ? 'E' : (n > 0 ? '+' + n : String(n));
function cleanRound(d){
  if (typeof d.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d.date)) return null;
  return { doc:d.id, course:String(d.course||''), courseName:String(d.courseName||'').slice(0,80), date:d.date, time: /^\d{2}:\d{2}$/.test(d.time || '') ? d.time : '',
    layout:String(d.layout||'').slice(0,60), note:String(d.note||'').slice(0,200), score:String(d.score||'').slice(0,12),
    card: cleanCard(d.card), wx: d.wx && typeof d.wx === 'object' ? d.wx : null, done: !!d.done,
    ev: typeof d.ev === 'string' ? d.ev.slice(0, 80) : '', place: +d.place || null, field: +d.field || null, div: String(d.div || '').slice(0, 30) };
}
function loadFromStore(){
  // Places that aren't courses share the collection and carry a kind, so cloud backup and older files need no change.
  const saved = store.all('courses');
  mine = saved.filter(d => !d.kind).map(cleanCourse).filter(Boolean);
  stops = saved.filter(d => d.kind).map(cleanStop).filter(Boolean);
  rounds = store.all('rounds').map(cleanRound).filter(Boolean);
  favs = new Set(store.all('favs').map(r => r.id));
  renderPins();
  if (B.tabs.current() === 'cal') renderCal();
}
const allCourses = () => COURSES.concat(mine);
const courseById = id => allCourses().find(c => c.id === id);
const isFav = c => favs.has(c.id);
const isShort = c => c.holes && c.holes < 18;
const driveLine = c => (c.city ? esc(c.city) + ' · ' : '') + (c.mine ? 'about ' : '') + c.drive + ' min drive';
const directions = c => B.directions(c.lat, c.lon, c.mine ? null : c.name+', '+c.city+', FL');
const pinCls = c => isFav(c) ? 'fav' : c.mine ? 'mine' : isShort(c) ? 'short' : 'full';
const LV = { 'easy':'Easy', 'intermediate':'Medium', 'challenging':'Hard', 'very hard':'Very hard' };
const fmtFt = ft => ft.toLocaleString('en-US') + ' ft';
const evRange = e => e.end && e.end !== e.start ? fmtDay(e.start)+' to '+fmtDay(e.end) : fmtDay(e.start);
const evOn = (e, d) => d >= e.start && d <= (e.end || e.start);
const evCourse = e => courseById(e.course || e.near);
const evWhere = e => e.course && courseById(e.course) ? courseById(e.course).name : esc(e.city)+', near '+(courseById(e.near) ? courseById(e.near).short || courseById(e.near).name : 'a course');
let leagues = []; // weekly leagues from Disc Golf Scene, in events.json
const TIER = { A:'A-tier', B:'B-tier', C:'C-tier', XA:'A-tier', XB:'B-tier', XC:'C-tier', M:'Major', NT:'Elite', ES:'Elite Series', L:'League' };
async function loadEvents(){
  try {
    const r = await fetch('events.json', { cache: 'no-cache' }); if (!r.ok) return;
    const j = await r.json();
    events = (j.events || []).filter(e => e && typeof e.start === 'string' && (e.end || e.start) >= TODAY);
    leagues = (j.leagues || []).filter(l => l && l.name && l.url && /^https:\/\/www\.discgolfscene\.com\//.test(l.url));
    eventsAt = j.fetched || null;
    if (B.tabs.current() === 'cal') renderCal();
    renderPins();
  } catch(e){}
  try {
    const r = await fetch('results.json', { cache: 'no-cache' }); if (!r.ok) return;
    const j = await r.json();
    results = (j.results || []).filter(x => x && x.id && x.start);
    pdgaNum = String(j.player || '');
    if (B.tabs.current() === 'career') renderCareer();
  } catch(e){}
  // Who has signed up in each division, from the PDGA event pages (scripts/fetch-divisions.mjs).
  try {
    const r = await fetch('divisions.json', { cache: 'no-cache' });
    // No early return here, so a missing file never stops the fetches after it.
    if (r.ok){ const j = await r.json();
      divs = j && j.events && typeof j.events === 'object' ? j.events : {};
      if (B.tabs.current() === 'cal' && calMode === 'events') renderEvents(); }
  } catch(e){}
  // His PDGA profile: rating, membership and the events he has signed up for there.
  try {
    const r = await fetch('player.json', { cache: 'no-cache' }); if (!r.ok) throw new Error(r.status);
    const j = await r.json();
    if (j && +j.rating > 0){ player = { rating: +j.rating, ratingDate: String(j.ratingDate || ''), memberUntil: String(j.memberUntil || ''), events: +j.events || null, wins: +j.wins || null,
      upcoming: new Set((Array.isArray(j.upcoming) ? j.upcoming : []).map(x => String(x && x.id || '')).filter(Boolean)) }; pdgaNum = pdgaNum || String(j.player || ''); }
  } catch(e){}
  // PDGA doesn't always let the deploy read his profile page. Then the rating from his newest result stands in.
  if (!player && results.length){ const x = results.slice().sort((a, b) => b.start.localeCompare(a.start)).find(r => +r.rating > 0);
    if (x) player = { rating: +x.rating, ratingDate: x.start, memberUntil: '', events: null, wins: null, upcoming: new Set(), fromResult: true }; }
  if (B.tabs.current() === 'career') renderCareer();
  if (B.tabs.current() === 'cal') renderCal();
}
// MA60 is the PDGA amateur division for players 60 and over. PDGA lists a division once someone registers in it.
const SENIOR = 'MA60';
const divsOf = e => (divs[e.id] && divs[e.id].d) || null;
const seniorCount = e => { const d = divsOf(e); return d && d[SENIOR] ? d[SENIOR] : 0; };
const evShown = (e, reach) => (e.drive || 999) <= reach && (!ma60 || seniorCount(e) > 0);
// Send to Tesla: the iPhone share sheet with the course name and a map link.
// The Tesla app shows up in that list and sends it to the car's navigation.
// Already in the car (the Tesla browser): Send to Tesla has nothing to send to, so the card leaves it out.
const INCAR = /\bTesla\b|QtCarBrowser/.test(navigator.userAgent);
function sendToCar(c){
  const where = c.mine ? c.name : c.name + ', ' + c.city + ', FL';
  const url = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(c.lat.toFixed(5) + ',' + c.lon.toFixed(5));
  // If the share sheet can't open (not if he just closed it), copy instead, and failing that open the map link.
  const fallback = () => (navigator.clipboard ? navigator.clipboard.writeText(where + ' ' + url) : Promise.reject())
    .then(() => toast('Copied. Paste it in the Tesla app.'), () => { window.open(url, '_blank', 'noopener'); });
  if (INCAR) return window.open(url, '_blank', 'noopener');
  if (navigator.share){
    navigator.share({ title: c.name, text: where, url }).catch(err => { if (!err || err.name !== 'AbortError') fallback(); });
    try { if (!localStorage.getItem('dg:teslatip')){ localStorage.setItem('dg:teslatip', '1'); toast('Choose Tesla in the list'); } } catch(e){}
  } else fallback();
}
function toggleFav(c){
  if (isFav(c)) store.remove('favs', c.id); else store.put('favs', c.id, { name: c.name });
  toast(isFav(c) ? 'Saved to favorites' : 'Removed from favorites');
}

/* ---------- map ---------- */
function boxOf(list){
  const la = list.map(c => c.lat).concat(HOME.lat), lo = list.map(c => c.lon).concat(HOME.lon);
  return [[Math.min(...lo)-0.02, Math.min(...la)-0.02], [Math.max(...lo)+0.02, Math.max(...la)+0.02]];
}
// How far out the drive-time ruler shows: the farthest course he can reach in that time, smoothed so the map glides.
const REACHES = (() => { let m = 5; return [[10, 5]].concat(COURSES.slice().sort((a, b) => a.drive - b.drive).map(c => [c.drive, m = Math.max(m, miles(HOME, c))])); })();
function reachMiles(min){
  let i = REACHES.findIndex(x => x[0] >= min); if (i < 0) return REACHES[REACHES.length - 1][1] * 1.03;
  let j = i - 1; while (j > 0 && REACHES[i][0] - REACHES[j][0] < 10) j--; if (j < 0) return REACHES[0][1] * Math.max(.6, min / 10);
  let k = i; while (k < REACHES.length - 1 && REACHES[k][0] < REACHES[j][0] + 12) k++;
  const a = REACHES[j], b = REACHES[k]; return (a[1] + (b[1] - a[1]) * Math.min(1, (min - a[0]) / Math.max(1, b[0] - a[0]))) * 1.04;
}
// The far end of the ruler means everything.
const inReach = c => range >= 120 || c.drive <= range;
let range = 30, shown = '';
let windOn = B.lget('dg:wind') !== '0';
const onMap = () => B.tabs.current() === 'mapview' && !B.sheet.isOpen() && !document.querySelector('.game.on,#intro,.splash');
const mapPad = () => ({ top: 96, bottom: Math.max(innerHeight - $('#board').offsetTop + 12, $('#dock').offsetHeight + 128) });
const MAP_STYLE = [
  { elementType:'geometry', stylers:[{ color:'#EBE8E0' }] },
  { featureType:'landscape.natural', elementType:'geometry', stylers:[{ color:'#E3E4DB' }] },
  { featureType:'water', elementType:'geometry', stylers:[{ color:'#C2D6E2' }] },
  { featureType:'water', elementType:'labels.text.fill', stylers:[{ color:'#547C96' }] },
  { featureType:'poi', stylers:[{ visibility:'off' }] },
  { featureType:'poi.park', elementType:'geometry', stylers:[{ visibility:'on' }, { color:'#D3DFCF' }] },
  { featureType:'poi.park', elementType:'labels.text', stylers:[{ visibility:'on' }] },
  { featureType:'road', elementType:'geometry', stylers:[{ color:'#FFFFFF' }] },
  { featureType:'road.highway', elementType:'geometry', stylers:[{ color:'#F2DFD3' }] },
  { featureType:'road', elementType:'labels.icon', stylers:[{ visibility:'off' }] },
  { featureType:'transit', stylers:[{ visibility:'off' }] },
  { featureType:'administrative', elementType:'geometry.stroke', stylers:[{ color:'#C3C1BC' }] },
  { elementType:'labels.text.fill', stylers:[{ color:'#62697A' }] },
  { elementType:'labels.text.stroke', stylers:[{ color:'#F7F3EC' }, { weight:3 }] },
];
const MAP_DARK = [
  { elementType:'geometry', stylers:[{ color:'#1C222D' }] },
  { featureType:'landscape.natural', elementType:'geometry', stylers:[{ color:'#1B242D' }] },
  { featureType:'water', elementType:'geometry', stylers:[{ color:'#14223A' }] },
  { featureType:'water', elementType:'labels.text.fill', stylers:[{ color:'#6A8FB5' }] },
  { featureType:'poi', stylers:[{ visibility:'off' }] },
  { featureType:'poi.park', elementType:'geometry', stylers:[{ visibility:'on' }, { color:'#1C2C2E' }] },
  { featureType:'poi.park', elementType:'labels.text', stylers:[{ visibility:'on' }] },
  { featureType:'road', elementType:'geometry', stylers:[{ color:'#2D3542' }] },
  { featureType:'road.highway', elementType:'geometry', stylers:[{ color:'#403C44' }] },
  { featureType:'road', elementType:'labels.icon', stylers:[{ visibility:'off' }] },
  { featureType:'transit', stylers:[{ visibility:'off' }] },
  { featureType:'administrative', elementType:'geometry.stroke', stylers:[{ color:'#3E4757' }] },
  { elementType:'labels.text.fill', stylers:[{ color:'#A3A6AF' }] },
  { elementType:'labels.text.stroke', stylers:[{ color:'#10131A' }, { weight:3 }] },
];
async function initMap(){
  try {
    gm = await B.createMap({ el: $('#map'), key: CFG.mapsKey, styles: MAP_STYLE, darkStyles: MAP_DARK, darkBg: '#14223A', center: HOME, zoom: 10, labelZoom: 8, smooth: true, pad: mapPad, avoid: '#board, #dock, #nearby, .mapfoot .left>*, .driving #drive, .mapfoot .right>*', bg: '#C2D6E2',
      onTap: id => id.startsWith('ev:') ? openEvent(id.slice(3)) : id.startsWith('p_') ? openStop(id, false) : openCourse(id, false) });
    ruler(DGB.range(), true);
    B.wx.wind(gm, { on: () => windOn, hour: DGB.hour, active: onMap, ink: () => satOn || B.dark() ? '241,236,228' : '24,35,58' });
  } catch(e){
    gm = null;
    $('#map').innerHTML = '<div class="mapmsg"><div class="box"><h3>The map needs a signal</h3>'+
      'Every course is still in the list, and your rounds work offline.<button class="btn pri" id="maplist">Show the list</button>'+
      '<button class="btn" id="mapretry" style="margin-top:10px">Try the map again</button></div></div>';
    $('#maplist').onclick = openList;
    $('#mapretry').onclick = () => location.reload();
    $('#mapopts').style.display = 'none'; $('#drivepill').style.display = 'none';
    console.warn('Map unavailable:', e.message);
  }
}
function ruler(v, now){
  const n = Math.max(10, Math.min(120, Math.round(v / 5) * 5)); range = v >= 117.5 ? 120 : v + .5;
  const k = allCourses().filter(inReach).length; DGB.words(range >= 120 ? 'Any drive' : 'Within ' + tlab(n), k + (k === 1 ? ' course' : ' courses'));
  if (!gm) return;
  const mi = reachMiles(v); gm.reach(HOME, mi); gm.ring(HOME, mi, { strokeColor: '#C8552D', strokeWeight: 2.5, strokeOpacity: .9 }); if (gm._ring) gm._ring.setVisible(document.body.classList.contains('driving')); // the drive circle shows only while picking a drive
  const key = allCourses().concat(stops).filter(inReach).map(c => c.id).join(); if (now || key !== shown){ shown = key; renderPins(); }
}
function renderPins(){
  if (!gm) return;
  const hid = c => favOnly ? !isFav(c) : !inReach(c);
  const items = allCourses().map(c => ({
    id: c.id, lat: c.lat, lon: c.lon, label: c.short || c.name,
    cls: pinCls(c) + (hid(c) ? ' out' : '')+(c.id === DGB.drop ? ' drop' : ''), dim: hid(c) && c.id !== selId,
    rank: (isFav(c) ? 2 : 0) + (isShort(c) ? 0 : 1), z: isFav(c) ? 3 : c.mine ? 2 : 1,
  }));
  stops.forEach(p => items.push({ id: p.id, lat: p.lat, lon: p.lon, label: p.name, icon: ICO[STOPS[p.kind].i], cls: 'mine kind' + (favOnly || !inReach(p) ? ' out' : '')+(p.id === DGB.drop ? ' drop' : ''), dim: (favOnly || !inReach(p)) && p.id !== selId, rank: 1, z: 2 }));
  items.unshift({ id:'__home', lat: HOME.lat, lon: HOME.lon, label:'Home', cls:'home', static:true, z:0 });
  if (evOnMap) events.filter(e => e.lat && e.drive <= 180).forEach(e => items.push({ id: 'ev:'+e.id, lat: e.lat + 0.004, lon: e.lon + 0.004,
    label: fmtDay(e.start).replace(/^\w+, /, '')+' · '+(e.name.length > 22 ? e.name.slice(0, 21)+'…' : e.name), cls: 'event', rank: 3, z: 4 }));
  gm.setPins(items, selId);
  drawNear();
}
// The closest courses, as cards along the bottom of the map. Follows the drive time and the favorites filter.
const drawNear = B.nearby($('#nearby'), {
  list: () => allCourses().filter(c => favOnly ? isFav(c) : inReach(c)).sort((a, b) => a.drive - b.drive).slice(0, 10).map(c => ({ id: c.id, name: c.short || c.name,
    sub: (c.holes ? c.holes + ' holes · ' : '') + c.drive + ' min' + (isFav(c) ? ' · <em>favorite</em>' : ''), thumb: fairway(c).replace('xMidYMid', 'xMaxYMid') })),
  open: id => openCourse(id, true)
});
DGB.onRange(v => ruler(v));
$('#playgame').innerHTML = ICO.Play; $('#mapopts').innerHTML = ICO.Layers; $('#listbtn').innerHTML = ICO.List + '<span>List</span>';
// Tab icons: outlines that fill in when the tab is on.
const TABIC = {Courses: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="f" d="M5.4 2.8h13.2v3.2H5.4z"/><path d="M7 6.2l3.4 7.2M17 6.2l-3.4 7.2M12 6.2v15.6"/><path d="M4.2 13.6h15.6v5H4.2z"/></svg>', Events: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 2.5v19"/><path class="f" d="M6 4h12.5l-3.6 4.2 3.6 4.2H6z"/><circle class="a" cx="10.6" cy="8.2" r="1.7"/></svg>', Career: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="f" d="M3 21v-7.6h4.6V21zM16.4 21v-5.6H21V21zM9.7 21V8.6h4.6V21z"/><circle class="a" cx="12" cy="4.4" r="2"/></svg>', Bag: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle class="f" cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle class="a" cx="12" cy="12" r="1.8"/></svg>'};
$$('#dock .tab').forEach(t => t.insertAdjacentHTML('afterbegin', TABIC[t.dataset.ic] || ICO[t.dataset.ic]));
$('#scflap').innerHTML = DGB.flap(1);
function mapFlags(){ $('#mapopts').classList.toggle('on', favOnly || evOnMap || satOn); }
$('#mapopts').onclick = () => quitPick() || B.dock.menu([
  { icon: ICO.List, t: 'All courses', s: 'Favorites first, then the closest', run(){ openList(); } },
  { icon: ICO.Star, t: favOnly ? 'Show every course' : 'Only my favorites', s: favOnly ? 'Favorites are showing now' : 'The ones with a star', run(){
    if (!favOnly && !favs.size) return toast('Star a course first');
    favOnly = !favOnly; mapFlags(); renderPins(); if (favOnly && gm) gm.fitBox(boxOf(allCourses().filter(isFav))); else ruler(DGB.range(), true); } },
  { icon: ICO.Events, t: evOnMap ? 'Hide tournaments' : 'Show tournaments', s: 'Within 3 hours of home', run(){
    if (!events.length) return toast('No tournaments posted right now');
    evOnMap = !evOnMap; mapFlags(); renderPins(); if (evOnMap && gm) gm.fitBox(boxOf(events.filter(e => e.lat && e.drive <= 180).map(e => ({ lat: e.lat, lon: e.lon })))); } },
  { icon: ICO.Wind, t: windOn ? 'Hide wind on the map' : 'Wind on the map', s: windOn ? 'Follows the hour on the board' : 'See which way it blows', run(){ windOn = !windOn; B.lset('dg:wind', windOn ? '1' : '0'); } },
  { icon: ICO.Car, t: 'How far to drive', s: $('#drivet').textContent || 'Closer or farther courses', run(){ DGB.drive(true); } },
  { icon: ICO.Layers, t: satOn ? 'Plain map' : 'Satellite', s: satOn ? 'Roads and water' : 'See the fairways from above', run(){ satOn = !satOn; mapFlags(); if (gm) gm.setSatellite(satOn); } },
], '<div class="key"><span><i style="background:var(--pri)"></i>18 holes</span><span><i style="background:var(--short)"></i>Short</span><span><i style="background:var(--hot)"></i>Favorite</span></div>');
$('#listbtn').onclick = openList;
// The drive circle only shows while the drive picker is open (opened from the map options menu).
{ const drive0 = DGB.drive; DGB.drive = on => { drive0(on); if (gm && gm._ring) gm._ring.setVisible(on); }; }

/* ---------- wind-first weather ---------- */
// Gusts count: a 6 mph day with 26 mph gusts is not calm on a putt.
const windLevel = (mph, gust) => Math.max(mph < 8 ? 0 : mph < 14 ? 1 : mph < 21 ? 2 : 3, gust == null ? 0 : gust < 18 ? 0 : gust < 28 ? 1 : gust < 36 ? 2 : 3);
const WIND_WORD = ['Calm', 'Breezy', 'Windy', 'Very windy'];
const hr12 = h => (h % 12 || 12) + (h < 12 ? ' am' : ' pm');
const hrShort = h => (h % 12 || 12) + (h < 12 ? 'a' : 'p');
function arrow(dir){
  // Points the way the wind blows (from dir toward dir+180).
  return '<div class="wind-arrow"><svg width="26" height="26" viewBox="0 0 24 24" style="transform:rotate('+((dir||0)+180)+'deg)"><path d="M12 3l5 9h-3.5v9h-3v-9H7z" fill="var(--pri)"/></svg></div>';
}
// Playable daylight hours, local time. Dark falls about 5:30 in winter and 8 in summer.
function dayHours(date){
  const m = +date.slice(5, 7), end = [17,18,19,19,20,20,20,20,19,19,17,17][m-1];
  let start = 7;
  if (date === TODAY) start = Math.max(start, new Date().getHours());
  return [start, end];
}
function calmest(hours, from, to){
  let best = null;
  for (let h = from; h + 2 <= to; h++){
    const a = hours.find(x => x.h === h), b = hours.find(x => x.h === h + 1);
    if (!a || !b) continue;
    const score = (a.wind + b.wind)/2 + 0.3*(a.gust + b.gust)/2 + ((a.pop||0) + (b.pop||0))/40;
    if (!best || score < best.score) best = { h, score, wind: Math.round((a.wind + b.wind)/2) };
  }
  return best;
}
function windHTML(w, hours, date){
  let h = '<div class="wind">';
  if (w.fc){
    const lv = windLevel(w.fc.wind, w.fc.gust), dir = B.weather.compass(w.fc.dir);
    h += '<div class="wind-top">'+(w.fc.dir != null ? arrow(w.fc.dir) : '')+
      '<div><div class="wind-big">'+w.fc.wind+' <small>mph'+(dir ? ' from the '+dir : '')+'</small></div>'+
      '<div style="font-size:14px;color:var(--muted)">'+(w.fc.gust > w.fc.wind + 4 ? 'Gusts to '+w.fc.gust+' mph' : 'Steady')+'</div></div>'+
      '<span class="wind-word w'+lv+'">'+WIND_WORD[lv]+'</span></div>';
    const [from, to] = dayHours(date);
    if (hours && hours.length && to - from >= 2){
      const best = calmest(hours, from, to);
      if (best) h += '<div class="calm">Calmest: <b>'+hr12(best.h)+' to '+hr12(best.h + 2)+'</b>, about '+best.wind+' mph</div>';
      h += '<div class="wh">'+hours.filter(x => x.h >= from && x.h < to).map((x, i) =>
        '<div class="'+(best && (x.h === best.h || x.h === best.h + 1) ? 'ok' : '')+'" style="--i:'+i+'">'+x.wind+'<i style="height:'+Math.max(4, Math.min(78, x.wind * 4))+'px"></i>'+(x.h % 12 || 12)+'</div>').join('')+'</div>';
    }
    h += '<div class="wind-row"><span><b>'+w.fc.hi+'°</b> / '+w.fc.lo+'°</span><span>'+esc(w.fc.label)+'</span><span>Rain <b>'+(w.fc.pop == null ? '?' : w.fc.pop)+'%</b></span></div>';
  } else if (w.tooFar){
    h += '<div style="color:var(--muted)">Wind and weather show up about two weeks before.</div>';
  } else if (w.offline){
    h += '<div style="color:var(--muted)">No signal for the forecast right now.</div>';
  }
  if (w.sun && !w.past) h += '<div class="wind-row"><span>Sunrise '+w.sun.rise+'</span><span>Sunset '+w.sun.set+'</span></div>';
  return h + '</div>';
}
function windSlot(lat, lon, date, id){
  const el = document.getElementById(id); if (!el) return;
  el.innerHTML = '<div class="wind loading">Checking the wind…</div>';
  Promise.all([B.weather.forDay(lat, lon, date), B.weather.hours(lat, lon, date).catch(() => null)]).then(([w, hours]) => {
    const cur = document.getElementById(id); if (!cur) return;
    if (w.past){ cur.innerHTML = ''; return; }
    cur.innerHTML = windHTML(w, hours, date);
  });
}

/* ---------- wet courses ---------- */
// How much rain fell at each course in the last 48 hours (Open-Meteo, one request for all, kept 3 hours).
// Over about an inch reads as soggy; Dad can mark a course that floods or stays muddy, and then less rain counts.
const WETKEY = 'dg:wetwx', MUDKEY = 'dg:muddy';
let wet = (() => { try { return JSON.parse(localStorage.getItem(WETKEY)) || null; } catch(e){ return null; } })();
const muddy = new Set((() => { try { return JSON.parse(localStorage.getItem(MUDKEY)) || []; } catch(e){ return []; } })());
const isMuddy = c => muddy.has(c.id);
function setMuddy(c, on){ if (on) muddy.add(c.id); else muddy.delete(c.id); try { localStorage.setItem(MUDKEY, JSON.stringify([...muddy])); } catch(e){} }
const rainAt = c => wet && wet.v && wet.v[c.id] != null ? wet.v[c.id] : null;
// 0 dry, 1 may be wet, 2 likely soggy
function wetLevel(c){
  const r = rainAt(c); if (r == null) return 0;
  const k = isMuddy(c) ? 0.5 : 1;
  return r >= 1 * k ? 2 : r >= 0.4 * k ? 1 : 0;
}
const WETWORD = ['', 'May be wet', 'Likely soggy'];
async function loadWet(force){
  if (!force && wet && Date.now() - wet.at < 3 * 36e5) return;
  const cs = allCourses().filter(c => isFinite(c.lat) && isFinite(c.lon));
  const v = {};
  try {
    for (let i = 0; i < cs.length; i += 50){
      const part = cs.slice(i, i + 50), ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 10000);
      const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude='+part.map(c => c.lat.toFixed(3)).join(',')+'&longitude='+part.map(c => c.lon.toFixed(3)).join(',')+
        '&hourly=precipitation&past_hours=48&forecast_hours=1&precipitation_unit=inch&timezone=America%2FNew_York', { signal: ctl.signal }).finally(() => clearTimeout(t));
      if (!r.ok) return;
      let j = await r.json(); if (!Array.isArray(j)) j = [j];
      j.forEach((x, k) => { const a = x && x.hourly && x.hourly.precipitation; if (a) v[part[k].id] = Math.round(a.slice(0, 48).reduce((m, y) => m + (+y || 0), 0) * 100) / 100; });
    }
    wet = { at: Date.now(), v };
    try { localStorage.setItem(WETKEY, JSON.stringify(wet)); } catch(e){}
  } catch(e){}
}
function wetHTML(c){
  const r = rainAt(c), l = wetLevel(c);
  const fmt = x => x < 0.05 ? 'no rain' : (x < 0.1 ? 'a trace' : x.toFixed(x < 1 ? 2 : 1)+' in') + ' of rain';
  return (r != null ? '<div class="tip wet l'+l+'">'+(l ? '<b>'+WETWORD[l]+'.</b> ' : '<b>Dry enough.</b> ')+'About '+fmt(r)+' here in the last two days.'+(l === 2 ? ' Expect puddles on low fairways and muddy tee pads.' : '')+'</div>' : '')+
    '<button class="rowb tog'+(isMuddy(c) ? ' on' : '')+'" id="mudbtn" aria-pressed="'+isMuddy(c)+'">'+ICO.Place+'<span><b>Floods or stays muddy</b><small>'+(isMuddy(c) ? 'Marked. Less rain counts as soggy here.' : 'Mark it if this course holds water')+'</small></span></button>';
}

/* ---------- sheet ---------- */
B.sheet.init();
B.sheet.onClose = () => { B.wx.focus(null); if (selId){ selId = null; renderPins(); } };
const X = B.X;

/* ---------- course card ---------- */
// A fairway drawn for each course: same shape every time, longer courses bend more. The disc flies it when the card opens.
function fairway(c){
  let h = 7; for (const x of c.id) h = (h * 33 + x.charCodeAt(0)) >>> 0;
  const r = (n, m) => ((h >>> n) % 100) / 100 * m, main = (c.layouts || []).slice().sort((a, b) => b.ft - a.ft)[0], ft = main ? main.ft : 0;
  const s = (h & 1 ? 1 : -1), y0 = 78 - r(3, 14), y1 = 34 + r(5, 24), b1 = s * (22 + r(7, 22)), b2 = -s * (10 + r(9, 26));
  const d = 'M34 '+y0.toFixed(0)+'C120 '+(y0 + b1).toFixed(0)+' 210 '+(y1 + b2).toFixed(0)+' 306 '+y1.toFixed(0);
  let trees = ''; for (let i = 0; i < 16; i++){ const x = 16 + ((h >>> (i % 13)) * (i + 3) * 37) % 330, up = i % 2, y = up ? 8 + (i * 17 + (h >>> 4)) % 14 : 100 + (i * 13 + (h >>> 6)) % 12; trees += '<circle cx="'+x+'" cy="'+y+'" r="'+(7 + (i * 5 + h) % 8)+'"/>'; }
  return '<div class="hero fair"><svg viewBox="0 0 350 112" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g class="tr">'+trees+'</g><path class="rough" d="'+d+'"/><path class="cut" d="'+d+'"/><path class="line" d="'+d+'"/>'+
    '<rect class="tee" x="20" y="'+(y0 - 6).toFixed(0)+'" width="16" height="12" rx="2"/><g class="bsk" transform="translate(306 '+y1.toFixed(0)+')"><path d="M0 9V-17M-7-17H7M-6-16-4-7M6-16 4-7M-2-16-1-7M2-16 1-7M-8-6H8L6-1H-6z"/></g>'+
    '<g class="dsc" style="offset-path:path(\''+d+'\')"><ellipse rx="7" ry="4.5"/><ellipse rx="3.5" ry="2"/></g></svg>'+'</div>';
}
const rowb = (id, ic, t, s, cls) => '<button class="rowb'+(cls ? ' '+cls : '')+'" id="'+id+'">'+ICO[ic]+'<span><b>'+t+'</b>'+(s ? '<small>'+s+'</small>' : '')+'</span></button>';
function openCourse(id, fly){
  const c = courseById(id); if (!c) return;
  selId = id; renderPins();
  B.wx.focus({ lat: c.lat, lon: c.lon, name: c.short || c.name }); // the board shows this place's wind until the card closes
  if (fly && gm) gm.flyTo(c.lat, c.lon, 14);
  const lays = (c.layouts || []).map(l => '<div class="lay"><span class="ln">'+esc(l.n)+'</span><span class="lf">'+fmtFt(l.ft)+'</span>'+
    (l.lv ? '<span class="lv '+l.lv.replace(' ','')+'">'+(LV[l.lv] || esc(l.lv))+'</span>' : '')+'</div>').join('');
  const amen = (c.amen || []).map(a => ({ restroom:'Restrooms', water:'Water', dogs:'Dogs OK' })[a]).filter(Boolean);
  const bits = [c.baskets && 'Baskets: '+esc(c.baskets), c.tees && 'Tees: '+esc(c.tees).toLowerCase(), amen.length && amen.join(', '), c.since && 'Since '+c.since].filter(Boolean);
  const myRounds = rounds.filter(r => r.course === id && r.date >= TODAY).sort((a,b) => a.date.localeCompare(b.date))
    .map(r => '<button class="tip" style="display:block;width:100%;text-align:left" data-round="'+esc(r.doc)+'"><b>You\'re playing</b> '+fmtDay(r.date)+(r.layout?' · '+esc(r.layout):'')+(r.note?'<br>'+esc(r.note):'')+'</button>').join('');
  const played = rounds.filter(r => r.course === id && r.date < TODAY).length;
  const evHere = events.filter(e => (e.course || e.near) === id).map(e =>
    '<button class="tip" style="display:block;width:100%;text-align:left" data-ev="'+esc(e.id)+'"><b>Tournament</b> '+evRange(e)+'<br>'+esc(e.name)+'</button>').join('');
  const long = (c.layouts || []).reduce((m, l) => Math.max(m, l.ft), 0);
  B.sheet.open(
    fairway(c).replace(/<\/div>$/, '<i class="satdot"></i><button class="satgo" id="satgo">'+ICO.Layers+'Full map</button><button class="favbtn'+(isFav(c)?' on':'')+'" id="favbtn" aria-label="Favorite" aria-pressed="'+isFav(c)+'">'+ICO.Star+'</button></div>')+
    '<div class="shead"><h2>'+esc(c.name)+'</h2><div class="meta">'+(c.city ? esc(c.city)+', ' : '')+(c.mine ? 'about ' : '')+driveText(c.drive)+' drive</div>'+X+'</div>'+
    '<div class="stat"><div><b data-count="'+(c.holes || 0)+'">'+(c.holes || '?')+'</b><small>holes</small></div>'+
      (long ? '<div><b data-count="'+long+'">'+long.toLocaleString('en-US')+'</b><small>feet, longest tees</small></div>' : '<div><b>'+played+'</b><small>rounds played</small></div>')+
      (c.rating ? '<div><b>'+c.rating.toFixed(1)+'</b><small>rating of 5</small></div>' : '<div><b>'+c.drive+'</b><small>min away</small></div>')+'</div>'+
    (c.note ? '<p class="p">'+esc(c.note)+'</p>' : '')+
    myRounds+ evHere +
    '<div class="mlabel">Wind today</div><div id="cwx"></div><div id="cwet">'+wetHTML(c)+'</div>'+
    (lays ? '<div class="mlabel">Tees and length</div><div class="lays">'+lays+'</div>' : '')+
    (bits.length ? '<div class="small">'+bits.join(' · ')+'</div>' : '')+
    (c.udisc ? '<div class="small">Rated by '+(c.ratings||0).toLocaleString('en-US')+' players. <a href="https://udisc.com/courses/'+esc(c.udisc)+'" target="_blank" rel="noopener">Hole maps on UDisc</a></div>' : '')+
    nearStops(c)+
    B.notes.html('course:'+c.id, 'Tricky holes, where to park, which tees')+
    '<div class="rows">'+rowb('planbtn', 'Plan', 'Plan a round', 'Pick a day, see the wind')+(INCAR ? '' : rowb('carbtn', 'Car', 'Send to Tesla'))+(c.mine ? rowb('editbtn', 'Edit', 'Edit')+rowb('delbtn', 'Trash', 'Remove', '', 'warn') : '')+'</div>'+
    '<div class="acts dk"><a class="btn" href="'+directions(c)+'" target="_blank" rel="noopener">'+ICO.Go+'Directions</a><button class="btn pri" id="playbtn">Keep score</button></div>',
    b => {
      B.satellite(b.querySelector('.hero') || $('#sheethead .hero'), { key: CFG.mapsKey, lat: c.lat, lon: c.lon }); B.notes.bind(b);
      b.querySelector('#satgo').onclick = () => { B.sheet.close(); satOn = true; mapFlags(); if (gm){ gm.setSatellite(true); gm.setCenter(c.lat, c.lon, 16); } };
      windSlot(c.lat, c.lon, TODAY, 'cwx');
      const wire = () => { const m = b.querySelector('#mudbtn'); if (m) m.onclick = () => { setMuddy(c, !isMuddy(c)); b.querySelector('#cwet').innerHTML = wetHTML(c); wire(); renderPins(); }; };
      wire(); loadWet().then(() => { const w = b.querySelector('#cwet'); if (w && w.isConnected){ w.innerHTML = wetHTML(c); wire(); } });
      b.querySelectorAll('[data-stop]').forEach(x => x.onclick = () => openStop(x.dataset.stop, true));
      b.querySelector('#favbtn').onclick = () => { toggleFav(c); const f = b.querySelector('#favbtn'); f.classList.toggle('on', isFav(c)); f.setAttribute('aria-pressed', isFav(c)); };
      b.querySelector('#planbtn').onclick = () => openRoundForm(null, c.id);
      const cb = b.querySelector('#carbtn'); if (cb) cb.onclick = () => sendToCar(c);
      b.querySelector('#playbtn').onclick = () => startScore(c);
      b.querySelectorAll('[data-round]').forEach(x => x.onclick = () => openRound(x.dataset.round));
      b.querySelectorAll('[data-ev]').forEach(x => x.onclick = () => openEvent(x.dataset.ev));
      if (c.mine){
        b.querySelector('#editbtn').onclick = () => openCourseForm(c);
        b.querySelector('#delbtn').onclick = () => { B.sheet.close(); B.removeWithUndo(store, 'courses', c.doc, c.short || c.name); };
      }
    });
}
const stopRow = (p, dt) => '<button class="row" data-stop="'+esc(p.id)+'"><span class="mk g">'+ICO[STOPS[p.kind].i]+'</span><span class="tx"><span class="t">'+esc(p.name)+'</span><br><span class="s">'+esc([STOPS[p.kind].t, p.city].filter(Boolean).join(' · '))+'</span></span><span class="dt">'+dt+'</span></button>';
// His saved places close to a course.
function nearStops(c){
  const xs = stops.map(p => [miles(c, p), p]).filter(x => x[0] <= 12).sort((a, b) => a[0] - b[0]).slice(0, 4);
  return xs.length ? '<div class="mlabel">Your places nearby</div><div class="list">'+xs.map(([m, p]) => stopRow(p, (m < 10 ? m.toFixed(1) : Math.round(m))+' mi')).join('')+'</div>' : '';
}
function openStop(id, fly){
  const p = stops.find(x => x.id === id); if (!p) return;
  selId = id; renderPins();
  B.wx.focus({ lat: p.lat, lon: p.lon, name: p.short || p.name }); // the board shows this place's wind until the card closes
  if (fly && gm) gm.flyTo(p.lat, p.lon, 14);
  const near = allCourses().map(c => [miles(p, c), c]).sort((a, b) => a[0] - b[0])[0];
  const link = (href, ic, t) => '<a class="rowb" href="'+esc(href)+'"'+(/^http/.test(href) ? ' target="_blank" rel="noopener"' : '')+'>'+ICO[ic]+'<span><b>'+t+'</b></span></a>';
  B.sheet.open('<div class="shead"><h2>'+esc(p.name)+'</h2><div class="meta">'+STOPS[p.kind].t+', '+(p.city ? esc(p.city)+', ' : '')+'about '+driveText(p.drive)+' drive</div>'+X+'</div>'+
    (p.note ? '<p class="p lead">'+esc(p.note)+'</p>' : '')+(p.addr ? '<div class="small">'+esc(p.addr)+'</div>' : '')+
    (near ? '<div class="mlabel">Closest course</div><div class="list"><button class="row" data-near="'+esc(near[1].id)+'"><span class="tx"><span class="t">'+esc(near[1].name)+'</span></span><span class="dt">'+near[0].toFixed(1)+' mi</span></button></div>' : '')+
    B.notes.html('stop:'+p.id)+
    '<div class="rows">'+(p.phone ? link('tel:'+p.phone.replace(/[^\d+]/g, ''), 'Phone', 'Call '+esc(p.phone)) : '')+(p.web ? link(p.web, 'Web', 'Website') : '')+rowb('editbtn', 'Edit', 'Edit')+rowb('delbtn', 'Trash', 'Remove', '', 'warn')+'</div>'+
    '<div class="acts dk"><button class="btn" id="carbtn">'+ICO.Car+'Tesla</button><a class="btn pri" href="'+directions(p)+'" target="_blank" rel="noopener">Directions</a></div>',
    b => {
      b.querySelector('#carbtn').onclick = () => sendToCar(p); B.notes.bind(b);
      b.querySelector('#editbtn').onclick = () => openStopForm(p);
      b.querySelector('#delbtn').onclick = () => { B.sheet.close(); B.removeWithUndo(store, 'courses', p.doc, p.name); };
      const n = b.querySelector('[data-near]'); if (n) n.onclick = () => openCourse(n.dataset.near, true);
    });
}
/* ---------- list ---------- */
function openList(){
  if (!wet || Date.now() - wet.at > 3 * 36e5) loadWet().then(() => { if (B.sheet.isOpen() && $('#sbody .grp')) openList(); });
  const all = allCourses().slice().sort((a,b) => a.drive - b.drive);
  const row = c => '<button class="row" data-id="'+esc(c.id)+'"><span class="mk" style="background:var(--'+({ fav:'accent', mine:'mine', short:'short', full:'pri' })[pinCls(c)]+')"></span>'+
    '<span class="tx"><span class="t">'+esc(c.name)+'</span><br><span class="s">'+(c.holes ? c.holes+' holes · ' : '')+esc(c.city)+(wetLevel(c) ? ' · <em class="wetx l'+wetLevel(c)+'">'+WETWORD[wetLevel(c)]+'</em>' : '')+'</span></span><span class="dt">'+c.drive+' min</span></button>';
  const grp = (xs, title) => xs.length ? '<div class="grp">'+title+'</div><div class="list">'+xs.map(row).join('')+'</div>' : '';
  const fav = all.filter(isFav), rest = all.filter(c => !isFav(c));
  B.sheet.open('<div class="shead"><h2>'+(stops.length ? 'Courses and places' : 'All courses')+'</h2><div class="meta">Closest first, without traffic</div>'+X+'</div>'+
    B.findBox(stops.length ? 'Find a course, place or town' : 'Find a course or town') + grp(fav, 'Favorites') +
    (stops.length ? '<div class="grp">Your places</div><div class="list">'+stops.slice().sort((a, b) => a.drive - b.drive).map(p => stopRow(p, p.drive+' min')).join('')+'</div>' : '') + grp(rest.filter(c => c.mine), 'Your courses') +
    grp(rest.filter(c => !c.mine && c.drive <= 30), 'Within 30 minutes') + grp(rest.filter(c => !c.mine && c.drive > 30 && c.drive <= 60), '30 minutes to an hour') +
    grp(rest.filter(c => !c.mine && c.drive > 60), 'One to two hours') +
    '<div class="rows">'+rowb('tosend', 'Go', 'Send my favorites and rounds to Brooks')+'</div>',
    b => {
      B.wireFind(b);
      b.querySelectorAll('.row').forEach(r => r.onclick = () => { B.tabs.go('mapview'); if (r.dataset.stop) openStop(r.dataset.stop, true); else openCourse(r.dataset.id, true); });
      b.querySelector('#tosend').onclick = openData;
    }, { tall: true });
}

/* ---------- add menu ---------- */
$('#plus').onclick = () => { quitPick(); B.dock.menu([
  { icon: ICO.Courses, t: 'Add a course', s: 'One that isn\'t on the map yet', run: () => openCourseForm(null) },
  { icon: ICO.Place, t: 'Add a place', s: 'A restaurant, a shop, a hotel', run: () => openStopForm(null) },
  { icon: ICO.Disc, t: 'Add a disc', s: 'Into your library and the bag', run: () => openDiscForm(null) },
  { icon: ICO.Plan, t: 'Plan a round', s: 'Pick a day, see the wind', run: () => openRoundForm() },
  { icon: ICO.Score, t: 'Keep score', s: 'Starts with the course you\'re at', run: pickToScore },
]); };
// Where he is comes first; with no location, the courses he plays most, then the closest to home.
function pickToScore(){
  const n = {}; rounds.forEach(r => n[r.course] = (n[r.course] || 0) + 1);
  const show = (xs, note) => { const el = document.getElementById('pscore'); if (!el) return;
    el.innerHTML = '<div class="meta">'+note+'</div><div class="list">'+xs.slice(0, 12).map(c => '<button class="row" data-id="'+esc(c.id)+'">'+(isFav(c) ? '<span class="mk" style="background:var(--accent)"></span>' : '')+'<span class="tx"><span class="t">'+esc(c.name)+'</span><br><span class="s">'+(c.holes ? c.holes+' holes · ' : '')+esc(c.city)+'</span></span></button>').join('')+'</div>';
    el.querySelectorAll('.row').forEach(r => r.onclick = () => startScore(courseById(r.dataset.id))); };
  B.sheet.open('<div class="shead"><h2>Which course?</h2>'+X+'</div><div id="pscore"></div>');
  show(allCourses().slice().sort((a, b) => (isFav(b) - isFav(a)) || (n[b.id] || 0) - (n[a.id] || 0) || a.drive - b.drive), 'Favorites and most played first');
  if (navigator.geolocation) navigator.geolocation.getCurrentPosition(p => { const at = { lat: p.coords.latitude, lon: p.coords.longitude };
    // The course he's standing on first, then his home courses, then the rest by distance.
    const d = c => B.miles(at, c), here = c => d(c) < 0.6;
    show(allCourses().slice().sort((a, b) => (here(b) - here(a)) || (isFav(b) - isFav(a)) || d(a) - d(b)), allCourses().some(here) ? 'Where you are, then your courses' : 'Your courses, then closest to you'); }, () => {}, { timeout: 8000, maximumAge: 120000 });
}

/* ---------- add / edit a course ---------- */
let draft = null;
const afterSave = (btn, id, open) => B.saved(btn, () => { draft = null; B.sheet.close(); B.tabs.go('mapview'); DGB.drop = id; loadFromStore(); setTimeout(open, 450); });
function openCourseForm(existing, keep){
  if (!keep) draft = existing ? { doc: existing.doc, name: existing.name, city: existing.city, holes: existing.holes || '', note: existing.note, lat: existing.lat, lon: existing.lon }
                              : { name:'', city:'', holes:'', note:'', lat:null, lon:null };
  B.placeForm({ title: draft.doc ? 'Edit course' : 'Add a course', ph: 'Course name', d: draft, key: CFG.mapsKey, near: HOME, map: !!gm, toMap: startPick,
    onPick: (p, d) => { d.city = p.town || d.city; },
    rows: d => B.textRow('holes', 'Holes', d.holes ? String(d.holes) : '', '18', { num: true, max: 2 })+B.textRow('city', 'Town', d.city, 'Delray Beach', { max: 80, cap: 'words' })+B.textRow('note', 'Note', d.note, 'Tight woods on the back nine', { multi: true, max: 600 }),
    save(d, btn){ const id = store.put('courses', d.doc, { name: d.name.trim(), city: d.city.trim(), holes: parseInt(d.holes, 10) || 0, note: d.note.trim(), lat: d.lat, lon: d.lon });
      if (id) afterSave(btn, 'u_'+id, () => openCourse('u_'+id, true)); } });
}
/* ---------- add / edit a place that isn't a course ---------- */
const FOOD_TYPES = ['restaurant', 'cafe', 'bakery', 'bar', 'meal_takeaway', 'food', 'coffee_shop', 'seafood_restaurant'];
const STAY_TYPES = ['lodging', 'hotel', 'motel', 'campground', 'rv_park'];
function openStopForm(existing, keep){
  if (!keep) draft = existing ? { stop: true, doc: existing.doc, kind: existing.kind, name: existing.name, city: existing.city, note: existing.note, lat: existing.lat, lon: existing.lon, addr: existing.addr, web: existing.web, phone: existing.phone }
                              : { stop: true, kind: 'food', name: '', city: '', note: '', lat: null, lon: null, addr: '', web: '', phone: '' };
  B.placeForm({ title: draft.doc ? 'Edit place' : 'Add a place', ph: 'Name or address', d: draft, key: CFG.mapsKey, near: HOME, map: !!gm, toMap: startPick,
    // A new place takes its kind from what Google calls it, unless he already chose one.
    onPick(p, d){ Object.assign(d, { city: p.town || d.city, web: p.web, phone: p.phone });
      if (!d.doc && !d.chose) d.kind = p.types.some(t => FOOD_TYPES.includes(t)) ? 'food' : p.types.some(t => STAY_TYPES.includes(t)) ? 'stay' : /\bdiscs?\b/i.test(p.name) ? 'shop' : 'other'; },
    changed(f, F){ if (f === 'kind') F.d.chose = true; },
    rows(d){ const near = d.lat == null ? null : allCourses().map(c => [miles(d, c), c]).sort((a, b) => a[0] - b[0])[0];
      return B.pickRow('kind', 'Type', Object.keys(STOPS).map(k => [k, STOPS[k].t, ICO[STOPS[k].i]]), d.kind)+B.textRow('city', 'Town', d.city, 'Delray Beach', { max: 80, cap: 'words' })+
        (near && near[0] < 60 ? B.row('Closest course', esc(near[1].short || near[1].name)) : '')+B.textRow('note', 'Note', d.note, STOPS[d.kind].ph, { multi: true, max: 600 }); },
    save(d, btn){ const id = store.put('courses', d.doc, { kind: d.kind, name: d.name.trim(), city: d.city.trim(), note: d.note.trim(), holes: 0, lat: d.lat, lon: d.lon, addr: d.addr || '', web: d.web || '', phone: d.phone || '' });
      if (id) afterSave(btn, 'p_'+id, () => openStop('p_'+id, true)); } });
}
function startPick(){
  B.sheet.close(); B.tabs.go('mapview');
  picking = true; document.body.classList.add('picking'); $('#pick').classList.add('on');
  B.dock.acts([{ t: 'Cancel', run: () => endPick(false) }, { t: 'Use this spot', pri: true, run: () => endPick(true) }]);
  if (draft.lat != null) gm.setCenter(draft.lat, draft.lon, Math.max(gm.zoom(), 15));
}
function endPick(ok){
  if (ok && gm){ const c = gm.center(); draft.lat = c.lat; draft.lon = c.lon; draft.addr = ''; }
  quitPick();
  if (draft.stop) openStopForm(null, true); else openCourseForm(null, true);
}
// Leaving the map (another tab, or +) drops the pick without saving it.
function quitPick(){
  if (!picking) return;
  picking = false; document.body.classList.remove('picking'); $('#pick').classList.remove('on'); B.dock.show('tabs');
}

/* ---------- plan a round ---------- */
const byPlay = () => allCourses().slice().sort((a, b) => (isFav(b) - isFav(a)) || a.drive - b.drive);
function openRoundForm(date, course){
  const c0 = courseById(course), d = { course: c0 ? c0.id : '', date: date || nextSaturday(), time: '', layout: '', note: '' };
  const tees = c => (c && c.layouts || []).length > 1 ? B.pickRow('layout', 'Tees', c.layouts.map(l => [l.n, l.n]), d.layout, 'Any') : '';
  B.findForm({ title: 'Plan a round', ph: 'Which course?', d, value: c0 ? c0.name : '', picked: !!c0,
    search: q => { const w = q.toLowerCase(); return byPlay().filter(c => !w || (c.name+' '+c.city).toLowerCase().includes(w)).slice(0, 6).map(c => ({ k: c.id, n: c.name, s: [c.holes && c.holes+' holes', c.city].filter(Boolean).join(', '), right: driveText(c.drive), icon: ICO[isFav(c) ? 'Star' : 'Courses'] })); },
    pick: k => { d.course = k; d.layout = ''; },
    rows: () => '<label class="rowf"><span>Day</span><input type="date" id="qd" value="'+esc(d.date)+'" min="'+TODAY+'"></label>'+timeRow(d.time)+tees(courseById(d.course))+B.textRow('note', 'Note', d.note, 'With Brooks', { max: 200 })+'<div id="qwx"></div><div id="qrain"></div>',
    wire(rest, F){ if (!F.picked) return; const c = courseById(d.course), wx = () => { if (c && d.date){ windSlot(c.lat, c.lon, d.date, 'qwx'); B.rain.slot({ lat: c.lat, lon: c.lon, date: d.date, time: d.time }, 'qrain'); } }; rest.querySelector('#qd').onchange = e => { d.date = e.target.value; wx(); F.mark(); }; rest.querySelector('#qt').onchange = e => { d.time = e.target.value; if (c && d.date) B.rain.slot({ lat: c.lat, lon: c.lon, date: d.date, time: d.time }, 'qrain'); }; wx(); },
    ready: (d, F) => !F.picked || !d.course ? 'Pick a course first' : !d.date ? 'Pick a day first' : '',
    save(d, btn){ const c = courseById(d.course);
      if (!store.put('rounds', null, { course: c.id, courseName: c.name, date: d.date, time: d.time || '', layout: d.layout, note: d.note.trim(), created: Date.now() })) return;
      B.saved(btn, () => { B.sheet.close(); const t = parse(d.date); calMonth = new Date(t.getFullYear(), t.getMonth(), 1); calSel = d.date; calMode = 'cal'; B.tabs.go('cal'); toast(fmtDay(d.date)+' at '+(c.short || c.name)); }); } });
}

/* ---------- rounds tab: wind this week + calendar ---------- */
let calMonth = new Date(NOW.getFullYear(), NOW.getMonth(), 1), calSel = null;
let week = null;
async function loadWeek(){
  const k = 'dg:week:'+TODAY;
  try { const hit = JSON.parse(localStorage.getItem(k)); if (hit && Date.now() - hit.at < 3*36e5){ week = hit.days; return; } } catch(e){}
  try {
    const ac = new AbortController(), timer = setTimeout(() => ac.abort(), 8000);
    const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude='+HOME.lat+'&longitude='+HOME.lon+
      '&daily=wind_speed_10m_max,wind_gusts_10m_max,precipitation_probability_max,temperature_2m_max'+
      '&hourly=wind_speed_10m&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto&forecast_days=7', { signal: ac.signal });
    const j = await r.json(), d = j.daily; clearTimeout(timer);
    // Daytime wind (8 am to 5 pm) matters more than the daily max, which is often mid-afternoon or overnight.
    const dayWind = date => { const xs = j.hourly.time.map((t,i) => [t, j.hourly.wind_speed_10m[i]]).filter(([t]) => t.startsWith(date) && +t.slice(11,13) >= 8 && +t.slice(11,13) <= 17).map(x => x[1]);
      return xs.length ? Math.round(xs.reduce((a,b) => a+b, 0)/xs.length) : null; };
    week = d.time.map((t, i) => ({ date: t, wind: dayWind(t) ?? Math.round(d.wind_speed_10m_max[i]), gust: Math.round(d.wind_gusts_10m_max[i]), pop: d.precipitation_probability_max[i], hi: Math.round(d.temperature_2m_max[i]) }));
    try {
      Object.keys(localStorage).filter(x => x.startsWith('dg:week:')).forEach(x => localStorage.removeItem(x));
      localStorage.setItem(k, JSON.stringify({ at: Date.now(), days: week }));
    } catch(e){}
  } catch(e){ week = week || null; }
}
function weekHTML(){
  if (!week) return '<div class="sec"><h3>Wind this week</h3><div class="empty">No signal for the forecast right now.</div></div>';
  const days = week.filter(d => d.date >= TODAY);
  const score = d => d.wind + 0.6*d.gust + (d.pop||0)/10;
  const best = days.slice().sort((a,b) => score(a) - score(b))[0];
  return '<div class="sec"><h3>Wind this week</h3><div class="list">'+days.map(d =>
    '<button class="row" data-wd="'+d.date+'"><span class="mk" style="background:'+['var(--short)','#C9B84A','var(--accent)','var(--warn)'][windLevel(d.wind, d.gust)]+'"></span>'+
    '<span class="tx"><span class="t">'+(d.date === TODAY ? 'Today' : fmtDay(d.date))+(d === best ? ' <span class="badge">BEST DAY</span>' : '')+'</span><br>'+
    '<span class="s">'+WIND_WORD[windLevel(d.wind, d.gust)]+', gusts '+d.gust+' · rain '+d.pop+'% · '+d.hi+'°</span></span><span class="dt">'+d.wind+' mph</span></button>').join('')+
    '</div><div class="note" style="margin-top:6px">Daytime wind near home. Tap a day to plan a round.</div></div>';
}
const segHTML = () => '<div class="phead"><div><h1>'+(calMode === 'events' ? 'Tournaments' : calMode === 'news' ? 'News' : 'Calendar')+'</h1><div class="meta">'+
  (calMode === 'events' ? 'Every Florida event, soonest first' : calMode === 'news' ? 'The tour, the PDGA, video and discs' : 'Your rounds, and the wind for the week')+'</div></div></div>'+
  '<div class="seg pageseg"><button class="'+(calMode==='events'?'on':'')+'" data-m="events">Tournaments</button><button class="'+(calMode==='cal'?'on':'')+'" data-m="cal">Calendar</button><button class="'+(calMode==='news'?'on':'')+'" data-m="news">News</button></div>';
const wireSeg = c => c.querySelectorAll('.pageseg button').forEach(b => b.onclick = () => { calMode = b.dataset.m; renderCal(); c.scrollTop = 0; });
const playing = () => rounds.filter(r => r.ev);
const isPlaying = e => playing().some(r => r.ev === e.id) || !!(player && player.upcoming.has(String(e.id)));
const REACH = [[60, '1 hr'], [120, '2 hrs'], [180, '3 hrs'], [999, 'All Florida']];
const driveText = m => m < 60 ? m+' min' : Math.floor(m/60)+' hr'+(m % 60 ? ' '+(m % 60)+' min' : '');
const evHome = e => { const c = e.course && courseById(e.course); return !!(c && isFav(c)); };
function evCard(e){
  const d = parse(e.start), go = isPlaying(e);
  const bits = [TIER[e.tier] || (e.cls === 'Local' ? 'Local' : ''), e.format && !/^\d/.test(e.format) ? e.format : ''].filter(Boolean);
  return '<button class="evcard'+(go ? ' going' : '')+'" data-ev="'+esc(e.id)+'"><span class="dtile"><b>'+d.getDate()+'</b><span>'+B.MS[d.getMonth()]+'</span><i>'+d.toLocaleDateString('en-US',{weekday:'short'})+'</i></span>'+
    '<span class="tx"><span class="t">'+esc(e.name)+'</span><span class="s">'+esc(e.venue || e.city)+(e.venue ? ', '+esc(e.city) : '')+'</span>'+
    '<span class="tags">'+bits.map(b => '<em>'+esc(b)+'</em>').join('')+'<em class="dr">'+driveText(e.drive)+'</em>'+(e.players ? '<em>'+e.players+' signed up</em>' : '')+(seniorCount(e) ? '<em class="d60">'+seniorCount(e)+' in '+SENIOR+'</em>' : '')+(evHome(e) ? '<em class="home">Your course</em>' : '')+(go ? '<em class="go">You\'re playing</em>' : '')+'</span></span></button>';
}
const newsState = {}; // search, topic, source and sort, kept while the app is open
function renderNews(){
  const c = $('#cal');
  c.innerHTML = segHTML() + '<div id="nview"></div>';
  wireSeg(c);
  B.news.view(c.querySelector('#nview'), { state: newsState });
}
function renderEvents(){
  const c = $('#cal');
  const list = events.filter(e => evShown(e, evReach));
  const mine = events.filter(isPlaying).sort((a, b) => a.start.localeCompare(b.start));
  const next = mine.find(e => (e.end || e.start) >= TODAY);
  let h = segHTML();
  if (next){
    const days = Math.round((parse(next.start) - parse(TODAY)) / 864e5);
    h += '<button class="evhero" data-ev="'+esc(next.id)+'"><span class="k">Next up</span><b>'+esc(next.name)+'</b><span>'+esc(next.venue || next.city)+' · '+driveText(next.drive)+'</span>'+
      '<span class="count"><b>'+(days <= 0 ? 'Today' : days)+'</b>'+(days > 0 ? (days === 1 ? 'day' : 'days') : '')+'</span></button>';
  }
  h += '<div class="reach">'+REACH.map(([m, t]) => { const n = events.filter(e => evShown(e, m)).length;
    return '<button class="'+(evReach === m ? 'on' : '')+'" data-r="'+m+'">'+t+'<small>'+n+'</small></button>'; }).join('')+
    '<button class="div60'+(ma60 ? ' on' : '')+'" id="ma60" aria-pressed="'+ma60+'" aria-label="Only tournaments with MA60 players signed up">'+SENIOR+'<small>60+</small></button></div>';
  if (ma60) h += '<div class="note divnote">Tournaments with someone already signed up in MA60, the amateur division for 60 and over. PDGA lists a division once a player registers, so new events can still add it.</div>';
  if (!list.length) h += '<div class="empty">'+(!events.length ? 'The tournament list didn\'t load. It needs a signal.' : ma60 ? 'No MA60 sign-ups this close yet. Try a longer drive, or check back as events fill.' : 'Nothing posted this close yet. Try a longer drive.')+'</div>';
  let month = '';
  list.forEach(e => { const mk = e.start.slice(0, 7); if (mk !== month){ month = mk; const d = parse(e.start); h += '<div class="grp mhead">'+MF[d.getMonth()]+(d.getFullYear() !== NOW.getFullYear() ? ' '+d.getFullYear() : '')+'</div>'; } h += evCard(e); });
  const lg = leagues.filter(l => (l.drive || 999) <= evReach);
  if (lg.length && !ma60){ h += '<div class="grp mhead">Weekly leagues</div>' + lg.map(l => '<a class="evcard" href="'+esc(l.url)+'" target="_blank" rel="noopener"><span class="dtile"><b>'+esc(l.day || 'Wk')+'</b><span>'+esc(l.time || '')+'</span></span>'+
    '<span class="tx"><span class="t">'+esc(l.name)+'</span><span class="s">'+esc(l.city)+'</span><span class="tags"><em>League</em>'+(l.format ? '<em>'+esc(l.format)+'</em>' : '')+'<em class="dr">'+driveText(l.drive)+'</em>'+(l.course && evHome({course:l.course}) ? '<em class="home">Your course</em>' : '')+'</span></span></a>').join(''); }
  h += '<div class="note">From PDGA and Disc Golf Scene'+(eventsAt ? ', updated '+fmtDay(eventsAt.slice(0,10)) : '')+'. Drive times are estimates from home.</div>';
  c.innerHTML = h;
  wireSeg(c);
  c.querySelectorAll('.reach button[data-r]').forEach(b => b.onclick = () => { evReach = +b.dataset.r; renderEvents(); });
  $('#ma60').onclick = () => { ma60 = !ma60; try { localStorage.setItem('dg:ma60', ma60 ? '1' : '0'); } catch(e){} renderEvents(); };
  c.querySelectorAll('[data-ev]').forEach(b => b.onclick = () => openEvent(b.dataset.ev));
}
function renderCal(){
  if (calMode === 'events') return renderEvents();
  if (calMode === 'news') return renderNews();
  const y = calMonth.getFullYear(), m = calMonth.getMonth();
  const first = new Date(y, m, 1).getDay(), days = new Date(y, m+1, 0).getDate();
  const mStart = ymd(new Date(y,m,1)), mEnd = ymd(new Date(y,m,days));
  let cells = ['S','M','T','W','T','F','S'].map(d => '<div class="dow">'+d+'</div>').join('');
  for (let i=0;i<first;i++) cells += '<div class="day blank"></div>';
  for (let d=1; d<=days; d++){
    const ds = ymd(new Date(y,m,d));
    const rs = rounds.filter(r => r.date === ds), es = events.filter(e => evOn(e, ds) && (isPlaying(e) || e.drive <= 120));
    const dots = es.slice(0,1).map(() => '<i style="background:var(--accent)"></i>').join('') + rs.slice(0,2).map(r => '<i style="background:var(--'+(r.date < TODAY ? 'short' : 'pri')+')"></i>').join('');
    cells += '<button class="day'+(ds===TODAY?' today':'')+(ds===calSel?' sel':'')+'" data-d="'+ds+'"><span class="n">'+d+'</span><span class="dots">'+dots+'</span></button>';
  }
  const isThisMonth = y === NOW.getFullYear() && m === NOW.getMonth();
  let below = '';
  if (calSel){
    const rs = rounds.filter(r => r.date === calSel), es = events.filter(e => evOn(e, calSel) && (isPlaying(e) || e.drive <= 180));
    below += '<div class="sec"><h3>'+fmtDay(calSel, true)+'</h3><div class="list">'+
      (es.map(evRow).join('') + rs.map(roundRow).join('') || '<div class="empty">Nothing planned yet.</div>')+
      '</div><div class="acts"><button class="btn pri" id="planday">Plan a round this day</button></div></div>';
  }
  const up = rounds.filter(r => r.date >= mStart && r.date <= mEnd && r.date >= TODAY).sort((a,b)=>a.date.localeCompare(b.date));
  const past = rounds.filter(r => r.date >= mStart && r.date <= mEnd && r.date < TODAY).sort((a,b)=>b.date.localeCompare(a.date));
  below += '<div class="sec"><h3>Coming up</h3><div class="list">'+(up.map(roundRow).join('') || '<div class="empty">Nothing planned this month. Tap + to plan a round.</div>')+'</div></div>';
  if (past.length) below += '<div class="sec"><h3>Played</h3><div class="list">'+past.map(roundRow).join('')+'</div></div>';

  const c = $('#cal');
  c.innerHTML = segHTML() + (isThisMonth ? weekHTML() : '')+
    '<div class="calhead"><h2>'+MF[m]+'<span class="yr">'+y+'</span></h2><div class="navbtns">'+
    '<button class="round" id="cp" aria-label="Previous month"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10 3 5 8l5 5"/></svg></button>'+
    '<button class="round" id="cn" aria-label="Next month"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 3l5 5-5 5"/></svg></button></div></div>'+
    '<div class="grid">'+cells+'</div>'+below;
  $('#cp').onclick = () => { calMonth = new Date(y, m-1, 1); calSel = null; renderCal(); };
  $('#cn').onclick = () => { calMonth = new Date(y, m+1, 1); calSel = null; renderCal(); };
  c.querySelectorAll('.day[data-d]').forEach(b => b.onclick = () => { calSel = calSel === b.dataset.d ? null : b.dataset.d; renderCal(); });
  c.querySelectorAll('[data-wd]').forEach(b => b.onclick = () => openRoundForm(b.dataset.wd));
  const pd = $('#planday'); if (pd) pd.onclick = () => openRoundForm(calSel);
  c.querySelectorAll('[data-round]').forEach(b => b.onclick = () => openRound(b.dataset.round));
  c.querySelectorAll('[data-ev]').forEach(b => b.onclick = () => openEvent(b.dataset.ev));
  wireSeg(c);
}
function evRow(e){
  return '<button class="row" data-ev="'+esc(e.id)+'"><span class="mk" style="background:var(--accent)"></span><span class="tx"><span class="t">'+esc(e.name)+'</span><br>'+
    '<span class="s">'+(TIER[e.tier] ? TIER[e.tier]+' · ' : '')+evWhere(e)+'</span></span><span class="dt">'+fmtDay(e.start)+'</span></button>';
}
function divLine(e){
  const d = divsOf(e); if (!d) return '';
  const ks = Object.keys(d).sort((a, b) => (b === SENIOR) - (a === SENIOR) || d[b] - d[a]);
  if (!ks.length) return '';
  return '<div class="mlabel">Signed up so far</div><div class="divs">'+ks.map(k => '<span class="'+(k === SENIOR ? 'd60' : '')+'"><b>'+esc(k)+'</b>'+d[k]+'</span>').join('')+'</div>'+
    (d[SENIOR] ? '' : '<div class="small">No one in '+SENIOR+' yet. PDGA shows a division once someone signs up for it.</div>');
}
function openEvent(id){
  const e = events.find(x => x.id === id); if (!e) return;
  const c = evCourse(e);
  const mineR = playing().find(r => r.ev === e.id), over = (e.end || e.start) < TODAY;
  const where = e.venue ? esc(e.venue)+', '+esc(e.city) : c && e.course ? esc(c.name)+', '+esc(c.city) : esc(e.city);
  const lat = e.lat || (c && c.lat), lon = e.lon || (c && c.lon);
  B.sheet.open('<div class="shead"><h2>'+esc(e.name)+'</h2><div class="meta">'+evRange(e)+(TIER[e.tier] ? ', '+TIER[e.tier] : e.cls === 'Local' ? ', local event' : '')+'</div>'+X+'</div>'+
    '<div class="evfacts"><div><b>'+driveText(e.drive)+'</b><span>drive</span></div>'+(e.players ? '<div><b>'+e.players+'</b><span>signed up</span></div>' : '')+(e.format ? '<div><b>'+esc(e.format)+'</b><span>format</span></div>' : '')+'</div>'+
    '<p class="p">'+where+'.'+(!e.course && c ? ' Nearest course in the app: '+esc(c.name)+'.' : '')+'</p>'+divLine(e)+
    (!mineR && player && player.upcoming.has(String(e.id)) ? '<div class="resline">You\'re signed up for this on PDGA.</div>' : '')+
    (lat && e.start <= ymd(new Date(Date.now() + 15*864e5)) && !over ? '<div class="mlabel">Wind that day</div><div id="ewx"></div>' : '')+
    (mineR && mineR.place ? '<div class="resline">You finished <b>'+ord(mineR.place)+'</b>'+(mineR.field ? ' of '+mineR.field : '')+(mineR.div ? ' in '+esc(mineR.div) : '')+(mineR.score ? ' · '+esc(mineR.score) : '')+'</div>' : '')+
    '<div class="rows">'+(lat ? '<a class="rowb" href="'+B.directions(lat, lon, e.venue ? e.venue+', '+e.city+', FL' : null)+'" target="_blank" rel="noopener">'+ICO.Go+'<span><b>Directions</b></span></a>' : '')+
      (e.pdgaUrl && e.pdgaUrl !== e.url ? '<a class="rowb" href="'+esc(e.pdgaUrl)+'" target="_blank" rel="noopener">'+ICO.Web+'<span><b>PDGA page</b></span></a>' : '')+'</div>'+
    '<div class="acts dk">'+(over ? '<button class="btn pri" id="eres">'+(mineR && mineR.place ? 'Edit my result' : 'Log my result')+'</button>'
      : '<button class="btn '+(mineR ? '' : 'pri')+'" id="ego">'+(mineR ? 'Not playing' : 'I\'m playing')+'</button><a class="btn'+(mineR ? ' pri' : '')+'" href="'+esc(e.url)+'" target="_blank" rel="noopener">Sign up</a>')+'</div>',
    () => {
      if ($('#ewx')) windSlot(lat, lon, e.start, 'ewx');
      const go = $('#ego'); if (go) go.onclick = () => {
        if (mineR){ store.remove('rounds', mineR.doc); toast('Taken off your rounds'); }
        else if (store.put('rounds', null, { course: e.course || '', courseName: e.venue || (c && e.course ? c.name : e.city), date: e.start, layout: '', note: e.name, ev: e.id, created: Date.now() })){ celebrate('See you there', 14); toast('On your calendar. Good luck!'); }
        openEvent(id);
      };
      const rs = $('#eres'); if (rs) rs.onclick = () => openResultForm(e, mineR);
    });
}
const ord = n => n + (['th','st','nd','rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10] || 'th');
function openResultForm(e, r){
  const line = (id, t, ph, v, x) => '<label class="rowf"><span>'+t+'</span><input class="rin" id="'+id+'" placeholder="'+ph+'" value="'+esc(v || '')+'" '+(x || '')+'></label>';
  B.sheet.open('<div class="shead"><h2>How did it go?</h2><div class="meta">'+esc(e.name)+'</div>'+X+'</div>'+
    line('xp', 'You finished', '3', r && r.place, 'inputmode="numeric"')+line('xf', 'Out of', '24', r && r.field, 'inputmode="numeric"')+line('xd', 'Division', 'MA50', r && r.div, 'maxlength="30" autocapitalize="characters"')+line('xs', 'Score against par', '-4', r && r.score, 'maxlength="12"')+
    '<div class="acts dk"><button class="btn" data-close style="flex:.6">Cancel</button><button class="btn pri" id="xsave">Save</button></div>', b => {
      b.querySelector('#xsave').onclick = () => {
        const place = parseInt(b.querySelector('#xp').value, 10) || null, field = parseInt(b.querySelector('#xf').value, 10) || null;
        const f = { place, field, div: b.querySelector('#xd').value.trim(), score: b.querySelector('#xs').value.trim(), done: true };
        const ok = r ? store.put('rounds', r.doc, f) : store.put('rounds', null, Object.assign({ course: e.course || '', courseName: e.venue || e.city, date: e.start, layout: '', note: e.name, ev: e.id, created: Date.now() }, f));
        if (!ok) return;
        B.sheet.close();
        if (place === 1) celebrate('Champion!', 60); else if (place && place <= 3) celebrate('Podium!', 40); else celebrate('Logged', 14);
        setTimeout(checkBadges, 900);
      };
    });
}
function roundRow(r){
  const c = courseById(r.course);
  const sub = [r.layout, r.score && 'Score '+r.score, r.note].filter(Boolean).map(esc).join(' · ');
  return '<button class="row" data-round="'+esc(r.doc)+'"><span class="mk" style="background:var(--'+(r.date < TODAY ? 'short' : 'pri')+')"></span><span class="tx"><span class="t">'+esc(c ? c.name : r.courseName)+'</span>'+(sub?'<br><span class="s">'+sub+'</span>':'')+'</span><span class="dt">'+fmtDay(r.date)+(r.time && r.date >= TODAY ? '<br>'+B.fmtTime(r.time) : '')+'</span></button>';
}
/* ---------- scorecard ---------- */
// Hole by hole. Par defaults to 3 and is one tap to change. The round also keeps
// the wind and temperature at tee-off, so scores can be read against conditions later.
function cardSummary(r){
  const t = cardTotals(r.card), best = bestFor(r.course, r);
  const dots = r.card.s.map((x, i) => '<i class="'+scoreCls(x, r.card.par[i])+'"></i>').join('');
  return '<div class="cardsum"><div><b>'+relText(t.rel)+'</b><span>'+t.strokes+' throws · '+t.played+' of '+r.card.s.length+' holes</span></div>'+
    (r.wx ? '<div class="wxsnap">'+r.wx.wind+' mph '+(B.weather.compass(r.wx.dir)||'')+' · '+r.wx.t+'°</div>' : '')+
    '<div class="holedots">'+dots+'</div>'+
    (r.card.p ? '<div class="others standings">'+standings(r.card).map(x => '<span class="'+(x.k === 0 ? 'me' : '')+'"><i>'+(x.tied ? 'T' : '')+x.place+'</i><b>'+esc(x.nm)+'</b> '+relText(x.rel)+' <small>('+x.strokes+')</small></span>').join('')+'</div>' : '')+(best && best.doc === r.doc && t.played === r.card.s.length && rounds.filter(x => x.course === r.course && x.card && x.card.s.every(Boolean)).length > 1 ? '<div class="pb">Personal best here</div>' : '')+'</div>';
}
function scoreCls(x, p){ if (!x) return ''; const d = x - p; return x === 1 ? 'ace' : d <= -1 ? 'birdie' : d === 0 ? 'par' : d === 1 ? 'bogey' : 'double'; }
function bestFor(courseId, except){
  const done = rounds.filter(r => r.course === courseId && r.card && r.card.s.every(Boolean));
  if (!done.length) return null;
  return done.slice().sort((a, b) => cardTotals(a.card).rel - cardTotals(b.card).rel)[0];
}
async function snapWeather(c){
  try {
    const hours = await B.weather.hours(c.lat, c.lon, TODAY); if (!hours) return null;
    const h = new Date().getHours(), x = hours.find(y => y.h === h) || hours[0];
    return { wind: x.wind, gust: x.gust, dir: x.dir, t: x.t, pop: x.pop, at: Date.now() };
  } catch(e){ return null; }
}
// Pars he set last time at this course, so he only sets each hole once.
function parsFor(courseId, n){
  const last = rounds.filter(x => x.course === courseId && x.card).sort((a, b) => (b.date + b.doc).localeCompare(a.date + a.doc))[0];
  if (!last) return Array(n).fill(3);
  const lp = last.card.par;
  return Array.from({ length: n }, (_, i) => lp[i % lp.length] || 3);
}
const PKEY = 'dg:players';
// Friends he has played with, most recent first, for one-tap picks.
function knownFriends(){
  const seen = [], add = n => { n = String(n || '').trim(); if (n && n !== 'You' && !seen.some(x => x.toLowerCase() === n.toLowerCase())) seen.push(n); };
  try { (JSON.parse(localStorage.getItem(PKEY)) || []).forEach(add); } catch(e){}
  rounds.filter(r => r.card && r.card.p).sort((a, b) => b.date.localeCompare(a.date)).forEach(r => r.card.p.slice(1).forEach(add));
  return seen.slice(0, 16);
}
function startScore(c){
  // Reuse today's round at this course if there is one, else ask who's playing.
  const r = rounds.find(x => x.course === c.id && x.date === TODAY && !x.done);
  if (r && r.card) return openCard(r.doc);
  let last = []; try { last = JSON.parse(localStorage.getItem(PKEY)) || []; } catch(e){}
  const known = knownFriends(), nine = (c.holes || 18) === 9;
  let crew = last.slice(0, MAXP - 1);
  B.sheet.open('<div class="shead"><h2>Who\'s playing?</h2><div class="meta">'+esc(c.name)+', up to '+MAXP+' on one card</div>'+X+'</div>'+
    '<div class="rowf"><span>Player 1</span><b>You</b></div><div id="plrows"></div><div class="fchips" id="plknown"></div>'+
    (nine ? B.pickRow('n', 'Holes', [['9', '9'], ['18', '18, twice around']], '9') : '')+
    '<div class="acts dk"><button class="btn" data-close style="flex:.6">Cancel</button><button class="btn pri" id="plgo">Tee off</button></div>',
    b => {
      let n = c.holes || 18;
      const hs = $('#sbody .opts'); if (hs) hs.addEventListener('choose', e => { n = +e.detail.k; });
      // What's typed in the rows right now, kept in crew so a repaint never loses it.
      const read = () => { crew = [...b.querySelectorAll('#plrows input')].map(i => i.value.trim()).filter(Boolean).slice(0, MAXP - 1); return crew; };
      // The friends' rows: the ones on the card, then one empty row to add another, up to the limit.
      const paint = focusLast => {
        const rows = crew.concat(crew.length < MAXP - 1 ? [''] : []);
        b.querySelector('#plrows').innerHTML = rows.map((v, k) => '<label class="rowf"><span>Player '+(k + 2)+'</span><input class="rin" placeholder="'+(k ? 'Add another' : 'Add a friend')+'" maxlength="20" autocapitalize="words" autocomplete="off" value="'+esc(v)+'">'+
          (v ? '<button class="plx" type="button" data-k="'+k+'" aria-label="Take '+esc(v)+' off the card">×</button>' : '')+'</label>').join('')+
          (crew.length ? '<button class="rowb" id="plclr"><span><b>Just me today</b></span></button>' : '');
        const on = new Set(crew.map(x => x.toLowerCase())), rest = known.filter(x => !on.has(x.toLowerCase()));
        b.querySelector('#plknown').innerHTML = rest.length && crew.length < MAXP - 1 ? '<div class="mlabel">Played with before</div>'+rest.map(x => '<button class="chip" type="button" data-n="'+esc(x)+'">+ '+esc(x)+'</button>').join('') : '';
        const ins = b.querySelectorAll('#plrows input'), lastIn = ins[ins.length - 1];
        ins.forEach(i => i.addEventListener('change', () => { read(); paint(); }));
        // Typing in the empty row opens the next one, so names can be entered one after another.
        if (lastIn && !lastIn.value) lastIn.addEventListener('input', () => { if (lastIn.value.trim() && crew.length < MAXP - 2){ read(); paint(true); } }, { once: true });
        b.querySelectorAll('.plx').forEach(x => x.onclick = e => { e.preventDefault(); read(); crew.splice(+x.dataset.k, 1); paint(); });
        b.querySelectorAll('#plknown .chip').forEach(x => x.onclick = () => { read(); if (crew.length < MAXP - 1) crew.push(x.dataset.n); paint(); });
        const clr = b.querySelector('#plclr'); if (clr) clr.onclick = () => { crew = []; paint(); };
        if (focusLast){ const all = b.querySelectorAll('#plrows input'), i = all[all.length - 2]; if (i){ i.focus(); const L = i.value.length; try { i.setSelectionRange(L, L); } catch(e){} } }
      };
      paint();
      b.querySelector('#plgo').onclick = () => {
        const ns = read();
        try { localStorage.setItem(PKEY, JSON.stringify(ns)); } catch(e){}
        beginCard(c, r, n, ns);
      };
    });
}
// Someone joins partway through: they start at this hole, earlier holes stay blank for them.
function addPlayer(doc, hole){
  B.sheet.open('<div class="shead"><h2>Add a player</h2><div class="meta">They start on hole '+(hole + 1)+'</div>'+X+'</div>'+
    '<label class="rowf"><span>Name</span><input class="rin" id="apn" placeholder="Their name" maxlength="20" autocapitalize="words" autocomplete="off"></label>'+
    '<div class="fchips">'+knownFriends().slice(0, 8).map(x => '<button class="chip" type="button" data-n="'+esc(x)+'">'+esc(x)+'</button>').join('')+'</div>'+
    '<div class="acts dk"><button class="btn" id="apno" style="flex:.6">Back</button><button class="btn pri" id="apgo">Add to the card</button></div>', b => {
      const i = b.querySelector('#apn');
      b.querySelectorAll('.chip').forEach(x => x.onclick = () => { i.value = x.dataset.n; });
      b.querySelector('#apno').onclick = () => openCard(doc, hole);
      b.querySelector('#apgo').onclick = () => {
        const nm = i.value.trim().slice(0, 20); if (!nm) return toast('Type a name first');
        const rec = store.get('rounds', doc), card = rec && cleanCard(rec.card); if (!card) return;
        if (!card.p){ card.p = ['You']; card.o = {}; }
        if (card.p.length >= MAXP) return toast('The card holds '+MAXP+' players');
        card.p.push(nm); card.o[card.p.length - 1] = Array(card.s.length).fill(null);
        if (!store.put('rounds', doc, { card })) return;
        loadFromStore(); B.dock.show('tabs'); toast(nm+' is on the card'); openCard(doc, hole);
      };
    });
}
// Standings for a group card: lowest against par first, then fewest throws. Players with no holes yet are left out.
function standings(card){
  const st = card.p.map((nm, k) => Object.assign({ nm, k }, totalsOf(card, k))).filter(x => x.played).sort((a, b) => a.rel - b.rel || b.played - a.played || a.strokes - b.strokes);
  // Same score over the same holes, same place: "T2". Someone who joined late ranks after a full card at the same score.
  const same = (x, y) => x.rel === y.rel && x.played === y.played && x.strokes === y.strokes;
  st.forEach(x => { x.place = st.findIndex(y => same(x, y)) + 1; x.tied = st.filter(y => same(x, y)).length > 1; });
  return st;
}
// The scores as plain text through the share sheet, ready for the group's text thread.
function shareCard(r){
  const c = courseById(r.course), card = r.card, lines = [(c ? c.name : r.courseName)+', '+fmtDay(r.date)];
  if (card.p) standings(card).forEach(x => lines.push((x.tied ? 'T' : '')+x.place+'. '+x.nm+' '+relText(x.rel)+' ('+x.strokes+')'+(x.played < card.s.length ? ', '+x.played+' holes' : '')));
  else { const t = cardTotals(card); lines.push(relText(t.rel)+' ('+t.strokes+')'); }
  const text = lines.join('\n');
  if (navigator.share) navigator.share({ text }).catch(() => {});
  else if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => toast('Copied the scores'), () => {});
}
async function beginCard(c, r, n, names){
  let id = r ? r.doc : null;
  const fields = {};
  const card = { par: parsFor(c.id, n), s: Array(n).fill(null) };
  if (names.length){ card.p = ['You'].concat(names); card.o = {}; names.forEach((_, k) => card.o[k + 1] = Array(n).fill(null)); }
  fields.card = card;
  if (!r) Object.assign(fields, { course: c.id, courseName: c.name, date: TODAY, layout: '', note: '', created: Date.now() });
  id = store.put('rounds', id, fields);
  if (!id) return;
  openCard(id);
  if (!r || !r.wx){ const wx = await snapWeather(c); if (wx) store.put('rounds', id, { wx }); }
}
// Keep the screen on while a scorecard is open. Phones that can't do it just carry on.
let lock = null;
async function stayAwake(){
  const on = () => B.sheet.isOpen() && !!$('#sc');
  if (lock || !navigator.wakeLock || !on()) return;
  try { const l = lock = await navigator.wakeLock.request('screen'); const t = setInterval(() => { if (!on()) l.release(); }, 4000); l.addEventListener('release', () => { clearInterval(t); lock = null; }); } catch(e){ lock = null; }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') stayAwake(); });
// Today's unfinished card, one tap away on the map.
function paintLive(){
  const el = $('#livepill'), r = rounds.find(x => x.card && !x.done && x.date === TODAY); el.style.display = r ? '' : 'none'; if (!r) return;
  const c = courseById(r.course), i = r.card.s.findIndex(x => !x), t = cardTotals(r.card);
  el.innerHTML = ICO.Score+'<span><b>Back to your round</b>'+esc(c ? c.short || c.name : r.courseName)+(i < 0 ? ', ready to finish' : ', hole '+(i + 1))+(t.played ? ', '+(t.rel ? relText(t.rel) : 'even') : '')+'</span>';
  el.onclick = () => openCard(r.doc);
}
let cardHole = 0;
function openCard(doc, hole){
  const r = rounds.find(x => x.doc === doc) || cleanRound(Object.assign({ id: doc }, store.get('rounds', doc) || {}));
  if (!r || !r.card) return;
  const c = courseById(r.course), card = r.card, n = card.s.length;
  if (hole == null) hole = Math.max(0, card.s.findIndex(x => !x)); if (hole < 0) hole = 0;
  cardHole = Math.min(hole, n - 1);
  const save = () => store.put('rounds', doc, { card: copyCard(card), score: relText(cardTotals(card).rel) }), me = card.p ? card.p.map((_, k) => k) : [0];
  // One grid for the whole round: the score where he has one, the hole number where he doesn't. Tap any hole to go there.
  const grid = i => '<div class="card9">'+card.s.map((y, j) => '<button data-h="'+j+'" class="'+scoreCls(y, card.par[j])+(j === i ? ' now' : '')+'" aria-label="Hole '+(j + 1)+(y ? ', '+y : '')+'"><small>'+(j + 1)+'</small>'+(y || '')+'</button>').join('')+'</div>';
  const step = (a, i, d, p) => Math.max(1, Math.min(15, (a[i] || p) + d));
  const say = (x, p) => ({ ace:'Ace!', birdie: x - p <= -2 ? 'Eagle!' : 'Birdie', par:'Par', bogey:'Bogey', double: '+' + (x - p) })[scoreCls(x, p)];
  const cheer = (x, p) => { const k = scoreCls(x, p); if (k === 'ace') celebrate('ACE!', 40); else if (k === 'birdie') x - p <= -2 ? celebrate('Eagle!', 18) : chime(1); };
  const go = j => { cardHole = j; draw(true); };
  // The number on screen is the score: moving on keeps it, so a par is one tap.
  const next = () => { const i = cardHole, p = card.par[i]; me.forEach(k => { const a = throwsOf(card, k); if (!a[i]) a[i] = p; }); save(); cheer(card.s[i], p); if (i < n - 1) go(i + 1); else finishCard(doc, c); };
  const draw = fresh => {
    const i = cardHole, p = card.par[i], x = card.s[i], t = cardTotals(card), v = x || p;
    $('#sc').innerHTML = '<div class="sctop"><div class="h">'+(i + 1)+'</div><div class="r"><b>'+relText(t.rel)+'</b>'+(t.played ? 'through '+t.played : 'Let\'s go')+'<button id="scpar" aria-label="Par '+p+'. Tap to change">Par '+p+'</button></div></div>'+
      (card.p ? '<div class="crew">'+card.p.map((nm, k) => { const y = throwsOf(card, k)[i], q = totalsOf(card, k), st = standings(card), lead = st.length > 1 && st[0].k === k && !st[0].tied;
        return '<div class="grow'+(lead ? ' lead' : '')+'"><div class="gname"><b>'+esc(nm)+'</b><small>'+(q.played ? relText(q.rel) : 'even')+(lead ? ' · leads' : '')+'</small></div><button class="gb" data-k="'+k+'" data-d="-1" aria-label="One less for '+esc(nm)+'">−</button><span class="gn '+(y ? scoreCls(y, p) : 'idle')+'">'+(y || p)+'</span><button class="gb" data-k="'+k+'" data-d="1" aria-label="One more for '+esc(nm)+'">+</button></div>'; }).join('')+(card.p.length < MAXP ? '<button class="addp" id="addp" type="button">+ Add a player</button>' : '')+'</div>'
        : '<div class="word '+(x ? scoreCls(x, p) : 'idle')+'" id="scword"><span>'+say(v, p)+'</span></div><button class="addp solo" id="addp" type="button">+ Add a player</button>')+grid(i);
    if (fresh && !B.calm()) $('#sc .h').animate([{ transform:'translateX(70px)', opacity:0 }, { transform:'none', opacity:1 }], { duration:420, easing:'cubic-bezier(.16,1,.3,1)' });
    const last = i === n - 1, nx = last ? 'Finish' : 'Next hole';
    $('#scpar').onclick = () => { card.par[i] = p >= 5 ? 3 : p + 1; save(); draw(); };
    $$('#sc .card9 button').forEach(b => b.onclick = () => go(+b.dataset.h));
    const ap = $('#addp'); if (ap) ap.onclick = () => addPlayer(doc, cardHole);
    $$('#sc .gb').forEach(b => b.onclick = () => { const a = throwsOf(card, +b.dataset.k); a[i] = step(a, i, +b.dataset.d, p); save(); draw(); });
    if (card.p){ const b = $('#scgo'); if (b){ b.textContent = nx; b.onclick = next; } const k = $('#scback'); if (k){ k.disabled = !i; k.onclick = () => go(i - 1); } return; }
    flip($('#scflap .flap'), v); $('#scnext').textContent = nx; $('#scnext').onclick = next;
    $('#scm').onclick = () => { card.s[i] = step(card.s, i, -1, p); save(); draw(); }; $('#scp').onclick = () => { card.s[i] = step(card.s, i, 1, p); save(); draw(); };
  };
  B.sheet.open('<div class="shead"><h2>'+esc(c ? c.name : r.courseName)+'</h2><div class="meta">'+fmtDay(r.date)+(r.wx ? ', '+r.wx.wind+' mph wind, '+r.wx.t+'°' : '')+'</div>'+X+'</div><div id="sc"></div>'+(r.done ? '' : '<button class="rowb warn" id="scdrop"><span><b>Drop this round</b><small>Takes it off the map and out of Career</small></span></button>')+(card.p ? '<div class="acts dk"><button class="btn" id="scback" style="flex:.6">Back</button><button class="btn pri" id="scgo">Next hole</button></div>' : ''), () => { draw(true); stayAwake();
    const x = $('#scdrop'); if (x) x.onclick = () => { B.sheet.close(); B.removeWithUndo(store, 'rounds', doc, 'Round'); }; }, { tall: true });
  if (!card.p) B.dock.show('score');
}
function finishCard(doc, c, fill){
  const rec = store.get('rounds', doc); if (!rec) return;
  const card = cleanCard(rec.card); if (!card) return;
  const players = card.p ? card.p.length : 1;
  // A friend who joined partway through only owes the holes from where they started.
  const joined = k => { if (!k) return 0; const a = throwsOf(card, k), f = a.findIndex(Boolean); return f < 0 ? 0 : f; };
  const owes = (k, i) => i >= joined(k) && !throwsOf(card, k)[i];
  const empty = card.s.map((_, i) => i).filter(i => [...Array(players).keys()].some(k => owes(k, i)));
  if (empty.length && fill == null){
    const list = empty.map(i => i + 1).join(', ');
    B.sheet.open('<div class="shead"><h2>'+(empty.length === 1 ? 'Hole '+list+' has' : empty.length+' holes have')+' no score</h2>'+X+'</div>'+
      '<p class="p">'+(empty.length > 1 ? 'Holes '+list+'. ' : '')+'Count them as par, or leave them out of the total?</p>'+
      '<button class="rowb" id="fback">'+ICO.Score+'<span><b>Back to the card</b></span></button>'+
      '<div class="acts dk"><button class="btn" id="fout">Leave out</button><button class="btn pri" id="fpar">Count as par</button></div>', b => {
        b.querySelector('#fback').onclick = () => openCard(doc, empty[0]);
        b.querySelector('#fout').onclick = () => finishCard(doc, c, false);
        b.querySelector('#fpar').onclick = () => finishCard(doc, c, true);
      });
    return;
  }
  if (fill){ for (let k = 0; k < players; k++){ const a = throwsOf(card, k), j = joined(k); a.forEach((x, i) => { if (!x && i >= j) a[i] = card.par[i]; }); } }
  store.put('rounds', doc, { card, score: relText(cardTotals(card).rel), done: true });
  const best = bestFor(rec.course);
  const isBest = best && best.doc === doc && rounds.filter(r => r.course === rec.course && r.card && r.card.s.every(Boolean)).length > 1;
  if (isBest) celebrate('Personal best!', 50);
  if (card.p){
    const st = standings(card), top = st[0], tie = st.length > 1 && st[1].tied && st[1].place === 1;
    if (st.length > 1 && !tie){ const by = st[1].rel - top.rel || st[1].strokes - top.strokes;
      if (top.k === 0){ if (!isBest) celebrate('You won!', 36); toast('You won by '+by+(by === 1 ? ' throw' : ' throws')); }
      else { const me = st.find(x => x.k === 0); toast(top.nm+' won by '+by+'.'+(me ? ' You came '+(me.tied ? 'tied for ' : '')+ord(me.place)+'.' : '')); } }
    else if (tie) toast('A tie at the top: '+st.filter(x => x.place === 1).map(x => x.nm).join(' and '));
    else toast('Round saved: '+relText(cardTotals(card).rel));
    openRound(doc); setTimeout(checkBadges, 1400); return;
  }
  toast(isBest ? 'New personal best at '+(c ? c.short || c.name : 'this course') : 'Round saved: '+relText(cardTotals(card).rel));
  openRound(doc);
  setTimeout(checkBadges, 1400);
}
// iPhone ignores vibrate, so a moment gets a soft two-note chime (quiet, and silent if sound is off).
let actx = null;
function chime(level){
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const notes = level >= 3 ? [659, 784, 988, 1319] : level === 2 ? [659, 880, 1175] : [784, 1047];
    notes.forEach((f, i) => {
      const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + i * 0.09;
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.08, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.connect(g).connect(actx.destination); o.start(t); o.stop(t + 0.4);
    });
  } catch(e){}
}
function celebrate(text, n){
  const box = document.createElement('div'); box.className = 'confetti';
  const colors = ['#C8552D', '#1D3557', '#6B8CB3', '#F2C14E', '#F4EFE6'];
  for (let k = 0; k < n; k++){
    const i = document.createElement('i');
    i.style.cssText = 'left:'+(10 + Math.random()*80)+'%;background:'+colors[k % colors.length]+';animation-delay:'+(Math.random()*0.25)+'s;--dx:'+((Math.random()-0.5)*160)+'px;--r:'+(Math.random()*720-360)+'deg';
    box.appendChild(i);
  }
  const t = document.createElement('div'); t.className = 'cele'; t.textContent = text; box.appendChild(t);
  document.body.appendChild(box);
  chime(n >= 40 ? 3 : n >= 30 ? 2 : 1);
  setTimeout(() => box.remove(), 2200);
}
/* ---------- share a round: a map pin and a one-page PDF, through the share sheet ---------- */
ICO.Share = ICO.Share || '<svg class="ic" viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" aria-hidden="true"><path d="M9 9.4H6.4v13.2h13.2V9.4H17M13 15.4V2.8M9 6.6l4-3.8 4 3.8"/></svg>';
const timeRow = t => '<label class="rowf"><span>Tee time</span><input type="time" id="qt" data-f="time" value="'+esc(t || '')+'" aria-label="Tee time, if you like"></label>';
function roundShare(r, c){
  return B.share.plan({ app: 'Chains', kind: 'Round plan', icon: 'icons/icon-192.png', place: c ? c.name : r.courseName,
    area: c ? [c.holes && c.holes+' holes', r.layout, c.mine ? '' : c.city+', FL'].filter(Boolean).join(' · ') : r.layout,
    date: r.date, time: r.time, note: r.note, lat: c ? c.lat : null, lon: c ? c.lon : null, query: c && !c.mine ? c.name+', '+c.city+', FL' : null });
}
function openRound(doc){
  const r = rounds.find(x => x.doc === doc); if (!r) return;
  const c = courseById(r.course), done = r.date <= TODAY, sh = r.date >= TODAY && !r.card && B.share ? roundShare(r, c) : null;
  B.sheet.open('<div class="shead"><h2>'+esc(c ? c.name : r.courseName)+'</h2><div class="meta">'+fmtDay(r.date, true)+(r.time ? ', '+B.fmtTime(r.time) : '')+(r.layout?', '+esc(r.layout):'')+'</div>'+X+'</div>'+
    (r.note ? '<p class="p">'+esc(r.note)+'</p>' : '')+
    (c && r.date >= TODAY ? '<div id="rwx"></div><div id="rrain"></div>' : '')+
    (r.card ? cardSummary(r) : '')+
    (done && !r.card ? '<div class="rowf"><span>Just the total</span><input class="rin" id="rsc" aria-label="Total score" value="'+esc(r.score)+'" placeholder="+3" maxlength="12"><button class="btn small" id="rss">Save</button></div>' : '')+
    '<div class="rows">'+(sh ? rowb('rshare', 'Share', 'Share plan', 'Map pin and a one-page PDF') : '')+(r.card && cardTotals(r.card).played ? rowb('rscores', 'Share', 'Share the scores', r.card.p ? 'Standings for the group text' : '') : '')+(c ? rowb('rshow', 'Place', 'Show on the map')+rowb('rcar', 'Car', 'Send to Tesla') : '')+rowb('rdel', 'Trash', 'Remove', '', 'warn')+'</div>'+
    (c ? '<div class="acts dk"><a class="btn'+(done ? '' : ' pri')+'" href="'+directions(c)+'" target="_blank" rel="noopener">'+ICO.Go+'Directions</a>'+(done ? '<button class="btn pri" id="rcard">'+(r.card ? (r.done ? 'Scorecard' : 'Keep scoring') : 'Keep score')+'</button>' : '')+'</div>' : ''),
    () => {
      if (c && r.date >= TODAY){ windSlot(c.lat, c.lon, r.date, 'rwx'); if (!r.done) B.rain.slot({ lat: c.lat, lon: c.lon, date: r.date, time: r.time }, 'rrain'); }
      const sh = $('#rshow'); if (sh) sh.onclick = () => { B.sheet.close(); B.tabs.go('mapview'); setTimeout(() => openCourse(c.id, true), 300); };
      const rc = $('#rcar'); if (rc) rc.onclick = () => sendToCar(c);
      const rs = $('#rshare'); if (rs) rs.onclick = () => sh.share();
      const rsc = $('#rscores'); if (rsc) rsc.onclick = () => shareCard(r);
      const rk = $('#rcard'); if (rk) rk.onclick = () => openCard(r.doc);
      const ss = $('#rss'); if (ss) ss.onclick = () => { if (store.put('rounds', r.doc, { score: $('#rsc').value.trim() })){ toast('Saved'); B.sheet.close(); } };
      $('#rdel').onclick = () => { B.sheet.close(); B.removeWithUndo(store, 'rounds', r.doc, 'Round'); };
    });
}

/* ---------- career: level, badges, tournaments ---------- */
// Everything here is worked out from his rounds and results, so nothing new is stored
// except which badges he has already seen celebrated (dg:badges).
function careerStats(){
  const scored = rounds.filter(r => r.card && cardTotals(r.card).played >= Math.min(9, r.card.s.length)).sort((a, b) => a.date.localeCompare(b.date));
  let birdies = 0, eagles = 0, aces = 0, xp = 0, under = 0, clean = 0, windy = 0, friends = 0;
  const seen = new Set(), perCourse = {};
  scored.forEach(r => {
    const t = cardTotals(r.card); let bogeys = 0;
    r.card.s.forEach((x, i) => { if (!x) return; const d = x - r.card.par[i];
      if (x === 1){ aces++; xp += 150; } else if (d <= -2){ eagles++; xp += 25; } else if (d === -1){ birdies++; xp += 10; } else if (d > 0) bogeys++; });
    xp += r.done ? 60 : 40;
    if (t.rel < 0){ under++; xp += 40; } else if (t.rel === 0) xp += 20;
    if (!bogeys && t.played === r.card.s.length) clean++;
    if (r.wx && r.wx.wind >= 15) windy++;
    if (r.card.p){ friends++; xp += 15; }
    if (r.course && !seen.has(r.course)){ seen.add(r.course); xp += 50; }
    const k = r.course || r.courseName; (perCourse[k] = perCourse[k] || []).push(r);
  });
  // Tournaments: his own logged results plus any PDGA found under his number. Same event counts once.
  const tours = [];
  // Same event: the same id, or the same day with mostly the same name (he may have logged it from Disc Golf Scene before PDGA posted it).
  const words = n => new Set(String(n || '').toLowerCase().replace(/\b20\d\d\b/g, '').split(/[^a-z0-9]+/).filter(w => w.length > 2 && !/^(the|open|disc|golf|presented|by)$/.test(w)));
  const alike = (a, b) => { const A = words(a), Bw = words(b); if (!A.size || !Bw.size) return false; let n = 0; A.forEach(w => Bw.has(w) && n++); return n / Math.min(A.size, Bw.size) >= 0.5; };
  const mineFor = x => rounds.find(r => r.ev && (r.ev === x.id || (r.date === x.start && alike(r.note || r.courseName, x.name))));
  results.forEach(x => { const r = mineFor(x); tours.push({ id: x.id, name: x.name, date: x.start, place: x.place || (r && r.place) || null, field: x.field || (r && r.field) || null, div: x.div || (r && r.div) || '',
    score: isFinite(x.rel) ? relText(x.rel) : (r && r.score) || '', rating: x.rating, url: x.url, auto: true, mine: r ? r.ev : null }); });
  rounds.filter(r => r.ev && r.date < TODAY).forEach(r => { if (!tours.some(t => t.id === r.ev || t.mine === r.ev)) tours.push({ id: r.ev, name: r.note || r.courseName, date: r.date, place: r.place, field: r.field, div: r.div, score: r.score, doc: r.doc }); });
  tours.sort((a, b) => b.date.localeCompare(a.date));
  tours.forEach(t => { xp += 200; if (t.place === 1) xp += 300; else if (t.place && t.place <= 3) xp += 150; });
  const best = tours.filter(t => t.place).sort((a, b) => a.place - b.place)[0];
  return { scored, birdies, eagles, aces, under, clean, windy, friends, courses: seen.size, perCourse, tours, best, xp,
    podiums: tours.filter(t => t.place && t.place <= 3).length, wins: tours.filter(t => t.place === 1).length, discs: myDiscs().filter(d => d.inBag !== false).length };
}
const LEVEL_XP = n => 75 * n * (n - 1);
const levelOf = xp => { let n = 1; while (LEVEL_XP(n + 1) <= xp) n++; return n; };
const TITLES = [[1,'Rookie'],[3,'Chain Rattler'],[5,'Fairway Finder'],[8,'Birdie Hunter'],[12,'Ace Chaser'],[16,'Course Legend'],[20,'Hall of Famer']];
const titleOf = n => TITLES.filter(t => n >= t[0]).pop()[1];
const IC = {
  disc: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3.5"/>',
  flag: '<path d="M6 21V4M6 4h11l-2.5 4L17 12H6"/>',
  bird: '<path d="M4 15c4 0 6-2 8-6 1.5 3 4 4.5 8 4.5-2 3-5 4.5-9 4.5-3 0-5-1-7-3z"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  wind: '<path d="M3 9h11a3 3 0 1 0-3-3M3 15h15a3 3 0 1 1-3 3"/>',
  map: '<path d="M9 4 3 6.5v13.5L9 17.5l6 2.5 6-2.5V4l-6 2.5L9 4zM9 4v13.5M15 6.5V20"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4.5a3 3 0 0 0 3.5 4M16 6h3.5a3 3 0 0 1-3.5 4M12 13v4M8 21h8M9.5 17h5"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.3-5.5 6.5-5.5s5.7 1.9 6.5 5.5M16 4.8a3.5 3.5 0 0 1 0 6.4M18.5 14.8c1.6.8 2.6 2.6 3 5.2"/>',
  target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
  shield: '<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.9 7.5-9.5V6z"/>',
  flame: '<path d="M12 21c-4 0-6.5-2.7-6.5-6.3 0-3.6 3-5.6 3.9-9.7 2.6 1.6 3.6 3.7 3.8 5.6 1-.7 1.6-1.8 1.8-3.1 2.2 1.9 3.5 4.3 3.5 7.2 0 3.6-2.5 6.3-6.5 6.3z"/>',
};
const icon = (k, sz) => '<svg width="'+(sz||22)+'" height="'+(sz||22)+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+IC[k]+'</svg>';
const BADGES = [
  ['first', 'First card', 'Score a full round', 'flag', s => [s.scored.length, 1]],
  ['ten', 'Regular', '10 scored rounds', 'disc', s => [s.scored.length, 10]],
  ['fifty', 'Lifer', '50 scored rounds', 'flame', s => [s.scored.length, 50]],
  ['birdie10', 'Birdie Hunter', '10 birdies', 'bird', s => [s.birdies + s.eagles, 10]],
  ['birdie50', 'Birdie Machine', '50 birdies', 'bird', s => [s.birdies + s.eagles, 50]],
  ['eagle', 'Eagle Eye', 'An eagle', 'star', s => [s.eagles, 1]],
  ['ace', 'Ace!', 'A hole in one', 'target', s => [s.aces, 1]],
  ['under', 'Under Par', 'Finish a round under par', 'star', s => [s.under, 1]],
  ['clean', 'Bogey-Free', 'A full round with no bogeys', 'shield', s => [s.clean, 1]],
  ['wind', 'Wind Cheater', 'Score a round in 15+ mph wind', 'wind', s => [s.windy, 1]],
  ['explore', 'Explorer', 'Play 5 different courses', 'map', s => [s.courses, 5]],
  ['explore15', 'Road Warrior', 'Play 15 different courses', 'map', s => [s.courses, 15]],
  ['crew', 'Crew', 'Keep score with friends', 'users', s => [s.friends, 1]],
  ['tour', 'Tournament Debut', 'Play a tournament', 'trophy', s => [s.tours.length, 1]],
  ['tour5', 'Tour Player', '5 tournaments', 'trophy', s => [s.tours.length, 5]],
  ['podium', 'Podium', 'Finish top 3 at a tournament', 'trophy', s => [s.podiums, 1]],
  ['champ', 'Champion', 'Win a tournament', 'trophy', s => [s.wins, 1]],
  ['bag', 'Full Bag', '10 discs in the bag', 'disc', s => [s.discs, 10]],
];
const earned = s => BADGES.filter(b => { const [c, g] = b[4](s); return c >= g; }).map(b => b[0]);
// Celebrate any badge he hasn't seen yet (after a round, a result, or opening Career).
function checkBadges(){
  const s = careerStats(), got = earned(s);
  let seen; try { seen = JSON.parse(localStorage.getItem('dg:badges')); } catch(e){}
  if (!Array.isArray(seen)){ try { localStorage.setItem('dg:badges', JSON.stringify(got)); } catch(e){} return; }
  const fresh = got.filter(id => !seen.includes(id));
  try { localStorage.setItem('dg:badges', JSON.stringify(got)); } catch(e){}
  if (!fresh.length) return;
  const b = BADGES.find(x => x[0] === fresh[0]);
  const el = document.createElement('div'); el.className = 'unlock';
  el.innerHTML = '<div class="ucard"><div class="medal on">'+icon(b[3], 34)+'</div><div class="uk">Badge unlocked</div><div class="un">'+esc(b[1])+'</div><div class="ud">'+esc(b[2])+'</div>'+
    (fresh.length > 1 ? '<div class="ud">+'+(fresh.length - 1)+' more on your Career page</div>' : '')+'</div>';
  document.body.appendChild(el); chime(3);
  requestAnimationFrame(() => el.classList.add('on'));
  const done = () => { el.classList.remove('on'); setTimeout(() => el.remove(), 450); };
  el.onclick = done; setTimeout(done, 3600);
}
function renderCareer(){
  const el = $('#career'); if (!el) return;
  const s = careerStats(), lv = levelOf(s.xp), lo = LEVEL_XP(lv), hi = LEVEL_XP(lv + 1), pct = Math.round((s.xp - lo) / (hi - lo) * 100);
  const got = new Set(earned(s));
  const bestRel = s.scored.length ? Math.min(...s.scored.filter(r => r.card.s.every(Boolean)).map(r => cardTotals(r.card).rel)) : null;
  // Friends: head to head on shared cards this year.
  const yr = String(NOW.getFullYear()), h2h = {};
  s.scored.filter(r => r.card.p && r.date.startsWith(yr)).forEach(r => {
    const me = cardTotals(r.card);
    r.card.p.slice(1).forEach((nm, i) => { const t = totalsOf(r.card, i + 1); if (!t.played) return;
      const k = nm.toLowerCase(); const e = h2h[k] = h2h[k] || { nm, w: 0, l: 0, t: 0 };
      if (me.rel < t.rel) e.w++; else if (me.rel > t.rel) e.l++; else e.t++; });
  });
  const pbs = Object.keys(s.perCourse).map(k => { const full = s.perCourse[k].filter(r => r.card.s.every(Boolean)); if (!full.length) return null;
    const b = full.slice().sort((a, b) => cardTotals(a.card).rel - cardTotals(b.card).rel)[0], c = courseById(b.course);
    return { r: b, name: c ? c.short || c.name : b.courseName, n: s.perCourse[k].length }; }).filter(Boolean).sort((a, b) => b.n - a.n);
  const played = rounds.filter(r => r.date <= TODAY && !r.ev).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8);
  el.innerHTML =
    '<div class="phead"><div><h1>Career</h1><div class="meta">'+(pdgaNum ? 'PDGA #'+esc(pdgaNum)+(player ? ' · rated '+player.rating : '') : 'Every round adds up')+'</div></div>'+
      '<button class="round" id="backup" aria-label="Backup and sharing"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M7 18.5h10.5a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.4 9.1 4.7 4.7 0 0 0 7 18.5z"/></svg></button></div>'+
    '<div class="lvl"><div class="lvr"><div class="n" data-count="'+lv+'">'+lv+'</div><div class="lvt">'+titleOf(lv)+'<small>'+(hi - s.xp).toLocaleString()+' XP to level '+(lv + 1)+'</small></div></div><div class="bar"><i style="width:'+pct+'%"></i></div></div>'+
    '<div class="big">'+[[s.scored.length,'Rounds'],[s.courses,'Courses'],[s.birdies + s.eagles,'Birdies'],[bestRel == null ? '–' : relText(bestRel),'Best round'],[s.aces,'Aces'],[s.xp,'XP']]
      .map(([v, t]) => '<div><b'+(typeof v === 'number' ? ' data-count="'+v+'"' : '')+'>'+(typeof v === 'number' ? v.toLocaleString() : v)+'</b>'+t+'</div>').join('')+'</div>'+
    '<div class="sec"><h3>Tournaments</h3>'+(s.tours.length ? '<div class="list">'+s.tours.map(t =>
      '<button class="row tour" '+(t.doc ? 'data-tr="'+esc(t.doc)+'"' : 'data-url="'+esc(t.url || '')+'"')+'><span class="plc'+(t.place && t.place <= 3 ? ' p'+t.place : '')+'">'+(t.place ? ord(t.place) : '–')+'</span>'+
      '<span class="tx"><span class="t">'+esc(t.name)+'</span><br><span class="s">'+[t.field ? 'of '+t.field : '', t.div, t.score, t.rating ? 'rated '+t.rating : ''].filter(Boolean).map(esc).join(' · ')+'</span></span><span class="dt">'+fmtDay(t.date)+'</span></button>').join('')+'</div>'
      : '<div class="empty">Tap <b>I\'m playing</b> on a tournament. After it, results under your PDGA number come in on their own, or log them by hand.</div>')+
      (player ? '<div class="note">PDGA rating '+player.rating+(player.ratingDate ? (player.fromResult ? ' at your last tournament, ' : ' as of ')+fmtDay(player.ratingDate) : '')+(player.memberUntil ? '. Member through '+fmtDay(player.memberUntil) : '')+'. Checked on PDGA every 6 hours.</div>' : '')+
      '<div class="acts"><button class="btn" id="findev">Find a tournament</button>'+(pdgaNum ? '<a class="btn" href="https://www.pdga.com/player/'+esc(pdgaNum)+'" target="_blank" rel="noopener">PDGA profile</a>' : '')+'</div></div>'+
    '<div class="sec"><h3>Badges <span class="cnt">'+got.size+' of '+BADGES.length+'</span></h3><div class="badges">'+BADGES.map(b => { const [c, g] = b[4](s), on = got.has(b[0]);
      return '<button class="badge'+(on ? ' on' : '')+'" data-b="'+b[0]+'"><span class="medal'+(on ? ' on' : '')+'">'+icon(b[3])+'</span><b>'+esc(b[1])+'</b>'+(on ? '<small>Earned</small>' : '<small>'+Math.min(c, g)+' / '+g+'</small><i style="width:'+Math.round(Math.min(c, g) / g * 100)+'%"></i>')+'</button>'; }).join('')+'</div></div>'+
    (Object.keys(h2h).length ? '<div class="sec"><h3>Your crew in '+yr+'</h3><div class="list">'+Object.values(h2h).sort((a, b) => (b.w + b.l + b.t) - (a.w + a.l + a.t)).map(e =>
      '<div class="row"><span class="tx"><span class="t">vs '+esc(e.nm)+'</span><br><span class="s">'+(e.w + e.l + e.t)+' rounds together</span></span><span class="h2h"><b>'+e.w+'</b>–'+e.l+(e.t ? '–'+e.t : '')+'</span></div>').join('')+'</div></div>' : '')+
    (pbs.length ? '<div class="sec"><h3>Best at each course</h3><div class="list">'+pbs.map(p => '<button class="row" data-round="'+esc(p.r.doc)+'"><span class="tx"><span class="t">'+esc(p.name)+'</span><br><span class="s">'+p.n+' round'+(p.n === 1 ? '' : 's')+' · best '+fmtDay(p.r.date)+'</span></span><span class="pb">'+relText(cardTotals(p.r.card).rel)+'</span></button>').join('')+'</div></div>' : '')+
    (played.length ? '<div class="sec"><h3>Recent rounds</h3><div class="list">'+played.map(roundRow).join('')+'</div></div>' : '')+
    '<div class="note">'+(cloud.code && cloud.status === 'on' ? 'Backed up online.' : 'Saved on this phone.')+' <button id="carsend" class="linkbtn">Backup and sharing</button></div>';
  el.querySelector('#backup').onclick = openData;
  el.querySelector('#carsend').onclick = openData;
  el.querySelector('#findev').onclick = () => { calMode = 'events'; B.tabs.go('cal'); };
  el.querySelectorAll('[data-round]').forEach(b => b.onclick = () => openRound(b.dataset.round));
  el.querySelectorAll('[data-tr]').forEach(b => b.onclick = () => { const r = rounds.find(x => x.doc === b.dataset.tr); const e = events.find(x => x.id === r.ev) || { id: r.ev, name: r.note, start: r.date, course: r.course, city: r.courseName };
    openResultForm(e, r); });
  el.querySelectorAll('[data-url]').forEach(b => b.onclick = () => { if (b.dataset.url) window.open(b.dataset.url, '_blank', 'noopener'); });
  el.querySelectorAll('.badge').forEach(b => b.onclick = () => { const x = BADGES.find(y => y[0] === b.dataset.b), [c, g] = x[4](s);
    toast(x[1]+': '+x[2]+(c >= g ? '. Earned!' : '. '+Math.min(c, g)+' of '+g+' so far.')); });
}

/* ---------- send to Brooks / bring in a file ---------- */
function openData(){
  const nf = store.count('favs'), np = stops.length, nc = store.count('courses') - np, nr = store.count('rounds');
  const parts = [nf && nf+' favorite'+(nf>1?'s':''), nc && nc+' course'+(nc>1?'s':''), np && np+' place'+(np>1?'s':''), nr && nr+' round'+(nr>1?'s':'')].filter(Boolean);
  const what = parts.length > 1 ? parts.slice(0,-1).join(', ')+' and '+parts[parts.length-1] : parts[0];
  B.sheet.open('<div class="shead"><h2>Backup</h2><div class="meta">'+(what ? 'You have '+what+'.' : 'Nothing added yet.')+'</div>'+X+'</div>'+
    '<div id="cloudbox"></div>'+(cloud.code ? '<details class="more"><summary>More: send or bring in a file</summary>' : '<div class="grp">Send a file</div>')+
    '<p class="p">This makes one file with your favorites, the courses and places you\'ve added and your rounds. Send it to Brooks by Messages, Mail or AirDrop.</p>'+
    '<div class="acts"><button class="btn pri" id="dsend">Send to Brooks</button></div>'+
    '<div class="grp">Got a file?</div>'+
    '<div class="acts" style="margin-top:0"><button class="btn" id="dimp">Bring in a Chains file</button></div>'+
    '<div class="note">'+(cloud.code ? 'Backed up online, and saved on this phone too.' : 'Everything is saved on this phone.')+' Bringing in a file adds anything new and skips what\'s already here.</div>'+(cloud.code ? '</details>' : '')+B.intro.rows()+B.cloud.versionLine(),
    () => {
      const cb = $('#cloudbox'); B.cloud.render(cb, cloud, () => openData());
      $('#hwtour').onclick = () => { B.sheet.close(); startTour(); };
      $('#hwsetup').onclick = () => { B.sheet.close(); setTimeout(runSetup, 350); };
      $('#dsend').onclick = () => {
        const text = JSON.stringify(store.exportData(), null, 1);
        B.shareFile('Chains '+TODAY+'.json', text, 'Chains disc golf').then(ok => { if (ok) toast('Ready to send'); });
      };
      $('#dimp').onclick = async () => {
        const text = await B.pickFile(); if (!text) return;
        try {
          const t = store.importData(JSON.parse(text));
          const n = ['favs','courses','rounds'].reduce((s, k) => s + t[k].added + t[k].updated, 0);
          toast(n ? 'Brought in '+n+' item'+(n===1?'':'s') : 'Already up to date');
          B.sheet.close();
        } catch(e){ toast('That file didn\'t work: '+e.message); }
      };
    });
}

/* ---------- start ---------- */
/* ---------- disc bag ---------- */
// Each disc is a record in 'discs': name, brand, flight numbers, plastic, weight, color, in bag or on the shelf.
// Buy goes to the disc's page on Infinite Discs when it's in the catalog, otherwise a search there.
const KINDS = [['driver','Distance drivers'],['fairway','Fairway drivers'],['midrange','Midranges'],['putter','Putters']];
const DCOLORS = ['#E8682A','#F3C14B','#2F6B45','#8FA86A','#2E5E8E','#7B5EA7','#D94F70','#F2F0EA','#2B2B2B'];
const myDiscs = () => store.all('discs').filter(d => d && d.name);
const fnum = n => (Math.round((+n || 0) * 10) / 10).toString();
const kindOf = d => d.kind || (d.speed >= 10 ? 'driver' : d.speed >= 6 ? 'fairway' : d.speed >= 4 ? 'midrange' : 'putter');
// Matching ignores case, spaces and punctuation ("Tee Bird" finds the TeeBird), takes common short brand names,
// and lifts a plastic typed into the name ("Star Destroyer") out of the way. A mold that only one brand makes matches without the brand.
const BRAND_ALIAS = { 'lat64': 'latitude64', 'latitude': 'latitude64', 'dd': 'dynamicdiscs', 'dynamic': 'dynamicdiscs', 'tsa': 'thoughtspaceathletics', 'mvpdiscsports': 'mvp', 'id': 'infinitediscs', 'infinite': 'infinitediscs', 'clash': 'clashdiscs', 'westsidediscs': 'westside', 'axiomdiscs': 'axiom', 'prodigydiscs': 'prodigy', 'innovachampiondiscs': 'innova', 'kasta': 'kastaplast' };
// Brand pages on Infinite Discs, each one checked Dec 24 2026. A disc that isn't in the catalog opens its brand's page.
const BRAND_PAGE = { innova: 'innova', discraft: 'discraft', discmania: 'discmania', dynamicdiscs: 'dynamic-discs', mvp: 'mvp', infinitediscs: 'infinite-discs', thoughtspaceathletics: 'thought-space-athletics', clashdiscs: 'clash-discs', lonestardisc: 'lone-star-disc' };
const PLASTIC_WORDS = ['star', 'champion', 'champ', 'dx', 'gstar', 'halo', 'pro', 'blizzard', 'esp', 'z', 'x', 'jawbreaker', 'big', 'titanium', 'neutron', 'proton', 'plasma', 'electron', 'fission', 'gold', 'opto', 'retro', 'lucid', 'fuzion', 'prime', 'classic', 'k1', 'k3', 'tournament', 'vip', 'glow', 'cosmic', 'eclipse', 'swirly', 'luster', 'metal', 'flake', 'shimmer', 'echo', 'innvision', 'nexus'];
const squash = v => String(v || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const brandKey = v => { const k = squash(v); return BRAND_ALIAS[k] || k; };
function catalogHit(d){
  const b = brandKey(d.brand), words = String(d.name || '').toLowerCase().split(/\s+/).filter(Boolean);
  const tries = [squash(d.name)];
  // "Star Destroyer", "Champion Glow Firebird": drop plastic words from the front, one at a time.
  for (let i = 1; i < words.length && PLASTIC_WORDS.includes(words[i - 1].replace(/[^a-z0-9]/g, '')); i++) tries.push(squash(words.slice(i).join(' ')));
  for (const m of tries){
    if (!m) continue;
    const xs = DISCS.filter(x => squash(x.m) === m);
    const hit = (b && xs.find(x => brandKey(x.b) === b)) || (xs.length === 1 && (!b || !BRAND_PAGE[b] && !DISCS.some(y => brandKey(y.b) === b)) ? xs[0] : null);
    if (hit) return hit;
  }
  return null;
}
// Where Buy goes: the mold's own page, its brand's page, or a search of the store.
function shopFor(d){
  const hit = catalogHit(d);
  if (hit) return { url: 'https://infinitediscs.com/' + hit.u, exact: true, what: hit.b + ' ' + hit.m };
  const bp = BRAND_PAGE[brandKey(d.brand)];
  if (bp) return { url: 'https://infinitediscs.com/brand/' + bp, exact: false, what: 'Every ' + d.brand + ' disc' };
  return { url: 'https://www.google.com/search?q=' + encodeURIComponent('site:infinitediscs.com ' + [d.brand, d.name].filter(Boolean).join(' ')), exact: false, what: 'A search of the store' };
}
const buyUrl = d => shopFor(d).url;
// Flight path for a right-handed backhand throw, seen from above. Turn drifts right, fade hooks left at the end.
function flightSvg(d, big){
  const W = big ? 150 : 46, H = big ? 220 : 64, pad = big ? 16 : 5;
  const len = (H - pad * 2) * (0.62 + Math.min(14, d.speed || 0) / 14 * 0.38);
  const k = (W - pad * 2) / 9;
  const x0 = W / 2, y0 = H - pad, y3 = y0 - len;
  const turn = -(+d.turn || 0) * k * 1.1, fade = (+d.fade || 0) * k * 1.0, glide = (+d.glide || 0) / 7;
  const p1 = [x0 + turn * 0.35, y0 - len * (0.35 + glide * 0.08)], p2 = [x0 + turn * 1.15, y0 - len * 0.82], p3 = [x0 + turn * 0.7 - fade, y3];
  const path = 'M'+x0+' '+y0+' C'+p1.join(' ')+' '+p2.join(' ')+' '+p3.join(' ');
  const col = d.color || 'var(--pri)';
  return '<svg class="fl'+(big?' big':'')+'" viewBox="0 0 '+W+' '+H+'" width="'+W+'" height="'+H+'">'+
    (big ? [0.25,0.5,0.75].map(f => '<line x1="'+pad+'" x2="'+(W-pad)+'" y1="'+(y0 - (H-pad*2)*f)+'" y2="'+(y0 - (H-pad*2)*f)+'" class="gl"/>').join('') + '<line x1="'+x0+'" x2="'+x0+'" y1="'+pad+'" y2="'+y0+'" class="gl"/>' : '')+
    '<path d="'+path+'" class="fp'+(big ? ' draw' : '')+'" style="stroke:'+(col === '#F2F0EA' ? 'var(--muted)' : col)+'"/>'+
    '<circle cx="'+p3[0]+'" cy="'+p3[1]+'" r="'+(big?5:2.6)+'" fill="'+(col === '#F2F0EA' ? 'var(--muted)' : col)+'"/></svg>';
}
const discDot = (d, size) => '<span class="ddot" style="width:'+size+'px;height:'+size+'px;background:'+(d.color || 'var(--pri)')+'"></span>';
// The Bag tab: his library of discs, the bag for the next round built from it (a tap per disc),
// and saved bags ("Windy day", "Tournament") that load in one tap. 'inBag' on each disc is what's in the bag now.
const PLUSI = '<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M7 2v10M2 7h10"/></svg>';
const TICKI = '<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 7.5 5.5 10.5 11.5 3.5"/></svg>';
const bySpeed = (a, b) => b.speed - a.speed || a.name.localeCompare(b.name);
const KONE = { driver: ['driver', 'drivers'], fairway: ['fairway', 'fairways'], midrange: ['midrange', 'midranges'], putter: ['putter', 'putters'] };
function applyBag(ids, name){
  const was = myDiscs().map(d => ({ id: d.id, fields: { inBag: d.inBag !== false } }));
  B.putMany(store, 'discs', myDiscs().map(d => ({ id: d.id, fields: { inBag: ids.has(d.id) } })));
  renderBag(); toast(name + ' is in the bag', { action: 'Undo', run: () => { B.putMany(store, 'discs', was); renderBag(); } });
}
const BLO = B.loadouts({ store, col: 'discs', word: 'bag', things: 'discs', ph: 'Windy day, Tournament', saveText: '+ Save this bag', now: 'the bag is now',
  items: () => myDiscs().sort(bySpeed).map(d => ({ id: d.id, n: d.name, sub: [d.brand, [d.speed, d.glide, d.turn, d.fade].map(fnum).join(' / ')].filter(Boolean).join(', ') })),
  current: () => new Set(myDiscs().filter(d => d.inBag !== false).map(d => d.id)), apply: applyBag, changed: () => renderBag() });
function renderBag(){
  const el = $('#bag'); if (!el) return;
  const all = myDiscs(), inBag = all.filter(d => d.inBag !== false).sort(bySpeed);
  const row = d => { const on = d.inBag !== false; return '<div class="dline"><button class="drow" data-id="'+esc(d.id)+'">'+discDot(d, 62)+
    '<span class="tx"><b>'+esc(d.name)+'</b><span class="fnums">'+[d.speed, d.glide, d.turn, d.fade].map(fnum).join(' / ')+'</span><small>'+esc([d.brand, d.plastic, d.weight ? d.weight+'g' : ''].filter(Boolean).join(', '))+'</small></span>'+flightSvg(d)+'</button>'+
    '<button class="ladd'+(on ? ' on' : '')+'" data-bt="'+esc(d.id)+'" aria-pressed="'+on+'" aria-label="'+(on ? 'Take '+esc(d.name)+' out of the bag' : 'Put '+esc(d.name)+' in the bag')+'"><i>'+(on ? TICKI : PLUSI)+'</i></button></div>'; };
  const groups = KINDS.map(([k, t]) => { const xs = all.filter(d => kindOf(d) === k).sort(bySpeed); return xs.length ? '<div class="grp">'+t+' <span class="cnt">'+xs.filter(d => d.inBag !== false).length+' of '+xs.length+' in the bag</span></div><div class="list">'+xs.map(row).join('')+'</div>' : ''; }).join('');
  const mix = KINDS.map(([k]) => { const n = inBag.filter(d => kindOf(d) === k).length; return n ? n+' '+KONE[k][n === 1 ? 0 : 1] : ''; }).filter(Boolean).join(', ');
  el.innerHTML = '<div class="phead"><div><h1>Bag</h1><div class="meta">'+(all.length ? inBag.length+' in the bag, '+all.length+' disc'+(all.length===1?'':'s')+' in all' : 'Every disc you throw, and how it flies')+'</div></div>'+
    '<button class="btn pri sm" id="adddisc">+ Disc</button></div>'+
    (all.length ? '<div class="bagcard">'+BLO.chips()+
      (inBag.length ? '<div class="bagmix">'+mix+'</div><div class="bchips">'+inBag.map(d => '<button class="bchip" data-id="'+esc(d.id)+'">'+discDot(d, 22)+'<b>'+esc(d.name)+'</b><small>'+fnum(d.speed)+'</small></button>').join('')+'</div>' :
        '<p class="pempty">Nothing in the bag. Tap + beside a disc below, or pick a saved bag.</p>')+'</div>'+
      '<div class="sec"><h3>Your discs <span class="cnt">'+all.length+'</span></h3>'+groups+'</div>' :
      '<div class="bagempty">'+flightSvg({ speed: 9, glide: 5, turn: -1, fade: 2, color: '#E8682A' }, true)+'<h3>Start your library</h3><p>Add the discs you own. Each one gets its flight drawn out. Then build a bag for each round, and save the ones you use most.</p><button class="btn pri" id="addfirst">Add your first disc</button></div>')+
    '<a class="shopcard" href="https://infinitediscs.com/" target="_blank" rel="noopener"><span class="sl">ID</span><span class="tx"><b>Shop Infinite Discs</b><br><span>New discs, used discs, bags and baskets</span></span><span class="go">›</span></a>'+
    (all.length ? '<p class="fine">Flight numbers: speed, glide, turn, fade. Paths are drawn for a right-handed backhand. Tap a disc for its flight, notes and a link to buy another on Infinite Discs.</p>' : '');
  BLO.bind(el);
  el.querySelectorAll('.drow,.bchip').forEach(b => b.onclick = () => openDisc(b.dataset.id));
  el.querySelectorAll('[data-bt]').forEach(b => b.onclick = () => { const d = store.get('discs', b.dataset.bt); if (d){ store.put('discs', d.id, { inBag: d.inBag === false }); renderBag(); } });
  const a = el.querySelector('#adddisc'); if (a) a.onclick = () => openDiscForm(null);
  const f = el.querySelector('#addfirst'); if (f) f.onclick = () => openDiscForm(null);
}
function openDisc(id){
  const d = store.get('discs', id); if (!d) return;
  const sh = shopFor(d);
  B.sheet.open('<div class="shead"><h2>'+esc(d.name)+'</h2><div class="meta">'+esc([d.brand, d.plastic, d.weight ? d.weight+'g' : ''].filter(Boolean).join(', ') || ({driver:'Distance driver',fairway:'Fairway driver',midrange:'Midrange',putter:'Putter'})[kindOf(d)])+'</div>'+X+'</div>'+
    '<div class="dhero">'+flightSvg(d, true)+'<div class="dstats">'+
      [['Speed', d.speed], ['Glide', d.glide], ['Turn', d.turn], ['Fade', d.fade]].map(([l, v]) => '<div><b>'+fnum(v)+'</b><span>'+l+'</span></div>').join('')+
      '<p>'+flightWords(d)+'</p></div></div>'+
    B.notes.html('disc:'+id, 'How it flies for you, what shots it\'s for', { col: 'discs', id, field: 'note' })+
    '<label class="rowf"><span>In the bag</span><input type="checkbox" class="sw" id="dinbag"'+(d.inBag !== false ? ' checked' : '')+'></label>'+
    '<div class="rows"><a class="rowb" href="'+esc(sh.url)+'" target="_blank" rel="noopener">'+ICO.Shop+'<span><b>'+(sh.exact ? 'See it on Infinite Discs' : 'Find it on Infinite Discs')+'</b><small>'+esc(sh.exact ? (d.plastic ? 'The '+sh.what+' page. Pick '+d.plastic+' there' : 'The '+sh.what+' page, every plastic and weight') : sh.what+', since this one isn\'t in the list')+'</small></span></a>'+rowb('ddel', 'Trash', 'Remove', '', 'warn')+'</div>'+
    '<div class="acts dk"><button class="btn pri" id="dedit">Edit</button></div>',
    b => {
      b.querySelector('#dinbag').onchange = e => { store.put('discs', id, { inBag: e.target.checked }); toast(e.target.checked ? 'In the bag' : 'On the shelf'); renderBag(); };
      b.querySelector('#dedit').onclick = () => openDiscForm(id); B.notes.bind(b);
      b.querySelector('#ddel').onclick = () => { B.sheet.close(); B.removeWithUndo(store, 'discs', id, d.name, renderBag); };
    });
}
function flightWords(d){
  const s = +d.speed, t = +d.turn, f = +d.fade;
  const pace = s >= 11 ? 'Big arm distance driver' : s >= 6 ? 'Fairway driver' : s >= 4 ? 'Midrange' : 'Putter';
  const shape = t <= -3 ? 'turns right a lot, good for hyzers that flip flat and for turnovers' : t <= -1.5 ? 'drifts right before it finishes' : f >= 3 ? 'is overstable, fights the wind and hooks left at the end' : f <= 1 && t > -1 ? 'flies straight with a soft finish' : 'flies straight, then fades left';
  return pace + ' that ' + shape + '.';
}
const CNAMES = ['Orange','Yellow','Green','Sage','Blue','Purple','Pink','White','Black'];
function openDiscForm(id){
  const o = id ? store.get('discs', id) : {}, d = { name: o.name || '', brand: o.brand || '', s: o.speed ?? '', g: o.glide ?? '', t: o.turn ?? '', f: o.fade ?? '', plastic: o.plastic || '', weight: o.weight || '', color: o.color || DCOLORS[0], note: o.note || '', kind: o.kind || null };
  const now = () => ({ speed: +d.s || 0, glide: +d.g || 0, turn: +d.t || 0, fade: +d.f || 0, color: d.color });
  const four = () => d.s === '' ? 'Add' : [d.s, d.g, d.t, d.f].map(fnum).join(' / '), prev = () => d.s === '' ? '' : flightSvg(now(), true).replace('class="fl big"', 'class="fl mid"')+'<p>'+flightWords(now())+'</p>';
  B.findForm({ title: id ? 'Edit disc' : 'Add a disc', ph: 'Which disc?', d, value: d.name, picked: !!id, saveText: id ? 'Save' : 'Add to bag',
    search: q => { const w = q.toLowerCase(); return (w ? DISCS.filter(x => (x.b+' '+x.m).toLowerCase().includes(w)).sort((a, b) => b.m.toLowerCase().startsWith(w) - a.m.toLowerCase().startsWith(w)) : DISCS.filter(x => ['Destroyer', 'Leopard', 'Buzzz', 'Aviar', 'TeeBird'].includes(x.m))).slice(0, 6).map(x => ({ k: x, n: x.m, s: x.b, right: [x.s, x.g, x.t, x.f].join(' / '), icon: ICO.Disc })); },
    free: (q, xs) => xs.some(x => x.n.toLowerCase() === q.toLowerCase()) ? null : { k: null, n: 'Use “'+q+'”', s: 'Add the flight numbers yourself', name: q, icon: ICO.Disc },
    pick(x, d, F){ d.name = x ? x.m : F.input.value.trim(); if (x) Object.assign(d, { brand: x.b, s: x.s, g: x.g, t: x.t, f: x.f, kind: x.k }); else d.kind = null; },
    rows: () => '<div class="dprev">'+prev()+'</div>'+
      B.fold('Color', '<i class="cdot" style="background:'+d.color+'"></i>'+(CNAMES[DCOLORS.indexOf(d.color)] || ''), '<div class="swatches">'+DCOLORS.map((c, i) => '<button type="button" data-c="'+c+'" style="background:'+c+'" class="'+(c === d.color ? 'on' : '')+'" aria-label="'+CNAMES[i]+'"></button>').join('')+'</div>')+
      B.fold('Flight', four(), '<div class="fgrid">'+[['s','Speed'],['g','Glide'],['t','Turn'],['f','Fade']].map(([k, l]) => '<label><span>'+l+'</span><input data-f="'+k+'" '+(k === 't' ? '' : 'type="number" inputmode="decimal" step="0.5" ')+'value="'+esc(String(d[k]))+'"></label>').join('')+'</div>', { id: 'frowflight', open: d.s === '', cls: d.s === '' ? 'none' : '' })+
      B.textRow('brand', 'Brand', d.brand, 'Innova', { max: 40, cap: 'words' })+B.textRow('plastic', 'Plastic', d.plastic, 'Star', { max: 30, cap: 'words' })+B.textRow('weight', 'Weight in grams', d.weight ? String(d.weight) : '', '175', { num: true })+B.textRow('note', 'Note', d.note, 'Beat in, my go-to on windy days', { max: 200 }),
    wire(rest){ rest.querySelectorAll('.swatches button').forEach(b => b.onclick = () => { d.color = b.dataset.c; rest.querySelectorAll('.swatches button').forEach(x => x.classList.toggle('on', x === b)); const row = b.closest('.fold').previousElementSibling; row.querySelector('.v').innerHTML = '<i class="cdot" style="background:'+d.color+'"></i>'+CNAMES[DCOLORS.indexOf(d.color)]; rest.querySelector('.dprev').innerHTML = prev(); setTimeout(() => B.unfold(row, false), 240); }); },
    changed(f, F){ if ('sgtf'.includes(f)){ F.rest.querySelector('#frowflight .v').textContent = four(); F.rest.querySelector('.dprev').innerHTML = prev(); } },
    ready: (d, F) => F.picked && d.name.trim() ? '' : 'Pick a disc, or use the name you typed',
    save(d, btn){
      const num = (v, lo, hi) => { const n = parseFloat(v); return isNaN(n) ? 0 : Math.max(lo, Math.min(hi, n)); };
      const rec = { name: d.name.trim().slice(0, 40), brand: d.brand.trim().slice(0, 40), speed: num(d.s, 1, 15), glide: num(d.g, 0, 7), turn: num(d.t, -5, 2), fade: num(d.f, 0, 6),
        plastic: d.plastic.trim().slice(0, 30), weight: Math.round(num(d.weight, 0, 200)) || null, color: d.color, note: d.note.trim().slice(0, 200) };
      rec.kind = d.kind || kindOf(rec); if (!id){ rec.inBag = true; rec.created = Date.now(); }
      if (store.put('discs', id, rec)) B.saved(btn, () => { B.sheet.close(); B.tabs.go('bag'); if (!id) toast(rec.name+' is in the bag'); }); } });
}

B.titleBar();
B.tabs.init();
$('#playgame').onclick = () => window.DGTee && window.DGTee.open();
window.DGcelebrate = celebrate;
B.tabs.onSwitch = id => { quitPick(); B.titleFor(id); DGB.hide(id !== 'mapview'); DGB.drive(false); document.body.classList.toggle('paged', id !== 'mapview'); if (id === 'bag') renderBag(); if (id === 'career'){ renderCareer(); setTimeout(checkBadges, 700); } if (id === 'cal'){ renderCal(); loadWeek().then(() => { if (B.tabs.current() === 'cal') renderCal(); }); } };
store.onChange(() => { loadFromStore(); paintLive(); const t = B.tabs.current(); if (t === 'career') renderCareer(); if (t === 'cal') renderCal(); });
loadFromStore();
paintLive();
// The board: wind near home for any hour. Tap it for the hour by hour, and when it's calmest.
// The board: wind near home, or at the course whose card is open. Tap it for the full weather, throwing and course conditions first.
DGB.start(HOME, openWeather);
function openWeather(){
  const p = B.wx.place, c = !p.home && selId ? (courseById(selId) || null) : null, h = new Date().getHours(), day = h >= dayHours(TODAY)[1] - 2 ? ymd(new Date(Date.now() + 864e5)) : TODAY;
  B.wxSheet.open({ ns: 'dg', kind: 'wind', place: p, acts: '<div class="acts dk"><button class="btn pri" id="wplan">Plan a round</button></div>',
    after: x => x.querySelector('#wplan').onclick = () => openRoundForm(day, c && !c.stop ? c.id : undefined),
    lead: async F => {
      const [w, hrs] = await Promise.all([B.weather.forDay(p.lat, p.lon, day), B.weather.hours(p.lat, p.lon, day).catch(() => null)]);
      const g = Math.round(F.c.wind_gusts_10m || 0), v = Math.round(F.c.wind_speed_10m || 0), r = F.past48, k = c && isMuddy(c) ? .5 : 1, lv = r >= 1 * k ? 2 : r >= .4 * k ? 1 : 0;
      const tips = [];
      if (v >= 8) tips.push('Into the wind, discs turn over more, so throw something more overstable and keep it low. With the wind at your back they fade sooner and drop.');
      if (g > v + 6) tips.push('Gusty, up to ' + g + ' mph. Wait for a lull on long shots, and putt firm.');
      if (v < 8 && g <= v + 6) tips.push('Light wind. Good for hyzer flips and putting with touch.');
      return '<div class="mlabel">' + (day === TODAY ? 'Wind for throwing today' : 'Wind for throwing tomorrow') + '</div>' + windHTML(w, hrs, day) +
        (tips.length ? '<div class="wxs-read"><b>Throwing</b>' + esc(tips.join(' ')) + '</div>' : '') +
        '<div class="wxs-read"><b>' + (c ? 'Course conditions' : 'Ground near home') + '</b>' + (lv === 2 ? 'Likely soggy. ' : lv === 1 ? 'May be wet. ' : 'Dry enough. ') + 'About ' + (r < .05 ? 'no rain' : r.toFixed(r < 1 ? 2 : 1) + ' in of rain') + ' in the last two days.' + (lv === 2 ? ' Expect puddles on low fairways and muddy tee pads.' : '') + (F.next24 >= .1 ? ' More rain coming: about ' + F.next24.toFixed(2) + ' in in the next day.' : '') + '</div>';
    } });
}

/* ---------- first open: setup, then a tour of the screen. Replays from Backup. ---------- */
const IA = B.intro.ART;
function runSetup(){
  const near = COURSES.slice().sort((a, b) => a.drive - b.drive).slice(0, 8);
  B.intro.setup({ ns: 'dg', onDone: how => { if (how === 'tour') startTour(); }, pages: [
    { art: '<img src="icons/icon-512.png" alt="">', title: 'Welcome to Chains', text: 'Made for you by Brooks. Courses near home, the wind before you go, your scorecard and your bag.', pri: { t: 'Get started' } },
    { art: IA.star, tall: true, title: 'Your courses', text: 'Star the ones you play. They come first in the list and when you start a round.',
      body: '<div class="ichips">'+near.map(c => '<button class="chip'+(isFav(c) ? ' on' : '')+'" data-c="'+esc(c.id)+'" aria-pressed="'+isFav(c)+'">'+esc(c.short || c.name)+'<small>'+c.drive+' min</small></button>').join('')+'</div>',
      mount: el => el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { const c = near.find(x => x.id === b.dataset.c);
        if (isFav(c)) store.remove('favs', c.id); else store.put('favs', c.id, { name: c.name });
        const on = isFav(c); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }),
      pri: { t: 'Next' } },
    { art: IA.here, title: 'Closest courses first', text: 'Chains can sort courses by where you\'re standing, and fill in the spot when you add one. Your iPhone asks once. It stays on this phone.',
      pri: { t: 'Allow location', run: api => B.intro.askLocation(api, 'Thanks. Location is on.', 'No problem. Courses sort from home instead.') }, sec: { t: 'Not now' } },
    B.intro.backupPage(cloud, IA.cloud),
    { art: IA.spark, title: 'You\'re all set', body: B.intro.list([['wind', 'Check the wind', 'The board up top shows it before you drive'], ['plus', 'Tap +', 'Start a round, add a course or a disc'], ['trophy', 'Career', 'Every round adds up to levels and badges']]),
      pri: { t: 'Show me around', run: api => api.done('tour') }, sec: { t: 'I\'ll look around myself', run: api => api.done('done') } }
  ] });
}
function startTour(){
  quitPick(); B.tabs.go('mapview');
  setTimeout(() => B.intro.tour({ stops: [
    { el: '#board', title: 'The board', text: 'Wind and temperature. Drag across it for any hour. The arrows change the day, and the round button brings you back to now.', pad: 4 },
    { el: '#aibtn', title: 'Ask', text: 'Ask a question, or say what you played and it fills in the round. Nothing saves until you say so. On the other tabs it\'s at the top right.', pad: 4 },
    { el: '#mapopts', title: 'What the map shows', text: 'The full list is in here too. Favorites only, tournaments nearby, moving wind, and more.' },
    { el: '[data-tab=cal]', title: 'Events', text: 'Your rounds, Florida tournaments, and the wind for the week.', pad: -2, round: 28 },
    { el: '#plus', title: 'Start a round', text: 'Keep score hole by hole, or add a course, a place or a disc.', pad: 4, round: 40 },
    { el: '[data-tab=career]', title: 'Career', text: 'Levels, badges and tournament results. The cloud button at the top of Career is Backup, and this tour is in there too.', pad: -2, round: 28 },
    { el: '[data-tab=bag]', title: 'Bag', text: 'Every disc you own, the bag for your next round, and saved bags that load in one tap.', pad: -2, round: 28 }
  ] }), 450);
}

ruler(30);
initMap();
loadEvents();
// The lists refresh on the site every 6 hours. Left open since then: look again when he comes back.
let listsAt = Date.now();
document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - listsAt > 2 * 36e5){ listsAt = Date.now(); loadEvents(); } });
if (B.news) B.news.init({ ns: 'dg:', cats: [['news', 'Tour and PDGA'], ['video', 'Watch'], ['discs', 'Discs']], onLoad: () => { if (B.tabs.current() === 'cal' && calMode === 'news') renderNews(); } });
B.registerSW('sw.js');
B.homeScreenTip('dg', 'Chains');
// Rain alert for coming rounds and tournaments he's playing (base/rain.js). No push: it looks when the app opens.
const rainWatch = B.rain.watch({ ns: 'dg', foot: () => $('#mapfoot .left'), open: doc => { B.tabs.go('mapview'); openRound(doc); },
  plans: () => rounds.filter(r => !r.done && r.date >= TODAY).map(r => { const c = courseById(r.course), e = r.ev && events.find(x => x.id === r.ev);
    const lat = c ? c.lat : e && e.lat, lon = c ? c.lon : e && e.lon;
    return lat && lon ? { id: r.doc, lat, lon, date: r.date, time: r.time, name: c ? c.short || c.name : r.note || r.courseName } : null; }).filter(Boolean) });
let rainT = 0; store.onChange(() => { clearTimeout(rainT); rainT = setTimeout(rainWatch.run, 2000); });
B.intro.first({ ns: 'dg', hasData: () => ['favs', 'courses', 'rounds', 'discs'].some(k => store.count(k) > 0), run: runSetup });
// Debug hooks for checks. Harmless on the phone.
window.DG = { store, cloud, initMap, openCourse, openWeather, openStop, openStopForm, openData, openList, openRoundForm, openEvent, renderCal, courseCount: () => allCourses().length, events: () => events, _test: { startScore, courseById, openCard, renderCareer, careerStats, checkBadges } };
})();
