// Chains. Disc golf courses near home on the shared base: Google Map, course cards,
// favorites, planned rounds with wind-first weather, saved on the phone, "Send to Brooks".
(function(){
const B = window.Base, { $, $$, esc, MF, ymd, parse, fmtDay, nextSaturday, miles, toast } = B;
const CFG = window.APP_CONFIG || {};
const NOW = new Date(), TODAY = ymd(NOW);
B.watchDay(() => ymd(new Date()));

const store = B.createStore({ app: 'disc-golf', ns: 'dg', collections: ['favs', 'courses', 'rounds', 'discs'] });
const cloud = B.cloud.setup(store, { app: 'disc-golf', ns: 'dg' });
let mine = [], stops = [], rounds = [], favs = new Set(), events = [], eventsAt = null, results = [], pdgaNum = '';
let calMode = 'events', evReach = 120, evOnMap = false;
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
  food:  { t:'Restaurant', s:'Somewhere good to eat near a course', g:'🍴', ph:['Benny\'s on the Beach', 'What\'s good there', 'Good for a group after a round'] },
  shop:  { t:'Disc shop', s:'Where to buy discs and gear', g:'🥏', ph:['Disc golf pro shop', 'Notes', 'Big used bin, open late on Fridays'] },
  stay:  { t:'Place to stay', s:'A hotel or campground for tournament weekends', g:'🛏️', ph:['Hotel by the course', 'Notes', 'Ten minutes from the first tee'] },
  other: { t:'Something else', s:'Anything worth remembering', g:'📍', ph:['Practice field', 'Notes', 'Open space for field work, quiet in the morning'] },
};
function cleanStop(d){
  const c = cleanCourse(d); if (!c) return null;
  return { ...c, id:'p_'+d.id, stop:true, holes:0, kind: STOPS[d.kind] ? d.kind : 'other', addr:String(d.addr||'').slice(0,160),
    web: /^https?:\/\//.test(d.web || '') ? String(d.web).slice(0,300) : '', phone:String(d.phone||'').slice(0,30) };
}
// A card: par per hole, s = Dad's throws per hole. With friends, p = player names
// (p[0] is Dad) and o = { '1': [...], '2': [...], '3': [...] } for the others' throws.
const cleanThrows = (a, n) => Array.from({ length: n }, (_, i) => a && a[i] != null ? Math.max(1, Math.min(15, +a[i] || 0)) || null : null);
function cleanCard(c){
  if (!c || !Array.isArray(c.par) || !Array.isArray(c.s)) return null;
  const n = Math.min(36, c.par.length);
  const out = { par: c.par.slice(0, n).map(x => Math.max(2, Math.min(6, +x || 3))), s: cleanThrows(c.s, n) };
  if (Array.isArray(c.p) && c.p.length > 1){
    out.p = c.p.slice(0, 4).map(x => String(x || '').slice(0, 20) || 'Player');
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
  return { doc:d.id, course:String(d.course||''), courseName:String(d.courseName||'').slice(0,80), date:d.date,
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
const TIER = { A:'A-tier', B:'B-tier', C:'C-tier', XA:'A-tier', XB:'B-tier', XC:'C-tier', M:'Major', NT:'Elite', ES:'Elite Series' };
async function loadEvents(){
  try {
    const r = await fetch('events.json', { cache: 'no-cache' }); if (!r.ok) return;
    const j = await r.json();
    events = (j.events || []).filter(e => e && typeof e.start === 'string' && (e.end || e.start) >= TODAY);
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
}
// Send to Tesla: the iPhone share sheet with the course name and a map link.
// The Tesla app shows up in that list and sends it to the car's navigation.
function sendToCar(c){
  const where = c.mine ? c.name : c.name + ', ' + c.city + ', FL';
  const url = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(c.lat.toFixed(5) + ',' + c.lon.toFixed(5));
  // If the share sheet can't open (not if he just closed it), copy instead, and failing that open the map link.
  const fallback = () => (navigator.clipboard ? navigator.clipboard.writeText(where + ' ' + url) : Promise.reject())
    .then(() => toast('Copied. Paste it in the Tesla app.'), () => { window.open(url, '_blank', 'noopener'); });
  if (navigator.share){
    navigator.share({ title: c.name, text: where, url }).catch(err => { if (!err || err.name !== 'AbortError') fallback(); });
    try { if (!localStorage.getItem('dg:teslatip')){ localStorage.setItem('dg:teslatip', '1'); toast('Choose Tesla in the list'); } } catch(e){}
  } else fallback();
}
const CAR = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-3px;margin-right:6px"><path d="M5 16V12l2-5h10l2 5v4"/><path d="M3 16h18v2H3z"/><circle cx="7.5" cy="16" r="1.6"/><circle cx="16.5" cy="16" r="1.6"/></svg>';
function toggleFav(c){
  if (isFav(c)) store.remove('favs', c.id); else store.put('favs', c.id, { name: c.name });
  toast(isFav(c) ? 'Saved to favorites' : 'Removed from favorites');
}

/* ---------- map ---------- */
function boxOf(list){
  const la = list.map(c => c.lat).concat(HOME.lat), lo = list.map(c => c.lon).concat(HOME.lon);
  return [[Math.min(...lo)-0.02, Math.min(...la)-0.02], [Math.max(...lo)+0.02, Math.max(...la)+0.02]];
}
const BOX = { near: () => boxOf(COURSES.filter(c => c.drive <= 30)), hour: () => boxOf(COURSES.filter(c => c.drive <= 60)), all: () => boxOf(allCourses().concat(stops.filter(p => p.drive <= 180))) };
const MAP_STYLE = [
  { elementType:'geometry', stylers:[{ color:'#E9EEE4' }] },
  { featureType:'landscape.natural', elementType:'geometry', stylers:[{ color:'#E3EADC' }] },
  { featureType:'water', elementType:'geometry', stylers:[{ color:'#C3DAE2' }] },
  { featureType:'water', elementType:'labels.text.fill', stylers:[{ color:'#5F8794' }] },
  { featureType:'poi', stylers:[{ visibility:'off' }] },
  { featureType:'poi.park', elementType:'geometry', stylers:[{ visibility:'on' }, { color:'#CFE0BF' }] },
  { featureType:'poi.park', elementType:'labels.text', stylers:[{ visibility:'on' }] },
  { featureType:'road', elementType:'geometry', stylers:[{ color:'#FFFFFF' }] },
  { featureType:'road.highway', elementType:'geometry', stylers:[{ color:'#F6E7D6' }] },
  { featureType:'road', elementType:'labels.icon', stylers:[{ visibility:'off' }] },
  { featureType:'transit', stylers:[{ visibility:'off' }] },
  { featureType:'administrative', elementType:'geometry.stroke', stylers:[{ color:'#BFCAB8' }] },
  { elementType:'labels.text.fill', stylers:[{ color:'#66736B' }] },
  { elementType:'labels.text.stroke', stylers:[{ color:'#EEF1EA' }, { weight:3 }] },
];
async function initMap(){
  try {
    gm = await B.createMap({ el: $('#map'), key: CFG.mapsKey, styles: MAP_STYLE, center: HOME, zoom: 10, labelZoom: 10, avoid: '.topbar>*, .mapfoot .left>*, .mapfoot .right>*', bg: '#CFE0E6',
      onTap: id => id.startsWith('ev:') ? openEvent(id.slice(3)) : id.startsWith('p_') ? openStop(id, false) : openCourse(id, false) });
    goView('near');
    renderPins();
  } catch(e){
    gm = null;
    $('#map').innerHTML = '<div class="mapmsg"><div class="box"><h3>The map needs a signal</h3>'+
      'Every course is still in the list, and your rounds work offline.<button class="btn pri" id="maplist">Show the list</button>'+
      '<button class="btn" id="mapretry" style="margin-top:10px">Try the map again</button></div></div>';
    $('#maplist').onclick = openList;
    $('#mapretry').onclick = () => location.reload();
    $('#seg').style.display = 'none'; $('#satbtn').style.display = 'none';
    console.warn('Map unavailable:', e.message);
  }
}
function goView(v){
  if (gm) gm.fitBox(BOX[v]());
  $$('#seg button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  moveInd();
}
function moveInd(){
  const b = $('#seg button.on'), ind = $('#seg .ind');
  if (b){ ind.style.left = b.offsetLeft+'px'; ind.style.width = b.offsetWidth+'px'; }
}
function renderPins(){
  if (!gm) return;
  const items = allCourses().map(c => ({
    id: c.id, lat: c.lat, lon: c.lon, label: c.short || c.name,
    cls: pinCls(c) + (favOnly && !isFav(c) ? ' out' : ''),
    rank: (isFav(c) ? 2 : 0) + (isShort(c) ? 0 : 1), z: isFav(c) ? 3 : c.mine ? 2 : 1,
  }));
  stops.forEach(p => items.push({ id: p.id, lat: p.lat, lon: p.lon, label: p.name, glyph: STOPS[p.kind].g, cls: 'mine kind' + (favOnly ? ' out' : ''), rank: 1, z: 2 }));
  items.unshift({ id:'__home', lat: HOME.lat, lon: HOME.lon, label:'Home', cls:'home', static:true, z:0 });
  if (evOnMap) events.filter(e => e.lat && e.drive <= 180).forEach(e => items.push({ id: 'ev:'+e.id, lat: e.lat + 0.004, lon: e.lon + 0.004,
    label: fmtDay(e.start).replace(/^\w+, /, '')+' · '+(e.name.length > 22 ? e.name.slice(0, 21)+'…' : e.name), cls: 'event', rank: 3, z: 4 }));
  gm.setPins(items, selId);
}
$$('#seg button').forEach(b => b.onclick = () => goView(b.dataset.v));
$('#favchip').onclick = () => {
  if (!favOnly && !favs.size) return toast('Tap the star on a course to make it a favorite');
  favOnly = !favOnly; $('#favchip').classList.toggle('on', favOnly); renderPins();
};
$('#evchip').onclick = () => {
  if (!events.length) return toast('No tournaments posted right now');
  evOnMap = !evOnMap; $('#evchip').classList.toggle('on', evOnMap); renderPins();
  if (evOnMap && gm) gm.fitBox(boxOf(events.filter(e => e.lat && e.drive <= 180).map(e => ({ lat: e.lat, lon: e.lon }))));
  if (evOnMap) toast('Tournaments within 3 hours are on the map');
};
$('#listbtn').onclick = openList;
$('#satbtn').onclick = () => { satOn = !satOn; $('#satbtn').classList.toggle('on', satOn); if (gm) gm.setSatellite(satOn); };
window.addEventListener('resize', moveInd);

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
      h += '<div class="hours">'+hours.filter(x => x.h >= from && x.h < to).map(x =>
        '<div class="'+(best && (x.h === best.h || x.h === best.h + 1) ? 'best' : '')+'" title="'+x.wind+' mph"><i class="w'+windLevel(x.wind)+'" style="height:'+Math.max(4, Math.min(100, x.wind/25*100))+'%"></i><span>'+hrShort(x.h)+'</span></div>').join('')+'</div>';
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

/* ---------- sheet ---------- */
B.sheet.init();
B.sheet.onClose = () => { if (selId){ selId = null; renderPins(); } };
const X = B.X;

/* ---------- course card ---------- */
// A fairway drawn for each course: same shape every time, longer courses bend more. The disc flies it when the card opens.
function fairway(c){
  let h = 7; for (const x of c.id) h = (h * 33 + x.charCodeAt(0)) >>> 0;
  const r = (n, m) => ((h >>> n) % 100) / 100 * m, main = (c.layouts || []).slice().sort((a, b) => b.ft - a.ft)[0], ft = main ? main.ft : 0;
  const s = (h & 1 ? 1 : -1), y0 = 78 - r(3, 14), y1 = 34 + r(5, 24), b1 = s * (22 + r(7, 22)), b2 = -s * (10 + r(9, 26));
  const d = 'M34 '+y0.toFixed(0)+'C120 '+(y0 + b1).toFixed(0)+' 210 '+(y1 + b2).toFixed(0)+' 306 '+y1.toFixed(0);
  let trees = ''; for (let i = 0; i < 16; i++){ const x = 16 + ((h >>> (i % 13)) * (i + 3) * 37) % 330, up = i % 2, y = up ? 8 + (i * 17 + (h >>> 4)) % 14 : 100 + (i * 13 + (h >>> 6)) % 12; trees += '<circle cx="'+x+'" cy="'+y+'" r="'+(7 + (i * 5 + h) % 8)+'"/>'; }
  return '<div class="fair"><svg viewBox="0 0 350 112" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g class="tr">'+trees+'</g><path class="rough" d="'+d+'"/><path class="cut" d="'+d+'"/><path class="line" d="'+d+'"/>'+
    '<rect class="tee" x="20" y="'+(y0 - 6).toFixed(0)+'" width="16" height="12" rx="2"/><g class="bsk" transform="translate(306 '+y1.toFixed(0)+')"><path d="M0 9V-17M-7-17H7M-6-16-4-7M6-16 4-7M-2-16-1-7M2-16 1-7M-8-6H8L6-1H-6z"/></g>'+
    '<g class="dsc" style="offset-path:path(\''+d+'\')"><ellipse rx="7" ry="4.5"/><ellipse rx="3.5" ry="2"/></g></svg>'+(ft ? '<span class="ftg">'+fmtFt(ft)+'<small>'+esc(main.n)+'</small></span>' : '')+'</div>';
}
function openCourse(id, fly){
  const c = courseById(id); if (!c) return;
  selId = id; renderPins();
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
  B.sheet.open(
    '<div class="shead"><button class="favbtn'+(isFav(c)?' on':'')+'" id="favbtn" aria-label="Favorite">★</button><div style="flex:1"><h2>'+esc(c.name)+'</h2><div class="meta">'+driveLine(c)+'</div></div>'+X+'</div>'+
    fairway(c)+'<div class="facts"><div><b>'+(c.holes || '?')+'</b><span>holes</span></div><div><b>'+c.drive+'</b><span>min away</span></div>'+
      (c.rating ? '<div><b>'+c.rating.toFixed(1)+'</b><span>player rating</span></div>' : '<div><b>'+played+'</b><span>rounds played</span></div>')+'</div>'+
    (c.note ? '<p class="p">'+esc(c.note)+'</p>' : '')+
    myRounds+ evHere +
    '<div class="mlabel">Wind today</div><div id="cwx"></div>'+
    (lays ? '<div class="mlabel">Tees and length</div><div class="lays">'+lays+'</div>' : '')+
    (bits.length ? '<div class="small">'+bits.join(' · ')+'</div>' : '')+
    (c.udisc ? '<div class="small">Rated by '+(c.ratings||0).toLocaleString('en-US')+' players. <a href="https://udisc.com/courses/'+esc(c.udisc)+'" target="_blank" rel="noopener">Hole maps on UDisc</a></div>' : '')+
    nearStops(c)+
    '<div class="acts" id="courseacts"><a class="btn" href="'+directions(c)+'" target="_blank" rel="noopener">Directions</a><button class="btn pri" id="planbtn">Plan a round</button></div>'+
    '<div class="acts" style="margin-top:8px"><button class="btn" id="carbtn">'+CAR+'Send to Tesla</button><button class="btn pri" id="playbtn">Keep score</button></div>'+
    (c.mine ? '<div class="acts"><button class="btn" id="editbtn">Edit</button><button class="btn warn" id="delbtn">Remove</button></div>' : ''),
    b => {
      windSlot(c.lat, c.lon, TODAY, 'cwx');
      b.querySelectorAll('[data-stop]').forEach(x => x.onclick = () => openStop(x.dataset.stop, true));
      b.querySelector('#favbtn').onclick = () => { toggleFav(c); b.querySelector('#favbtn').classList.toggle('on', isFav(c)); };
      b.querySelector('#planbtn').onclick = () => inlineRound(c);
      b.querySelector('#carbtn').onclick = () => sendToCar(c);
      b.querySelector('#playbtn').onclick = () => startScore(c);
      b.querySelectorAll('[data-round]').forEach(x => x.onclick = () => openRound(x.dataset.round));
      b.querySelectorAll('[data-ev]').forEach(x => x.onclick = () => openEvent(x.dataset.ev));
      if (c.mine){
        b.querySelector('#editbtn').onclick = () => openCourseForm(c);
        b.querySelector('#delbtn').onclick = () => { B.sheet.close(); B.removeWithUndo(store, 'courses', c.doc, c.short || c.name); };
      }
    });
}
const stopRow = (p, dt) => '<button class="row" data-stop="'+esc(p.id)+'"><span class="mk g">'+STOPS[p.kind].g+'</span><span class="tx"><span class="t">'+esc(p.name)+'</span><br><span class="s">'+esc([STOPS[p.kind].t, p.city].filter(Boolean).join(' · '))+'</span></span><span class="dt">'+dt+'</span></button>';
// His saved places close to a course.
function nearStops(c){
  const xs = stops.map(p => [miles(c, p), p]).filter(x => x[0] <= 12).sort((a, b) => a[0] - b[0]).slice(0, 4);
  return xs.length ? '<div class="mlabel">Your places nearby</div><div class="list">'+xs.map(([m, p]) => stopRow(p, (m < 10 ? m.toFixed(1) : Math.round(m))+' mi')).join('')+'</div>' : '';
}
function openStop(id, fly){
  const p = stops.find(x => x.id === id); if (!p) return;
  selId = id; renderPins();
  if (fly && gm) gm.flyTo(p.lat, p.lon, 14);
  const near = allCourses().map(c => [miles(p, c), c]).sort((a, b) => a[0] - b[0])[0];
  const acts = (p.phone ? '<a class="btn" href="tel:'+esc(p.phone.replace(/[^\d+]/g, ''))+'">Call</a>' : '')+(p.web ? '<a class="btn" href="'+esc(p.web)+'" target="_blank" rel="noopener">Website</a>' : '');
  B.sheet.open('<div class="shead"><div style="flex:1"><h2>'+esc(p.name)+'</h2><div class="meta">'+STOPS[p.kind].g+' '+STOPS[p.kind].t+' · '+driveLine(p)+'</div></div>'+X+'</div>'+
    (p.note ? '<p class="p">'+esc(p.note)+'</p>' : '')+(p.addr ? '<div class="small">'+esc(p.addr)+'</div>' : '')+
    (near ? '<div class="mlabel">Closest course</div><div class="list"><button class="row" data-near="'+esc(near[1].id)+'"><span class="tx"><span class="t">'+esc(near[1].name)+'</span></span><span class="dt">'+near[0].toFixed(1)+' mi</span></button></div>' : '')+
    '<div class="acts"><a class="btn pri" href="'+directions(p)+'" target="_blank" rel="noopener">Directions</a><button class="btn" id="carbtn">'+CAR+'Send to Tesla</button></div>'+
    (acts ? '<div class="acts" style="margin-top:8px">'+acts+'</div>' : '')+
    '<div class="acts" style="margin-top:8px"><button class="btn" id="editbtn">Edit</button><button class="btn warn" id="delbtn">Remove</button></div>',
    b => {
      b.querySelector('#carbtn').onclick = () => sendToCar(p);
      b.querySelector('#editbtn').onclick = () => openStopForm(p);
      b.querySelector('#delbtn').onclick = () => { B.sheet.close(); B.removeWithUndo(store, 'courses', p.doc, p.name); };
      const n = b.querySelector('[data-near]'); if (n) n.onclick = () => openCourse(n.dataset.near, true);
    });
}
function layoutPicker(c, sel){
  const ls = (c.layouts || []);
  if (!ls.length) return '';
  return '<div class="field"><span>Which tees?</span><div class="lpick" id="lp">'+ls.map(l =>
    '<button data-l="'+esc(l.n)+'" class="'+(l.n === sel ? 'on' : '')+'">'+esc(l.n)+'</button>').join('')+'</div></div>';
}
function wireLayouts(state){
  $$('#lp button').forEach(x => x.onclick = () => {
    state.layout = state.layout === x.dataset.l ? '' : x.dataset.l;
    $$('#lp button').forEach(y => y.classList.toggle('on', y.dataset.l === state.layout));
  });
}
function inlineRound(c){
  const date0 = nextSaturday(), st = { layout: '' };
  $('#courseacts').outerHTML = '<div id="courseacts"><label class="field"><span>Which day?</span><input type="date" id="pd" value="'+date0+'" min="'+TODAY+'"></label>'+
    '<div id="pwx"></div>'+ layoutPicker(c, '') +
    '<label class="field"><span>Note (optional)</span><input id="pn" placeholder="Tee off early, bring the new putter"></label>'+
    '<div class="acts"><button class="btn" id="pc">Cancel</button><button class="btn pri" id="ps">Save</button></div></div>';
  windSlot(c.lat, c.lon, date0, 'pwx');
  wireLayouts(st);
  $('#pd').onchange = () => { if ($('#pd').value) windSlot(c.lat, c.lon, $('#pd').value, 'pwx'); };
  $('#pc').onclick = () => openCourse(c.id, false);
  $('#ps').onclick = () => {
    const date = $('#pd').value; if (!date) return toast('Pick a day first');
    if (store.put('rounds', null, { course: c.id, courseName: c.name, date, layout: st.layout, note: $('#pn').value.trim(), created: Date.now() })){
      toast('Added to your rounds'); openCourse(c.id, false);
    }
  };
}

/* ---------- list ---------- */
function openList(){
  const all = allCourses().slice().sort((a,b) => a.drive - b.drive);
  const row = c => '<button class="row" data-id="'+esc(c.id)+'"><span class="mk" style="background:var(--'+({ fav:'accent', mine:'mine', short:'short', full:'pri' })[pinCls(c)]+')"></span>'+
    '<span class="tx"><span class="t">'+esc(c.name)+'</span><br><span class="s">'+(c.holes ? c.holes+' holes · ' : '')+esc(c.city)+'</span></span><span class="dt">'+c.drive+' min</span></button>';
  const grp = (xs, title) => xs.length ? '<div class="grp">'+title+'</div><div class="list">'+xs.map(row).join('')+'</div>' : '';
  const fav = all.filter(isFav), rest = all.filter(c => !isFav(c));
  B.sheet.open('<div class="shead"><div style="flex:1"><h2>'+(stops.length ? 'Courses and places' : 'All courses')+'</h2><div class="meta">Closest first. Drive times are rough, without traffic.</div></div>'+X+'</div>'+
    B.findBox(stops.length ? 'Find a course, place or town' : 'Find a course or town') + grp(fav, 'Favorites') +
    (stops.length ? '<div class="grp">Your places</div><div class="list">'+stops.slice().sort((a, b) => a.drive - b.drive).map(p => stopRow(p, p.drive+' min')).join('')+'</div>' : '') + grp(rest.filter(c => c.mine), 'Your courses') +
    grp(rest.filter(c => !c.mine && c.drive <= 30), 'Within 30 minutes') + grp(rest.filter(c => !c.mine && c.drive > 30 && c.drive <= 60), '30 minutes to an hour') +
    grp(rest.filter(c => !c.mine && c.drive > 60), 'One to two hours') +
    '<div class="acts"><button class="btn" id="tosend">Send my favorites and rounds to Brooks</button></div>',
    b => {
      B.wireFind(b);
      b.querySelectorAll('.row').forEach(r => r.onclick = () => { B.tabs.go('mapview'); if (r.dataset.stop) openStop(r.dataset.stop, true); else openCourse(r.dataset.id, true); });
      b.querySelector('#tosend').onclick = openData;
    });
}

/* ---------- add menu ---------- */
const mi = d => '<span class="mi"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+d+'</svg></span>';
$('#plus').onclick = () => quitPick() || B.sheet.open(
  '<div class="shead"><h2>Add</h2>'+X+'</div><div class="menu">'+
  '<button class="btn" id="m5">'+mi('<rect x="5" y="3.5" width="14" height="17" rx="2.5"/><path d="M9 8h6M9 12h6M9 16h3"/>')+'<span>Keep score<small>Pick the course you\'re on and go</small></span></button>'+
  '<button class="btn" id="m1">'+mi('<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4M9 15l2 2 4-4"/>')+'<span>Plan a round<small>Pick a course and a day, see the wind</small></span></button>'+
  '<button class="btn" id="m4">'+mi('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/>')+'<span>Add a disc<small>Put it in your bag, with its flight</small></span></button>'+
  '<button class="btn" id="m2">'+mi('<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><path d="M12 7.5v5M9.5 10h5"/>')+'<span>Add a course<small>Search by name for one that isn\'t on the map yet</small></span></button>'+
  '<button class="btn" id="m6">'+mi('<path d="M7 3v7a2.5 2.5 0 0 0 5 0V3M9.5 12.5V21M9.5 3v5M17 3c-2 1-3 3.5-3 6.5s1 4 3 4V21"/>')+'<span>Add a place<small>A restaurant, a disc shop, a hotel, anything</small></span></button></div>',
  b => { b.querySelector('#m5').onclick = pickToScore; b.querySelector('#m1').onclick = () => openRoundForm(); b.querySelector('#m2').onclick = () => openCourseForm(null); b.querySelector('#m6').onclick = () => openStopForm(null); b.querySelector('#m4').onclick = () => openDiscForm(null); });
// Where he is comes first; with no location, the courses he plays most, then the closest to home.
function pickToScore(){
  const n = {}; rounds.forEach(r => n[r.course] = (n[r.course] || 0) + 1);
  const show = (xs, note) => { const el = document.getElementById('pscore'); if (!el) return;
    el.innerHTML = '<div class="meta" style="margin:0 0 10px">'+note+'</div><div class="list">'+xs.slice(0, 12).map(c => '<button class="row" data-id="'+esc(c.id)+'"><span class="tx"><span class="t">'+esc(c.name)+'</span><br><span class="s">'+(c.holes ? c.holes+' holes · ' : '')+esc(c.city)+'</span></span></button>').join('')+'</div>';
    el.querySelectorAll('.row').forEach(r => r.onclick = () => startScore(courseById(r.dataset.id))); };
  B.sheet.open('<div class="shead"><h2>Which course?</h2>'+X+'</div><div id="pscore"></div>');
  show(allCourses().slice().sort((a, b) => (isFav(b) - isFav(a)) || (n[b.id] || 0) - (n[a.id] || 0) || a.drive - b.drive), 'Favorites and most played first');
  if (navigator.geolocation) navigator.geolocation.getCurrentPosition(p => { const at = { lat: p.coords.latitude, lon: p.coords.longitude };
    show(allCourses().slice().sort((a, b) => B.miles(at, a) - B.miles(at, b)), 'Closest to you first'); }, () => {}, { timeout: 8000, maximumAge: 120000 });
}

/* ---------- add / edit a course ---------- */
let draft = null;
function openCourseForm(existing, keep){
  if (!keep) draft = existing ? { doc: existing.doc, name: existing.name, city: existing.city, holes: existing.holes || '', note: existing.note, lat: existing.lat, lon: existing.lon }
                              : { name:'', city:'', holes:'', note:'', lat:null, lon:null };
  const d = draft, set = d.lat != null;
  B.sheet.open('<div class="shead"><h2>'+(d.doc?'Edit course':'Add a course')+'</h2>'+X+'</div>'+
    '<label class="field"><span>Name</span><input id="fn" value="'+esc(d.name)+'" placeholder="Start typing, like Lake Ida Park" autocapitalize="words"></label>'+
    (CFG.mapsKey ? '<div class="sug" id="fsug"></div>' : '')+
    (d.addr ? '<div class="found">📍 '+esc(d.addr)+'</div>' : '')+
    '<label class="field"><span>Town</span><input id="fa" value="'+esc(d.city)+'" placeholder="Delray Beach"></label>'+
    '<label class="field"><span>Holes</span><input id="fh" type="number" inputmode="numeric" min="1" max="36" value="'+esc(String(d.holes))+'" placeholder="18"></label>'+
    '<label class="field"><span>Notes</span><textarea id="fs" placeholder="Tight woods on the back nine, park by the tennis courts">'+esc(d.note)+'</textarea></label>'+
    '<div class="field"><span>Where is it?'+(set?' Set.':'')+'</span><div class="locrow">'+
      '<button class="locbtn'+(set?' set':'')+'" id="fhere">I\'m here now</button>'+
      (gm ? '<button class="locbtn'+(set?' set':'')+'" id="fl">'+(set?'Move on map':'Set on map')+'</button>' : '')+
    '</div></div>'+
    '<div class="acts"><button class="btn pri" id="fsave">Save</button></div>',
    () => {
      const sync = () => { d.name = $('#fn').value; d.city = $('#fa').value; d.holes = $('#fh').value; d.note = $('#fs').value; };
      if ($('#fsug')) B.placeSearch({ input: $('#fn'), list: $('#fsug'), key: CFG.mapsKey, near: HOME,
        onError: msg => toast(msg),
        onPick: p => { sync(); d.name = p.name; d.city = p.town || d.city; d.lat = p.lat; d.lon = p.lon; d.addr = p.address; toast('Found it. Location set'); openCourseForm(null, true); } });
      if (gm) $('#fl').onclick = () => { sync(); startPick(); };
      $('#fhere').onclick = () => {
        sync();
        if (!navigator.geolocation) return toast('Location isn\'t available');
        $('#fhere').textContent = 'Finding you…';
        navigator.geolocation.getCurrentPosition(pos => {
          d.lat = +pos.coords.latitude.toFixed(5); d.lon = +pos.coords.longitude.toFixed(5); d.addr = '';
          toast('Location set'); openCourseForm(null, true);
        }, () => { toast('Couldn\'t get your location'); openCourseForm(null, true); }, { enableHighAccuracy: true, timeout: 15000 });
      };
      $('#fsave').onclick = () => {
        sync();
        if (!d.name.trim()) return toast('Give it a name');
        if (d.lat == null) return toast('Set where it is first');
        const id = store.put('courses', d.doc, { name: d.name.trim(), city: d.city.trim(), holes: parseInt(d.holes, 10) || 0, note: d.note.trim(), lat: d.lat, lon: d.lon });
        if (id){ toast(d.doc ? 'Saved' : 'Added to the map'); draft = null; B.sheet.close(); B.tabs.go('mapview'); setTimeout(() => openCourse('u_'+id, true), 450); }
      };
    });
}
/* ---------- add / edit a place that isn't a course ---------- */
const FOOD_TYPES = ['restaurant', 'cafe', 'bakery', 'bar', 'meal_takeaway', 'food', 'coffee_shop', 'seafood_restaurant'];
const STAY_TYPES = ['lodging', 'hotel', 'motel', 'campground', 'rv_park'];
function openStopForm(existing, keep){
  if (!keep) draft = existing ? { stop: true, doc: existing.doc, kind: existing.kind, name: existing.name, city: existing.city, note: existing.note, lat: existing.lat, lon: existing.lon, addr: existing.addr, web: existing.web, phone: existing.phone }
                              : { stop: true, kind: 'food', name: '', city: '', note: '', lat: null, lon: null, addr: '', web: '', phone: '' };
  const d = draft, set = d.lat != null, ph = STOPS[d.kind].ph;
  B.sheet.open('<div class="shead"><h2>'+(d.doc ? 'Edit place' : 'Add a place')+'</h2>'+X+'</div>'+
    '<div class="field"><span>What kind of place?</span><div class="kpick" id="fk">'+Object.keys(STOPS).map(k => '<button data-k="'+k+'" class="'+(d.kind === k ? 'on' : '')+'">'+STOPS[k].g+'<b>'+STOPS[k].t+'</b></button>').join('')+'</div>'+
      '<div class="note" style="margin:6px 0 0">'+STOPS[d.kind].s+'.</div></div>'+
    '<label class="field"><span>Name</span><input id="fn" value="'+esc(d.name)+'" placeholder="'+esc(ph[0])+'" autocapitalize="words"></label>'+
    (CFG.mapsKey ? '<div class="sug" id="fsug"></div>' : '')+
    (d.addr ? '<div class="found">📍 '+esc(d.addr)+'</div>' : CFG.mapsKey && !d.doc ? '<div class="note" style="margin:-2px 0 4px">Start typing and pick it from the list to fill in the rest.</div>' : '')+
    '<label class="field"><span>Town</span><input id="fa" value="'+esc(d.city)+'" placeholder="Delray Beach"></label>'+
    '<label class="field"><span>'+ph[1]+'</span><textarea id="fs" placeholder="'+esc(ph[2])+'">'+esc(d.note)+'</textarea></label>'+
    '<div class="field"><span>Where is it?'+(set ? ' Set.' : '')+'</span><div class="locrow"><button class="locbtn'+(set ? ' set' : '')+'" id="fhere">I\'m here now</button>'+
      (gm ? '<button class="locbtn'+(set ? ' set' : '')+'" id="fl">'+(set ? 'Move on map' : 'Set on map')+'</button>' : '')+'</div></div>'+
    '<div class="acts"><button class="btn pri" id="fsave">Save</button></div>',
    b => {
      const sync = () => { d.name = $('#fn').value; d.city = $('#fa').value; d.note = $('#fs').value; }, again = () => openStopForm(null, true);
      b.querySelectorAll('#fk button').forEach(x => x.onclick = () => { sync(); d.kind = x.dataset.k; d.picked = true; again(); });
      if ($('#fsug')) B.placeSearch({ input: $('#fn'), list: $('#fsug'), key: CFG.mapsKey, near: HOME, onError: msg => toast(msg),
        onPick: p => { sync(); Object.assign(d, { name: p.name, city: p.town || d.city, lat: p.lat, lon: p.lon, addr: p.address, web: p.web, phone: p.phone });
          // A new place takes its kind from what Google calls it, unless he already chose one.
          if (!d.doc && !d.picked) d.kind = p.types.some(t => FOOD_TYPES.includes(t)) ? 'food' : p.types.some(t => STAY_TYPES.includes(t)) ? 'stay' : /\bdiscs?\b/i.test(p.name) ? 'shop' : 'other';
          toast('Found it. Location set'); again(); } });
      if (gm) $('#fl').onclick = () => { sync(); startPick(); };
      $('#fhere').onclick = () => {
        sync();
        if (!navigator.geolocation) return toast('Location isn\'t available');
        $('#fhere').textContent = 'Finding you…';
        navigator.geolocation.getCurrentPosition(pos => { d.lat = +pos.coords.latitude.toFixed(5); d.lon = +pos.coords.longitude.toFixed(5); d.addr = ''; toast('Location set'); again(); },
          () => { toast('Couldn\'t get your location'); again(); }, { enableHighAccuracy: true, timeout: 15000 });
      };
      $('#fsave').onclick = () => {
        sync();
        if (!d.name.trim()) return toast('Give it a name');
        if (d.lat == null) return toast('Set where it is first');
        const id = store.put('courses', d.doc, { kind: d.kind, name: d.name.trim(), city: d.city.trim(), note: d.note.trim(), holes: 0, lat: d.lat, lon: d.lon, addr: d.addr || '', web: d.web || '', phone: d.phone || '' });
        if (id){ toast(d.doc ? 'Saved' : 'Added to the map'); draft = null; B.sheet.close(); B.tabs.go('mapview'); setTimeout(() => openStop('p_'+id, true), 450); }
      };
    });
}
function startPick(){
  B.sheet.close(); B.tabs.go('mapview');
  picking = true;
  $('#pick').classList.add('on'); $('#topbar').style.opacity = 0; $('#mapfoot').style.opacity = 0; $('#topbar').style.pointerEvents = 'none';
  if (draft.lat != null) gm.setCenter(draft.lat, draft.lon, Math.max(gm.zoom(), 15));
}
function endPick(ok){
  if (ok && gm){ const c = gm.center(); draft.lat = c.lat; draft.lon = c.lon; }
  picking = false;
  $('#pick').classList.remove('on'); $('#topbar').style.opacity = ''; $('#mapfoot').style.opacity = ''; $('#topbar').style.pointerEvents = '';
  if (draft.stop) openStopForm(null, true); else openCourseForm(null, true);
}
// Leaving the map (another tab, or +) drops the pick without saving it.
function quitPick(){
  if (!picking) return;
  picking = false;
  $('#pick').classList.remove('on'); $('#topbar').style.opacity = ''; $('#mapfoot').style.opacity = ''; $('#topbar').style.pointerEvents = '';
}
$('#pickok').onclick = () => endPick(true);
$('#pickcancel').onclick = () => endPick(false);

/* ---------- plan a round ---------- */
function courseOptions(sel){
  const all = allCourses().slice().sort((a,b) => a.drive - b.drive);
  const opt = c => '<option value="'+esc(c.id)+'"'+(c.id===sel?' selected':'')+'>'+esc(c.name)+' · '+c.drive+' min</option>';
  const fav = all.filter(isFav), rest = all.filter(c => !isFav(c));
  return (fav.length ? '<optgroup label="Favorites">'+fav.map(opt).join('')+'</optgroup>' : '') +
    '<optgroup label="'+(fav.length ? 'Everything else' : 'Closest first')+'">'+rest.map(opt).join('')+'</optgroup>';
}
function openRoundForm(date, course){
  const first = course || ([...favs][0] && courseById([...favs][0]) ? [...favs][0] : COURSES[0].id);
  const st = { layout: '' };
  B.sheet.open('<div class="shead"><h2>Plan a round</h2>'+X+'</div>'+
    '<label class="field"><span>Where</span><select id="qs">'+courseOptions(first)+'</select></label>'+
    '<label class="field"><span>When</span><input type="date" id="qd" value="'+(date || nextSaturday())+'"></label>'+
    '<div id="qwx"></div><div id="qlp"></div>'+
    '<label class="field"><span>Note (optional)</span><input id="qn" placeholder="With Brooks, tee off at 8"></label>'+
    '<div class="acts"><button class="btn pri" id="qsave">Save</button></div>',
    () => {
      const refresh = () => {
        const c = courseById($('#qs').value), d = $('#qd').value;
        if (c && d) windSlot(c.lat, c.lon, d, 'qwx');
        if (c){ st.layout = ''; $('#qlp').innerHTML = layoutPicker(c, ''); wireLayouts(st); }
      };
      refresh(); $('#qs').onchange = refresh; $('#qd').onchange = () => { const c = courseById($('#qs').value); if (c && $('#qd').value) windSlot(c.lat, c.lon, $('#qd').value, 'qwx'); };
      $('#qsave').onclick = () => {
        const c = courseById($('#qs').value), date = $('#qd').value;
        if (!c || !date) return toast('Pick a course and a day');
        if (store.put('rounds', null, { course: c.id, courseName: c.name, date, layout: st.layout, note: $('#qn').value.trim(), created: Date.now() })){
          toast('Added to your rounds'); B.sheet.close();
          const d = parse(date); calMonth = new Date(d.getFullYear(), d.getMonth(), 1); calSel = date; B.tabs.go('cal');
        }
      };
    });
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
const isPlaying = e => playing().some(r => r.ev === e.id);
const REACH = [[60, '1 hr'], [120, '2 hrs'], [180, '3 hrs'], [999, 'All Florida']];
const driveText = m => m < 60 ? m+' min' : Math.floor(m/60)+' hr'+(m % 60 ? ' '+(m % 60)+' min' : '');
function evCard(e){
  const d = parse(e.start), go = isPlaying(e);
  const bits = [TIER[e.tier] || (e.cls === 'Local' ? 'Local' : ''), e.format && !/^\d/.test(e.format) ? e.format : ''].filter(Boolean);
  return '<button class="evcard'+(go ? ' going' : '')+'" data-ev="'+esc(e.id)+'"><span class="dtile"><b>'+d.getDate()+'</b><span>'+B.MS[d.getMonth()]+'</span><i>'+d.toLocaleDateString('en-US',{weekday:'short'})+'</i></span>'+
    '<span class="tx"><span class="t">'+esc(e.name)+'</span><span class="s">'+esc(e.venue || e.city)+(e.venue ? ', '+esc(e.city) : '')+'</span>'+
    '<span class="tags">'+bits.map(b => '<em>'+esc(b)+'</em>').join('')+'<em class="dr">'+driveText(e.drive)+'</em>'+(e.players ? '<em>'+e.players+' signed up</em>' : '')+(go ? '<em class="go">You\'re playing</em>' : '')+'</span></span></button>';
}
let newsCat = 'all';
function renderNews(){
  const c = $('#cal');
  c.innerHTML = segHTML() + B.news.feed(newsCat);
  wireSeg(c);
  B.news.wire(c, k => { newsCat = k; renderNews(); });
}
function renderEvents(){
  const c = $('#cal');
  const list = events.filter(e => (e.drive || 999) <= evReach);
  const mine = events.filter(isPlaying).sort((a, b) => a.start.localeCompare(b.start));
  const next = mine.find(e => (e.end || e.start) >= TODAY);
  let h = segHTML();
  if (next){
    const days = Math.round((parse(next.start) - parse(TODAY)) / 864e5);
    h += '<button class="evhero" data-ev="'+esc(next.id)+'"><span class="k">Next up</span><b>'+esc(next.name)+'</b><span>'+esc(next.venue || next.city)+' · '+driveText(next.drive)+'</span>'+
      '<span class="count"><b>'+(days <= 0 ? 'Today' : days)+'</b>'+(days > 0 ? (days === 1 ? 'day' : 'days') : '')+'</span></button>';
  }
  h += '<div class="reach">'+REACH.map(([m, t]) => { const n = events.filter(e => (e.drive || 999) <= m).length;
    return '<button class="'+(evReach === m ? 'on' : '')+'" data-r="'+m+'">'+t+'<small>'+n+'</small></button>'; }).join('')+'</div>';
  if (!list.length) h += '<div class="empty">'+(events.length ? 'Nothing posted this close yet. Try a longer drive.' : 'The tournament list didn\'t load. It needs a signal.')+'</div>';
  let month = '';
  list.forEach(e => { const mk = e.start.slice(0, 7); if (mk !== month){ month = mk; const d = parse(e.start); h += '<div class="grp mhead">'+MF[d.getMonth()]+(d.getFullYear() !== NOW.getFullYear() ? ' '+d.getFullYear() : '')+'</div>'; } h += evCard(e); });
  h += '<div class="note">From PDGA and Disc Golf Scene'+(eventsAt ? ', updated '+fmtDay(eventsAt.slice(0,10)) : '')+'. Drive times are estimates from home.</div>';
  c.innerHTML = h;
  wireSeg(c);
  c.querySelectorAll('.reach button').forEach(b => b.onclick = () => { evReach = +b.dataset.r; renderEvents(); });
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
function openEvent(id){
  const e = events.find(x => x.id === id); if (!e) return;
  const c = evCourse(e);
  const mineR = playing().find(r => r.ev === e.id), over = (e.end || e.start) < TODAY;
  const where = e.venue ? esc(e.venue)+', '+esc(e.city) : c && e.course ? esc(c.name)+', '+esc(c.city) : esc(e.city);
  const lat = e.lat || (c && c.lat), lon = e.lon || (c && c.lon);
  B.sheet.open('<div class="shead"><div style="flex:1"><h2>'+esc(e.name)+'</h2><div class="meta">'+evRange(e)+(TIER[e.tier] ? ' · '+TIER[e.tier] : e.cls === 'Local' ? ' · Local event' : '')+'</div></div>'+X+'</div>'+
    '<div class="evfacts"><div><b>'+driveText(e.drive)+'</b><span>drive</span></div>'+(e.players ? '<div><b>'+e.players+'</b><span>signed up</span></div>' : '')+(e.format ? '<div><b>'+esc(e.format)+'</b><span>format</span></div>' : '')+'</div>'+
    '<p class="p">'+where+'.'+(!e.course && c ? ' Nearest course in the app: '+esc(c.name)+'.' : '')+'</p>'+
    (lat && e.start <= ymd(new Date(Date.now() + 15*864e5)) && !over ? '<div class="mlabel">Wind that day</div><div id="ewx"></div>' : '')+
    (mineR && mineR.place ? '<div class="resline">You finished <b>'+ord(mineR.place)+'</b>'+(mineR.field ? ' of '+mineR.field : '')+(mineR.div ? ' in '+esc(mineR.div) : '')+(mineR.score ? ' · '+esc(mineR.score) : '')+'</div>' : '')+
    '<div class="acts">'+(over ? '<button class="btn pri" id="eres">'+(mineR && mineR.place ? 'Edit my result' : 'Log my result')+'</button>'
      : '<button class="btn '+(mineR ? '' : 'pri')+'" id="ego">'+(mineR ? 'Not playing' : 'I\'m playing')+'</button><a class="btn'+(mineR ? ' pri' : '')+'" href="'+esc(e.url)+'" target="_blank" rel="noopener">Sign up</a>')+'</div>'+
    '<div class="acts">'+(e.pdgaUrl && e.pdgaUrl !== e.url ? '<a class="btn" href="'+esc(e.pdgaUrl)+'" target="_blank" rel="noopener">PDGA page</a>' : '')+
      (lat ? '<a class="btn" href="'+B.directions(lat, lon, e.venue ? e.venue+', '+e.city+', FL' : null)+'" target="_blank" rel="noopener">Directions</a>' : '')+'</div>',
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
  B.sheet.open('<div class="shead"><h2>How did it go?</h2>'+X+'</div><div class="meta" style="margin:-6px 0 12px">'+esc(e.name)+'</div>'+
    '<div class="frow"><label class="field"><span>Place</span><input id="xp" inputmode="numeric" placeholder="3" value="'+(r && r.place || '')+'"></label>'+
    '<label class="field"><span>Out of</span><input id="xf" inputmode="numeric" placeholder="24" value="'+(r && r.field || '')+'"></label></div>'+
    '<div class="frow"><label class="field"><span>Division</span><input id="xd" placeholder="MA50" maxlength="30" value="'+esc(r && r.div || '')+'"></label>'+
    '<label class="field"><span>Score vs par</span><input id="xs" placeholder="-4" maxlength="12" value="'+esc(r && r.score || '')+'"></label></div>'+
    '<div class="acts"><button class="btn pri" id="xsave">Save</button></div>', b => {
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
  return '<button class="row" data-round="'+esc(r.doc)+'"><span class="mk" style="background:var(--'+(r.date < TODAY ? 'short' : 'pri')+')"></span><span class="tx"><span class="t">'+esc(c ? c.name : r.courseName)+'</span>'+(sub?'<br><span class="s">'+sub+'</span>':'')+'</span><span class="dt">'+fmtDay(r.date)+'</span></button>';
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
    (r.card.p ? '<div class="others">'+r.card.p.map((nm, k) => { const t = totalsOf(r.card, k); return '<span><b>'+esc(nm)+'</b> '+(t.played ? relText(t.rel)+' <small>('+t.strokes+')</small>' : '–')+'</span>'; }).join('')+'</div>' : '')+(best && best.doc === r.doc && t.played === r.card.s.length && rounds.filter(x => x.course === r.course && x.card && x.card.s.every(Boolean)).length > 1 ? '<div class="pb">Personal best here</div>' : '')+'</div>';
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
function startScore(c){
  // Reuse today's round at this course if there is one, else ask who's playing.
  const r = rounds.find(x => x.course === c.id && x.date === TODAY && !x.done);
  if (r && r.card) return openCard(r.doc);
  let friends = []; try { friends = JSON.parse(localStorage.getItem(PKEY)) || []; } catch(e){}
  const nine = (c.holes || 18) === 9;
  B.sheet.open('<div class="shead"><h2>Who\'s playing?</h2>'+X+'</div>'+
    '<div class="who"><div class="me">You</div>'+[0,1,2].map(k => '<input id="pl'+k+'" placeholder="Friend '+(k+1)+' (optional)" maxlength="20" autocapitalize="words" value="'+esc(friends[k] || '')+'">').join('')+'</div>'+
    '<button class="linkbtn" id="plclr">Just me today</button>'+
    (nine ? '<div class="field"><span>Holes</span><div class="seg2" id="holes"><button data-n="9" class="on">9</button><button data-n="18">18, twice around</button></div></div>' : '')+
    '<div class="acts"><button class="btn pri" id="plgo">Tee off</button></div>',
    b => {
      let n = c.holes || 18;
      b.querySelectorAll('#holes button').forEach(x => x.onclick = () => { n = +x.dataset.n; b.querySelectorAll('#holes button').forEach(y => y.classList.toggle('on', y === x)); });
      b.querySelector('#plclr').onclick = () => [0,1,2].forEach(k => b.querySelector('#pl'+k).value = '');
      b.querySelector('#plgo').onclick = () => {
        const names = [0,1,2].map(k => b.querySelector('#pl'+k).value.trim()).filter(Boolean);
        if (names.length) try { localStorage.setItem(PKEY, JSON.stringify(names)); } catch(e){}
        beginCard(c, r, n, names);
      };
    });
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
  el.innerHTML = '<span class="ni w2"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3v18M6 4h11l-2.5 4L17 12H6"/></svg></span><span><b>Back to your round</b>'+esc(c ? c.short || c.name : r.courseName)+(i < 0 ? ', ready to finish' : ', hole '+(i + 1))+(t.played ? ', '+(t.rel ? relText(t.rel) : 'even') : '')+'</span>';
  el.onclick = () => openCard(r.doc);
}
let cardHole = 0;
function openCard(doc, hole){
  const r = rounds.find(x => x.doc === doc) || cleanRound(Object.assign({ id: doc }, store.get('rounds', doc) || {}));
  if (!r || !r.card) return;
  const c = courseById(r.course), card = r.card, n = card.s.length;
  if (hole == null) hole = Math.max(0, card.s.findIndex(x => !x)); if (hole < 0) hole = 0;
  cardHole = Math.min(hole, n - 1);
  const save = () => store.put('rounds', doc, { card: copyCard(card), score: relText(cardTotals(card).rel) });
  const nav = i => '<div class="acts"><button class="btn" id="scprev"'+(i ? '' : ' disabled')+'>Back</button>'+
      (i < n - 1 ? '<button class="btn pri" id="scnext">Next hole</button>' : '<button class="btn pri" id="scdone">Finish round</button>')+'</div>';
  const strip = i => '<div class="sc-strip">'+card.s.map((y, j) => '<button data-h="'+j+'" class="'+scoreCls(y, card.par[j])+(j === i ? ' on' : '')+'">'+(j + 1)+'</button>').join('')+'</div>';
  const wire = i => {
    $('#scpar').onclick = () => { card.par[i] = card.par[i] >= 5 ? 3 : card.par[i] + 1; save(); draw(); };
    $$('#sc .sc-strip button').forEach(b => b.onclick = () => { cardHole = +b.dataset.h; draw(); });
    const pv = $('#scprev'); if (pv) pv.onclick = () => { cardHole = Math.max(0, i - 1); draw(); };
    const nx = $('#scnext'); if (nx) nx.onclick = () => { cardHole = i + 1; draw(); };
    const dn = $('#scdone'); if (dn) dn.onclick = () => finishCard(doc, c);
    const on = $('#sc .sc-strip button.on'); if (on) on.scrollIntoView({ block: 'nearest', inline: 'center' });
  };
  const cheer = (x, p) => { const cls = scoreCls(x, p); if (cls === 'ace') celebrate('ACE!', 40); else if (cls === 'birdie') celebrate(x - p <= -2 ? 'Eagle!' : 'Birdie!', 18); };
  const step = (before, d, p) => Math.max(1, Math.min(15, (before || (d > 0 ? p - 1 : p + 1)) + d));
  // With friends: every player on one screen, a row each.
  const drawGroup = () => {
    const i = cardHole, p = card.par[i];
    $('#sc').innerHTML =
      '<div class="sc-top"><div><div class="sc-hole">Hole '+(i + 1)+'<small> of '+n+'</small></div>'+
      '<button class="sc-par" id="scpar">Par '+p+'</button></div></div>'+
      '<div class="grp-rows">'+card.p.map((nm, k) => { const x = throwsOf(card, k)[i], t = totalsOf(card, k);
        return '<div class="grow"><div class="gname"><b>'+esc(nm)+'</b><small>'+(t.played ? relText(t.rel) : 'even')+'</small></div>'+
          '<button class="gb" data-k="'+k+'" data-d="-1" aria-label="One less for '+esc(nm)+'">−</button>'+
          '<span class="gn '+scoreCls(x, p)+'">'+(x || '–')+'</span>'+
          '<button class="gb plus" data-k="'+k+'" data-d="1" aria-label="One more for '+esc(nm)+'">+</button>'+
          '<button class="gpar" data-k="'+k+'">Par</button></div>'; }).join('')+'</div>'+
      strip(i) + nav(i);
    $$('#sc .gb').forEach(b => b.onclick = () => { const k = +b.dataset.k, a = throwsOf(card, k); a[i] = step(a[i], +b.dataset.d, p); save(); draw(); if (+b.dataset.d < 0 || k === 0) cheer(a[i], p); });
    $$('#sc .gpar').forEach(b => b.onclick = () => { throwsOf(card, +b.dataset.k)[i] = p; save(); draw(); });
    wire(i);
  };
  const draw = () => {
    if (card.p) return drawGroup();
    const i = cardHole, x = card.s[i], p = card.par[i], t = cardTotals(card);
    const word = x ? ({ ace:'Ace!', birdie: x - p <= -2 ? 'Eagle' : 'Birdie', par:'Par', bogey:'Bogey', double: '+' + (x - p) })[scoreCls(x, p)] : 'Tap + to score';
    $('#sc').innerHTML =
      '<div class="sc-top"><div><div class="sc-hole">Hole '+(i + 1)+'<small> of '+n+'</small></div>'+
      '<button class="sc-par" id="scpar">Par '+p+'</button></div>'+
      '<div class="sc-tot"><b>'+relText(t.rel)+'</b><span>'+(t.played ? 'through '+t.played : 'let\'s go')+'</span></div></div>'+
      '<div class="sc-main"><button class="sc-btn" id="scm" aria-label="One less">−</button>'+
      '<div class="sc-num '+scoreCls(x, p)+'"><span id="scn">'+(x || '–')+'</span><small>'+word+'</small></div>'+
      '<button class="sc-btn plus" id="scp" aria-label="One more">+</button></div>'+
      '<div class="sc-quick"><button class="chipbtn" id="scpq">Par '+p+'</button><button class="chipbtn" id="scbq">Birdie '+(p - 1)+'</button><button class="chipbtn" id="scoq">Bogey '+(p + 1)+'</button></div>'+
      strip(i) + nav(i);
    const set = v => { card.s[i] = v; save(); draw(); cheer(v, p); };
    $('#scm').onclick = () => set(step(card.s[i], -1, p));
    $('#scp').onclick = () => set(step(card.s[i], 1, p));
    $('#scpq').onclick = () => set(p);
    $('#scbq').onclick = () => set(p - 1);
    $('#scoq').onclick = () => set(p + 1);
    wire(i);
  };
  B.sheet.open('<div class="shead"><div style="flex:1"><h2>'+esc(c ? c.name : r.courseName)+'</h2><div class="meta">'+fmtDay(r.date)+(r.wx ? ' · '+r.wx.wind+' mph wind, '+r.wx.t+'°' : '')+'</div></div>'+X+'</div><div id="sc"></div>', () => { draw(); stayAwake(); });
}
function finishCard(doc, c, fill){
  const rec = store.get('rounds', doc); if (!rec) return;
  const card = cleanCard(rec.card); if (!card) return;
  const players = card.p ? card.p.length : 1;
  const empty = card.s.map((_, i) => i).filter(i => [...Array(players).keys()].some(k => !throwsOf(card, k)[i]));
  if (empty.length && fill == null){
    const list = empty.map(i => i + 1).join(', ');
    B.sheet.open('<div class="shead"><h2>'+(empty.length === 1 ? 'Hole '+list+' has' : empty.length+' holes have')+' no score</h2>'+X+'</div>'+
      '<p class="p">'+(empty.length > 1 ? 'Holes '+list+'. ' : '')+'Count them as par, or leave them out of the total?</p>'+
      '<div class="acts"><button class="btn" id="fback">Back to the card</button></div>'+
      '<div class="acts"><button class="btn" id="fout">Leave them out</button><button class="btn pri" id="fpar">Count as par</button></div>', b => {
        b.querySelector('#fback').onclick = () => openCard(doc, empty[0]);
        b.querySelector('#fout').onclick = () => finishCard(doc, c, false);
        b.querySelector('#fpar').onclick = () => finishCard(doc, c, true);
      });
    return;
  }
  if (fill){ for (let k = 0; k < players; k++){ const a = throwsOf(card, k); a.forEach((x, i) => { if (!x) a[i] = card.par[i]; }); } }
  store.put('rounds', doc, { card, score: relText(cardTotals(card).rel), done: true });
  const best = bestFor(rec.course);
  const isBest = best && best.doc === doc && rounds.filter(r => r.course === rec.course && r.card && r.card.s.every(Boolean)).length > 1;
  if (isBest) celebrate('Personal best!', 50);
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
  const colors = ['#E8682A', '#2F6B45', '#8FA86A', '#F3C14B', '#2E5E8E'];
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
function openRound(doc){
  const r = rounds.find(x => x.doc === doc); if (!r) return;
  const c = courseById(r.course), done = r.date <= TODAY;
  B.sheet.open('<div class="shead"><div style="flex:1"><h2>'+esc(c ? c.name : r.courseName)+'</h2><div class="meta">'+fmtDay(r.date, true)+(r.layout?' · '+esc(r.layout):'')+'</div></div>'+X+'</div>'+
    (r.note ? '<p class="p">'+esc(r.note)+'</p>' : '')+
    (c && r.date >= TODAY ? '<div id="rwx"></div>' : '')+
    (r.card ? cardSummary(r) : '')+
    (done && c ? '<div class="acts"><button class="btn pri" id="rcard">'+(r.card ? (r.done ? 'Open scorecard' : 'Keep scoring') : 'Keep score hole by hole')+'</button></div>' : '')+
    (done && !r.card ? '<label class="field"><span>Or just the total (optional)</span><div class="score"><input id="rsc" value="'+esc(r.score)+'" placeholder="+3" maxlength="12"><button class="btn pri" id="rss" style="flex:none;width:auto;padding:0 18px">Save</button></div></label>' : '')+
    '<div class="acts">'+(c?'<button class="btn" id="rshow">Show on map</button><button class="btn" id="rcar">'+CAR+'Send to Tesla</button>':'')+'</div>'+
    '<div class="acts"><button class="btn warn" id="rdel">Remove</button></div>',
    () => {
      if (c && r.date >= TODAY) windSlot(c.lat, c.lon, r.date, 'rwx');
      const sh = $('#rshow'); if (sh) sh.onclick = () => { B.sheet.close(); B.tabs.go('mapview'); setTimeout(() => openCourse(c.id, true), 300); };
      const rc = $('#rcar'); if (rc) rc.onclick = () => sendToCar(c);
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
  results.forEach(x => tours.push({ id: x.id, name: x.name, date: x.start, place: x.place, field: x.field, div: x.div, score: isFinite(x.rel) ? relText(x.rel) : '', rating: x.rating, url: x.url, auto: true }));
  rounds.filter(r => r.ev && r.date < TODAY).forEach(r => { if (!tours.some(t => t.id === r.ev)) tours.push({ id: r.ev, name: r.note || r.courseName, date: r.date, place: r.place, field: r.field, div: r.div, score: r.score, doc: r.doc }); });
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
  const R = 46, C = 2 * Math.PI * R;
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
    '<div class="phead"><div><h1>Career</h1><div class="meta">'+(pdgaNum ? 'PDGA #'+esc(pdgaNum) : 'Every round adds up')+'</div></div>'+
      '<button class="round" id="backup" aria-label="Backup and sharing"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M7 18.5h10.5a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.4 9.1 4.7 4.7 0 0 0 7 18.5z"/></svg></button></div>'+
    '<div class="lvcard"><svg class="ring" viewBox="0 0 110 110"><circle cx="55" cy="55" r="'+R+'" class="tr"/><circle cx="55" cy="55" r="'+R+'" class="fg" style="stroke-dasharray:'+C.toFixed(1)+';stroke-dashoffset:'+(C * (1 - pct / 100)).toFixed(1)+'"/></svg>'+
      '<div class="lvn"><span>Level</span><b data-count="'+lv+'">'+lv+'</b></div>'+
      '<div class="lvtx"><b>'+titleOf(lv)+'</b><span><em data-count="'+s.xp+'">'+s.xp.toLocaleString()+'</em> XP</span><div class="bar"><i style="width:'+pct+'%"></i></div><small>'+(hi - s.xp).toLocaleString()+' XP to level '+(lv + 1)+'</small></div></div>'+
    '<div class="stats">'+[[s.scored.length,'Rounds'],[s.courses,'Courses'],[bestRel == null ? '–' : relText(bestRel),'Best'],[s.birdies + s.eagles,'Birdies'],[s.aces,'Aces']]
      .map(([v, t]) => '<div><b>'+v+'</b><span>'+t+'</span></div>').join('')+'</div>'+
    '<div class="sec"><h3>Tournaments</h3>'+(s.tours.length ? '<div class="list">'+s.tours.map(t =>
      '<button class="row tour" '+(t.doc ? 'data-tr="'+esc(t.doc)+'"' : 'data-url="'+esc(t.url || '')+'"')+'><span class="plc'+(t.place && t.place <= 3 ? ' p'+t.place : '')+'">'+(t.place ? ord(t.place) : '–')+'</span>'+
      '<span class="tx"><span class="t">'+esc(t.name)+'</span><br><span class="s">'+[t.field ? 'of '+t.field : '', t.div, t.score, t.rating ? 'rated '+t.rating : ''].filter(Boolean).map(esc).join(' · ')+'</span></span><span class="dt">'+fmtDay(t.date)+'</span></button>').join('')+'</div>'
      : '<div class="empty">Tap <b>I\'m playing</b> on a tournament. After it, results under your PDGA number come in on their own, or log them by hand.</div>')+
      '<div class="acts"><button class="btn" id="findev">Find a tournament</button>'+(pdgaNum ? '<a class="btn" href="https://www.pdga.com/player/'+esc(pdgaNum)+'" target="_blank" rel="noopener">PDGA profile</a>' : '')+'</div></div>'+
    '<div class="sec"><h3>Badges <span class="cnt">'+got.size+' of '+BADGES.length+'</span></h3><div class="badges">'+BADGES.map(b => { const [c, g] = b[4](s), on = got.has(b[0]);
      return '<button class="badge'+(on ? ' on' : '')+'" data-b="'+b[0]+'"><span class="medal'+(on ? ' on' : '')+'">'+icon(b[3])+'</span><b>'+esc(b[1])+'</b>'+(on ? '<small>Earned</small>' : '<small>'+Math.min(c, g)+' / '+g+'</small><i style="width:'+Math.round(Math.min(c, g) / g * 100)+'%"></i>')+'</button>'; }).join('')+'</div></div>'+
    (Object.keys(h2h).length ? '<div class="sec"><h3>Your crew in '+yr+'</h3><div class="list">'+Object.values(h2h).sort((a, b) => (b.w + b.l + b.t) - (a.w + a.l + a.t)).map(e =>
      '<div class="row"><span class="tx"><span class="t">vs '+esc(e.nm)+'</span><br><span class="s">'+(e.w + e.l + e.t)+' rounds together</span></span><span class="h2h"><b>'+e.w+'</b>–'+e.l+(e.t ? '–'+e.t : '')+'</span></div>').join('')+'</div></div>' : '')+
    (pbs.length ? '<div class="sec"><h3>Best at each course</h3><div class="list">'+pbs.map(p => '<button class="row" data-round="'+esc(p.r.doc)+'"><span class="tx"><span class="t">'+esc(p.name)+'</span><br><span class="s">'+p.n+' round'+(p.n === 1 ? '' : 's')+' · best '+fmtDay(p.r.date)+'</span></span><span class="pb">'+relText(cardTotals(p.r.card).rel)+'</span></button>').join('')+'</div></div>' : '')+
    (played.length ? '<div class="sec"><h3>Recent rounds</h3><div class="list">'+played.map(roundRow).join('')+'</div></div>' : '')+
    '<div class="note">'+(cloud.code && cloud.status === 'on' ? 'Backed up online.' : 'Saved on this phone.')+' <button id="carsend" style="color:var(--pri);font-weight:600">Backup and sharing</button></div>';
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
  B.sheet.open('<div class="shead"><div style="flex:1"><h2>Backup</h2><div class="meta">'+(what ? 'You have '+what+'.' : 'Nothing added yet.')+'</div></div>'+X+'</div>'+
    '<div id="cloudbox"></div>'+(cloud.code ? '<details class="more"><summary>More: send or bring in a file</summary>' : '<div class="grp">Send a file</div>')+
    '<p class="p">This makes one file with your favorites, the courses and places you\'ve added and your rounds. Send it to Brooks by Messages, Mail or AirDrop.</p>'+
    '<div class="acts"><button class="btn pri" id="dsend">Send to Brooks</button></div>'+
    '<div class="grp">Got a file?</div>'+
    '<div class="acts" style="margin-top:0"><button class="btn" id="dimp">Bring in a Chains file</button></div>'+
    '<div class="note">'+(cloud.code ? 'Backed up online, and saved on this phone too.' : 'Everything is saved on this phone.')+' Bringing in a file adds anything new and skips what\'s already here.</div>'+(cloud.code ? '</details>' : '')+B.cloud.versionLine(),
    () => {
      const cb = $('#cloudbox'); B.cloud.render(cb, cloud, () => openData());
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
let bagView = 'bag';
const myDiscs = () => store.all('discs').filter(d => d && d.name);
const fnum = n => (Math.round(n * 10) / 10).toString();
const kindOf = d => d.kind || (d.speed >= 10 ? 'driver' : d.speed >= 6 ? 'fairway' : d.speed >= 4 ? 'midrange' : 'putter');
function buyUrl(d){
  const hit = DISCS.find(x => x.m.toLowerCase() === String(d.name).toLowerCase() && (!d.brand || x.b.toLowerCase() === String(d.brand).toLowerCase()));
  if (hit) return 'https://infinitediscs.com/' + hit.u;
  return 'https://www.google.com/search?q=' + encodeURIComponent('site:infinitediscs.com ' + (d.brand || '') + ' ' + d.name);
}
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
const nums = d => '<span class="nums"><b>'+fnum(d.speed)+'</b><b>'+fnum(d.glide)+'</b><b>'+fnum(d.turn)+'</b><b>'+fnum(d.fade)+'</b></span>';
function renderBag(){
  const el = $('#bag'); if (!el) return;
  const all = myDiscs(), inBag = all.filter(d => d.inBag !== false), shelf = all.filter(d => d.inBag === false);
  const list = bagView === 'bag' ? inBag : shelf;
  const row = d => '<button class="drow" data-id="'+esc(d.id)+'">'+discDot(d, 34)+
    '<span class="tx"><span class="t">'+esc(d.name)+'</span><br><span class="s">'+esc([d.brand, d.plastic, d.weight ? d.weight+'g' : ''].filter(Boolean).join(' · '))+'</span>'+nums(d)+'</span>'+flightSvg(d)+'</button>';
  const groups = KINDS.map(([k, t]) => { const xs = list.filter(d => kindOf(d) === k).sort((a, b) => b.speed - a.speed || a.name.localeCompare(b.name)); return xs.length ? '<div class="grp">'+t+' <span class="cnt">'+xs.length+'</span></div><div class="list">'+xs.map(row).join('')+'</div>' : ''; }).join('');
  el.innerHTML = '<div class="phead"><div><h1>Your bag</h1><div class="meta">'+(inBag.length ? inBag.length+' disc'+(inBag.length===1?'':'s')+' in the bag'+(shelf.length ? ', '+shelf.length+' on the shelf' : '') : 'Every disc you throw, and how it flies')+'</div></div>'+
    '<button class="btn pri sm" id="adddisc">+ Disc</button></div>'+
    (all.length ? '<div class="seg bagseg"><button class="'+(bagView==='bag'?'on':'')+'" data-v="bag">In the bag</button><button class="'+(bagView==='shelf'?'on':'')+'" data-v="shelf">On the shelf</button></div>' : '')+
    (all.length ? (groups || '<p class="empty">Nothing '+(bagView==='bag'?'in the bag':'on the shelf')+' yet.</p>') :
      '<div class="bagempty">'+flightSvg({ speed: 9, glide: 5, turn: -1, fade: 2, color: '#E8682A' }, true)+'<h3>Start your bag</h3><p>Add the discs you carry. Each one gets its flight drawn out, and a link to buy another when it ends up in a pond.</p><button class="btn pri" id="addfirst">Add your first disc</button></div>')+
    '<a class="shopcard" href="https://infinitediscs.com/" target="_blank" rel="noopener"><span class="sl">ID</span><span class="tx"><b>Shop Infinite Discs</b><br><span>New discs, used discs, bags and baskets</span></span><span class="go">›</span></a>'+
    (all.length ? '<p class="fine">Flight numbers: speed, glide, turn, fade. Paths are drawn for a right-handed backhand. Tap a disc to buy another.</p>' : '');
  el.querySelectorAll('.drow').forEach(b => b.onclick = () => openDisc(b.dataset.id));
  el.querySelectorAll('.bagseg button').forEach(b => b.onclick = () => { bagView = b.dataset.v; renderBag(); });
  const a = el.querySelector('#adddisc'); if (a) a.onclick = () => openDiscForm(null);
  const f = el.querySelector('#addfirst'); if (f) f.onclick = () => openDiscForm(null);
}
function openDisc(id){
  const d = store.get('discs', id); if (!d) return;
  B.sheet.open('<div class="shead"><div style="flex:1"><h2>'+esc(d.name)+'</h2><div class="meta">'+esc([d.brand, d.plastic, d.weight ? d.weight+'g' : ''].filter(Boolean).join(' · ') || ({driver:'Distance driver',fairway:'Fairway driver',midrange:'Midrange',putter:'Putter'})[kindOf(d)])+'</div></div>'+X+'</div>'+
    '<div class="dhero">'+flightSvg(d, true)+'<div class="dstats">'+
      [['Speed', d.speed], ['Glide', d.glide], ['Turn', d.turn], ['Fade', d.fade]].map(([l, v]) => '<div><b>'+fnum(v)+'</b><span>'+l+'</span></div>').join('')+
      '<p>'+flightWords(d)+'</p></div></div>'+
    (d.note ? '<p class="p">'+esc(d.note)+'</p>' : '')+
    '<label class="switch"><input type="checkbox" id="dinbag"'+(d.inBag !== false ? ' checked' : '')+'><span>In the bag</span></label>'+
    '<div class="acts"><a class="btn pri" href="'+buyUrl(d)+'" target="_blank" rel="noopener">Lost it? Buy another on Infinite Discs</a></div>'+
    '<div class="acts"><button class="btn" id="dedit">Edit</button></div>'+
    '<div class="acts"><button class="btn danger" id="ddel">Remove</button></div>',
    b => {
      b.querySelector('#dinbag').onchange = e => { store.put('discs', id, { inBag: e.target.checked }); toast(e.target.checked ? 'In the bag' : 'On the shelf'); renderBag(); };
      b.querySelector('#dedit').onclick = () => openDiscForm(id);
      b.querySelector('#ddel').onclick = () => { B.sheet.close(); B.removeWithUndo(store, 'discs', id, d.name, renderBag); };
    });
}
function flightWords(d){
  const s = +d.speed, t = +d.turn, f = +d.fade;
  const pace = s >= 11 ? 'Big arm distance driver' : s >= 6 ? 'Fairway driver' : s >= 4 ? 'Midrange' : 'Putter';
  const shape = t <= -3 ? 'turns right a lot, good for hyzers that flip flat and for turnovers' : t <= -1.5 ? 'drifts right before it finishes' : f >= 3 ? 'is overstable, fights the wind and hooks left at the end' : f <= 1 && t > -1 ? 'flies straight with a soft finish' : 'flies straight, then fades left';
  return pace + ' that ' + shape + '.';
}
function openDiscForm(id){
  const d = id ? store.get('discs', id) : { color: DCOLORS[0], inBag: true };
  const st = { color: d.color || DCOLORS[0] };
  const field = (k, l, v, step) => '<label class="field fnum"><span>'+l+'</span><input type="number" inputmode="decimal" step="'+(step||0.5)+'" id="f'+k+'" value="'+(v ?? '')+'"></label>';
  B.sheet.open('<div class="shead"><h2>'+(id ? 'Edit disc' : 'Add a disc')+'</h2>'+X+'</div>'+
    '<label class="field"><span>Which disc?</span><input id="dname" autocomplete="off" placeholder="Start typing, like Destroyer or Buzzz" value="'+esc(d.name || '')+'"></label>'+
    '<div id="dsug" class="sug"></div>'+
    '<label class="field"><span>Brand</span><input id="dbrand" value="'+esc(d.brand || '')+'" placeholder="Innova"></label>'+
    '<div class="grp" style="margin-top:6px">Flight numbers</div><div class="fgrid">'+field('s','Speed',d.speed)+field('g','Glide',d.glide)+field('t','Turn',d.turn)+field('f','Fade',d.fade)+'</div>'+
    '<div id="dprev" class="dprev"></div>'+
    '<div class="fgrid two"><label class="field"><span>Plastic</span><input id="dplastic" value="'+esc(d.plastic || '')+'" placeholder="Star"></label>'+field('w','Weight (g)',d.weight,1)+'</div>'+
    '<div class="grp">Color</div><div class="swatches">'+DCOLORS.map(c => '<button data-c="'+c+'" style="background:'+c+'" class="'+(c===st.color?'on':'')+'" aria-label="color"></button>').join('')+'</div>'+
    '<label class="field"><span>Note (optional)</span><input id="dnote" value="'+esc(d.note || '')+'" placeholder="Beat in, my go-to on windy days"></label>'+
    '<div class="acts"><button class="btn pri" id="dsave">'+(id ? 'Save' : 'Add to bag')+'</button></div>',
    b => {
      const v = k => b.querySelector('#f'+k).value;
      const prev = () => {
        const x = { speed: +v('s')||0, glide: +v('g')||0, turn: +v('t')||0, fade: +v('f')||0, color: st.color };
        b.querySelector('#dprev').innerHTML = v('s') ? flightSvg(x, true).replace('class="fl big"','class="fl mid"')+'<p>'+flightWords(x)+'</p>' : '';
      };
      const fill = x => { b.querySelector('#dname').value = x.m; b.querySelector('#dbrand').value = x.b; [['s',x.s],['g',x.g],['t',x.t],['f',x.f]].forEach(([k,n]) => b.querySelector('#f'+k).value = n); st.kind = x.k; b.querySelector('#dsug').innerHTML = ''; prev(); };
      b.querySelector('#dname').oninput = e => {
        const q = e.target.value.trim().toLowerCase(); st.kind = null;
        const hits = q.length < 2 ? [] : DISCS.filter(x => x.m.toLowerCase().includes(q) || (x.b + ' ' + x.m).toLowerCase().includes(q)).slice(0, 5);
        b.querySelector('#dsug').innerHTML = hits.map((x, i) => '<button data-i="'+DISCS.indexOf(x)+'"><span><b>'+esc(x.m)+'</b> '+esc(x.b)+'</span><span class="nums"><b>'+x.s+'</b><b>'+x.g+'</b><b>'+x.t+'</b><b>'+x.f+'</b></span></button>').join('');
        b.querySelectorAll('#dsug button').forEach(s => s.onclick = () => fill(DISCS[+s.dataset.i]));
      };
      ['s','g','t','f'].forEach(k => b.querySelector('#f'+k).oninput = prev);
      b.querySelectorAll('.swatches button').forEach(s => s.onclick = () => { st.color = s.dataset.c; b.querySelectorAll('.swatches button').forEach(x => x.classList.toggle('on', x === s)); prev(); });
      prev();
      b.querySelector('#dsave').onclick = () => {
        const name = b.querySelector('#dname').value.trim();
        if (!name){ toast('Give the disc a name'); return; }
        const num = (k, lo, hi) => { const n = parseFloat(v(k)); return isNaN(n) ? 0 : Math.max(lo, Math.min(hi, n)); };
        const rec = { name: name.slice(0, 40), brand: b.querySelector('#dbrand').value.trim().slice(0, 40), speed: num('s', 1, 15), glide: num('g', 0, 7), turn: num('t', -5, 2), fade: num('f', 0, 6),
          plastic: b.querySelector('#dplastic').value.trim().slice(0, 30), weight: Math.round(num('w', 0, 200)) || null, color: st.color, note: b.querySelector('#dnote').value.trim().slice(0, 200) };
        rec.kind = st.kind || (id && d.kind) || kindOf(rec);
        if (!id){ rec.inBag = true; rec.created = Date.now(); }
        const nid = store.put('discs', id, rec);
        if (nid){ B.sheet.close(); bagView = rec.inBag === false ? 'shelf' : (id ? bagView : 'bag'); B.tabs.go('bag'); toast(id ? 'Saved' : rec.name+' is in the bag'); }
      };
    });
}

B.tabs.init();
$('#playgame').onclick = () => window.DGTee && window.DGTee.open();
window.DGcelebrate = celebrate;
B.tabs.onSwitch = id => { quitPick(); if (id === 'bag') renderBag(); if (id === 'career'){ renderCareer(); setTimeout(checkBadges, 700); } if (id === 'cal'){ renderCal(); loadWeek().then(() => { if (B.tabs.current() === 'cal') renderCal(); }); } };
store.onChange(() => { loadFromStore(); paintLive(); const t = B.tabs.current(); if (t === 'career') renderCareer(); if (t === 'cal') renderCal(); });
loadFromStore();
paintLive();
requestAnimationFrame(moveInd);
if (document.fonts) document.fonts.ready.then(() => { moveInd(); B.tabs.pill(); });
// On the map: when the wind is down near home today. Tap for the hour by hour.
(function nowPill(){
  const el = $('#windpill'), paint = () => { const day = new Date().getHours() >= dayHours(TODAY)[1] - 2 ? ymd(new Date(Date.now() + 864e5)) : TODAY;
    Promise.all([B.weather.forDay(HOME.lat, HOME.lon, day), B.weather.hours(HOME.lat, HOME.lon, day).catch(() => null)]).then(([w, hrs]) => {
      if (!w.fc || !hrs) return; const [a, b] = dayHours(day), best = calmest(hrs, a, b); if (!best) return;
      el.innerHTML = '<span class="ni w'+windLevel(best.wind)+'"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 9h11a3 3 0 1 0-3-3M3 14h15a3 3 0 1 1-3 3"/></svg></span><span><b>'+(day === TODAY ? 'Calmest ' : 'Tomorrow ')+hr12(best.h)+' to '+hr12(best.h + 2)+'</b>about '+best.wind+' mph near home</span>';
      el.onclick = () => B.sheet.open('<div class="shead"><div style="flex:1"><h2>'+(day === TODAY ? 'Wind today' : 'Wind tomorrow')+'</h2><div class="meta">Near home</div></div>'+X+'</div>'+windHTML(w, hrs, day)+'<div class="acts"><button class="btn pri" id="wplan">Plan a round</button></div>', x => x.querySelector('#wplan').onclick = () => openRoundForm(day));
    }).catch(() => {}); };
  paint(); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') paint(); });
})();
initMap();
loadEvents();
if (B.news) B.news.init({ ns: 'dg:', cats: [['news', 'Tour and PDGA'], ['video', 'Watch'], ['discs', 'Discs']], onLoad: () => { if (B.tabs.current() === 'cal' && calMode === 'news') renderNews(); } });
B.registerSW('sw.js');
B.homeScreenTip('dg', 'Chains');
// Debug hooks for checks. Harmless on the phone.
window.DG = { store, cloud, initMap, openCourse, openStop, openStopForm, openData, openList, openRoundForm, openEvent, renderCal, courseCount: () => allCourses().length, events: () => events, _test: { startScore, courseById, openCard, renderCareer, careerStats, checkBadges } };
})();
