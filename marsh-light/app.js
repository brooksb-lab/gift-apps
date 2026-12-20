// Marsh Light. v1 ported onto the shared base: Google Maps instead of the drawn map,
// places and outings saved on the phone, a "Send to Brooks" file, weather for planned days.
(function(){
const B = window.Base, { $, $$, esc, MS, MF, ML, ymd, parse, fmtDay, fmtRange, nextSaturday, miles, toast } = B;
const CFG = window.APP_CONFIG || {};
const NOW = new Date(), CUR_M = NOW.getMonth()+1, TODAY = ymd(NOW);
B.watchDay(() => ymd(new Date()));

const store = B.createStore({ app: 'marsh-light', ns: 'ml', collections: ['places', 'plans', 'sightings', 'goals'] });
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
  spot:   { t:'Wildlife spot', s:'Birds and wildlife to photograph', g:'' },
  point:  { t:'Point in the wild', s:'Somewhere in a wetland or off the trail, pinned where you stand', g:'📍' },
  nest:   { t:'Nest', s:'Osprey, owl or eagle nest, even in an abandoned building', g:'🪺' },
  turtle: { t:'Sea turtles', s:'A nesting beach or a turtle walk', g:'🐢' },
  launch: { t:'Launch viewing', s:'Where to watch and shoot a SpaceX launch', g:'🚀' },
  train:  { t:'Trains', s:'A good place to catch a train going by', g:'🚆' },
  food:   { t:'Restaurant', s:'Somewhere good to eat', g:'🍴' },
  other:  { t:'Something else', s:'Anything interesting in Florida', g:'✨' },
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
    addr:str(d.addr,160), web: /^https?:\/\//.test(d.web || '') ? str(d.web,300) : '', phone:str(d.phone,30) };
  p.region = regionFor(p);
  return p;
}
function cleanPlan(d){
  if (typeof d.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d.date)) return null;
  return { doc:d.id, spot:String(d.spot||''), spotName:String(d.spotName||'').slice(0,80), date:d.date, note:String(d.note||'').slice(0,200) };
}
function loadFromStore(){
  places = store.all('places').map(cleanPlace).filter(Boolean);
  plans = store.all('plans').map(cleanPlan).filter(Boolean);
  renderPins();
  if (B.tabs.current() === 'cal') renderCal();
}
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
const kindMark = s => { const g = KINDS[kindOf(s)].g; return g ? '<span class="mk g">'+g+'</span>' : '<span class="mk" style="background:var(--'+(s.mine?'mine':inSeason(s)?'accent':'pri')+')"></span>'; };

/* ---------- map ---------- */
const BOX = { home: [[-80.30,26.34],[-80.02,27.02]], fl: [[-87.4,24.5],[-80.0,30.9]], us: [[-124.6,24.6],[-67.0,49.2]] };
const ZOOM_FOR = { home: 13, fl: 12, us: 11 };
const MAP_STYLE = [
  { elementType:'geometry', stylers:[{ color:'#ECE4D2' }] },
  { featureType:'landscape.natural', elementType:'geometry', stylers:[{ color:'#E6DECA' }] },
  { featureType:'water', elementType:'geometry', stylers:[{ color:'#C6DCD6' }] },
  { featureType:'water', elementType:'labels.text.fill', stylers:[{ color:'#6F918A' }] },
  { featureType:'poi', stylers:[{ visibility:'off' }] },
  { featureType:'poi.park', elementType:'geometry', stylers:[{ visibility:'on' }, { color:'#D9E2C6' }] },
  { featureType:'poi.park', elementType:'labels.text', stylers:[{ visibility:'on' }] },
  { featureType:'road', elementType:'geometry', stylers:[{ color:'#F8F3E8' }] },
  { featureType:'road.highway', elementType:'geometry', stylers:[{ color:'#F0E2C4' }] },
  { featureType:'road', elementType:'labels.icon', stylers:[{ visibility:'off' }] },
  { featureType:'transit', stylers:[{ visibility:'off' }] },
  { featureType:'administrative', elementType:'geometry.stroke', stylers:[{ color:'#CDBF9F' }] },
  { elementType:'labels.text.fill', stylers:[{ color:'#6E7C74' }] },
  { elementType:'labels.text.stroke', stylers:[{ color:'#F5F1E8' }, { weight:3 }] },
];
let curView = 'home';

