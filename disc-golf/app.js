// Chains. Disc golf courses near home on the shared base: Google Map, course cards,
// favorites, planned rounds with wind-first weather, saved on the phone, "Send to Brooks".
(function(){
const B = window.Base, { $, $$, esc, MF, ymd, parse, fmtDay, nextSaturday, miles, toast } = B;
const CFG = window.APP_CONFIG || {};
const NOW = new Date(), TODAY = ymd(NOW);

const store = B.createStore({ app: 'disc-golf', ns: 'dg', collections: ['favs', 'courses', 'rounds'] });
const cloud = B.cloud.setup(store, { app: 'disc-golf', ns: 'dg' });
let mine = [], rounds = [], favs = new Set(), events = [], eventsAt = null;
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
function cleanCard(c){
  if (!c || !Array.isArray(c.par) || !Array.isArray(c.s)) return null;
  const n = Math.min(36, c.par.length);
  return { par: c.par.slice(0, n).map(x => Math.max(2, Math.min(6, +x || 3))), s: c.s.slice(0, n).map(x => x == null ? null : Math.max(1, Math.min(15, +x || 0)) || null) };
}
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
    card: cleanCard(d.card), wx: d.wx && typeof d.wx === 'object' ? d.wx : null, done: !!d.done };
}
function loadFromStore(){
  mine = store.all('courses').map(cleanCourse).filter(Boolean);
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
  } catch(e){}
}
// Send to Tesla: the iPhone share sheet with the course name and a map link.
// The Tesla app shows up in that list and sends it to the car's navigation.
function sendToCar(c){
  const where = c.mine ? c.name : c.name + ', ' + c.city + ', FL';
  const url = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(c.lat.toFixed(5) + ',' + c.lon.toFixed(5));
  if (navigator.share){
    navigator.share({ title: c.name, text: where, url }).catch(() => {});
    try { if (!localStorage.getItem('dg:teslatip')){ localStorage.setItem('dg:teslatip', '1'); toast('Choose Tesla in the list'); } } catch(e){}
  } else {
    (navigator.clipboard ? navigator.clipboard.writeText(where + ' ' + url) : Promise.reject()).then(() => toast('Copied. Paste it in the Tesla app.'), () => toast('Sharing isn\'t available here'));
  }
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
const BOX = { near: () => boxOf(COURSES.filter(c => c.drive <= 30)), hour: () => boxOf(COURSES.filter(c => c.drive <= 60)), all: () => boxOf(allCourses()) };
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
    gm = await B.createMap({ el: $('#map'), key: CFG.mapsKey, styles: MAP_STYLE, center: HOME, zoom: 10, labelZoom: 10, bg: '#CFE0E6',
      onTap: id => openCourse(id, false) });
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
  items.unshift({ id:'__home', lat: HOME.lat, lon: HOME.lon, label:'Home', cls:'home', static:true, z:0 });
  gm.setPins(items, selId);
}
$$('#seg button').forEach(b => b.onclick = () => goView(b.dataset.v));
$('#favchip').onclick = () => {
  if (!favOnly && !favs.size) return toast('Tap the star on a course to make it a favorite');
  favOnly = !favOnly; $('#favchip').classList.toggle('on', favOnly); renderPins();
};
$('#listbtn').onclick = openList;
$('#satbtn').onclick = () => { satOn = !satOn; $('#satbtn').classList.toggle('on', satOn); if (gm) gm.setSatellite(satOn); };
window.addEventListener('resize', moveInd);

