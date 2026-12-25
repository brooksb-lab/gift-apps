// Marsh Light: what the AI console may do here, and what it sees.
// Each tool in base/ai-tools.js becomes a plan: a label, a before and after, and the exact
// record to save. Nothing here saves; base/ai.js saves only after she taps Save.
(function(){
const B = window.Base, U = B.ai.util, ML = window.ML, S = window.MLSight;
if (!ML || !S) return;
const store = ML.store;
const MS = B.MS || ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const KINDS = { spot: 'Wildlife spot', point: 'Point in the wild', nest: 'Nest', turtle: 'Sea turtles', launch: 'Launch viewing', train: 'Trains', food: 'Restaurant', other: 'Something else' };
const SEASONAL = k => k === 'spot' || k === 'nest' || k === 'turtle' || k === 'point';
const mineSpot = r => ({ id: 'u_' + r.id, doc: r.id, mine: true, name: r.name || 'Untitled', area: r.area || '', kind: r.kind || 'spot', months: Array.isArray(r.months) ? r.months : [], lat: +r.lat, lon: +r.lon, see: r.see || '' });
const myPlaces = () => store.all('places').map(mineSpot);
const all = () => SPOTS.concat(myPlaces());
const byId = id => all().find(s => s.id === id) || null;
const fmtM = ms => (ms || []).slice().sort((a, b) => a - b).map(m => MS[m - 1]).join(', ');
const day = d => d ? B.fmtDay(d) : '';
const CUR_M = new Date().getMonth() + 1;
const months = v => Array.isArray(v) ? [...new Set(v.map(Number).filter(m => m >= 1 && m <= 12))].sort((a, b) => a - b) : null;
const later = d => d && d >= B.today();

/* ---------- what she's looking at, and her data ---------- */
async function context(snap, history){
  const onCard = snap.sheet ? all().find(s => snap.title && (snap.title.includes(s.name) || (s.short && snap.title.includes(s.short)))) : null;
  const lines = [];
  lines.push('Now: ' + U.nowLine());
  lines.push('Screen: ' + (snap.sheet ? 'a card titled "' + snap.title + '"' + (snap.sub ? ' (' + snap.sub + ')' : '') + (snap.recent ? ', which they just closed, on' : ' over') + ' the ' + snap.tabName + ' tab' : 'the ' + snap.tabName + ' tab') + (onCard ? ' (place id ' + onCard.id + ')' : ''));
  if (snap.text) lines.push('Text on that card: ' + snap.text.slice(0, 700));
  lines.push('\nWeather and light near home (Lake Worth):\n' + await U.weather(HOME.lat, HOME.lon, 4));
  if (onCard && Math.abs(onCard.lat - HOME.lat) + Math.abs(onCard.lon - HOME.lon) > .4) lines.push('At ' + onCard.name + ':\n' + await U.weather(onCard.lat, onCard.lon, 2));
  lines.push('\nPlaces (id | name | area | type | best months | in season now). Her own places start with u_:');
  all().forEach(s => lines.push([s.id, s.name, s.area, KINDS[s.kind || 'spot'] || 'Wildlife spot', fmtM(s.months) || '-', (s.months || []).includes(CUR_M) ? 'yes' : 'no'].join(' | ') + (s.mine && s.see ? ' | notes: ' + U.str(s.see, 120) : '')));
  const sight = S.all ? S.all() : store.all('sightings');
  const recent = store.all('sightings').slice().sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || ''))).slice(0, 20);
  lines.push('\nHer latest sightings (id | date time | subject | kind | count | place | got photo | note). ' + (Array.isArray(sight) ? sight.length : recent.length) + ' in all, ' + (S.lifeCount ? S.lifeCount() : '?') + ' birds on her life list:');
  recent.forEach(r => lines.push([r.id, r.date + (r.time ? ' ' + r.time : ''), r.species, r.kind || 'bird', r.count || 1, r.spotName || '-', r.shot ? 'yes' : 'no', U.str(r.note, 80)].join(' | ')));
  const plans = store.all('plans').filter(p => later(p.date)).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 12);
  lines.push('\nPlanned outings (id | date | place | note):' + (plans.length ? '' : ' none'));
  plans.forEach(p => lines.push([p.id, p.date, p.spotName, U.str(p.note, 80)].join(' | ')));
  if (typeof EVENTS !== 'undefined') { const ev = EVENTS.filter(e => (e.end || e.start) >= B.today()).slice(0, 6); if (ev.length) lines.push('\nFestivals coming up: ' + ev.map(e => e.name + ' ' + e.start).join('; ')); }
  if (window.MLLaunch && MLLaunch.upcoming){ try { const L = MLLaunch.upcoming().slice(0, 3); if (L.length) lines.push('Cape launches: ' + L.map(l => MLLaunch.short(l) + ', ' + MLLaunch.whenLine(l)).join('; ')); } catch(e){} }
  try { const G = window.MLGear ? MLGear.list() : []; lines.push('\nHer gear library (name | detail | on the packing list | packed): ' + (G.length ? G.map(g => [g.n, g.h, g.list ? 'on the list' : '', g.on ? 'packed' : ''].join(' | ')).join('; ') : 'empty')); } catch(e){}
  lines.push('\nChanges made from this console, newest first (change id | when | what):\n' + (history || 'none'));
  return lines.join('\n');
}