async function initMap(){
  try {
    gm = await B.createMap({ el: $('#map'), key: CFG.mapsKey, styles: MAP_STYLE, center: HOME, zoom: 10, labelZoom: 10, avoid: '.topbar>*, .mapfoot .left>*, .mapfoot .right>*', bg: '#D3E3DF',
      onTap: id => openSpot(id, false) });
    goView('home');
    renderPins();
  } catch(e){
    gm = null;
    $('#map').innerHTML = '<div class="mapmsg"><div class="box"><h3>The map needs a signal</h3>'+
      'Every place is still in the list, and the calendar works offline.<button class="btn pri" id="maplist">Show the list</button>'+
      '<button class="btn" id="mapretry" style="margin-top:10px">Try the map again</button></div></div>';
    $('#maplist').onclick = openList;
    $('#mapretry').onclick = () => location.reload();
    $('#seg').style.display = 'none'; $('#satbtn').style.display = 'none';
    console.warn('Map unavailable:', e.message);
  }
}
function goView(v){
  curView = v;
  if (gm) gm.fitBox(BOX[v]);
  $$('#seg button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
  moveInd();
}
function moveInd(){
  const b = $('#seg button.on'), ind = $('#seg .ind');
  if (b){ ind.style.left = b.offsetLeft+'px'; ind.style.width = b.offsetWidth+'px'; }
}
function renderPins(){
  if (!gm) return;
  const items = allSpots().map(s => ({
    id: s.id, lat: s.lat, lon: s.lon, label: s.short || s.name, glyph: KINDS[kindOf(s)].g,
    cls: pinCls(s) + (seasonOn && !inSeason(s) && !s.mine ? ' out' : ''),
    rank: (inSeason(s) ? 1 : 0) + (s.mine ? 1 : 0), z: s.mine ? 3 : inSeason(s) ? 2 : 1,
  }));
  items.unshift({ id:'__home', lat: HOME.lat, lon: HOME.lon, label:'Home', cls:'home', static:true, z:0 });
  gm.setPins(items, selId);
}

$$('#seg button').forEach(b => b.onclick = () => goView(b.dataset.v));
$('#seasonlbl').textContent = 'Good in ' + MS[CUR_M-1];
$('#season').onclick = () => { seasonOn = !seasonOn; $('#season').classList.toggle('on', seasonOn); renderPins(); };
$('#listbtn').onclick = openList;
$('#satbtn').onclick = () => { satOn = !satOn; $('#satbtn').classList.toggle('on', satOn); if (gm) gm.setSatellite(satOn); };
window.addEventListener('resize', moveInd);

/* ---------- sheet ---------- */
B.sheet.init();
B.sheet.onClose = () => { if (selId){ selId = null; renderPins(); } };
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
  if (fly && gm) gm.flyTo(s.lat, s.lon, ZOOM_FOR[s.region]);
  const kind = kindOf(s), good = SEASONAL(kind) && inSeason(s);
  const months = ML.map((l,i) => '<span class="'+((s.months||[]).includes(i+1)?'pk':'')+(i+1===CUR_M?' now':'')+'">'+l+'</span>').join('');
  const ev = upcomingFor(id).map(e => '<div class="tip"><b>'+esc(e.name)+'</b><br>'+fmtRange(e)+'</div>').join('');
  const myPlans = plans.filter(p => p.spot === id && p.date >= TODAY).sort((a,b) => a.date.localeCompare(b.date))
    .map(p => '<button class="tip" style="display:block;width:100%;text-align:left" data-plan="'+esc(p.doc)+'"><b>You\'re going</b> '+fmtDay(p.date)+(p.note?'<br>'+esc(p.note):'')+'</button>').join('');
  B.sheet.open((kind !== 'food' && kind !== 'train' ? MLLight.band(s, groundOf(s)) : '')+
    '<div class="shead"><div style="flex:1"><h2>'+esc(s.name)+'</h2><div class="meta">'+(kind !== 'spot' ? KINDS[kind].g+' '+KINDS[kind].t+' · ' : '')+distLine(s)+'</div>'+(good?'<span class="badge">Good now</span>':'')+'</div>'+X+'</div>'+
    (s.see ? '<p class="p">'+esc(s.see)+'</p>' : '')+
    kindBlock(s)+
    (s.tip ? '<div class="tip"><b>Photo tip.</b> '+esc(s.tip)+'</div>' : '')+
    '<div id="today"></div>'+
    myPlans + ev +
    (SEASONAL(kind) && (s.months||[]).length ? '<div class="mlabel">Best months</div><div class="months">'+months+'</div>' : '')+
    '<div class="acts" id="spotacts"><a class="btn" href="'+directions(s)+'" target="_blank" rel="noopener">Directions</a><button class="btn pri" id="planbtn">Plan an outing</button></div>'+
    (window.MLSight && kind !== 'food' && kind !== 'train' ? MLSight.spotBlock(s) : '')+
    (s.mine ? '<div class="acts"><button class="btn" id="editbtn">Edit</button><button class="btn warn" id="delbtn">Remove</button></div>' : ''),
    b => {
      b.querySelector('#planbtn').onclick = () => inlinePlan(s);
      if (window.MLSight && kind !== 'food' && kind !== 'train') MLSight.bindSpot(s, b);
      if (window.MLLaunch) MLLaunch.bind(b);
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
  if (!s.tide) return;
  const d = TODAY.replace(/-/g, '');
  fetch('https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?product=predictions&datum=MLLW&interval=hilo&units=english&time_zone=lst_ldt&format=json&application=marsh-light&station='+s.tide+'&begin_date='+d+'&end_date='+d)
    .then(r => r.json()).then(j => {
      const p = (j.predictions || []); if (!p.length) return;
      const now = new Date();
      put('<div class="tides"><span class="mlabel" style="margin:0">Tides today</span>'+p.map(x => {
        const t = new Date(x.t.replace(' ', 'T')), past = t < now;
        return '<span class="'+(past?'past':'')+'">'+(x.type === 'H' ? 'High' : 'Low')+' '+t.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'})+'</span>';
      }).join('')+'</div>'+'<div class="note" style="margin:-4px 0 8px">Low tide brings wading birds onto the flats.</div>');
    }).catch(() => {});
}
function inlinePlan(s){
  const date0 = nextSaturday();
  $('#spotacts').outerHTML = '<div id="spotacts"><label class="field"><span>Which day?</span><input type="date" id="pd" value="'+date0+'" min="'+TODAY+'"></label>'+
    '<div id="pwx"></div>'+
    '<label class="field"><span>Note (optional)</span><input id="pn" placeholder="Sunrise, bring the 100-400"></label>'+
    '<div class="acts"><button class="btn" id="pc">Cancel</button><button class="btn pri" id="ps">Save</button></div></div>';
  weatherSlot(s.lat, s.lon, date0, 'pwx');
  $('#pd').onchange = () => { if ($('#pd').value) weatherSlot(s.lat, s.lon, $('#pd').value, 'pwx'); };
  $('#pc').onclick = () => openSpot(s.id, false);
  $('#ps').onclick = () => {
    const date = $('#pd').value; if (!date) return toast('Pick a day first');
    if (store.put('plans', null, { spot: s.id, spotName: s.name, date, note: $('#pn').value.trim(), created: Date.now() })){
      toast('Added to your calendar'); openSpot(s.id, false);
    }
  };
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
  B.sheet.open('<div class="shead"><div style="flex:1"><h2>'+(listKind ? 'Your '+KINDS[listKind].t.toLowerCase() : 'All places')+'</h2><div class="meta">'+(seasonOn && !listKind?'Showing what\'s good in '+MF[CUR_M-1]:'Closest first')+'</div></div>'+X+'</div>'+
    (kinds.length ? '<div class="chips kchips"><button class="chip'+(listKind?'':' on')+'" data-k="">All</button>'+kinds.map(k => '<button class="chip'+(listKind===k?' on':'')+'" data-k="'+k+'">'+KINDS[k].g+' '+KINDS[k].t+'</button>').join('')+'</div>' : '')+
    B.findBox('Find a place') + grp('home','Near home') + grp('fl','Florida') + grp('us','Around the country') +
    '<div class="acts"><button class="btn" id="tosend">Send my places to Brooks</button></div>',
    b => {
      b.querySelectorAll('.row').forEach(r => r.onclick = () => { B.tabs.go('mapview'); openSpot(r.dataset.id, true); });
      B.wireFind(b);
      b.querySelectorAll('.kchips .chip').forEach(c => c.onclick = () => { listKind = c.dataset.k; openList(); });
      b.querySelector('#tosend').onclick = openData;
    });
}

/* ---------- add menu ---------- */
const mi = d => '<span class="mi"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+d+'</svg></span>';
$('#plus').onclick = () => quitPick() || B.sheet.open(
  '<div class="shead"><h2>Add</h2>'+X+'</div><div class="menu">'+
  '<button class="btn" id="m0">'+mi('<path d="M16 7h.01M3.4 18H12a8 8 0 0 0 8-8V7a4 4 0 0 0-7.3-2.3L2 20"/><path d="m20 7 2 .5-2 .5M10 18v3M14 17.75V21M7 18a6 6 0 0 0 3.84-10.61"/>')+'<span>Log a sighting<small>A bird, an animal or anything else you shot</small></span></button>'+
  '<button class="btn" id="mid">'+mi('<path d="M4 8h3l1.6-2.5h6.8L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.6"/>')+'<span>Identify a bird<small>From a photo, then log it in one tap</small></span></button>'+
  '<button class="btn" id="m1">'+mi('<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><path d="M12 7.5v5M9.5 10h5"/>')+'<span>Add a place<small>A spot, a nest, turtles, a restaurant, anything</small></span></button>'+
  '<button class="btn" id="m2">'+mi('<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4M9 15l2 2 4-4"/>')+'<span>Plan an outing<small>Pick a place and a day</small></span></button></div>',
  b => { b.querySelector('#mid').onclick = () => MLId.pickPhoto(); b.querySelector('#m0').onclick = () => MLSight.openForm({}); b.querySelector('#m1').onclick = () => openPlaceForm(null); b.querySelector('#m2').onclick = () => openPlanForm(); });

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
function openPlaceForm(existing, keep){
  if (!keep){
    draft = existing ? { doc: existing.doc, kind: existing.kind || 'spot', name: existing.name, area: existing.area, see: existing.see, months: existing.months.slice(), lat: existing.lat, lon: existing.lon }
                     : { kind:'spot', name:'', area:'', see:'', months:[], lat:null, lon:null };
    EXTRA.forEach(k => draft[k] = existing ? existing[k] || '' : '');
  }
  const d = draft, set = d.lat != null, ph = PH[d.kind];
  B.sheet.open('<div class="shead"><h2>'+(d.doc?'Edit place':'Add a place')+'</h2>'+X+'</div>'+
    '<div class="field"><span>What kind of place?</span><div class="kpick" id="fk">'+KIND_ORDER.map(k => '<button data-k="'+k+'" class="'+(d.kind===k?'on':'')+'">'+(KINDS[k].g || '🪶')+'<b>'+KINDS[k].t+'</b></button>').join('')+'</div>'+
      '<div class="note" style="margin:6px 0 0">'+KINDS[d.kind].s+'.</div></div>'+
    '<label class="field"><span>Name</span><input id="fn" value="'+esc(d.name)+'" placeholder="'+esc(ph[0])+'" autocapitalize="words"></label>'+
    (CFG.mapsKey ? '<div class="sug" id="fsug"></div>' : '')+
    (d.addr ? '<div class="found">📍 '+esc(d.addr)+'</div>' : CFG.mapsKey && !d.doc ? '<div class="note" style="margin:-2px 0 4px">Start typing and pick it from the list to fill in the rest.</div>' : '')+
    '<label class="field"><span>Town or area</span><input id="fa" value="'+esc(d.area)+'" placeholder="Lake Worth Beach"></label>'+
    (d.kind === 'nest' ? '<label class="field"><span>Whose nest?</span><input id="fb" value="'+esc(d.bird)+'" placeholder="Osprey, great horned owl, bald eagle" list="fbl"></label>'+
      '<datalist id="fbl">'+['Osprey','Bald eagle','Great horned owl','Barn owl','Burrowing owl','Red-shouldered hawk','Barred owl','Wood stork','Great blue heron'].map(x => '<option value="'+x+'">').join('')+'</datalist>'+
      '<div class="field"><span>Where is the nest?</span><div class="kpick small" id="fsite">'+Object.keys(NEST_SITE).map(k => '<button data-v="'+k+'" class="'+(d.site===k?'on':'')+'"><b>'+NEST_SITE[k]+'</b></button>').join('')+'</div></div>'+
      '<div class="field"><span>Last time you looked</span><div class="kpick small" id="fst"><button data-v="active" class="'+(d.status==='active'?'on':'')+'"><b>Active</b></button><button data-v="empty" class="'+(d.status==='empty'?'on':'')+'"><b>Empty</b></button></div></div>' : '')+
    '<label class="field"><span>'+ph[1]+'</span><textarea id="fs" placeholder="'+esc(ph[2])+'">'+esc(d.see)+'</textarea></label>'+
    (SEASONAL(d.kind) ? '<div class="field"><span>Best months</span><div class="mpick" id="fm">'+MS.map((m,i)=>'<button data-m="'+(i+1)+'" class="'+(d.months.includes(i+1)?'on':'')+'">'+m+'</button>').join('')+'</div></div>' : '')+
    '<div class="field"><span>Where is it?'+(set?' Set.':'')+'</span><div class="locrow">'+
      '<button class="locbtn'+(set?' set':'')+'" id="fhere">I\'m here now</button>'+
      (gm ? '<button class="locbtn'+(set?' set':'')+'" id="fl">'+(set?'Move on map':'Set on map')+'</button>' : '')+
    '</div></div>'+
    '<div class="acts"><button class="btn pri" id="fsave">Save</button></div>',
    b => {
      const sync = () => { d.name = $('#fn').value; d.area = $('#fa').value; d.see = $('#fs').value; if ($('#fb')) d.bird = $('#fb').value; };
      const again = () => { sync(); openPlaceForm(null, true); };
      b.querySelectorAll('#fk button').forEach(x => x.onclick = () => {
        sync(); d.kind = x.dataset.k;
        if (d.kind === 'turtle' && !d.months.length) d.months = [3,4,5,6,7,8,9,10];
        openPlaceForm(null, true);
      });
      b.querySelectorAll('#fsite button').forEach(x => x.onclick = () => { d.site = d.site === x.dataset.v ? '' : x.dataset.v; again(); });
      b.querySelectorAll('#fst button').forEach(x => x.onclick = () => { d.status = d.status === x.dataset.v ? '' : x.dataset.v; again(); });
      b.querySelectorAll('#fm button').forEach(x => x.onclick = () => {
        const m = +x.dataset.m; const i = d.months.indexOf(m);
        if (i >= 0) d.months.splice(i,1); else d.months.push(m);
        x.classList.toggle('on', i < 0);
      });
      if ($('#fsug')) B.placeSearch({ input: $('#fn'), list: $('#fsug'), key: CFG.mapsKey, near: HOME,
        onError: msg => toast(msg),
        onPick: p => {
          sync();
          d.name = p.name; d.area = p.town || d.area; d.lat = p.lat; d.lon = p.lon; d.addr = p.address; d.web = p.web; d.phone = p.phone;
          if (d.kind === 'spot' && p.types.some(t => FOOD_TYPES.includes(t))) d.kind = 'food';
          else if (d.kind === 'spot' && p.types.some(t => TRAIN_TYPES.includes(t))) d.kind = 'train';
          else if (d.kind === 'spot' && !p.types.includes('park') && p.types.some(t => OTHER_TYPES.includes(t))) d.kind = 'other';
          toast('Found it. Location set'); openPlaceForm(null, true);
        } });
      if (gm) $('#fl').onclick = () => { sync(); startPick(); };
      $('#fhere').onclick = () => {
        sync();
        if (!navigator.geolocation) return toast('Location isn\'t available');
        $('#fhere').textContent = 'Finding you…';
        navigator.geolocation.getCurrentPosition(pos => {
          d.lat = +pos.coords.latitude.toFixed(5); d.lon = +pos.coords.longitude.toFixed(5); d.addr = '';
          toast('Location set'); openPlaceForm(null, true);
        }, () => { toast('Couldn\'t get your location'); openPlaceForm(null, true); }, { enableHighAccuracy: true, timeout: 15000 });
      };
      $('#fsave').onclick = () => {
        sync();
        if (!d.name.trim() && d.kind === 'point') d.name = 'Pin from '+fmtDay(TODAY);
        if (!d.name.trim()) return toast('Give it a name');
        if (d.lat == null) return toast('Set where it is first');
        const rec = { kind: d.kind, name: d.name.trim(), area: d.area.trim(), see: d.see.trim(), months: SEASONAL(d.kind) ? d.months.slice().sort((a,b)=>a-b) : [], lat: d.lat, lon: d.lon };
        EXTRA.forEach(k => rec[k] = String(d[k] || '').trim());
        if (d.kind !== 'nest'){ rec.bird = ''; rec.site = ''; rec.status = ''; }
        const id = store.put('places', d.doc, rec);
        if (id){ toast(d.doc ? 'Saved' : 'Added to the map'); draft = null; B.sheet.close(); B.tabs.go('mapview'); setTimeout(() => openSpot('u_'+id, true), 450); }
      };
    });
}
function startPick(){
  B.sheet.close(); B.tabs.go('mapview');
  picking = true;
  $('#pick').classList.add('on'); $('#topbar').style.opacity = 0; $('#mapfoot').style.opacity = 0; $('#topbar').style.pointerEvents = 'none';
  if (draft.lat != null) gm.setCenter(draft.lat, draft.lon, Math.max(gm.zoom(), 14));
}
function endPick(ok){
  if (ok && gm){ const c = gm.center(); draft.lat = c.lat; draft.lon = c.lon; }
  picking = false;
  $('#pick').classList.remove('on'); $('#topbar').style.opacity = ''; $('#mapfoot').style.opacity = ''; $('#topbar').style.pointerEvents = '';
  openPlaceForm(null, true);
}
// Leaving the map (another tab, or +) drops the pick without saving it.
function quitPick(){
  if (!picking) return;
  picking = false;
  $('#pick').classList.remove('on'); $('#topbar').style.opacity = ''; $('#mapfoot').style.opacity = ''; $('#topbar').style.pointerEvents = '';
}
$('#pickok').onclick = () => endPick(true);
$('#pickcancel').onclick = () => endPick(false);

/* ---------- plan an outing ---------- */
function spotOptions(sel){
  const all = allSpots();
  const opt = s => '<option value="'+esc(s.id)+'"'+(s.id===sel?' selected':'')+'>'+esc(s.name)+'</option>';
  const og = (r, t) => { const xs = all.filter(s => s.region === r && !s.mine).sort((a,b)=>a.name.localeCompare(b.name)); return xs.length ? '<optgroup label="'+t+'">'+xs.map(opt).join('')+'</optgroup>' : ''; };
  const mine = all.filter(s => s.mine);
  return (mine.length ? '<optgroup label="Your places">'+mine.map(opt).join('')+'</optgroup>' : '') +
    og('home','Near home') + og('fl','Florida') + og('us','Around the country');
}
// spot === '' means "make her choose" (a festival with no place on the map). doc edits an outing.
function openPlanForm(date, spot, note, doc){
  const pick = spot === '';
  B.sheet.open('<div class="shead"><h2>'+(doc ? 'Edit outing' : 'Plan an outing')+'</h2>'+X+'</div>'+
    '<label class="field"><span>Where</span><select id="qs">'+(pick ? '<option value="" selected disabled>Choose a place</option>' : '')+spotOptions(pick ? null : spot || 'wako')+'</select></label>'+
    '<label class="field"><span>When</span><input type="date" id="qd" value="'+(date || nextSaturday())+'"></label>'+
    '<div id="qwx"></div>'+
    '<label class="field"><span>Note (optional)</span><input id="qn" value="'+esc(note||'')+'" placeholder="Meet Dad for lunch after"></label>'+
    '<div class="acts"><button class="btn pri" id="qsave">Save</button></div>',
    () => {
      const wx = () => { const s = spotById($('#qs').value), d = $('#qd').value; if (s && d) weatherSlot(s.lat, s.lon, d, 'qwx'); };
      wx(); $('#qs').onchange = wx; $('#qd').onchange = wx;
      $('#qsave').onclick = () => {
        const s = spotById($('#qs').value), date = $('#qd').value;
        if (!s || !date) return toast('Pick a place and a day');
        if (store.put('plans', doc || null, { spot: s.id, spotName: s.name, date, note: $('#qn').value.trim(), ...(doc ? {} : { created: Date.now() }) })){
          toast(doc ? 'Saved' : 'Added to your calendar'); B.sheet.close();
          const d = parse(date); calMonth = new Date(d.getFullYear(), d.getMonth(), 1); calSel = date; B.tabs.go('cal');
        }
      };
    });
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
  below += '<div class="note">'+(cloud.code && cloud.status === 'on' ? 'Backed up online.' : 'Saved on this phone.')+' <button id="calsend" style="color:var(--pri);font-weight:600">Send to Brooks</button></div>';

  const c = $('#cal');
  c.innerHTML = (y === NOW.getFullYear() && m === NOW.getMonth() ? MLLight.card(HOME) : '')+'<div class="calhead"><h2>'+MF[m]+'<span class="yr">'+y+'</span></h2><div class="navbtns">'+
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
function planRow(p){ const s = spotById(p.spot); return '<button class="row" data-plan="'+esc(p.doc)+'"><span class="mk" style="background:var(--pri)"></span><span class="tx"><span class="t">'+esc(s ? s.name : p.spotName)+'</span>'+(p.note?'<br><span class="s">'+esc(p.note)+'</span>':'')+'</span><span class="dt">'+fmtDay(p.date)+'</span></button>'; }
function openEvent(id){
  const e = EVENTS.find(x => x.id === id); if (!e) return;
  const s = e.spot ? spotById(e.spot) : null;
  B.sheet.open('<div class="shead"><div style="flex:1"><h2>'+esc(e.name)+'</h2><div class="meta">'+fmtRange(e)+' · '+esc(e.where)+'</div></div>'+X+'</div>'+
    '<div class="acts"><a class="btn" href="'+esc(e.url)+'" target="_blank" rel="noopener">Event details</a>'+(s?'<button class="btn" id="eshow">Show on map</button>':'')+'</div>'+
    (evPast(e) ? '<div class="note">This one is over.</div>' : '<div class="acts"><button class="btn pri" id="eadd">Add to my outings</button></div>'),
    () => {
      const sh = $('#eshow'); if (sh) sh.onclick = () => { B.sheet.close(); B.tabs.go('mapview'); setTimeout(() => openSpot(s.id, true), 300); };
      if ($('#eadd')) $('#eadd').onclick = () => openPlanForm(e.start >= TODAY ? e.start : TODAY, s ? s.id : '', e.name);
    });
}
function openPlan(doc){
  const p = plans.find(x => x.doc === doc); if (!p) return;
  const s = spotById(p.spot);
  B.sheet.open('<div class="shead"><div style="flex:1"><h2>'+esc(s ? s.name : p.spotName)+'</h2><div class="meta">'+fmtDay(p.date, true)+'</div></div>'+X+'</div>'+
    (p.note ? '<p class="p">'+esc(p.note)+'</p>' : '')+
    (s ? '<div id="plwx"></div>' : '')+
    '<div class="acts">'+(s?'<button class="btn" id="pshow">Show on map</button><a class="btn" href="'+directions(s)+'" target="_blank" rel="noopener">Directions</a>':'')+'</div>'+
    '<div class="acts"><button class="btn" id="pedit">Edit</button><button class="btn warn" id="pdel">Remove</button></div>',
    () => {
      if (s) weatherSlot(s.lat, s.lon, p.date, 'plwx');
      const sh = $('#pshow'); if (sh) sh.onclick = () => { B.sheet.close(); B.tabs.go('mapview'); setTimeout(() => openSpot(s.id, true), 300); };
      $('#pedit').onclick = () => openPlanForm(p.date, s ? s.id : '', p.note, p.doc);
      $('#pdel').onclick = () => { B.sheet.close(); B.removeWithUndo(store, 'plans', p.doc, 'Outing'); };
    });
}

/* ---------- send to Brooks / bring in a file ---------- */
function openData(){
  const np = store.count('places'), no = store.count('plans'), ns = store.count('sightings'), ng = store.count('goals');
  const parts = [np ? np+' place'+(np>1?'s':'') : '', no ? no+' outing'+(no>1?'s':'') : '', ns ? ns+' sighting'+(ns>1?'s':'') : '', ng ? ng+' goal'+(ng>1?'s':'') : ''].filter(Boolean);
  const what = parts.length > 1 ? parts.slice(0, -1).join(', ')+' and '+parts[parts.length-1] : parts.join('');
  B.sheet.open('<div class="shead"><div style="flex:1"><h2>Backup</h2><div class="meta">'+(what ? 'You\'ve added '+what+'.' : 'Nothing added yet.')+'</div></div>'+X+'</div>'+
    '<div id="cloudbox"></div>'+(cloud.code ? '<details class="more"><summary>More: send or bring in a file</summary>' : '<div class="grp">Send a file</div>')+
    '<p class="p">This makes one file with every place, outing and sighting you\'ve added. Send it to Brooks by Messages, Mail or AirDrop.</p>'+
    '<div class="acts"><button class="btn pri" id="dsend">Send to Brooks</button></div>'+
    '<div class="grp">Got a file?</div>'+
    '<div class="acts" style="margin-top:0"><button class="btn" id="dimp">Bring in a Marsh Light file</button></div>'+
    '<div class="note">'+(cloud.code ? 'Backed up online, and saved on this phone too.' : 'Everything is saved on this phone.')+' Bringing in a file adds anything new and skips what\'s already here.</div>'+(cloud.code ? '</details>' : '')+B.cloud.versionLine(),
    () => {
      const cb = $('#cloudbox'); B.cloud.render(cb, cloud, () => openData());
      $('#dsend').onclick = () => {
        const text = JSON.stringify(store.exportData(), null, 1);
        B.shareFile('Marsh Light '+TODAY+'.json', text, 'Marsh Light places').then(ok => { if (ok) toast('Ready to send'); });
      };
      $('#dimp').onclick = async () => {
        const text = await B.pickFile(); if (!text) return;
        try {
          const t = store.importData(JSON.parse(text));
          const n = t.places.added + t.places.updated, o = t.plans.added + t.plans.updated, g = t.sightings ? t.sightings.added + t.sightings.updated : 0;
          toast(n || o || g ? 'Brought in '+n+' place'+(n===1?'':'s')+', '+o+' outing'+(o===1?'':'s')+' and '+g+' sighting'+(g===1?'':'s') : 'Already up to date');
          B.sheet.close();
        } catch(e){ toast('That file didn\'t work: '+e.message); }
      };
    });
}

/* ---------- start ---------- */
MLSight.init({ store, allSpots, spotById, openSpot, HOME, selected: () => selId });
if (B.news) B.news.init({ ns: 'ml:', cats: [['florida', 'Florida'], ['birds', 'Birds'], ['photo', 'Photography']], onLoad: () => { if (B.tabs.current() === 'birds' && window.MLSight) MLSight.render(); } });
if (window.MLLaunch) MLLaunch.init({ allSpots, openSpot, planFor: (date, spot, note) => openPlanForm(date, spot, note),
  onLoad: () => { if (B.tabs.current() === 'cal') renderCal(); } });
B.tabs.init();
MLGoals.init({ store, allSpots, spotById, openSpot, openData, HOME, plans: () => plans, places: () => places });
$('#playgame').onclick = () => window.MLGame && window.MLGame.open();
B.tabs.onSwitch = id => { quitPick(); if (id === 'cal') renderCal(); if (id === 'goals') MLGoals.render(); if (id === 'birds'){ MLSight.render(); setTimeout(MLId.keep, 1500); } };
store.onChange(loadFromStore);
loadFromStore();
requestAnimationFrame(moveInd);
if (document.fonts) document.fonts.ready.then(() => { moveInd(); B.tabs.pill(); });
MLLight.pill($('#lightpill'), HOME);
initMap();
B.registerSW('sw.js');
B.homeScreenTip('ml', 'Marsh Light');
// Debug hooks for checks. Harmless on the phone.
window.ML = { store, cloud, initMap, openSpot, openData, openList, renderCal, spotCount: () => allSpots().length };
})();