/* ---------- wind-first weather ---------- */
const windLevel = mph => mph < 8 ? 0 : mph < 14 ? 1 : mph < 21 ? 2 : 3;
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
    const lv = windLevel(w.fc.wind), dir = B.weather.compass(w.fc.dir);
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
    '<div class="facts"><div><b>'+(c.holes || '?')+'</b><span>holes</span></div><div><b>'+c.drive+'</b><span>min away</span></div>'+
      (c.rating ? '<div><b>'+c.rating.toFixed(1)+'</b><span>player rating</span></div>' : '<div><b>'+played+'</b><span>rounds played</span></div>')+'</div>'+
    (c.note ? '<p class="p">'+esc(c.note)+'</p>' : '')+
    myRounds+ evHere +
    '<div class="mlabel">Wind today</div><div id="cwx"></div>'+
    (lays ? '<div class="mlabel">Tees and length</div><div class="lays">'+lays+'</div>' : '')+
    (bits.length ? '<div class="small">'+bits.join(' · ')+'</div>' : '')+
    (c.udisc ? '<div class="small">Rated by '+(c.ratings||0).toLocaleString('en-US')+' players. <a href="https://udisc.com/courses/'+esc(c.udisc)+'" target="_blank" rel="noopener">Hole maps on UDisc</a></div>' : '')+
    '<div class="acts" id="courseacts"><a class="btn" href="'+directions(c)+'" target="_blank" rel="noopener">Directions</a><button class="btn pri" id="planbtn">Plan a round</button></div>'+
    '<div class="acts" style="margin-top:8px"><button class="btn" id="carbtn">'+CAR+'Send to Tesla</button><button class="btn pri" id="playbtn">Keep score</button></div>'+
    (c.mine ? '<div class="acts"><button class="btn" id="editbtn">Edit</button><button class="btn warn" id="delbtn">Remove</button></div>' : ''),
    b => {
      windSlot(c.lat, c.lon, TODAY, 'cwx');
      b.querySelector('#favbtn').onclick = () => { toggleFav(c); b.querySelector('#favbtn').classList.toggle('on', isFav(c)); };
      b.querySelector('#planbtn').onclick = () => inlineRound(c);
      b.querySelector('#carbtn').onclick = () => sendToCar(c);
      b.querySelector('#playbtn').onclick = () => startScore(c);
      b.querySelectorAll('[data-round]').forEach(x => x.onclick = () => openRound(x.dataset.round));
      b.querySelectorAll('[data-ev]').forEach(x => x.onclick = () => openEvent(x.dataset.ev));
      if (c.mine){
        b.querySelector('#editbtn').onclick = () => openCourseForm(c);
        B.confirmTap(b.querySelector('#delbtn'), 'Tap again to remove', () => {
          if (store.remove('courses', c.doc)){ toast('Removed'); B.sheet.close(); }
        });
      }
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
  B.sheet.open('<div class="shead"><div style="flex:1"><h2>All courses</h2><div class="meta">Closest first. Drive times are rough, without traffic.</div></div>'+X+'</div>'+
    grp(fav, 'Favorites') + grp(rest.filter(c => c.mine), 'Your courses') +
    grp(rest.filter(c => !c.mine && c.drive <= 30), 'Within 30 minutes') + grp(rest.filter(c => !c.mine && c.drive > 30 && c.drive <= 60), '30 minutes to an hour') +
    grp(rest.filter(c => !c.mine && c.drive > 60), 'One to two hours') +
    '<div class="acts"><button class="btn" id="tosend">Send my favorites and rounds to Brooks</button></div>',
    b => {
      b.querySelectorAll('.row').forEach(r => r.onclick = () => { B.tabs.go('mapview'); openCourse(r.dataset.id, true); });
      b.querySelector('#tosend').onclick = openData;
    });
}

/* ---------- add menu ---------- */
$('#plus').onclick = () => B.sheet.open(
  '<div class="shead"><h2>Add</h2>'+X+'</div><div class="menu">'+
  '<button class="btn" id="m1"><span>Plan a round<small>Pick a course and a day, see the wind</small></span></button>'+
  '<button class="btn" id="m2"><span>Add a course<small>One that isn\'t on the map yet</small></span></button>'+
  '<button class="btn" id="m3"><span>Send to Brooks<small>Your favorites, courses and rounds, in one file</small></span></button></div>',
  b => { b.querySelector('#m1').onclick = () => openRoundForm(); b.querySelector('#m2').onclick = () => openCourseForm(null); b.querySelector('#m3').onclick = openData; });

