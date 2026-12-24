// Marsh Light: rocket launches from Cape Canaveral and Kennedy Space Center.
// launches.json is written by scripts/fetch-launches.mjs in every (daily) deploy.
// Shown on the calendar, on her launch-viewing places, and as a card with where to watch.
(function(){
const B = window.Base, { esc, toast } = B;
let C, list = [], loaded = false, checked = '';
const TZ = 'America/New_York';
const etDay = iso => { const p = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso)); return p.slice(0, 10); };
const etTime = iso => new Date(iso).toLocaleTimeString('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });
const etHour = iso => +new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', hourCycle: 'h23' }).format(new Date(iso));
const STATUS = { Go: 'Go for launch', TBD: 'Day not firm yet', TBC: 'Likely, not confirmed', Hold: 'On hold', 'In Flight': 'In flight' };
// Public places on the Space Coast with a view of the pads.
const VIEWS = [
  { n: 'Playalinda Beach', q: 'Playalinda Beach, Titusville, FL', s: 'Closest public beach to pad 39A. Gates close early on launch days.' },
  { n: 'Max Brewer Bridge', q: 'Max Brewer Memorial Parkway, Titusville, FL', s: 'Classic view across the Indian River. Get there early.' },
  { n: 'Space View Park', q: 'Space View Park, Titusville, FL', s: 'Riverfront park in downtown Titusville, launch audio on speakers.' },
  { n: 'Jetty Park', q: 'Jetty Park, Cape Canaveral, FL', s: 'Beach and pier by Port Canaveral, close to the Space Force pads. Parking fee.' },
];

// A launch with no day yet comes with a stand-in date (the last of the month), so it never goes on a day or gets a time.
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const vague = p => /month|quarter|half|year|decade/i.test(p || '');
function roughly(net, prec){
  const d = new Date(net), y = d.getUTCFullYear(), m = d.getUTCMonth(), q = Math.floor(m / 3);
  if (/month/i.test(prec)) return MONTHS[m] + (y === new Date().getFullYear() ? '' : ' ' + y);
  if (/quarter/i.test(prec)) return MONTHS[q * 3] + ' to ' + MONTHS[q * 3 + 2] + ' ' + y;
  if (/half/i.test(prec)) return (m < 6 ? 'First' : 'Second') + ' half of ' + y;
  return String(y);
}
function clean(l){
  if (!l || !l.id || !l.net || isNaN(Date.parse(l.net))) return null;
  return { id: String(l.id), name: String(l.name || 'Launch').slice(0, 90), rocket: String(l.rocket || '').slice(0, 40), who: String(l.who || '').slice(0, 60),
    net: l.net, winEnd: l.winEnd || null, status: String(l.status || ''), pad: String(l.pad || '').slice(0, 60), orbit: String(l.orbit || '').slice(0, 40),
    about: String(l.about || '').slice(0, 400), url: /^https:\/\//.test(l.url || '') ? l.url : '',
    rough: vague(l.prec) ? roughly(l.net, l.prec) : '', timed: !/^day$/i.test(l.prec || ''), day: vague(l.prec) ? '' : etDay(l.net) };
}
async function load(){
  let j = null;
  try { const r = await fetch('launches.json'); if (r.ok) j = await r.json(); } catch(e){}
  if (j && Array.isArray(j.launches)){ try { localStorage.setItem('ml:launches', JSON.stringify(j)); } catch(e){} }
  else { try { j = JSON.parse(localStorage.getItem('ml:launches')); } catch(e){} }
  const soon = Date.now() - 3 * 36e5;
  list = ((j && j.launches) || []).map(clean).filter(l => l && Date.parse(l.winEnd || l.net) > soon).sort((a, b) => a.net.localeCompare(b.net));
  checked = j && !isNaN(Date.parse(j.fetched)) ? etDay(j.fetched) : '';
  loaded = true; loadedAt = Date.now();
  if (C && C.onLoad) C.onLoad();
}
const upcoming = () => list;
const onDay = ds => list.filter(l => l.day === ds);
const inRange = (a, b) => list.filter(l => l.day && l.day >= a && l.day <= b);
const short = l => (l.rocket ? l.rocket + ' · ' : '') + l.name;
const whenLine = l => l.rough ? l.rough + ' · No day set yet' : B.fmtDay(l.day) + (l.timed ? ' · ' + etTime(l.net) : '') + (l.status === 'Go' ? '' : ' (' + (STATUS[l.status] || l.status || 'not firm') + ')');
const night = l => { if (l.rough || !l.timed) return false; const h = etHour(l.net); return h >= 18 || h < 6; };

function row(l){
  return '<button class="row" data-launch="'+esc(l.id)+'"><span class="mk g">🚀</span><span class="tx"><span class="t">'+esc(short(l))+'</span><br><span class="s">'+
    esc(l.rough ? 'No day set yet' : [l.timed ? etTime(l.net) : '', l.status === 'Go' ? 'Go' : l.status ? STATUS[l.status] || l.status : ''].filter(Boolean).join(' · '))+'</span></span><span class="dt">'+esc(l.rough || B.fmtDay(l.day))+'</span></button>';
}
function bind(root){ root.querySelectorAll('[data-launch]').forEach(b => b.onclick = () => open(b.dataset.launch)); }

function open(id){
  const l = list.find(x => x.id === id); if (!l) return toast('That launch is no longer listed');
  const mine = C.allSpots().filter(s => s.mine && s.kind === 'launch');
  const views = mine.map(s => '<button class="row" data-spot="'+esc(s.id)+'"><span class="mk g">🚀</span><span class="tx"><span class="t">'+esc(s.name)+'</span><br><span class="s">Your place</span></span></button>').join('') +
    VIEWS.filter(v => !mine.some(s => s.name.toLowerCase().includes(v.n.toLowerCase()))).map(v => '<a class="row" href="'+B.directions(0, 0, v.q)+'" target="_blank" rel="noopener"><span class="mk" style="background:var(--launch)"></span><span class="tx"><span class="t">'+esc(v.n)+'</span><br><span class="s">'+esc(v.s)+'</span></span><span class="dt">Directions</span></a>').join('');
  B.sheet.open('<div class="shead"><div style="flex:1"><h2>'+esc(l.name)+'</h2><div class="meta">'+esc([l.rocket, l.who].filter(Boolean).join(' · '))+'</div></div>'+B.X+'</div>'+
    '<div class="tip"><b>'+(l.rough ? esc(l.rough)+'.</b> No day set yet.' : B.fmtDay(l.day, true)+(l.timed ? ' at '+etTime(l.net) : '')+'.</b> '+esc(STATUS[l.status] || 'Time not firm yet')+'.')+
      (!l.rough && l.timed && l.winEnd && l.winEnd !== l.net ? ' The window runs until '+etTime(l.winEnd)+'.' : '')+(l.pad ? '<br>From '+esc(l.pad)+'.' : '')+'</div>'+
    (l.about ? '<p class="p">'+esc(l.about)+'</p>' : '')+
    '<div class="note" style="margin:0 0 8px">Launch times often slip a day or more, so check again the night before.'+
      (night(l) ? ' After dark you can often see it from home: look north about a minute after liftoff.' : '')+'</div>'+
    '<div class="grp">Where to watch</div><div class="list">'+views+'</div>'+
    '<div class="acts">'+(l.rough ? '' : '<button class="btn pri" id="lplan">Plan to watch</button>')+(l.url ? '<a class="btn" href="'+esc(l.url)+'" target="_blank" rel="noopener">Latest news</a>' : '')+'</div>',
    b => {
      b.querySelectorAll('[data-spot]').forEach(r => r.onclick = () => { B.sheet.close(); B.tabs.go('mapview'); setTimeout(() => C.openSpot(r.dataset.spot, true), 300); });
      const pl = b.querySelector('#lplan'); if (pl) pl.onclick = () => C.planFor(l.day, mine.length ? mine[0].id : '', 'Launch: ' + short(l) + (l.timed ? ', ' + etTime(l.net) : ''));
    });
}
// On one of her launch-viewing places: the next few launches.
function spotBlock(){
  if (!loaded) return '';
  const xs = list.slice(0, 3);
  if (!xs.length) return '<div class="note" style="margin:0 0 8px">No Cape launches posted right now.</div>';
  return '<div class="mlabel">Next from the Cape</div><div class="list" style="margin-bottom:8px">'+xs.map(row).join('')+'</div>';
}
let loadedAt = 0;
// Launch times move. The list refreshes on the site every 6 hours, so look again when she comes back to the app.
document.addEventListener('visibilitychange', () => { if (!document.hidden && loadedAt && Date.now() - loadedAt > 2 * 36e5) load(); });
window.MLLaunch = { init(ctx){ C = ctx; load(); }, upcoming, onDay, inRange, row, bind, open, spotBlock, short, whenLine,
  checked: () => checked ? 'List checked ' + B.fmtDay(checked) + '. ' : '' };
})();
