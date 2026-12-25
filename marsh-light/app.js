// Marsh Light. v1 ported onto the shared base: Google Maps instead of the drawn map,
// places and outings saved on the phone, a "Send to Brooks" file, weather for planned days.
(function(){
const B = window.Base, { $, $$, esc, MS, MF, ML, ymd, parse, fmtDay, fmtRange, nextSaturday, miles, toast } = B;
const CFG = window.APP_CONFIG || {}, ICO = window.MLS.IC;
const NOW = new Date(), CUR_M = NOW.getMonth()+1, TODAY = ymd(NOW);
B.watchDay(() => ymd(new Date()));

const store = B.createStore({ app: 'marsh-light', ns: 'ml', collections: ['places', 'plans', 'sightings', 'goals', 'gear', 'notes'] });
B.notes.init(store);
const cloud = B.cloud.setup(store, { app: 'marsh-light', ns: 'ml' });
let places = [], plans = [];
let seasonOn = false, selId = null, picking = false, gm = null, satOn = false;

/* ---------- data helpers ---------- */
function regionFor(p){
  if (p.lon > -87.7 && p.lat > 24 && p.lat < 31.1 && p.lon < -79.8) return miles(HOME, p) < 45 ? 'home' : 'fl';
  return 'us';
}
// What kind of place she saved. Places saved before kinds existed are wildlife spots.
const KINDS = {
  spot:   { t:'Wildlife spot', s:'Birds and wildlife to photograph', i:'Map' },
  point:  { t:'Point in the wild', s:'Somewhere in a wetland or off the trail, pinned where you stand', i:'Point' },
  nest:   { t:'Nest', s:'Osprey, owl or eagle nest, even in an abandoned building', i:'Nest' },
  turtle: { t:'Sea turtles', s:'A nesting beach or a turtle walk', i:'Turtle' },
  launch: { t:'Launch viewing', s:'Where to watch and shoot a SpaceX launch', i:'Launch' },
  train:  { t:'Trains', s:'A good place to catch a train going by', i:'Train' },
  food:   { t:'Restaurant', s:'Somewhere good to eat', i:'Food' },
  other:  { t:'Something else', s:'Anything interesting in Florida', i:'Star' },
};
const KIND_ORDER = Object.keys(KINDS);
const SEASONAL = k => !['food', 'train', 'launch'].includes(k);
const NEST_SITE = { tree:'Tree', platform:'Platform or pole', building:'Abandoned building', ground:'Ground or burrow', other:'Somewhere else' };
const kindOf = s => s.mine && KINDS[s.kind] ? s.kind : 'spot';
function cleanPlace(d){
  const lat = +d.lat, lon = +d.lon;
  if (!isFinite(lat) || !isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  const months = Array.isArray(d.months) ? d.months.map(Number).filter(m => m>=1 && m<=12) : [];
  const str = (v, n) => String(v || '').slice(0, n);
  const p = { id:'u_'+d.id, doc:d.id, mine:true, name:str(d.name,80) || 'Untitled', area:str(d.area,80),
    see:str(d.see,600), months, lat, lon, kind: KINDS[d.kind] ? d.kind : 'spot',
    bird:str(d.bird,80), site: NEST_SITE[d.site] ? d.site : '', status: d.status === 'empty' ? 'empty' : d.status === 'active' ? 'active' : '',
    addr:str(d.addr,160), web: /^https?:\/\//.test(d.web || '') ? str(d.web,300) : '', phone:str(d.phone,30), visits: window.MLNest ? MLNest.clean(d.visits) : [] };
  p.region = regionFor(p);
  return p;
}
function cleanPlan(d){
  if (typeof d.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d.date)) return null;
  return { doc:d.id, spot:String(d.spot||''), spotName:String(d.spotName||'').slice(0,80), date:d.date, time: /^\d{2}:\d{2}$/.test(d.time || '') ? d.time : '', note:String(d.note||'').slice(0,200) };
}
function loadFromStore(){
  places = store.all('places').map(cleanPlace).filter(Boolean);
  plans = store.all('plans').map(cleanPlan).filter(Boolean);
  renderPins();
  if (B.tabs.current() === 'cal') renderCal();
}
// Live events (bird walks, field trips, talks) from Florida groups' public calendars, merged into the hand-picked festivals.
fetch('events.json', { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).then(j => {
  if (!j || !Array.isArray(j.events)) return;
  const key = e => String(e.name).toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24) + e.start;
  const have = new Set(EVENTS.map(key));
  for (const e of j.events){
    if (!e || typeof e.name !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(e.start) || !/^https:\/\//.test(e.url || '') || have.has(key(e))) continue;
    if (e.spot && !SPOTS.some(s => s.id === e.spot)) e.spot = '';
    EVENTS.push({ id: String(e.id), name: e.name.slice(0, 120), start: e.start, end: e.end, where: String(e.where || e.src || '').slice(0, 80) + (e.time ? ' · ' + fmtClock(e.time) : ''), spot: e.spot || '', url: e.url, live: true });
    have.add(key(e));
  }
  EVENTS.sort((a, b) => a.start.localeCompare(b.start));
  if (B.tabs.current() === 'cal') renderCal();
}).catch(() => {});
function fmtClock(t){ const [h, m] = t.split(':').map(Number); return ((h + 11) % 12 + 1) + (m ? ':' + String(m).padStart(2, '0') : '') + (h < 12 ? 'am' : 'pm'); }
const allSpots = () => SPOTS.concat(places);
const spotById = id => allSpots().find(s => s.id === id);
const inSeason = (s, m) => (s.months||[]).includes(m || CUR_M);
function distLine(s){
  if (s.region === 'us') return esc(s.area);
  const mi = Math.round(miles(HOME, s)), d = mi < 1 ? 'right nearby' : mi + ' mi from home';
  return s.area ? esc(s.area) + ' · ' + d : d;
}
const directions = s => B.directions(s.lat, s.lon, s.mine ? null : s.name+', '+s.area);
const pinCls = s => s.mine ? 'mine' + (kindOf(s) !== 'spot' ? ' kind' : '') : inSeason(s) ? 'good' : 'later';
const kindMark = s => { const k = kindOf(s); return k !== 'spot' ? '<span class="mk g">'+ICO[KINDS[k].i]+'</span>' : '<span class="mk" style="background:var(--'+(s.mine?'mine':inSeason(s)?'accent':'pri')+')"></span>'; };

/* ---------- map ---------- */
const BOX = { home: [[-80.30,26.34],[-80.02,27.02]], fl: [[-87.4,24.5],[-80.0,30.9]], us: [[-124.6,24.6],[-67.0,49.2]] };
const ZOOM_FOR = { home: 13, fl: 12, us: 11 };
const MAP_STYLE = [
  { elementType:'geometry', stylers:[{ color:'#ECE8E4' }] },
  { featureType:'landscape.natural', elementType:'geometry', stylers:[{ color:'#E5E3DC' }] },
  { featureType:'water', elementType:'geometry', stylers:[{ color:'#B7DAD7' }] },
  { featureType:'water', elementType:'labels.text.fill', stylers:[{ color:'#4A807E' }] },
  { featureType:'poi', stylers:[{ visibility:'off' }] },
  { featureType:'poi.park', elementType:'geometry', stylers:[{ visibility:'on' }, { color:'#D8E3D8' }] },
  { featureType:'poi.park', elementType:'labels.text', stylers:[{ visibility:'on' }] },
  { featureType:'road', elementType:'geometry', stylers:[{ color:'#FFFFFF' }] },
  { featureType:'road.highway', elementType:'geometry', stylers:[{ color:'#EBDDE6' }] },
  { featureType:'road', elementType:'labels.icon', stylers:[{ visibility:'off' }] },
  { featureType:'transit', stylers:[{ visibility:'off' }] },
  { featureType:'administrative', elementType:'geometry.stroke', stylers:[{ color:'#C6B9C8' }] },
  { elementType:'labels.text.fill', stylers:[{ color:'#6E6470' }] },
  { elementType:'labels.text.stroke', stylers:[{ color:'#F7F4F3' }, { weight:3 }] },
];
const MAP_DARK = [
  { elementType:'geometry', stylers:[{ color:'#211E26' }] },
  { featureType:'landscape.natural', elementType:'geometry', stylers:[{ color:'#1F2226' }] },
  { featureType:'water', elementType:'geometry', stylers:[{ color:'#14292D' }] },
  { featureType:'water', elementType:'labels.text.fill', stylers:[{ color:'#6FA9A6' }] },
  { featureType:'poi', stylers:[{ visibility:'off' }] },
  { featureType:'poi.park', elementType:'geometry', stylers:[{ visibility:'on' }, { color:'#1C2C2B' }] },
  { featureType:'poi.park', elementType:'labels.text', stylers:[{ visibility:'on' }] },
  { featureType:'road', elementType:'geometry', stylers:[{ color:'#332F39' }] },
  { featureType:'road.highway', elementType:'geometry', stylers:[{ color:'#463C4D' }] },
  { featureType:'road', elementType:'labels.icon', stylers:[{ visibility:'off' }] },
  { featureType:'transit', stylers:[{ visibility:'off' }] },
  { featureType:'administrative', elementType:'geometry.stroke', stylers:[{ color:'#4A4152' }] },
  { elementType:'labels.text.fill', stylers:[{ color:'#A59CA8' }] },
  { elementType:'labels.text.stroke', stylers:[{ color:'#121014' }, { weight:3 }] },
];
let curView = 'home', rainOn = B.lget('ml:rain') !== '0';
const onMap = () => B.tabs.current() === 'mapview' && !B.sheet.isOpen() && !document.querySelector('.game.on,#intro,.splash');

async function initMap(){
  try {
    gm = await B.createMap({ el: $('#map'), key: CFG.mapsKey, styles: MAP_STYLE, darkStyles: MAP_DARK, darkBg: '#14292D', center: HOME, zoom: 10, labelZoom: 9, smooth: true, pad: () => ({ top: 96, bottom: Math.max(innerHeight - $('#skyb').offsetTop + 12, $('#dock').offsetHeight + 124) }), avoid: '#skyb, #dock, #nearby, .mapfoot .right>*', bg: '#B7DAD7',
      onTap: id => openSpot(id, false) });
    goView('home');
    renderPins();
    B.wx.rain(gm, { on: () => rainOn, hour: MLS.hour, active: onMap });
  } catch(e){
    gm = null;
    $('#map').innerHTML = '<div class="mapmsg"><div class="box"><h3>The map needs a signal</h3>'+
      'Every place is still in the list, and the calendar works offline.<button class="btn pri" id="maplist">Show the list</button>'+
      '<button class="btn" id="mapretry" style="margin-top:10px">Try the map again</button></div></div>';
    $('#maplist').onclick = openList;
    $('#mapretry').onclick = () => location.reload();
    $('#mapopts').style.display = 'none';
    console.warn('Map unavailable:', e.message);
  }
}
function goView(v){
  curView = v;
  if (gm) gm.fitBox(BOX[v]);
}
function renderPins(){
  if (!gm) return;
  const items = allSpots().map(s => ({
    id: s.id, lat: s.lat, lon: s.lon, label: s.short || s.name, icon: kindOf(s) !== 'spot' ? ICO[KINDS[kindOf(s)].i] : '',
    cls: pinCls(s) + (seasonOn && !inSeason(s) && !s.mine ? ' out' : '') + (s.id === MLDrop ? ' drop' : ''),
    rank: (inSeason(s) ? 1 : 0) + (s.mine ? 1 : 0), z: s.mine ? 3 : inSeason(s) ? 2 : 1,
  }));
  items.unshift({ id:'__home', lat: HOME.lat, lon: HOME.lon, label:'Home', cls:'home', static:true, z:0 });
  gm.setPins(items, selId);
  drawNear();
}
// The closest places to home, as cards along the bottom of the map. Follows the month filter on the map.
const shotOf = s => { const i = !s.mine && SHOTS[s.id] && window.MLSight ? MLSight.infoOf(SHOTS[s.id]) : null; return i && i.photo ? i : null; };
const drawNear = B.nearby($('#nearby'), {
  list: () => allSpots().filter(s => s.region !== 'us' && (!seasonOn || s.mine || inSeason(s))).map(s => [miles(HOME, s), s]).sort((a, b) => a[0] - b[0]).slice(0, 10).map(([d, s]) => { const i = shotOf(s);
    return { id: s.id, name: s.short || s.name, sub: (d < 1 ? 'Right nearby' : Math.round(d) + ' mi') + (SEASONAL(kindOf(s)) && inSeason(s) ? ' · <em>in season</em>' : ''),
      thumb: i ? '<img src="' + esc(MLSight.small(i.photo)) + '" alt="" decoding="async" onerror="this.remove()">' : '<i class="nic">' + ICO[KINDS[kindOf(s)].i] + '</i>' }; }),
  open(id, th){ openSpot(id, true); B.growInto(th, $('#sheet .hero')); }
});
// The photo at the top of a card. The drawn sky stays underneath and shows with no signal or no photo.
function heroPhoto(s, el){
  const show = (url, cred, link) => { if (!el.isConnected) return; const im = new Image(); im.className = 'hph'; im.alt = '';
    im.onload = () => { if (!el.isConnected) return; const c = document.createElement(link ? 'a' : 'span'); c.className = 'hcred'; c.textContent = cred; if (link){ c.href = link; c.target = '_blank'; c.rel = 'noopener'; }
      el.querySelector('canvas').after(im); el.appendChild(c); im.offsetWidth; el.classList.add('ph'); };
    im.src = url; };
  const i = shotOf(s);
  if (i) return show(MLSight.small(i.photo, 'large'), i.n + ' · ' + String(i.credit || '').replace(/^\(c\)/i, '©').replace(/, some rights reserved/i, '').replace(/, uploaded by.*$/i, '') + ' · iNaturalist');
  // Only places found by name are looked up. Nests and points in the wild are never sent to Google.
  if (s.mine && (!s.addr || ['nest', 'point'].includes(kindOf(s)))) return;
  B.placePhoto(CFG.mapsKey, { id: s.id, name: s.name, where: s.mine ? s.addr : s.area, lat: s.lat, lon: s.lon, within: s.mine ? 1 : 15 }).then(p => { if (p && selId === s.id) show(p.url, 'Photo: ' + (p.by || 'Google user') + ' · Google Maps', p.link); });
}

let MLDrop = '';
$('#playgame').innerHTML = ICO.Play; $('#mapopts').innerHTML = ICO.Layers; $('#listbtn').innerHTML = ICO.List + '<span>List</span>';
// Tab icons: outlines that fill in when the tab is on.
const TABIC = {Map: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="f" d="M12 16.4S6.6 11.7 6.6 7.9a5.4 5.4 0 0 1 10.8 0c0 3.8-5.4 8.5-5.4 8.5z"/><path d="M3 20.2q2.25-1.7 4.5 0t4.5 0 4.5 0 4.5 0"/><circle class="a" cx="12" cy="7.9" r="1.9"/></svg>', Birds: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="f" d="M4 19c2.3-4.4 5.1-6.4 8.2-7.3 2.1-.7 1.8-2.3 1.1-3.9C12.4 5.4 14 3.8 16 4c1.4.2 2.2.9 2.5 1.8l4.4 1.2-4.6.6c-1.4.5-1.4 1.6-1 3 .7 3.2-.9 5.6-4.4 6.5-3 .7-5.8.5-8.9 1.9z"/><path d="M9.4 22l.7-5M12.6 22l-.3-5.4"/><circle class="a" cx="16.2" cy="6.1" r="1"/></svg>', Calendar: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 17h18M6.6 17a5.4 5.4 0 0 1 10.8 0M12 7.8V5M5.8 10.4 4 8.8M18.2 10.4 20 8.8M7 21h10"/><path class="f" d="M9.2 17a2.8 2.8 0 0 1 5.6 0z"/></svg>', Goals: '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle class="f" cx="12" cy="9.4" r="6.4"/><path d="M8 14.6 6.4 21.6l5.6-3 5.6 3-1.6-7"/><circle class="a" cx="12" cy="9.4" r="2.4"/></svg>'};
$$('#dock .tab').forEach(t => t.insertAdjacentHTML('afterbegin', TABIC[t.dataset.ic] || ICO[t.dataset.ic]));
const mapFlags = () => $('#mapopts').classList.toggle('on', seasonOn || satOn || curView !== 'home');
$('#mapopts').onclick = () => quitPick() || B.dock.menu([
  { icon: ICO.List, t: 'Every place', s: 'All your spots, closest first', run(){ openList(); } },
  { icon: ICO.Home, t: 'Near home', s: curView === 'home' ? 'Showing now' : 'Palm Beach County', run(){ goView('home'); mapFlags(); } },
  { icon: ICO.Map, t: 'All of Florida', s: curView === 'fl' ? 'Showing now' : 'Every spot in the state', run(){ goView('fl'); mapFlags(); } },
  { icon: ICO.Globe, t: 'Around the country', s: curView === 'us' ? 'Showing now' : 'Spots worth a trip', run(){ goView('us'); mapFlags(); } },
  { icon: ICO.Season, t: seasonOn ? 'Show every spot' : 'Good in ' + MF[CUR_M-1], s: seasonOn ? 'Only what\'s good now is showing' : 'Only what\'s good this month', run(){ seasonOn = !seasonOn; mapFlags(); renderPins(); } },
  { icon: ICO.Rain, t: rainOn ? 'Hide rain on the map' : 'Rain on the map', s: rainOn ? 'Follows the hour on the sky bar' : 'The forecast, hour by hour', run(){ rainOn = !rainOn; B.lset('ml:rain', rainOn ? '1' : '0'); } },
  { icon: ICO.Layers, t: satOn ? 'Plain map' : 'Satellite', s: satOn ? 'Roads and water' : 'See the marsh from above', run(){ satOn = !satOn; mapFlags(); if (gm) gm.setSatellite(satOn); } },
], '<div class="key"><span><i style="background:var(--accent)"></i>Good now</span><span><i style="background:var(--pri)"></i>Later</span><span><i style="background:var(--mine)"></i>Yours</span></div>');
$('#listbtn').onclick = openList;

/* ---------- sheet ---------- */
B.sheet.init();
B.sheet.onClose = () => { B.wx.focus(null); if (selId){ selId = null; renderPins(); } };
const X = B.X;
function weatherSlot(lat, lon, date, id){
  const el = document.getElementById(id); if (!el) return;
  el.innerHTML = '<div class="wx loading">Checking the weather…</div>';
  B.weather.forDay(lat, lon, date).then(w => {
    const cur = document.getElementById(id); if (!cur) return;
    cur.innerHTML = B.weather.html(w, w => w.sun && !w.past ? '<div class="wx-extra golden">Golden light until '+w.sun.amEnd+' and from '+w.sun.pmStart+'</div>' : '');
  });
}

/* ---------- spot card ---------- */
const groundOf = s => s.tide || kindOf(s) === 'turtle' || /beach|island|shore|coast|key\b|jetty|pier|lagoon|cape may/i.test(s.name) ? 'beach' : /cypress|swamp|hammock|state park|forest|dickinson|riverbend|mountain|corkscrew|scrub/i.test(s.name) ? 'woods' : 'marsh';
function upcomingFor(id){ return EVENTS.filter(e => e.spot === id && (e.end || e.start) >= TODAY); }
function openSpot(id, fly){
  const s = spotById(id); if (!s) return;
  selId = id; renderPins();
  B.wx.focus({ lat: s.lat, lon: s.lon, name: s.short || s.name }); // the bar shows this place's weather until the card closes
  if (fly && gm) gm.flyTo(s.lat, s.lon, ZOOM_FOR[s.region]);
  const kind = kindOf(s), good = SEASONAL(kind) && inSeason(s);
  const months = ML.map((l,i) => '<span class="'+((s.months||[]).includes(i+1)?'pk':'')+(i+1===CUR_M?' now':'')+'">'+l+'</span>').join('');
  const ev = upcomingFor(id).map(e => '<div class="tip"><b>'+esc(e.name)+'</b><br>'+fmtRange(e)+'</div>').join('');
  const myPlans = plans.filter(p => p.spot === id && p.date >= TODAY).sort((a,b) => a.date.localeCompare(b.date))
    .map(p => '<button class="tip" style="display:block;width:100%;text-align:left" data-plan="'+esc(p.doc)+'"><b>You\'re going</b> '+fmtDay(p.date)+(p.note?'<br>'+esc(p.note):'')+'</button>').join('');
  const mon = (s.months||[]), monH = '<div class="mon">'+ML.map((l,i) => '<i style="--i:'+i+'" class="'+(mon.includes(i+1) ? 'g' : '')+(i+1===CUR_M ? ' n' : '')+'"></i>').join('')+'</div><div class="mol">'+ML.map((l,i) => i+1===CUR_M ? '<b>'+l+'</b>' : '<span>'+l+'</span>').join('')+'</div>';
  const rowb = (id, ic, t, sm, cls) => '<button class="rowb'+(cls ? ' '+cls : '')+'" id="'+id+'">'+ICO[ic]+'<span><b>'+t+'</b>'+(sm ? '<small>'+sm+'</small>' : '')+'</span></button>';
  B.sheet.open('<div class="hero"><canvas></canvas><div class="ttl"><h2>'+esc(s.name)+'</h2><p>'+(kind !== 'spot' ? KINDS[kind].t+', ' : '')+distLine(s).replace(' · ', ', ')+(good ? ' <span class="badge">Good now</span>' : '')+'</p></div>'+X+'</div>'+
    (s.see ? '<p class="p">'+esc(s.see)+'</p>' : '')+
    kindBlock(s)+
    (s.tip ? '<div class="tip"><b>Photo tip.</b> '+esc(s.tip)+'</div>' : '')+
    '<div id="today"></div>'+
    myPlans + ev +
    (SEASONAL(kind) && (s.months||[]).length ? '<div class="mlabel">Best months</div>'+monH : '')+
    B.notes.html('spot:'+s.id, 'Parking, the best blind, what was there last time')+
    '<div class="rows">'+rowb('planbtn', 'Plan', 'Plan an outing', 'Pick a day with good light')+(s.mine ? rowb('editbtn', 'Edit', 'Edit')+rowb('delbtn', 'Trash', 'Remove', '', 'warn') : '')+'</div>'+
    (window.MLSight && kind !== 'food' && kind !== 'train' ? MLSight.spotBlock(s) : '')+
    '<div class="acts dk"><a class="btn" href="'+directions(s)+'" target="_blank" rel="noopener">'+ICO.Go+'Directions</a>'+(kind !== 'food' && kind !== 'train' ? '<button class="btn pri" id="logbtn">Log a sighting</button>' : '')+'</div>',
    b => {
      const hc = b.querySelector('.hero canvas'); if (hc){ MLS.hero(hc); heroPhoto(s, hc.parentNode); }
      b.querySelector('#planbtn').onclick = () => openPlanForm(null, s.id); B.notes.bind(b);
      const lg = b.querySelector('#logbtn'); if (lg) lg.onclick = () => MLSight.openForm({ spot: s.id });
      if (window.MLSight && kind !== 'food' && kind !== 'train') MLSight.bindSpot(s, b);
      if (window.MLLaunch) MLLaunch.bind(b);
      if (window.MLNest) MLNest.bind(s, b);
      todayHere(s);
      b.querySelectorAll('[data-plan]').forEach(x => x.onclick = () => openPlan(x.dataset.plan));
      if (s.mine){
        b.querySelector('#editbtn').onclick = () => openPlaceForm(s);
        b.querySelector('#delbtn').onclick = () => { B.sheet.close(); B.removeWithUndo(store, 'places', s.doc, s.short || s.name); };
      }
    });
}
// What's special about her own nests, turtle beaches, launch spots, restaurants and the rest.
function kindBlock(s){
  const k = kindOf(s);
  let h = '';
  if (k === 'nest'){
    const bits = [s.bird, s.site ? 'In '+(s.site === 'building' ? 'an abandoned building' : s.site === 'other' ? 'somewhere else' : NEST_SITE[s.site].toLowerCase()) : '', s.status === 'active' ? 'Active' : s.status === 'empty' ? 'Empty last time' : ''].filter(Boolean);
    if (bits.length) h += '<div class="tip"><b>Nest.</b> '+esc(bits.join(' · '))+'</div>';
    h += '<div class="note" style="margin:0 0 8px">Keep a respectful distance. If the birds call or flush, back off.'+(s.site === 'building' ? ' Old buildings can be private or unsafe, so shoot from outside.' : '')+'</div>';
    if (window.MLNest) h += MLNest.block(s);
  }
  if (k === 'turtle') h += '<div class="tip"><b>Turtle season.</b> Nesting runs March through October here: leatherbacks first, then loggerheads and greens. Hatchlings mostly July to October. No flash or white lights on the beach at night, and stay clear of marked nests.</div>';
  if (k === 'launch' && window.MLLaunch) h += MLLaunch.spotBlock(s);
  if (k === 'food' || s.addr){
    const acts = (s.phone ? '<a class="btn" href="tel:'+esc(s.phone.replace(/[^\d+]/g, ''))+'">Call</a>' : '')+(s.web ? '<a class="btn" href="'+esc(s.web)+'" target="_blank" rel="noopener">Website</a>' : '');
    if (s.addr) h += '<div class="note" style="margin:0 0 6px">'+esc(s.addr)+'</div>';
    if (acts) h += '<div class="acts" style="margin-top:0">'+acts+'</div>';
  }
  return h;
}
// Today at this place: weather, rain chance, and for coastal spots the tides (NOAA, no key).
function todayHere(s){
  const put = h => { const el = document.getElementById('today'); if (el && selId === s.id) el.insertAdjacentHTML('beforeend', h); };
  B.weather.forDay(s.lat, s.lon, TODAY).then(w => {
    if (!w.fc) return;
    put('<div class="wxtoday"><span class="mlabel" style="margin:0">Today</span><b>'+w.fc.hi+'°</b><span>'+esc(w.fc.label)+'</span><span>Rain '+(w.fc.pop == null ? '?' : w.fc.pop)+'%</span><span>Wind '+w.fc.wind+' mph</span></div>');
  });
  if (s.tide) tidesHTML(s.tide).then(h => { if (h) put(h); });
}
// High and low tides today at a NOAA station, or '' with no signal.
function tidesHTML(station){
  const d = TODAY.replace(/-/g, '');
  return fetch('https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?product=predictions&datum=MLLW&interval=hilo&units=english&time_zone=lst_ldt&format=json&application=marsh-light&station='+station+'&begin_date='+d+'&end_date='+d)
    .then(r => r.json()).then(j => {
      const p = (j.predictions || []); if (!p.length) return '';
      const now = new Date();
      return '<div class="tides"><span class="mlabel" style="margin:0">Tides today</span>'+p.map(x => {
        const t = new Date(x.t.replace(' ', 'T')), past = t < now;
        return '<span class="'+(past?'past':'')+'">'+(x.type === 'H' ? 'High' : 'Low')+' '+t.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})+'</span>';
      }).join('')+'</div>'+'<div class="note" style="margin:-4px 0 8px">Low tide brings wading birds onto the flats.</div>';
    }).catch(() => '');
}
// A tap on the sky bar: the full weather for home, or for the place whose card is open, with light, birds and tides first.
function openWeather(){
  const p = B.wx.place, s = !p.home && selId ? spotById(selId) : null;
  B.wxSheet.open({ ns: 'ml', kind: 'rain', place: p, lead: async F => (MLLight.card(p) || '') + MLLight.birding(F) + (s && s.tide ? await tidesHTML(s.tide) : '') });
}
/* ---------- list ---------- */
let listKind = '';
function openList(){
  const kinds = KIND_ORDER.filter(k => k !== 'spot' && places.some(p => p.kind === k));
  if (listKind && !kinds.includes(listKind)) listKind = '';
  const all = allSpots().filter(s => !listKind || kindOf(s) === listKind);
  const grp = (r, title) => {
    let xs = all.filter(s => s.region === r);
    if (r !== 'us') xs.sort((a,b) => miles(HOME,a) - miles(HOME,b)); else xs.sort((a,b) => a.name.localeCompare(b.name));
    if (seasonOn && !listKind) xs = xs.filter(s => inSeason(s) || s.mine);
    if (!xs.length) return '';
    return '<div class="grp">'+title+'</div><div class="list">'+xs.map(s =>
      '<button class="row" data-id="'+esc(s.id)+'">'+kindMark(s)+'<span class="tx"><span class="t">'+esc(s.name)+'</span><br><span class="s">'+distLine(s)+'</span></span></button>').join('')+'</div>';
  };
  B.sheet.open('<div class="shead"><h2>'+(listKind ? 'Your '+KINDS[listKind].t.toLowerCase() : 'All places')+'</h2><div class="meta">'+(seasonOn && !listKind?'Showing what\'s good in '+MF[CUR_M-1]:'Closest first')+'</div>'+X+'</div>'+
    (kinds.length ? '<div class="chips kchips"><button class="chip'+(listKind?'':' on')+'" data-k="">All</button>'+kinds.map(k => '<button class="chip'+(listKind===k?' on':'')+'" data-k="'+k+'">'+KINDS[k].t+'</button>').join('')+'</div>' : '')+
    B.findBox('Find a place') + grp('home','Near home') + grp('fl','Florida') + grp('us','Around the country') +
    '<div class="rows"><button class="rowb" id="tosend">'+ICO.Go+'<span><b>Send my places to Brooks</b></span></button></div>',
    b => {
      b.querySelectorAll('.row').forEach(r => r.onclick = () => { B.tabs.go('mapview'); openSpot(r.dataset.id, true); });
      B.wireFind(b);
      b.querySelectorAll('.kchips .chip').forEach(c => c.onclick = () => { listKind = c.dataset.k; openList(); });
      b.querySelector('#tosend').onclick = openData;
    }, { tall: true });
}

/* ---------- add menu ---------- */
$('#plus').onclick = () => { quitPick(); MLS.snap(plusMenu); };
function plusMenu(){ B.dock.menu([
  { icon: ICO.Nest, t: 'Add a place', s: 'A spot, a nest, a launch, anything', run: () => openPlaceForm(null) },
  { icon: ICO.Plan, t: 'Plan an outing', s: 'Pick a day with good light', run: () => openPlanForm() },
  { icon: ICO.Camera, t: 'Identify a bird', s: 'From a photo, even with no signal', run: () => MLId.pickPhoto() },
  { icon: ICO.Birds, t: 'Log a sighting', s: 'A bird, an animal, something else', run: () => MLSight.openForm({}) },
]); };

/* ---------- add / edit a place ---------- */
let draft = null;
const EXTRA = ['bird', 'site', 'status', 'addr', 'web', 'phone'];
const FOOD_TYPES = ['restaurant', 'cafe', 'bakery', 'bar', 'meal_takeaway', 'food', 'coffee_shop', 'seafood_restaurant'];
const TRAIN_TYPES = ['train_station', 'transit_station', 'light_rail_station', 'subway_station'];
const OTHER_TYPES = ['museum', 'art_gallery', 'historical_landmark', 'historical_place', 'amusement_park', 'store', 'market', 'lodging'];
const PH = {
  spot:   ['Spoonbill pond', 'What you see there', 'Spoonbills at low tide, light is best late afternoon'],
  point:  ['Gator hole past the second bridge', 'What\'s here', 'Bittern in the reeds, 20 yards left of the trail'],
  nest:   ['Osprey on the old water tower', 'Notes', 'Two chicks in April, best light mid morning'],
  turtle: ['Juno Beach', 'Notes', 'Turtle walk sign up at Loggerhead Marinelife Center'],
  launch: ['Max Brewer Bridge', 'Notes', 'Arrive two hours early, 400mm on a tripod'],
  train:  ['Brightline over the Intracoastal', 'Notes', 'Northbound comes through about every hour'],
  food:   ['Benny\'s on the Beach', 'What\'s good there', 'Fish tacos, sit on the pier side'],
  other:  ['Old sugar mill ruins', 'What\'s interesting here', 'Great in fog, park on the shoulder'],
};
const NEST_BIRDS = ['Osprey','Bald eagle','Great horned owl','Barn owl','Burrowing owl','Red-shouldered hawk','Barred owl','Wood stork','Great blue heron'];
function openPlaceForm(existing, keep){
  if (!keep){
    draft = existing ? { doc: existing.doc, kind: existing.kind || 'spot', name: existing.name, area: existing.area, see: existing.see, months: existing.months.slice(), lat: existing.lat, lon: existing.lon, chose: true }
                     : { kind:'spot', name:'', area:'', see:'', months:[], lat:null, lon:null };
    EXTRA.forEach(k => draft[k] = existing ? existing[k] || '' : '');
  }
  const monthsRow = d => B.fold('Best months', d.months.length ? d.months.slice().sort((a,b)=>a-b).map(m => MS[m-1]).join(', ') : 'Add', '<div class="mpick" id="fm">'+MS.map((m,i)=>'<button type="button" data-m="'+(i+1)+'" class="'+(d.months.includes(i+1)?'on':'')+'">'+m+'</button>').join('')+'</div>', { id: 'frmonths', cls: d.months.length ? '' : 'none' });
  B.placeForm({ title: draft.doc ? 'Edit place' : 'Add a place', ph: 'Name or address', d: draft, key: CFG.mapsKey, near: HOME, map: !!gm, toMap: startPick,
    noName: d => d.kind === 'point',
    // A new place takes its kind from what Google calls it, unless she already chose one.
    onPick(p, d){ Object.assign(d, { area: p.town || d.area, web: p.web, phone: p.phone });
      if (!d.chose) d.kind = p.types.some(t => FOOD_TYPES.includes(t)) ? 'food' : p.types.some(t => TRAIN_TYPES.includes(t)) ? 'train' : !p.types.includes('park') && p.types.some(t => OTHER_TYPES.includes(t)) ? 'other' : /nest/i.test(p.name) ? 'nest' : /turtle/i.test(p.name) ? 'turtle' : 'spot'; },
    changed(f, F){ if (f === 'kind'){ F.d.chose = true; if (F.d.kind === 'turtle' && !F.d.months.length) F.d.months = [3,4,5,6,7,8,9,10]; F.paint(true); } },
    rows(d){ const ph = PH[d.kind];
      return B.pickRow('kind', 'Type', KIND_ORDER.map(k => [k, KINDS[k].t, ICO[KINDS[k].i]]), d.kind)+
        B.textRow('area', 'Town or area', d.area, 'Lake Worth Beach', { max: 80, cap: 'words' })+
        (d.kind === 'nest' ? B.textRow('bird', 'Whose nest', d.bird, NEST_BIRDS.slice(0,3).join(', '), { max: 80, cap: 'words' })+
          B.pickRow('site', 'Where the nest is', Object.keys(NEST_SITE).map(k => [k, NEST_SITE[k]]), d.site, 'Add')+
          B.pickRow('status', 'Last time you looked', [['active', 'Active'], ['empty', 'Empty']], d.status, 'Add') : '')+
        B.textRow('see', ph[1], d.see, ph[2], { multi: true, max: 600 })+
        (SEASONAL(d.kind) ? monthsRow(d) : ''); },
    wire(rest, F){ rest.querySelectorAll('#fm button').forEach(x => x.onclick = () => {
      const d = F.d, m = +x.dataset.m, i = d.months.indexOf(m); if (i >= 0) d.months.splice(i,1); else d.months.push(m); x.classList.toggle('on', i < 0);
      const row = rest.querySelector('#frmonths'); row.querySelector('.v').textContent = d.months.length ? d.months.slice().sort((a,b)=>a-b).map(m => MS[m-1]).join(', ') : 'Add'; row.classList.toggle('none', !d.months.length); }); },
    save(d, btn){
      if (!d.name.trim() && d.kind === 'point') d.name = 'Pin from '+fmtDay(TODAY);
      const rec = { kind: d.kind, name: d.name.trim(), area: d.area.trim(), see: d.see.trim(), months: SEASONAL(d.kind) ? d.months.slice().sort((a,b)=>a-b) : [], lat: d.lat, lon: d.lon };
      EXTRA.forEach(k => rec[k] = String(d[k] || '').trim());
      if (d.kind !== 'nest'){ rec.bird = ''; rec.site = ''; rec.status = ''; }
      const id = store.put('places', d.doc, rec);
      if (id) B.saved(btn, () => { draft = null; B.sheet.close(); B.tabs.go('mapview'); MLDrop = 'u_'+id; setTimeout(() => openSpot('u_'+id, true), 450); });
    } });
}
function startPick(){
  B.sheet.close(); B.tabs.go('mapview');
  picking = true; document.body.classList.add('picking'); $('#pick').classList.add('on');
  B.dock.acts([{ t: 'Cancel', run: () => endPick(false) }, { t: 'Use this spot', pri: true, run: () => endPick(true) }]);
  if (draft.lat != null) gm.setCenter(draft.lat, draft.lon, Math.max(gm.zoom(), 14));
}
function endPick(ok){
  if (ok && gm){ const c = gm.center(); draft.lat = c.lat; draft.lon = c.lon; draft.addr = ''; }
  quitPick(); openPlaceForm(null, true);
}
// Leaving the map (another tab, or +) drops the pick without saving it.
function quitPick(){
  if (!picking) return;
  picking = false; document.body.classList.remove('picking'); $('#pick').classList.remove('on'); B.dock.show('tabs');
}

/* ---------- plan an outing ---------- */
// spot === '' means "make her choose" (a festival with no place on the map). doc edits an outing.
const byNear = () => allSpots().slice().sort((a,b) => (b.mine - a.mine) || miles(HOME,a) - miles(HOME,b));
function openPlanForm(date, spot, note, doc){
  const s0 = spot ? spotById(spot) : null, p0 = doc ? plans.find(x => x.doc === doc) : null, d = { spot: s0 ? s0.id : '', date: date || nextSaturday(), time: p0 && p0.time || '', note: note || '' };
  B.findForm({ title: doc ? 'Edit outing' : 'Plan an outing', ph: 'Where to?', d, value: s0 ? s0.name : '', picked: !!s0,
    search: q => { const w = q.toLowerCase(); return byNear().filter(s => !w || (s.name+' '+(s.area||'')).toLowerCase().includes(w)).slice(0, 6).map(s => ({ k: s.id, n: s.name, s: s.region === 'us' ? s.area : distLine(s).replace(' · ', ', '), icon: ICO[kindOf(s) === 'spot' ? (inSeason(s) ? 'Season' : 'Map') : KINDS[kindOf(s)].i] })); },
    pick: k => { d.spot = k; },
    rows: () => '<label class="rowf"><span>Day</span><input type="date" id="qd" value="'+esc(d.date)+'" min="'+TODAY+'"></label>'+timeRow(d.time)+B.textRow('note', 'Note', d.note, 'Sunrise, bring the 100-400', { max: 200 })+'<div id="qwx"></div><div id="qrain"></div>',
    wire(rest, F){ if (!F.picked) return; const s = spotById(d.spot), wx = () => { if (s && d.date){ weatherSlot(s.lat, s.lon, d.date, 'qwx'); B.rain.slot({ lat: s.lat, lon: s.lon, date: d.date, time: d.time }, 'qrain'); } }; rest.querySelector('#qd').onchange = e => { d.date = e.target.value; wx(); F.mark(); }; rest.querySelector('#qt').onchange = e => { d.time = e.target.value; if (s && d.date) B.rain.slot({ lat: s.lat, lon: s.lon, date: d.date, time: d.time }, 'qrain'); }; wx(); },
    ready: (d, F) => !F.picked || !d.spot ? 'Pick a place first' : !d.date ? 'Pick a day first' : '',
    save(d, btn){ const s = spotById(d.spot);
      if (!store.put('plans', doc || null, { spot: s.id, spotName: s.name, date: d.date, time: d.time || '', note: d.note.trim(), ...(doc ? {} : { created: Date.now() }) })) return;
      B.saved(btn, () => { B.sheet.close(); const t = parse(d.date); calMonth = new Date(t.getFullYear(), t.getMonth(), 1); calSel = d.date; B.tabs.go('cal'); toast(doc ? 'Saved' : 'On your calendar'); }); } });
}

/* ---------- calendar ---------- */
let calMonth = new Date(NOW.getFullYear(), NOW.getMonth(), 1), calSel = null;
const evOn = (e, d) => d >= e.start && d <= (e.end || e.start);
const dayspan = e => e.end ? Math.round((parse(e.end)-parse(e.start))/864e5)+1 : 1;
// 16 days of forecast at home, for the calendar cells. One request, kept 3 hours.
let fc16 = null;
try { fc16 = JSON.parse(localStorage.getItem('ml:fc16')); } catch(e){}
function loadFc16(){
  if (fc16 && Date.now() - fc16.at < 3*36e5 && fc16.days[TODAY]) return;
  fetch('https://api.open-meteo.com/v1/forecast?latitude='+HOME.lat+'&longitude='+HOME.lon+'&daily=temperature_2m_max,precipitation_probability_max,weather_code&temperature_unit=fahrenheit&timezone=auto&forecast_days=16')
    .then(r => r.json()).then(j => {
      const d = j.daily, days = {};
      d.time.forEach((t, i) => days[t] = [Math.round(d.temperature_2m_max[i]), d.precipitation_probability_max[i], d.weather_code[i]]);
      fc16 = { at: Date.now(), days };
      try { localStorage.setItem('ml:fc16', JSON.stringify(fc16)); } catch(e){}
      if (B.tabs.current() === 'cal') renderCal();
    }).catch(() => {});
}
const wxIcon = (pop, code) => code >= 95 ? '⚡' : pop >= 50 || code >= 61 ? '☂' : code >= 3 ? '☁' : code >= 2 ? '⛅' : '☀';
function renderCal(){
  loadFc16();
  const y = calMonth.getFullYear(), m = calMonth.getMonth();
  const first = new Date(y, m, 1).getDay(), days = new Date(y, m+1, 0).getDate();
  const mStart = ymd(new Date(y,m,1)), mEnd = ymd(new Date(y,m,days));
  let cells = ['S','M','T','W','T','F','S'].map(d => '<div class="dow">'+d+'</div>').join('');
  for (let i=0;i<first;i++) cells += '<div class="day blank"></div>';
  for (let d=1; d<=days; d++){
    const ds = ymd(new Date(y,m,d));
    const evs = EVENTS.filter(e => evOn(e, ds) && (ds === e.start || dayspan(e) <= 7));
    const pls = plans.filter(p => p.date === ds), lch = window.MLLaunch ? MLLaunch.onDay(ds) : [];
    const dots = evs.slice(0,2).map(()=>'<i style="background:var(--event)"></i>').join('') + pls.slice(0,2).map(()=>'<i style="background:var(--pri)"></i>').join('') + (lch.length ? '<i style="background:var(--launch)"></i>' : '');
    const f = fc16 && ds >= TODAY && fc16.days[ds];
    const wx = f ? '<span class="cwx'+(f[1] >= 50 ? ' wet' : '')+'">'+wxIcon(f[1], f[2])+f[0]+'°</span>' : '';
    cells += '<button class="day'+(ds===TODAY?' today':'')+(ds===calSel?' sel':'')+'" data-d="'+ds+'"><span class="n">'+d+'</span>'+wx+'<span class="dots">'+dots+'</span></button>';
  }
  let below = '';
  if (calSel){
    const evs = EVENTS.filter(e => evOn(e, calSel)), pls = plans.filter(p => p.date === calSel), lch = window.MLLaunch ? MLLaunch.onDay(calSel) : [];
    below += '<div class="sec"><h3>'+fmtDay(calSel, true)+'</h3><div class="list">'+
      (evs.map(evRow).join('') + lch.map(MLLaunch.row).join('') + pls.map(planRow).join('') || '<div class="empty">Nothing planned yet.</div>')+
      '</div><div class="acts"><button class="btn pri" id="planday">Plan an outing this day</button></div></div>';
  }
  const mp = plans.filter(p => p.date >= mStart && p.date <= mEnd).sort((a,b)=>a.date.localeCompare(b.date));
  const me = EVENTS.filter(e => e.start <= mEnd && (e.end || e.start) >= mStart);
  below += '<div class="sec"><h3>Your outings</h3><div class="list">'+(mp.map(planRow).join('') || '<div class="empty">None yet this month. Tap + to plan one.</div>')+'</div></div>';
  if (me.length) below += '<div class="sec"><h3>Festivals & events</h3><div class="list">'+me.map(evRow).join('')+'</div></div>';
  const ml = window.MLLaunch ? MLLaunch.inRange(mStart < TODAY ? TODAY : mStart, mEnd) : [];
  if (ml.length) below += '<div class="sec"><h3>Launches from the Cape</h3><div class="list">'+ml.slice(0, 12).map(MLLaunch.row).join('')+'</div>'+(ml.length > 12 ? '<div class="note">'+(ml.length-12)+' more this month. Tap a day to see them.</div>' : '')+'</div>';
  const good = allSpots().filter(s => inSeason(s, m+1));
  const chips = (r, t) => { const xs = good.filter(s => s.region === r); if (r!=='us') xs.sort((a,b)=>miles(HOME,a)-miles(HOME,b)); return xs.length ? '<div class="grp">'+t+'</div><div class="chips">'+xs.map(s=>'<button class="chip" data-id="'+esc(s.id)+'">'+esc(s.short || s.name)+(r!=='us'?'<small>'+Math.round(miles(HOME,s))+' mi</small>':'')+'</button>').join('')+'</div>' : ''; };
  if (window.MLSight) below += MLSight.migration(m);
  below += '<div class="sec"><h3>Good in '+MF[m]+'</h3>'+(chips('home','Near home')+chips('fl','Florida')+chips('us','Worth a trip') || '<div class="empty">Quiet month.</div>')+'</div>';
  below += '<div class="note">'+(cloud.code && cloud.status === 'on' ? 'Backed up online.' : 'Saved on this phone.')+' <button id="calsend" class="linkbtn">Send to Brooks</button></div>';

  const c = $('#cal');
  c.innerHTML = '<div class="phead"><h1>Calendar</h1></div>'+(y === NOW.getFullYear() && m === NOW.getMonth() ? MLLight.card(HOME) : '')+'<div class="calhead"><h2>'+MF[m]+'<span class="yr">'+y+'</span></h2><div class="navbtns">'+
    '<button class="round" id="cp" aria-label="Previous month"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10 3 5 8l5 5"/></svg></button>'+
    '<button class="round" id="cn" aria-label="Next month"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 3l5 5-5 5"/></svg></button></div></div>'+
    '<div class="grid">'+cells+'</div>'+below;
  $('#cp').onclick = () => { calMonth = new Date(y, m-1, 1); calSel = null; renderCal(); };
  $('#cn').onclick = () => { calMonth = new Date(y, m+1, 1); calSel = null; renderCal(); };
  c.querySelectorAll('.day[data-d]').forEach(b => b.onclick = () => { calSel = calSel === b.dataset.d ? null : b.dataset.d; renderCal(); });
  const pd = $('#planday'); if (pd) pd.onclick = () => openPlanForm(calSel);
  c.querySelectorAll('.chip').forEach(b => b.onclick = () => { B.tabs.go('mapview'); setTimeout(() => openSpot(b.dataset.id, true), 200); });
  c.querySelectorAll('[data-ev]').forEach(b => b.onclick = () => openEvent(b.dataset.ev));
  c.querySelectorAll('[data-plan]').forEach(b => b.onclick = () => openPlan(b.dataset.plan));
  c.querySelectorAll('[data-sp]').forEach(b => b.onclick = () => MLSight.openSpecies(b.dataset.sp));
  if (window.MLLaunch) MLLaunch.bind(c);
  $('#calsend').onclick = openData;
}
const evPast = e => (e.end || e.start) < TODAY;
function evRow(e){ return '<button class="row'+(evPast(e) ? ' past' : '')+'" data-ev="'+e.id+'"><span class="mk" style="background:var(--event)"></span><span class="tx"><span class="t">'+esc(e.name)+'</span><br><span class="s">'+esc(e.where)+'</span></span><span class="dt">'+(evPast(e) ? 'Over' : fmtRange(e))+'</span></button>'; }
function planRow(p){ const s = spotById(p.spot); return '<button class="row" data-plan="'+esc(p.doc)+'"><span class="mk" style="background:var(--pri)"></span><span class="tx"><span class="t">'+esc(s ? s.name : p.spotName)+'</span>'+(p.note?'<br><span class="s">'+esc(p.note)+'</span>':'')+'</span><span class="dt">'+fmtDay(p.date)+(p.time ? '<br>'+B.fmtTime(p.time) : '')+'</span></button>'; }
function openEvent(id){
  const e = EVENTS.find(x => x.id === id); if (!e) return;
  const s = e.spot ? spotById(e.spot) : null;
  B.sheet.open('<div class="shead"><h2>'+esc(e.name)+'</h2><div class="meta">'+fmtRange(e)+', '+esc(e.where)+'</div>'+X+'</div>'+
    '<div class="rows">'+(s ? '<button class="rowb" id="eshow">'+ICO.Map+'<span><b>Show on the map</b></span></button>' : '')+'</div>'+(evPast(e) ? '<div class="note">This one is over.</div>' : '')+
    '<div class="acts dk"><a class="btn'+(evPast(e) ? ' pri' : '')+'" href="'+esc(e.url)+'" target="_blank" rel="noopener">Event details</a>'+(evPast(e) ? '' : '<button class="btn pri" id="eadd">Add to my outings</button>')+'</div>',
    () => {
      const sh = $('#eshow'); if (sh) sh.onclick = () => { B.sheet.close(); B.tabs.go('mapview'); setTimeout(() => openSpot(s.id, true), 300); };
      if ($('#eadd')) $('#eadd').onclick = () => openPlanForm(e.start >= TODAY ? e.start : TODAY, s ? s.id : '', e.name);
    });
}
/* ---------- share a plan: a map pin and a one-page PDF, through the share sheet ---------- */
ICO.Share = ICO.Share || '<svg class="ic" viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 9.4H6.4v13.2h13.2V9.4H17M13 15.4V2.8M9 6.6l4-3.8 4 3.8"/></svg>';
const timeRow = t => '<label class="rowf"><span>Time</span><input type="time" id="qt" data-f="time" value="'+esc(t || '')+'" aria-label="Time, if you like"></label>';
function planShare(p, s){
  return B.share.plan({ app: 'Marsh Light', kind: 'Outing plan', icon: 'icons/icon-192.png', place: s ? s.name : p.spotName, area: s ? (s.mine ? s.addr || s.area : s.area) : '',
    date: p.date, time: p.time, note: p.note, lat: s ? s.lat : null, lon: s ? s.lon : null, query: s && !s.mine ? s.name+', '+s.area : null,
    extra: w => w.sun && !w.past ? ['Golden light', 'Until '+w.sun.amEnd+', and from '+w.sun.pmStart] : null });
}
function openPlan(doc){
  const p = plans.find(x => x.doc === doc); if (!p) return;
  const s = spotById(p.spot);
  const sh = p.date >= TODAY && B.share ? planShare(p, s) : null;
  B.sheet.open('<div class="shead"><h2>'+esc(s ? s.name : p.spotName)+'</h2><div class="meta">'+fmtDay(p.date, true)+(p.time ? ', '+B.fmtTime(p.time) : '')+'</div>'+X+'</div>'+
    (p.note ? '<p class="p">'+esc(p.note)+'</p>' : '')+
    (s ? '<div id="plwx"></div><div id="plrain"></div>' : '')+
    '<div class="rows">'+(sh ? '<button class="rowb" id="pshare">'+ICO.Share+'<span><b>Share plan</b><small>Map pin and a one-page PDF</small></span></button>' : '')+(s ? '<button class="rowb" id="pshow">'+ICO.Map+'<span><b>Show on the map</b></span></button>' : '')+'<button class="rowb warn" id="pdel">'+ICO.Trash+'<span><b>Remove</b></span></button></div>'+
    '<div class="acts dk">'+(s ? '<a class="btn" href="'+directions(s)+'" target="_blank" rel="noopener">'+ICO.Go+'Directions</a>' : '')+'<button class="btn pri" id="pedit">Edit</button></div>',
    () => {
      if (s){ weatherSlot(s.lat, s.lon, p.date, 'plwx'); B.rain.slot({ lat: s.lat, lon: s.lon, date: p.date, time: p.time }, 'plrain'); }
      const ps = $('#pshare'); if (ps) ps.onclick = () => sh.share();
      const pm = $('#pshow'); if (pm) pm.onclick = () => { B.sheet.close(); B.tabs.go('mapview'); setTimeout(() => openSpot(s.id, true), 300); };
      $('#pedit').onclick = () => openPlanForm(p.date, s ? s.id : '', p.note, p.doc);
      $('#pdel').onclick = () => { B.sheet.close(); B.removeWithUndo(store, 'plans', p.doc, 'Outing'); };
    });
}

/* ---------- send to Brooks / bring in a file ---------- */
function openData(){
  const np = store.count('places'), no = store.count('plans'), ns = store.count('sightings'), ng = store.count('goals');
  const parts = [np ? np+' place'+(np>1?'s':'') : '', no ? no+' outing'+(no>1?'s':'') : '', ns ? ns+' sighting'+(ns>1?'s':'') : '', ng ? ng+' goal'+(ng>1?'s':'') : ''].filter(Boolean);
  const what = parts.length > 1 ? parts.slice(0, -1).join(', ')+' and '+parts[parts.length-1] : parts.join('');
  B.sheet.open('<div class="shead"><h2>Backup</h2><div class="meta">'+(what ? 'You\'ve added '+what+'.' : 'Nothing added yet.')+'</div>'+X+'</div>'+
    '<div id="cloudbox"></div>'+(cloud.code ? '<details class="more"><summary>More: send or bring in a file</summary>' : '<div class="grp">Send a file</div>')+
    '<p class="p">This makes one file with every place, outing, sighting and goal you\'ve added, and your gear and loadouts. Send it to Brooks by Messages, Mail or AirDrop.</p>'+
    '<div class="acts"><button class="btn pri" id="dsend">Send to Brooks</button></div>'+
    '<div class="grp">Got a file?</div>'+
    '<div class="acts" style="margin-top:0"><button class="btn" id="dimp">Bring in a Marsh Light file</button></div>'+
    '<div class="note">'+(cloud.code ? 'Backed up online, and saved on this phone too.' : 'Everything is saved on this phone.')+' Bringing in a file adds anything new and skips what\'s already here.</div>'+(cloud.code ? '</details>' : '')+B.intro.rows()+B.cloud.versionLine(),
    () => {
      const cb = $('#cloudbox'); B.cloud.render(cb, cloud, () => openData());
      $('#hwtour').onclick = () => { B.sheet.close(); startTour(); };
      $('#hwsetup').onclick = () => { B.sheet.close(); setTimeout(runSetup, 350); };
      $('#dsend').onclick = () => {
        const text = JSON.stringify(store.exportData(), null, 1);
        B.shareFile('Marsh Light '+TODAY+'.json', text, 'Marsh Light places').then(ok => { if (ok) toast('Ready to send'); });
      };
      $('#dimp').onclick = async () => {
        const text = await B.pickFile(); if (!text) return;
        try {
          const t = store.importData(JSON.parse(text));
          const n = t.places.added + t.places.updated, o = t.plans.added + t.plans.updated, g = t.sightings ? t.sightings.added + t.sightings.updated : 0, rest = ['goals', 'gear'].reduce((x, c) => x + (t[c] ? t[c].added + t[c].updated : 0), 0);
          toast(n || o || g ? 'Brought in '+n+' place'+(n===1?'':'s')+', '+o+' outing'+(o===1?'':'s')+' and '+g+' sighting'+(g===1?'':'s') : rest ? 'Brought in your goals and packing list' : 'Already up to date');
          B.sheet.close();
        } catch(e){ toast('That file didn\'t work: '+e.message); }
      };
    });
}


/* ---------- first open: setup, then a tour of the screen. Replays from Backup. ---------- */
const IA = B.intro.ART;
function runSetup(){
  B.intro.setup({ ns: 'ml', onDone: how => { if (how === 'tour') startTour(); }, pages: [
    { art: '<img src="icons/icon-512.png" alt="">', title: 'Welcome to Marsh Light', text: 'Made for you by Brooks. Where the birds are, when the light is good, and a home for everything you see.', pri: { t: 'Get started' } },
    { art: IA.here, title: 'Use where you are', text: 'When you add a place or a sighting out in the field, Marsh Light can fill in where you\'re standing. Your iPhone asks once. It stays on this phone.',
      pri: { t: 'Allow location', run: api => B.intro.askLocation(api, 'Thanks. Location is on.', 'No problem. You can always type a place instead.') }, sec: { t: 'Not now' } },
    B.intro.backupPage(cloud, IA.cloud),
    { art: IA.spark, title: 'You\'re all set', body: B.intro.list([['drag', 'Drag the sky', 'See the light at any hour of the day'], ['plus', 'Tap +', 'Add a place, an outing or a sighting'], ['camera', 'Subjects', 'Name a bird from a photo']]),
      pri: { t: 'Show me around', run: api => api.done('tour') }, sec: { t: 'I\'ll look around myself', run: api => api.done('done') } }
  ] });
}
function startTour(){
  quitPick(); B.tabs.go('mapview');
  setTimeout(() => B.intro.tour({ stops: [
    { el: '#skyb', title: 'The light, hour by hour', text: 'Drag across the sky for the light and rain at any hour. The arrows change the day. Tap Today to pick any day, and Now to come back.', pad: 4 },
    { el: '#aibtn', title: 'Ask', text: 'Ask a question, or say what you saw and it fills in the sighting. Nothing saves until you say so. On the other tabs it\'s at the top right.', pad: 4 },
    { el: '#mapopts', title: 'What the map shows', text: 'The full list is in here too. Near home, all of Florida, the season, rain, or satellite.' },
    { el: '[data-tab=birds]', title: 'Subjects', text: 'Birds, wildlife, scenic light and launches. Your life list, goals and bird ID are here. The cloud button at the top is Backup, and this tour is in there too.', pad: -2, round: 28 },
    { el: '#plus', title: 'Add anything', text: 'A place, an outing or a sighting. It saves on this phone right away.', pad: 4, round: 40 },
    { el: '[data-tab=cal]', title: 'Calendar', text: 'Plan a day out around the weather and the light.', pad: -2, round: 28 },
    { el: '[data-tab=gear]', title: 'Gear', text: 'All your gear in one place. Tap + to pack it for an outing, or load a saved loadout in one tap.', pad: -2, round: 28 }
  ] }), 450);
}

/* ---------- start ---------- */
MLSight.init({ store, allSpots, spotById, openSpot, openData, HOME, selected: () => selId });
if (B.news) B.news.init({ ns: 'ml:', cats: [['florida', 'Florida'], ['birds', 'Birds'], ['space', 'Launches'], ['photo', 'Photography']], onLoad: () => { if (B.tabs.current() === 'birds' && window.MLSight) MLSight.render(); } });
if (window.MLLaunch) MLLaunch.init({ allSpots, openSpot, planFor: (date, spot, note) => openPlanForm(date, spot, note),
  onLoad: () => { if (B.tabs.current() === 'cal') renderCal(); if (B.tabs.current() === 'birds') MLSight.render(); } });
B.tabs.init();
if (window.MLNest) MLNest.init({ store, openSpot, reload: loadFromStore, planFor: (date, spot, note) => openPlanForm(date, spot, note), icon: k => ICO[k] || '' });
MLGoals.init({ store, allSpots, spotById, openSpot, openData, HOME, plans: () => plans, places: () => places });
MLGear.init({ store, plans: () => plans });
B.titleBar();
$('#playgame').onclick = () => window.MLGame && window.MLGame.open();
B.tabs.onSwitch = id => { quitPick(); B.titleFor(id); MLS.hide(id !== 'mapview'); document.body.classList.toggle('paged', id !== 'mapview'); if (id === 'cal') renderCal(); if (id === 'gear') MLGear.render(); if (id === 'birds'){ MLSight.render(); setTimeout(MLId.keep, 1500); } };
store.onChange(loadFromStore);
loadFromStore();
if (document.fonts) document.fonts.ready.then(() => B.tabs.pill(true));
MLS.start(HOME, openWeather);
initMap();
B.registerSW('sw.js');
B.homeScreenTip('ml', 'Marsh Light');
// Rain alert for her coming outings (base/rain.js). No push: it looks when the app opens and comes back.
const rainWatch = B.rain.watch({ ns: 'ml', foot: () => $('#mapfoot .left'), open: doc => { B.tabs.go('mapview'); openPlan(doc); },
  plans: () => plans.filter(p => p.date >= TODAY).map(p => { const s = spotById(p.spot); return s ? { id: p.doc, lat: s.lat, lon: s.lon, date: p.date, time: p.time, name: s.short || s.name } : null; }).filter(Boolean) });
let rainT = 0; store.onChange(() => { clearTimeout(rainT); rainT = setTimeout(rainWatch.run, 2000); });
B.intro.first({ ns: 'ml', hasData: () => ['places', 'plans', 'sightings', 'goals', 'gear'].some(k => store.count(k) > 0), run: runSetup });
// Debug hooks for checks. Harmless on the phone.
window.ML = { store, cloud, initMap, openSpot, openWeather, openData, openList, renderCal, openPlan, openPlanForm, spotCount: () => allSpots().length };
})();
