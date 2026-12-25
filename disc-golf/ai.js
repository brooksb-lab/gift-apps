// Chains: what the AI console may do here, and what it sees.
// Each tool in base/ai-tools.js becomes a plan: a label, a before and after, and the exact
// record to save. Nothing here saves; base/ai.js saves only after he taps Save.
(function(){
const B = window.Base, U = B.ai.util, DG = window.DG;
if (!DG) return;
const store = DG.store;
const DCOLORS = ['#E8682A','#F3C14B','#2F6B45','#8FA86A','#2E5E8E','#7B5EA7','#D94F70','#F2F0EA','#2B2B2B'];
const CNAMES = ['Orange','Yellow','Green','Sage','Blue','Purple','Pink','White','Black'];
const cname = hex => CNAMES[DCOLORS.indexOf(hex)] || '';
const STOPS = { food: 'Restaurant', shop: 'Disc shop', stay: 'Place to stay', other: 'Something else' };
const drive = (lat, lon) => Math.round(B.miles(HOME, { lat, lon }) * 1.5 + 5);
const own = () => store.all('courses').map(r => ({ id: (r.kind ? 'p_' : 'u_') + r.id, doc: r.id, mine: true, stop: !!r.kind, kind: r.kind || '', name: r.name || 'Untitled', city: r.city || '', holes: r.holes || 0, note: r.note || '', lat: +r.lat, lon: +r.lon, drive: drive(+r.lat, +r.lon) }));
const all = () => COURSES.concat(own());
const byId = id => all().find(c => c.id === id) || null;
const day = d => d ? B.fmtDay(d) : '';
const flight = d => [d.speed, d.glide, d.turn, d.fade].map(n => n == null ? '?' : n).join(' / ');
const kindOf = d => d.speed >= 10 ? 'driver' : d.speed >= 6 ? 'fairway' : d.speed >= 4 ? 'midrange' : 'putter';

/* ---------- what he's looking at, and his data ---------- */
async function calmest(lat, lon, ds){
  try {
    const h = await Promise.race([B.weather.hours(lat, lon, ds), new Promise(r => setTimeout(() => r(null), 3000))]);
    if (!h) return '';
    let best = null;
    for (let i = 0; i < h.length - 1; i++){ if (h[i].h < 7 || h[i].h > 17) continue; const w = (h[i].wind + h[i + 1].wind) / 2; if (!best || w < best.w) best = { w, h: h[i].h, pop: Math.max(h[i].pop, h[i + 1].pop) }; }
    return best ? '; calmest 2 hours ' + best.h + ':00-' + (best.h + 2) + ':00 at about ' + Math.round(best.w) + ' mph, rain ' + best.pop + '%' : '';
  } catch(e){ return ''; }
}
async function context(snap, history){
  const onCard = snap.sheet ? all().find(c => snap.title && (snap.title.includes(c.name) || (c.short && snap.title.includes(c.short)))) : null;
  const L = [];
  L.push('Now: ' + U.nowLine());
  L.push('Screen: ' + (snap.sheet ? 'a card titled "' + snap.title + '"' + (snap.sub ? ' (' + snap.sub + ')' : '') + (snap.recent ? ', which they just closed, on' : ' over') + ' the ' + snap.tabName + ' tab' : 'the ' + snap.tabName + ' tab') + (onCard ? ' (course id ' + onCard.id + ')' : ''));
  if (snap.text) L.push('Text on that card: ' + snap.text.slice(0, 700));
  const wx = await U.weather(HOME.lat, HOME.lon, 4);
  L.push('\nWeather near home (Lake Worth):\n' + wx + await calmest(HOME.lat, HOME.lon, B.today()));
  if (onCard) L.push('At ' + onCard.name + ' today' + await calmest(onCard.lat, onCard.lon, B.today()));
  const favs = new Set(store.all('favs').map(r => r.id));
  L.push('\nCourses and places (id | name | town | holes | drive minutes | favorite | rating). His own start with u_ (courses) or p_ (other places):');
  all().forEach(c => L.push([c.id, c.name, c.city || '', c.stop ? STOPS[c.kind] || 'Place' : (c.holes || '?') + ' holes', c.drive || '', favs.has(c.id) ? 'fav' : '', c.rating || ''].join(' | ') + (c.mine && c.note ? ' | note: ' + U.str(c.note, 100) : '')));
  const discs = store.all('discs').filter(d => d && d.name).sort((a, b) => (b.inBag ? 1 : 0) - (a.inBag ? 1 : 0) || (b.speed || 0) - (a.speed || 0));
  L.push('\nHis discs (id | name | brand | flight | plastic | weight | color | bag or shelf | note):' + (discs.length ? '' : ' none yet'));
  discs.forEach(d => L.push([d.id, d.name, d.brand || '', flight(d), d.plastic || '', d.weight || '', cname(d.color), d.inBag ? 'bag' : 'shelf', U.str(d.note, 60)].join(' | ')));
  const rounds = store.all('rounds').slice().sort((a, b) => b.date.localeCompare(a.date));
  const next = rounds.filter(r => r.date >= B.today()).reverse().slice(0, 8), past = rounds.filter(r => r.date < B.today()).slice(0, 10);
  L.push('\nPlanned rounds (id | date | course | note):' + (next.length ? '' : ' none'));
  next.forEach(r => L.push([r.id, r.date, r.courseName, U.str(r.note, 80)].join(' | ')));
  L.push('Recent rounds played (id | date | course | score | note):' + (past.length ? '' : ' none'));
  past.forEach(r => L.push([r.id, r.date, r.courseName, r.score || '-', U.str(r.note, 80)].join(' | ')));
  try { const ev = (DG.events ? DG.events() : []).slice(0, 6); if (ev.length) L.push('\nTournaments coming up: ' + ev.map(e => e.name + ' ' + e.start + (e.city ? ' in ' + e.city : '')).join('; ')); } catch(e){}
  L.push('\nChanges made from this console, newest first (change id | when | what):\n' + (history || 'none'));
  return L.join('\n');
}

/* ---------- plans ---------- */
const row = (a, b, c) => [a, b, c];
const diff = (rows, label, a, b) => { if (String(a ?? '') !== String(b ?? '')) rows.push(row(label, a ?? '', b ?? '')); };
const findDisc = (n, brand) => { const w = String(n || '').toLowerCase().trim(); const xs = (window.DISCS || []).filter(x => x.m.toLowerCase() === w); return xs.find(x => brand && x.b.toLowerCase() === String(brand).toLowerCase()) || xs[0] || null; };

async function build(name, x){
  if (name === 'add_disc' || name === 'update_disc'){
    const edit = name === 'update_disc', cur = edit ? store.get('discs', x.disc_id) : null;
    if (edit && !cur) return { error: 'I couldn\'t find that disc.' };
    const nm = x.name != null ? U.str(x.name, 40) : cur ? cur.name : '';
    if (!nm) return { error: 'Which disc?' };
    const hit = findDisc(nm, x.brand);
    const pick = (k, hk, lo, hi) => x[k] != null ? U.num(x[k], lo, hi) : cur && cur[k] != null ? cur[k] : hit ? hit[hk] : null;
    const rec = { name: hit && !edit ? hit.m : nm, brand: x.brand != null ? U.str(x.brand, 40) : cur ? cur.brand || '' : hit ? hit.b : '',
      speed: pick('speed', 's', 1, 15), glide: pick('glide', 'g', 0, 7), turn: pick('turn', 't', -5, 2), fade: pick('fade', 'f', 0, 6),
      plastic: x.plastic != null ? U.str(x.plastic, 30) : cur ? cur.plastic || '' : '',
      weight: x.weight != null ? Math.round(U.num(x.weight, 100, 200)) || null : cur ? cur.weight || null : null,
      color: x.color && CNAMES.includes(x.color) ? DCOLORS[CNAMES.indexOf(x.color)] : cur ? cur.color : DCOLORS[0],
      note: x.note != null ? U.str(x.note, 200) : cur ? cur.note || '' : '' };
    ['speed', 'glide', 'turn', 'fade'].forEach(k => { if (rec[k] == null) rec[k] = 0; });
    rec.kind = hit ? hit.k : cur && cur.kind ? cur.kind : kindOf(rec);
    rec.inBag = x.in_bag != null ? !!x.in_bag : cur ? !!cur.inBag : true;
    if (!edit) rec.created = Date.now();
    const rows = [];
    if (edit){
      diff(rows, 'Disc', cur.name, rec.name); diff(rows, 'Flight', flight(cur), flight(rec)); diff(rows, 'Plastic', cur.plastic, rec.plastic);
      diff(rows, 'Weight', cur.weight ? cur.weight + ' g' : '', rec.weight ? rec.weight + ' g' : ''); diff(rows, 'Color', cname(cur.color), cname(rec.color));
      diff(rows, 'Where', cur.inBag ? 'In the bag' : 'On the shelf', rec.inBag ? 'In the bag' : 'On the shelf'); diff(rows, 'Note', cur.note, rec.note);
      if (!rows.length) return { error: 'That disc already says that.' };
    } else {
      rows.push(row('Disc', '', (rec.brand ? rec.brand + ' ' : '') + rec.name + (hit ? '' : ' (not on my list, check the flight numbers)')), row('Flight', '', flight(rec)));
      if (rec.plastic) rows.push(row('Plastic', '', rec.plastic)); if (rec.weight) rows.push(row('Weight', '', rec.weight + ' g'));
      rows.push(row('Color', '', cname(rec.color)), row('Where', '', rec.inBag ? 'In the bag' : 'On the shelf')); if (rec.note) rows.push(row('Note', '', rec.note));
    }
    return { label: edit ? 'Change ' + cur.name : 'Add ' + rec.name + (rec.inBag ? ' to the bag' : ' to the shelf'), rows, items: [{ col: 'discs', id: edit ? cur.id : null, fields: rec }] };
  }

  if (name === 'plan_round' || name === 'log_round'){
    const c = byId(x.course_id); if (!c || c.stop) return { error: 'Which course?' };
    const date = U.date(x.date); if (!date) return { error: 'Which day?' };
    const log = name === 'log_round';
    if (!log && date < B.today()) return { error: 'That day has passed. Should I log it as a round you played?' };
    if (log && date > B.today()) return { error: 'That day hasn\'t come yet. Should I plan it instead?' };
    const rec = { course: c.id, courseName: c.name, date, layout: '', note: U.str(x.note, 200), created: Date.now() };
    if (log){ rec.score = U.str(x.score, 12); rec.done = true; }
    const rows = [row('Course', '', c.name), row('Day', '', day(date))];
    if (rec.score) rows.push(row('Score', '', rec.score)); if (rec.note) rows.push(row('Note', '', rec.note));
    return { label: (log ? 'Log a round at ' : 'Round at ') + (c.short || c.name), rows, items: [{ col: 'rounds', id: null, fields: rec }] };
  }
  if (name === 'edit_round'){
    const cur = store.get('rounds', x.round_id); if (!cur) return { error: 'I couldn\'t find that round.' };
    const f = {}, rows = [];
    if (x.date != null){ const d = U.date(x.date); if (!d) return { error: 'Which day?' }; f.date = d; diff(rows, 'Day', day(cur.date), day(d)); }
    if (x.score != null){ f.score = U.str(x.score, 12); diff(rows, 'Score', cur.score, f.score); }
    if (x.note != null){ f.note = U.str(x.note, 200); diff(rows, 'Note', cur.note, f.note); }
    if (!rows.length) return { error: 'That round already says that.' };
    return { label: 'Change round at ' + cur.courseName, rows, items: [{ col: 'rounds', id: cur.id, fields: f }] };
  }

  if (name === 'add_place'){
    const course = x.kind === 'course', kind = course ? '' : STOPS[x.kind] ? x.kind : 'other';
    let nm = U.str(x.name, 80), town = U.str(x.town, 80), lat, lon, how, extra = {};
    if (x.where === 'same_as_place'){ const s = byId(x.same_as_place_id); if (!s) return { error: 'I couldn\'t find the place to copy the spot from.' }; lat = s.lat; lon = s.lon; town = town || s.city; how = 'Same spot as ' + s.name; }
    else if (x.where === 'my_location'){ const h = await U.here(9000); if (!h) return { error: 'I couldn\'t get your location. Check that location is on for this app, or add it from + instead.' }; lat = h.lat; lon = h.lon; how = 'Where you are now'; }
    else { const f = await U.find(nm + (town ? ', ' + town : ''), HOME); if (!f) return { error: 'I couldn\'t find "' + nm + '" on Google. Try the full name, or add it from + where you can drop a pin.' };
      lat = f.lat; lon = f.lon; town = town || f.town || ''; how = f.address || f.name; if (!nm) nm = f.name; extra = { addr: f.address || '', web: f.web || '', phone: f.phone || '' }; }
    if (!nm) return { error: 'What should I call it?' };
    const rec = course ? { name: nm, city: town, holes: Math.round(U.num(x.holes, 1, 36)) || 0, note: U.str(x.note, 600), lat, lon }
      : Object.assign({ kind, name: nm, city: town, note: U.str(x.note, 600), holes: 0, lat, lon, addr: '', web: '', phone: '' }, extra);
    const rows = [row('Name', '', nm), row('Type', '', course ? 'Course' : STOPS[kind]), row('Where', '', how)];
    if (town) rows.push(row('Town', '', town)); if (rec.holes) rows.push(row('Holes', '', rec.holes)); if (rec.note) rows.push(row('Note', '', rec.note));
    return { label: 'Add ' + nm + ' to your map', rows, items: [{ col: 'courses', id: null, fields: rec }] };
  }
  if (name === 'update_place'){
    const id = String(x.place_id || '');
    if (!/^[up]_/.test(id)) return { error: 'That\'s one of the built-in courses, so I can\'t change it. I can save your own place with a note if you like.' };
    const cur = store.get('courses', id.slice(2)); if (!cur) return { error: 'I couldn\'t find that place.' };
    const f = {}, rows = [];
    if (x.name != null){ f.name = U.str(x.name, 80); diff(rows, 'Name', cur.name, f.name); }
    if (x.town != null){ f.city = U.str(x.town, 80); diff(rows, 'Town', cur.city, f.city); }
    let note = x.note != null ? U.str(x.note, 600) : cur.note || '';
    if (x.add_to_note) note = U.str((note ? note + ' ' : '') + x.add_to_note, 600);
    if (note !== (cur.note || '')){ f.note = note; diff(rows, 'Note', cur.note || '', note); }
    if (x.holes != null && !cur.kind){ f.holes = Math.round(U.num(x.holes, 1, 36)) || 0; diff(rows, 'Holes', cur.holes || '', f.holes); }
    if (x.move_to_my_location){ const h = await U.here(9000); if (!h) return { error: 'I couldn\'t get your location, so I didn\'t move the pin.' }; f.lat = h.lat; f.lon = h.lon; if (cur.kind) f.addr = ''; rows.push(row('Pin', 'Old spot', 'Where you are now')); }
    if (!rows.length) return { error: 'That place already says that.' };
    return { label: 'Change ' + cur.name, rows, items: [{ col: 'courses', id: cur.id, fields: f }] };
  }
  return { error: 'I can\'t do that one from here.' };
}

function chips(snap){
  if (snap.sheet && snap.title) return ['Is today good here?', 'Plan a round here', 'Add a note here'];
  if (snap.tab === 'bag') return ['Add a disc from a photo', 'Add a disc from a link', 'Move a disc to the shelf'];
  if (snap.tab === 'cal') return ['Best day to play this week?', 'Plan a round'];
  if (snap.tab === 'career') return ['Log a round I played'];
  return ['When should I play today?', 'Add a disc', 'Plan a round'];
}

B.ai.setup({ app: 'disc-golf', ns: 'dg', name: 'Chains', store, adapter: { context, build, chips,
  hello: 'Tell me a disc to add, a round you played, or ask when the wind is best. You can type, or tap the mic on the keyboard.' } });
})();