/* ---------- plans ---------- */
const row = (label, before, after) => [label, before, after];
const diff = (rows, label, a, b, f) => { f = f || (x => x); if (String(a ?? '') !== String(b ?? '')) rows.push(row(label, a === '' || a == null ? '' : f(a), b === '' || b == null ? '' : f(b))); };
const where = s => s ? s.name : 'Not set';

async function build(name, x){
  if (name === 'log_sighting' || name === 'edit_sighting'){
    const edit = name === 'edit_sighting', cur = edit ? store.get('sightings', x.sighting_id) : null;
    if (edit && !cur) return { error: 'I couldn\'t find that sighting.' };
    const species0 = x.species != null ? U.str(x.species, 80) : cur ? cur.species : '';
    if (!species0) return { error: 'I need to know what you saw.' };
    const info = S.infoOf(species0);
    const kind = info ? (info.animal ? 'animal' : 'bird') : (['bird', 'animal', 'other'].includes(x.kind) ? x.kind : cur ? cur.kind || 'bird' : 'other');
    const spotId = x.place_id !== undefined && x.place_id !== null ? x.place_id : cur ? cur.spot : null;
    const p = spotId ? byId(spotId) : null;
    if (spotId && !p) return { error: 'I couldn\'t find that place on your map.' };
    const date = U.date(x.date) || (cur ? cur.date : B.today());
    if (date > B.today()) return { error: 'That date is in the future, so I didn\'t log it.' };
    const time = x.time != null ? (U.time(x.time) || '') : cur ? cur.time || '' : (date === B.today() ? U.nowTime() : '');
    const count = x.count != null ? Math.round(U.num(x.count, 1, 9999) || 1) : cur ? cur.count || 1 : 1;
    const note = x.note != null ? U.str(x.note, 1000) : cur ? cur.note || '' : '';
    const shot = x.got_photo != null ? !!x.got_photo : cur ? !!cur.shot : false;
    let lat = p ? p.lat : cur ? cur.lat : null, lon = p ? p.lon : cur ? cur.lon : null;
    if (!edit && !p && date === B.today()){ const h = await U.here(6000); if (h){ lat = h.lat; lon = h.lon; } }
    const rec = { kind, grp: info ? info.grp || '' : '', shot, species: info ? info.n : species0, sci: info ? info.sci || '' : '', count, spot: p ? p.id : '', spotName: p ? p.name : '', lat, lon, date, time, note };
    const moved = !cur || cur.date !== date || cur.time !== time || cur.spot !== rec.spot;
    if (moved) rec.wx = null;
    if (!edit) rec.created = Date.now();
    const rows = [];
    if (edit){
      diff(rows, kind === 'bird' ? 'Bird' : 'Subject', cur.species, rec.species); diff(rows, 'Count', cur.count || 1, count);
      diff(rows, 'Where', cur.spotName || '', rec.spotName); diff(rows, 'When', day(cur.date) + (cur.time ? ' ' + cur.time : ''), day(date) + (time ? ' ' + time : ''));
      diff(rows, 'Note', cur.note || '', note); diff(rows, 'Photo', cur.shot ? 'Got it' : 'No', shot ? 'Got it' : 'No');
      if (!rows.length) return { error: 'That sighting already says that.' };
    } else {
      rows.push(row(kind === 'bird' ? 'Bird' : kind === 'animal' ? 'Animal' : 'Subject', '', rec.species + (info || kind === 'other' ? '' : ' (not on my list, check the spelling)')));
      if (count > 1) rows.push(row('Count', '', count));
      rows.push(row('Where', '', p ? p.name : lat != null ? 'Where you are now' : 'Not set'));
      rows.push(row('When', '', day(date) + (time ? ' ' + time : '')));
      if (note) rows.push(row('Note', '', note));
      rows.push(row('Photo', '', shot ? 'Got it' : 'Not yet'));
    }
    return { label: (edit ? 'Change sighting: ' : 'Log ') + rec.species + (edit ? '' : count > 1 ? ' ×' + count : ''), rows,
      items: [{ col: 'sightings', id: edit ? cur.id : null, fields: rec }] };
  }

  if (name === 'add_place'){
    const kind = KINDS[x.kind] ? x.kind : 'spot';
    let nm = U.str(x.name, 80), area = U.str(x.area, 80), lat = null, lon = null, extra = {}, how = '';
    if (x.where === 'same_as_place'){ const s = byId(x.same_as_place_id); if (!s) return { error: 'I couldn\'t find the place to copy the spot from.' }; lat = s.lat; lon = s.lon; area = area || s.area; how = 'Same spot as ' + s.name; }
    else if (x.where === 'my_location'){ const h = await U.here(9000); if (!h) return { error: 'I couldn\'t get your location. Check that location is on for this app, or add the place from + instead.' }; lat = h.lat; lon = h.lon; how = 'Where you are now'; }
    else {
      const f = await U.find(nm + (area ? ', ' + area : ''), HOME);
      if (!f) return { error: 'I couldn\'t find "' + nm + '" on Google. Try the full name, or add it from + where you can drop a pin.' };
      lat = f.lat; lon = f.lon; area = area || f.town || ''; extra = { addr: f.address || '', web: f.web || '', phone: f.phone || '' }; how = f.address || f.name;
      if (!nm) nm = f.name;
    }
    if (!nm && kind !== 'point') return { error: 'What should I call it?' };
    if (!nm) nm = 'Pin from ' + B.fmtDay(B.today());
    const m = SEASONAL(kind) ? (months(x.best_months) || (kind === 'turtle' ? [3,4,5,6,7,8,9,10] : [])) : [];
    const rec = Object.assign({ kind, name: nm, area, see: U.str(x.notes, 600), months: m, lat, lon, bird: kind === 'nest' ? U.str(x.nest_bird, 80) : '', site: '', status: kind === 'nest' && ['active', 'empty'].includes(x.nest_status) ? x.nest_status : '', addr: '', web: '', phone: '' }, extra);
    const rows = [row('Name', '', nm), row('Type', '', KINDS[kind]), row('Where', '', how)];
    if (area) rows.push(row('Area', '', area)); if (rec.see) rows.push(row('Notes', '', rec.see)); if (m.length) rows.push(row('Best months', '', fmtM(m)));
    if (rec.bird) rows.push(row('Whose nest', '', rec.bird)); if (rec.status) rows.push(row('Nest', '', rec.status === 'active' ? 'Active' : 'Empty'));
    return { label: 'Add ' + nm + ' to your map', rows, items: [{ col: 'places', id: null, fields: rec }] };
  }

  if (name === 'update_place'){
    const id = String(x.place_id || '');
    if (!id.startsWith('u_')) return { error: 'That\'s one of the built-in places, so I can\'t change it. I can save your own copy with your notes if you like.' };
    const cur = store.get('places', id.slice(2)); if (!cur) return { error: 'I couldn\'t find that place.' };
    const f = {}, rows = [];
    if (x.name != null){ f.name = U.str(x.name, 80); diff(rows, 'Name', cur.name, f.name); }
    if (x.area != null){ f.area = U.str(x.area, 80); diff(rows, 'Area', cur.area, f.area); }
    let see = x.notes != null ? U.str(x.notes, 600) : cur.see || '';
    if (x.add_to_notes) see = U.str((see ? see + ' ' : '') + x.add_to_notes, 600);
    if (see !== (cur.see || '')){ f.see = see; diff(rows, 'Notes', cur.see || '', see); }
    const m = months(x.best_months); if (m){ f.months = m; diff(rows, 'Best months', fmtM(cur.months), fmtM(m)); }
    if (x.nest_bird != null){ f.bird = U.str(x.nest_bird, 80); diff(rows, 'Whose nest', cur.bird, f.bird); }
    if (x.nest_status != null && ['active', 'empty'].includes(x.nest_status)){ f.status = x.nest_status; diff(rows, 'Nest', cur.status, f.status); }
    if (x.move_to_my_location){ const h = await U.here(9000); if (!h) return { error: 'I couldn\'t get your location, so I didn\'t move the pin.' };
      f.lat = h.lat; f.lon = h.lon; f.addr = ''; rows.push(row('Pin', 'Old spot', 'Where you are now')); }
    if (!rows.length) return { error: 'That place already says that.' };
    return { label: 'Change ' + cur.name, rows, items: [{ col: 'places', id: cur.id, fields: f }] };
  }

  if (name === 'plan_outing' || name === 'edit_outing'){
    const edit = name === 'edit_outing', cur = edit ? store.get('plans', x.outing_id) : null;
    if (edit && !cur) return { error: 'I couldn\'t find that outing.' };
    const s = x.place_id ? byId(x.place_id) : cur ? byId(cur.spot) || { id: cur.spot, name: cur.spotName } : null;
    if (!s) return { error: 'Which place is the outing to?' };
    const date = U.date(x.date) || (cur ? cur.date : null);
    if (!date) return { error: 'Which day?' };
    if (date < B.today()) return { error: 'That day has passed. Pick today or later.' };
    const note = x.note != null ? U.str(x.note, 200) : cur ? cur.note || '' : '';
    const rec = { spot: s.id, spotName: s.name, date, note };
    if (!edit) rec.created = Date.now();
    const rows = [];
    if (edit){ diff(rows, 'Where', cur.spotName, s.name); diff(rows, 'Day', day(cur.date), day(date)); diff(rows, 'Note', cur.note || '', note); if (!rows.length) return { error: 'That outing already says that.' }; }
    else { rows.push(row('Where', '', s.name), row('Day', '', day(date))); if (note) rows.push(row('Note', '', note)); }
    return { label: (edit ? 'Change outing to ' : 'Outing to ') + s.name, rows, items: [{ col: 'plans', id: edit ? cur.id : null, fields: rec }] };
  }
  if (name === 'add_gear'){
    if (!window.MLGear) return { error: 'The Gear tab isn\'t ready.' };
    const n = U.str(x.name, 60), h = x.detail ? U.str(x.detail, 80) : '', notes = x.notes ? String(x.notes).trim().slice(0, 800) : '';
    if (!n) return { error: 'What should I call it?' };
    if (MLGear.list().some(g => g.n.toLowerCase() === n.toLowerCase())) return { error: n + ' is already in your gear.' };
    const p = MLGear.planAdd(n, h), rows = [row('Gear', '', n)];
    if (h) rows.push(row('Detail', '', h));
    if (notes){ p.items.push({ col: 'notes', id: 'gear:' + p.id, fields: { text: notes } }); rows.push(row('Notes', '', notes.length > 160 ? notes.slice(0, 157) + '…' : notes)); }
    return { label: 'Add ' + n + ' to Gear', rows, items: p.items, done: () => { if (B.tabs.current() === 'gear') MLGear.render(); } };
  }
  return { error: 'I can\'t do that one from here.' };
}

function chips(snap){
  if (snap.sheet && snap.title) return ['I saw something here', 'Add a note to this place', 'Is today good here?'];
  if (snap.tab === 'birds') return ['Log a sighting', 'I got the photo of the last one'];
  if (snap.tab === 'gear') return ['Add gear from a photo', 'Add gear from a link'];
  if (snap.tab === 'cal') return ['What\'s good this weekend?', 'Plan an outing'];
  return ['What\'s good today?', 'Log a sighting', 'Save a place'];
}

B.ai.setup({ app: 'marsh-light', ns: 'ml', name: 'Marsh Light', store, adapter: { context, build, chips,
  hello: 'Tell me what you saw, a place to save, or ask what\'s good today. You can type, or tap the mic on the keyboard.' } });
})();