/* ---------- add / edit a course ---------- */
let draft = null;
function openCourseForm(existing, keep){
  if (!keep) draft = existing ? { doc: existing.doc, name: existing.name, city: existing.city, holes: existing.holes || '', note: existing.note, lat: existing.lat, lon: existing.lon }
                              : { name:'', city:'', holes:'', note:'', lat:null, lon:null };
  const d = draft, set = d.lat != null;
  B.sheet.open('<div class="shead"><h2>'+(d.doc?'Edit course':'Add a course')+'</h2>'+X+'</div>'+
    '<label class="field"><span>Name</span><input id="fn" value="'+esc(d.name)+'" placeholder="Lake Ida Park"></label>'+
    '<label class="field"><span>Town</span><input id="fa" value="'+esc(d.city)+'" placeholder="Delray Beach"></label>'+
    '<label class="field"><span>Holes</span><input id="fh" type="number" inputmode="numeric" min="1" max="36" value="'+esc(String(d.holes))+'" placeholder="18"></label>'+
    '<label class="field"><span>Notes</span><textarea id="fs" placeholder="Tight woods on the back nine, park by the tennis courts">'+esc(d.note)+'</textarea></label>'+
    '<div class="field"><span>Where is it?'+(set?' Set.':'')+'</span><div class="locrow">'+
      '<button class="locbtn'+(set?' set':'')+'" id="fhere">I\'m here now</button>'+
      (gm ? '<button class="locbtn'+(set?' set':'')+'" id="fl">'+(set?'Move on map':'Set on map')+'</button>' : '')+
    '</div></div>'+
    '<div class="acts"><button class="btn pri" id="fsave">Save course</button></div>',
    () => {
      const sync = () => { d.name = $('#fn').value; d.city = $('#fa').value; d.holes = $('#fh').value; d.note = $('#fs').value; };
      if (gm) $('#fl').onclick = () => { sync(); startPick(); };
      $('#fhere').onclick = () => {
        sync();
        if (!navigator.geolocation) return toast('Location isn\'t available');
        $('#fhere').textContent = 'Finding you…';
        navigator.geolocation.getCurrentPosition(pos => {
          d.lat = +pos.coords.latitude.toFixed(5); d.lon = +pos.coords.longitude.toFixed(5);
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
  openCourseForm(null, true);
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
    const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude='+HOME.lat+'&longitude='+HOME.lon+
      '&daily=wind_speed_10m_max,wind_gusts_10m_max,precipitation_probability_max,temperature_2m_max'+
      '&hourly=wind_speed_10m&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto&forecast_days=7');
    const j = await r.json(), d = j.daily;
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
  const score = d => d.wind + 0.3*d.gust + (d.pop||0)/10;
  const best = week.slice().sort((a,b) => score(a) - score(b))[0];
  return '<div class="sec"><h3>Wind this week</h3><div class="list">'+week.map(d =>
    '<button class="row" data-wd="'+d.date+'"><span class="mk" style="background:'+['var(--short)','#C9B84A','var(--accent)','var(--warn)'][windLevel(d.wind)]+'"></span>'+
    '<span class="tx"><span class="t">'+(d.date === TODAY ? 'Today' : fmtDay(d.date))+(d === best ? ' <span class="badge">BEST DAY</span>' : '')+'</span><br>'+
    '<span class="s">'+WIND_WORD[windLevel(d.wind)]+', gusts '+d.gust+' · rain '+d.pop+'% · '+d.hi+'°</span></span><span class="dt">'+d.wind+' mph</span></button>').join('')+
    '</div><div class="note" style="margin-top:6px">Daytime wind near home. Tap a day to plan a round.</div></div>';
}
function renderCal(){
  const y = calMonth.getFullYear(), m = calMonth.getMonth();
  const first = new Date(y, m, 1).getDay(), days = new Date(y, m+1, 0).getDate();
  const mStart = ymd(new Date(y,m,1)), mEnd = ymd(new Date(y,m,days));
  let cells = ['S','M','T','W','T','F','S'].map(d => '<div class="dow">'+d+'</div>').join('');
  for (let i=0;i<first;i++) cells += '<div class="day blank"></div>';
  for (let d=1; d<=days; d++){
    const ds = ymd(new Date(y,m,d));
    const rs = rounds.filter(r => r.date === ds), es = events.filter(e => evOn(e, ds));
    const dots = es.slice(0,1).map(() => '<i style="background:var(--accent)"></i>').join('') + rs.slice(0,2).map(r => '<i style="background:var(--'+(r.date < TODAY ? 'short' : 'pri')+')"></i>').join('');
    cells += '<button class="day'+(ds===TODAY?' today':'')+(ds===calSel?' sel':'')+'" data-d="'+ds+'"><span class="n">'+d+'</span><span class="dots">'+dots+'</span></button>';
  }
  const isThisMonth = y === NOW.getFullYear() && m === NOW.getMonth();
  let below = '';
  if (calSel){
    const rs = rounds.filter(r => r.date === calSel), es = events.filter(e => evOn(e, calSel));
    below += '<div class="sec"><h3>'+fmtDay(calSel, true)+'</h3><div class="list">'+
      (es.map(evRow).join('') + rs.map(roundRow).join('') || '<div class="empty">Nothing planned yet.</div>')+
      '</div><div class="acts"><button class="btn pri" id="planday">Plan a round this day</button></div></div>';
  }
  const up = rounds.filter(r => r.date >= mStart && r.date <= mEnd && r.date >= TODAY).sort((a,b)=>a.date.localeCompare(b.date));
  const past = rounds.filter(r => r.date >= mStart && r.date <= mEnd && r.date < TODAY).sort((a,b)=>b.date.localeCompare(a.date));
  below += '<div class="sec"><h3>Coming up</h3><div class="list">'+(up.map(roundRow).join('') || '<div class="empty">Nothing planned this month. Tap + to plan a round.</div>')+'</div></div>';
  if (past.length) below += '<div class="sec"><h3>Played</h3><div class="list">'+past.map(roundRow).join('')+'</div></div>';
  if (isThisMonth || events.some(e => e.start <= mEnd && (e.end || e.start) >= mStart)){
    const list = isThisMonth ? events.slice(0, 12) : events.filter(e => e.start <= mEnd && (e.end || e.start) >= mStart);
    below += '<div class="sec"><h3>Tournaments'+(isThisMonth ? ' coming up' : '')+'</h3><div class="list">'+
      (list.map(evRow).join('') || '<div class="empty">None posted yet within two hours.</div>')+'</div>'+
      '<div class="note" style="margin-top:6px">PDGA events within about two hours'+(eventsAt ? ', updated '+fmtDay(eventsAt.slice(0,10)) : '')+'.</div></div>';
  }
  below += '<div class="note">Saved on this phone. <button id="calsend" style="color:var(--pri);font-weight:600">Send to Brooks</button></div>';

  const c = $('#cal');
  c.innerHTML = (isThisMonth ? weekHTML() : '')+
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
  $('#calsend').onclick = openData;
}
function evRow(e){
  return '<button class="row" data-ev="'+esc(e.id)+'"><span class="mk" style="background:var(--accent)"></span><span class="tx"><span class="t">'+esc(e.name)+'</span><br>'+
    '<span class="s">'+(TIER[e.tier] ? TIER[e.tier]+' · ' : '')+evWhere(e)+'</span></span><span class="dt">'+fmtDay(e.start)+'</span></button>';
}
function openEvent(id){
  const e = events.find(x => x.id === id); if (!e) return;
  const c = evCourse(e);
  B.sheet.open('<div class="shead"><div style="flex:1"><h2>'+esc(e.name)+'</h2><div class="meta">'+evRange(e)+(TIER[e.tier] ? ' · '+TIER[e.tier] : '')+'</div></div>'+X+'</div>'+
    '<p class="p">'+(e.course && c ? 'At '+esc(c.name)+', '+esc(c.city)+'. About '+c.drive+' min away.' :
      'In '+esc(e.city)+'. PDGA doesn\'t list the course here, so check the event page. '+(c ? 'The closest course in this app is '+esc(c.name)+', about '+c.drive+' min away.' : ''))+'</p>'+
    (c && e.start <= ymd(new Date(Date.now() + 15*864e5)) ? '<div class="mlabel">Wind that day</div><div id="ewx"></div>' : '')+
    '<div class="acts"><a class="btn pri" href="'+esc(e.url)+'" target="_blank" rel="noopener">Event page on PDGA</a></div>'+
    '<div class="acts">'+(c ? '<button class="btn" id="eshow">Show course</button>' : '')+'<button class="btn" id="eadd">Add to my rounds</button></div>',
    () => {
      if (c && $('#ewx')) windSlot(c.lat, c.lon, e.start, 'ewx');
      const sh = $('#eshow'); if (sh) sh.onclick = () => { B.sheet.close(); B.tabs.go('mapview'); setTimeout(() => openCourse(c.id, true), 300); };
      $('#eadd').onclick = () => {
        if (rounds.some(r => r.date === e.start && r.note === e.name)) return toast('Already in your rounds');
        if (store.put('rounds', null, { course: c ? c.id : '', courseName: c ? c.name : e.city, date: e.start, layout: '', note: e.name, created: Date.now() })){ toast('Added to your rounds'); B.sheet.close(); }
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
    '<div class="holedots">'+dots+'</div>'+(best && best.doc === r.doc && t.played === r.card.s.length && rounds.filter(x => x.course === r.course && x.card && x.card.s.every(Boolean)).length > 1 ? '<div class="pb">Personal best here</div>' : '')+'</div>';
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
async function startScore(c){
  // Reuse today's round at this course if there is one, else start one.
  let r = rounds.find(x => x.course === c.id && x.date === TODAY && !x.done);
  let id = r ? r.doc : null;
  const n = c.holes || 18;
  const fields = {};
  if (!r || !r.card) fields.card = { par: Array(n).fill(3), s: Array(n).fill(null) };
  if (!r) Object.assign(fields, { course: c.id, courseName: c.name, date: TODAY, layout: '', note: '', created: Date.now() });
  id = store.put('rounds', id, fields);
  if (!id) return;
  openCard(id);
  if (!r || !r.wx){ const wx = await snapWeather(c); if (wx) store.put('rounds', id, { wx }); }
}
let cardHole = 0;
function openCard(doc, hole){
  const r = rounds.find(x => x.doc === doc) || cleanRound(Object.assign({ id: doc }, store.get('rounds', doc) || {}));
  if (!r || !r.card) return;
  const c = courseById(r.course), card = r.card, n = card.s.length;
  if (hole == null) hole = Math.max(0, card.s.findIndex(x => !x)); if (hole < 0) hole = 0;
  cardHole = Math.min(hole, n - 1);
  const draw = () => {
    const i = cardHole, x = card.s[i], p = card.par[i], t = cardTotals(card);
    const word = x ? ({ ace:'Ace!', birdie: x - p <= -2 ? 'Eagle' : 'Birdie', par:'Par', bogey:'Bogey', double: '+' + (x - p) })[scoreCls(x, p)] : 'Tap + to score';
    $('#sc').innerHTML =
      '<div class="sc-top"><div><div class="sc-hole">Hole '+(i + 1)+'<small> of '+n+'</small></div>'+
      '<button class="sc-par" id="scpar">Par '+p+'</button></div>'+
      '<div class="sc-tot"><b>'+relText(t.rel)+'</b><span>'+(t.played ? 'through '+t.played : 'let\'s go')+'</span></div></div>'+
      '<div class="sc-main"><button class="sc-btn" id="scm" aria-label="One less">−</button>'+
      '<div class="sc-num '+scoreCls(x, p)+'"><span id="scn">'+(x || '–')+'</span><small>'+word+'</small></div>'+
      '<button class="sc-btn plus" id="scp" aria-label="One more">+</button></div>'+
      '<div class="sc-strip">'+card.s.map((y, j) => '<button data-h="'+j+'" class="'+scoreCls(y, card.par[j])+(j === i ? ' on' : '')+'">'+(j + 1)+'</button>').join('')+'</div>'+
      '<div class="acts"><button class="btn" id="scprev"'+(i ? '' : ' disabled')+'>Back</button>'+
      (i < n - 1 ? '<button class="btn pri" id="scnext">Next hole</button>' : '<button class="btn pri" id="scdone">Finish round</button>')+'</div>';
    const save = () => store.put('rounds', doc, { card: { par: card.par.slice(), s: card.s.slice() }, score: relText(cardTotals(card).rel) });
    const bump = d => {
      const before = card.s[i];
      card.s[i] = Math.max(1, Math.min(15, (before || (d > 0 ? p - 1 : p + 1)) + d));
      save(); draw();
      const cls = scoreCls(card.s[i], p);
      if (cls === 'ace') celebrate('ACE!', 40); else if (cls === 'birdie') celebrate(card.s[i] - p <= -2 ? 'Eagle!' : 'Birdie!', 18);
    };
    $('#scm').onclick = () => bump(-1);
    $('#scp').onclick = () => bump(1);
    $('#scpar').onclick = () => { card.par[i] = p >= 5 ? 3 : p + 1; save(); draw(); };
    $$('#sc .sc-strip button').forEach(b => b.onclick = () => { cardHole = +b.dataset.h; draw(); });
    const pv = $('#scprev'); if (pv) pv.onclick = () => { cardHole = Math.max(0, i - 1); draw(); };
    const nx = $('#scnext'); if (nx) nx.onclick = () => { if (!card.s[i]){ card.s[i] = p; save(); } cardHole = i + 1; draw(); };
    const dn = $('#scdone'); if (dn) dn.onclick = () => finishCard(doc, c);
    const strip = $('#sc .sc-strip button.on'); if (strip) strip.scrollIntoView({ block: 'nearest', inline: 'center' });
  };
  B.sheet.open('<div class="shead"><div style="flex:1"><h2>'+esc(c ? c.name : r.courseName)+'</h2><div class="meta">'+fmtDay(r.date)+(r.wx ? ' · '+r.wx.wind+' mph wind, '+r.wx.t+'°' : '')+'</div></div>'+X+'</div><div id="sc"></div>', draw);
}
function finishCard(doc, c){
  const rec = store.get('rounds', doc); if (!rec) return;
  const card = cleanCard(rec.card); if (!card) return;
  card.s = card.s.map((x, i) => x || card.par[i]);
  store.put('rounds', doc, { card, score: relText(cardTotals(card).rel), done: true });
  const best = bestFor(rec.course);
  const isBest = best && best.doc === doc && rounds.filter(r => r.course === rec.course && r.card && r.card.s.every(Boolean)).length > 1;
  if (isBest) celebrate('Personal best!', 50);
  toast(isBest ? 'New personal best at '+(c ? c.short || c.name : 'this course') : 'Round saved: '+relText(cardTotals(card).rel));
  openRound(doc);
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
  if (navigator.vibrate) try { navigator.vibrate([30, 40, 30]); } catch(e){}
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
    '<div class="acts"><button class="btn warn" id="rdel">Remove round</button></div>',
    () => {
      if (c && r.date >= TODAY) windSlot(c.lat, c.lon, r.date, 'rwx');
      const sh = $('#rshow'); if (sh) sh.onclick = () => { B.sheet.close(); B.tabs.go('mapview'); setTimeout(() => openCourse(c.id, true), 300); };
      const rc = $('#rcar'); if (rc) rc.onclick = () => sendToCar(c);
      const rk = $('#rcard'); if (rk) rk.onclick = () => openCard(r.doc);
      const ss = $('#rss'); if (ss) ss.onclick = () => { if (store.put('rounds', r.doc, { score: $('#rsc').value.trim() })){ toast('Saved'); B.sheet.close(); } };
      B.confirmTap($('#rdel'), 'Tap again to remove', () => { if (store.remove('rounds', r.doc)){ toast('Removed'); B.sheet.close(); } });
    });
}

/* ---------- send to Brooks / bring in a file ---------- */
function openData(){
  const nf = store.count('favs'), nc = store.count('courses'), nr = store.count('rounds');
  const parts = [nf && nf+' favorite'+(nf>1?'s':''), nc && nc+' course'+(nc>1?'s':''), nr && nr+' round'+(nr>1?'s':'')].filter(Boolean);
  const what = parts.length > 1 ? parts.slice(0,-1).join(', ')+' and '+parts[parts.length-1] : parts[0];
  B.sheet.open('<div class="shead"><div style="flex:1"><h2>Send to Brooks</h2><div class="meta">'+(what ? 'You have '+what+'.' : 'Nothing added yet.')+'</div></div>'+X+'</div>'+
    '<div id="cloudbox"></div><div class="grp">Send a file</div>'+
    '<p class="p">This makes one file with your favorites, the courses you\'ve added and your rounds. Send it to Brooks by Messages, Mail or AirDrop.</p>'+
    '<div class="acts"><button class="btn pri" id="dsend">Send to Brooks</button></div>'+
    '<div class="grp">Got a file?</div>'+
    '<div class="acts" style="margin-top:0"><button class="btn" id="dimp">Bring in a Chains file</button></div>'+
    '<div class="note">'+(cloud.code ? 'Saved on this phone and backed up online.' : 'Everything is saved on this phone.')+' Bringing in a file adds anything new and skips what\'s already here.</div>',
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
B.tabs.init();
B.tabs.onSwitch = id => { if (id === 'cal'){ renderCal(); loadWeek().then(() => { if (B.tabs.current() === 'cal') renderCal(); }); } };
store.onChange(loadFromStore);
loadFromStore();
requestAnimationFrame(moveInd);
initMap();
loadEvents();
B.registerSW('sw.js');
// Debug hooks for checks. Harmless on the phone.
window.DG = { store, cloud, initMap, openCourse, openData, openList, openRoundForm, openEvent, renderCal, courseCount: () => allCourses().length, events: () => events };
})();
