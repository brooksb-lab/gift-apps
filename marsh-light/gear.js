// Marsh Light: the Gear tab. Her library of gear comes first; from it she builds the packing list for an outing,
// a tap per thing, or loads a saved loadout ("Beach morning", "Everglades day") in one tap. Amazon searches sit at the end.
// Every piece of gear and every loadout is a record in the 'gear' collection, so Backup, the cloud and files carry them.
(function(){
const B = window.Base, { $, esc } = B;
let C, LO;
const START = [['Camera body', 'Battery in, settings checked'], ['Long lens', ''], ['Spare battery', 'Charged the night before'], ['Memory cards', 'Cleared, and one extra'], ['Lens cloth', ''], ['Bug spray', ''], ['Water', ''], ['Hat and a layer', '', 'wx']];
const FIND = [['Lens rain cover', 'Keeps the long lens dry'], ['Monopod', 'Steady on the boardwalk'], ['Camera cleaning kit', 'Salt air off the glass'], ['Fast memory card', 'For bursts of birds in flight'], ['Camera harness', 'Takes the weight off your neck'], ['Bean bag camera support', 'For shooting from the car']];
const amazon = q => 'https://www.amazon.com/s?k=' + encodeURIComponent(q);
// A gear record: n name, h detail, wx (show the morning's weather), list (on the packing list), on (packed), ord.
// Records from before the library (v52) have no 'list': they were the packing list, so they stay on it.
// Until she changes something, the starter set is only shown, not saved. '_list' marks that she has started her own.
const COL = 'gear';
const isLo = x => x && (x.lo || String(x.id).startsWith('lo_'));
const fresh = () => START.map((x, i) => ({ id: 's' + i, n: x[0], h: x[1], wx: x[2] === 'wx', on: false, list: true, ord: i }));
const started = () => !!C.store.get(COL, '_list');
const norm = x => ({ id: x.id, n: String(x.n || '').slice(0, 60), h: String(x.h || '').slice(0, 80), wx: !!x.wx, on: !!x.on, list: x.list !== false, ord: +x.ord || 0 });
const read = () => started() ? C.store.all(COL).filter(x => x.id !== '_list' && !isLo(x)).map(norm).filter(x => x.n).sort((a, b) => a.ord - b.ord) : fresh();
const fields = x => ({ n: x.n, h: x.h, wx: x.wx, on: x.on, list: x.list, ord: x.ord });
let quiet = false;
const put = xs => { quiet = true; try { return B.putMany(C.store, COL, xs.map(x => ({ id: x.id, fields: fields(x) }))); } finally { quiet = false; } };
const begin = xs => { if (started()) return true; const ok = put(xs || fresh()); quiet = true; const m = ok && C.store.put(COL, '_list', { on: true }); quiet = false; return !!m; };
const nextOrd = () => read().reduce((m, x) => Math.max(m, x.ord), 0) + 1;
// v33 and v34 kept the list outside the store. Bring it in once; the old copy goes only after the new one is saved.
function bringIn(){
  let v = null; try { v = JSON.parse(localStorage.getItem('ml:gear')); } catch(e){}
  if (!v || !Array.isArray(v.items)) return;
  if (started() || begin(v.items.filter(x => x && x.n).map((x, i) => ({ id: String(x.id).slice(0, 60), n: String(x.n).slice(0, 60), h: String(x.h || '').slice(0, 80), wx: !!x.wx, on: !!x.on, list: true, ord: i })))) localStorage.removeItem('ml:gear');
}
const next = () => C.plans().filter(p => p.date >= B.today()).sort((a, b) => a.date.localeCompare(b.date))[0];
const dayOf = ds => Math.round((new Date(ds + 'T12:00') - new Date(B.today() + 'T12:00')) / 864e5);
// What the morning will be like, once the forecast reaches that far.
function morning(p){
  const d = p ? dayOf(p.date) : 0; if (d > 15) return '';
  const w = B.wx.get(8, d); if (w.none) return '';
  return w.temp + '° at 8 AM' + (w.rain >= 25 ? ', ' + w.rain + '% rain' : '');
}
const NOTE = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h14v12l-4 4H5z"/><path d="M9 9h6M9 13h4"/></svg>';
const XI = '<svg width="12" height="12" viewBox="0 0 14 14" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 2l10 10M12 2 2 12"/></svg>';
const PLUS = '<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M7 2v10M2 7h10"/></svg>';
const TICK = '<svg viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 7.5 5.5 10.5 11.5 3.5"/></svg>';
// Load a set: what's in it goes on the list, everything else comes off. Packed marks stay on what stays.
function apply(ids, name){
  begin(); const was = read();
  put(was.map(x => ({ ...x, list: ids.has(x.id), on: ids.has(x.id) && x.on && x.list })));
  render(); B.toast(name + ' is on the list', { action: 'Undo', run: () => { put(was); render(); } });
}
function setList(id, on){ begin(); const x = read().find(i => i.id === id); if (x) put([{ ...x, list: on, on: on ? x.on : false }]); render(); }
function render(){
  const el = $('#gear'); if (!el) return;
  const items = read(), list = items.filter(x => x.list), n = list.filter(x => x.on).length, p = next(), m = morning(p);
  const day = p ? dayOf(p.date) : 0, when = !p ? '' : day < 2 ? B.wx.dayName(day).toLowerCase() : B.fmtDay(p.date);
  const sub = x => { const nt = B.notes.get('gear:' + x.id).split('\n')[0]; return x.wx && m ? m : x.h || nt; };
  el.innerHTML = '<div class="phead"><h1>Gear</h1></div>' +
    '<p class="gsub">' + (p ? 'Packing for ' + esc(p.spotName || 'your outing') + ', ' + when : 'Your gear, and what to pack for the next outing') + '</p>' +
    '<div class="pack">' + LO.chips() +
      '<button class="packn packgo" id="gpack"><b>' + n + '</b><small>of ' + list.length + ' packed' + (list.length ? '' : '. Tap + beside your gear to start') + '</small><span class="go">Check off ›</span><span class="pbar"><i style="width:' + (list.length ? n / list.length * 100 : 0) + '%"></i></span></button></div>' +
    '<div class="sec glib"><h3>Your gear <span class="cnt">' + items.length + '</span></h3><div class="pack">' +
      items.map(x => { const h = sub(x), nt = B.notes.get('gear:' + x.id); return '<div class="prow lrow"><button class="pt" data-gl="' + esc(x.id) + '"><span class="tx"><b>' + esc(x.n) + '</b>' + (h ? '<small>' + esc(h) + '</small>' : '') + '</span></button>' +
        (nt ? '<span class="pnote on" aria-hidden="true">' + NOTE + '</span>' : '') +
        '<button class="ladd' + (x.list ? ' on' : '') + '" data-ga="' + esc(x.id) + '" aria-pressed="' + x.list + '" aria-label="' + (x.list ? 'Take ' + esc(x.n) + ' off the list' : 'Put ' + esc(x.n) + ' on the list') + '"><i>' + (x.list ? TICK : PLUS) + '</i></button></div>'; }).join('') +
      '<form class="padd" id="ladd"><input id="lnew" maxlength="60" placeholder="Add to your gear" aria-label="Add to your gear" autocomplete="off" enterkeyhint="done"><button aria-label="Add">Add</button></form></div>' +
      '<div class="note">Tap a piece of gear for its notes: model, serial number, settings.</div></div>' +
    '<div class="sec"><h3>Find gear</h3><form class="gsearch" id="gfind"><input id="gq" type="search" placeholder="Search camera gear on Amazon" aria-label="Search camera gear on Amazon" autocomplete="off" enterkeyhint="search"></form>' +
      '<div class="strip gtiles">' + FIND.map(f => '<a class="gtile" href="' + amazon(f[0]) + '" target="_blank" rel="noopener"><b>' + f[0] + '</b><small>' + f[1] + '</small><span>Amazon</span></a>').join('') + '</div>' +
      '<div class="note">These open a search on Amazon. They aren\'t picks or recommendations.</div></div>';
  LO.bind(el);
  el.querySelector('#gpack').onclick = openPack;
  el.querySelectorAll('[data-ga]').forEach(b => b.onclick = () => { const x = read().find(i => i.id === b.dataset.ga); if (x) setList(x.id, !x.list); });
  el.querySelectorAll('[data-gl]').forEach(b => b.onclick = () => openItem(b.dataset.gl));
  el.querySelector('#ladd').onsubmit = e => { e.preventDefault(); const i = $('#lnew'), v = i.value.trim(); if (!v) return; begin(); put([{ id: B.newId(), n: v.slice(0, 60), h: '', wx: false, on: false, list: false, ord: nextOrd() }]); render(); const j = $('#lnew'); if (j) j.focus({ preventScroll: true }); };
  el.querySelector('#gfind').onsubmit = e => { e.preventDefault(); const v = $('#gq').value.trim(); window.open(amazon(v || 'bird photography gear'), '_blank', 'noopener'); };
}
// The packing list for the outing: check things off as they go in the bag. Taking one off the list leaves it in her gear.
function openPack(){
  const body = () => { const items = read(), list = items.filter(x => x.list), n = list.filter(x => x.on).length, p = next(), m = morning(p);
    return '<div class="packn"><b>' + n + '</b><small>of ' + list.length + ' packed</small>' + (n ? '<button class="nmore" id="gstart">Unpack</button>' : list.length ? '<button class="nmore" id="gclear">Clear</button>' : '') + '<span class="pbar"><i style="width:' + (list.length ? n / list.length * 100 : 0) + '%"></i></span></div>' +
      (list.length ? list.map(x => { const nt = B.notes.get('gear:' + x.id).split('\n')[0], h = x.wx && m ? m : x.h || nt; return '<div class="prow' + (x.on ? ' on' : '') + '"><button class="pt" data-g="' + esc(x.id) + '" aria-pressed="' + x.on + '"><span class="pc"></span><span class="tx"><b>' + esc(x.n) + '</b>' + (h ? '<small>' + esc(h) + '</small>' : '') + '</span></button>' +
        '<button class="pdel" data-gx="' + esc(x.id) + '" aria-label="Take ' + esc(x.n) + ' off the list">' + XI + '</button></div>'; }).join('') : '<p class="pempty">Nothing on the list yet. Pick a loadout, or tap + beside your gear.</p>') +
      '<form class="padd" id="gadd"><input id="gnew" maxlength="60" placeholder="Add something to pack" aria-label="Add something to pack" autocomplete="off" enterkeyhint="done"><button aria-label="Add">Add</button></form>'; };
  const p = next(), day = p ? dayOf(p.date) : 0, when = !p ? '' : day < 2 ? B.wx.dayName(day).toLowerCase() : B.fmtDay(p.date);
  B.sheet.open('<div class="shead"><div style="flex:1"><h2>Packing list</h2><div class="meta">' + (p ? 'For ' + esc(p.spotName || 'your outing') + ', ' + when : 'For your next outing') + '</div></div>' + B.X + '</div><div class="pack psheet" id="pbody">' + body() + '</div>', b => {
    const wire = () => { const el = b.querySelector('#pbody'); el.innerHTML = body();
      el.querySelectorAll('[data-g]').forEach(x => x.onclick = () => { begin(); const y = read().find(i => i.id === x.dataset.g); if (y) put([{ ...y, on: !y.on }]); wire(); render(); });
      el.querySelectorAll('[data-gx]').forEach(x => x.onclick = () => { setList(x.dataset.gx, false); wire(); });
      const so = el.querySelector('#gstart'); if (so) so.onclick = () => { const was = read().filter(x => x.on); put(was.map(x => ({ ...x, on: false }))); wire(); render(); B.toast('All unpacked', { action: 'Undo', run: () => { put(was); wire(); render(); } }); };
      const cl = el.querySelector('#gclear'); if (cl) cl.onclick = () => { begin(); const was = read().filter(x => x.list); put(was.map(x => ({ ...x, list: false, on: false }))); wire(); render(); B.toast('List cleared. Your gear is all still here', { action: 'Undo', run: () => { put(was); wire(); render(); } }); };
      el.querySelector('#gadd').onsubmit = e => { e.preventDefault(); const v = el.querySelector('#gnew').value.trim(); if (!v) return; begin(); put([{ id: B.newId(), n: v.slice(0, 60), h: '', wx: false, on: false, list: true, ord: nextOrd() }]); wire(); render(); const i = b.querySelector('#gnew'); if (i) i.focus({ preventScroll: true }); }; };
    wire(); });
}
// One piece of gear, with room for notes: which lens, the serial number, what to check before going.
function openItem(id){
  const x = read().find(i => i.id === id); if (!x) return;
  B.sheet.open('<div class="shead"><div style="flex:1"><h2>' + esc(x.n) + '</h2>' + (x.h ? '<div class="meta">' + esc(x.h) + '</div>' : '') + '</div>' + B.X + '</div>' +
    B.notes.html('gear:' + x.id, 'Model, serial number, settings, what to check before you go') +
    '<label class="rowf"><span>On the packing list</span><input type="checkbox" class="sw" id="glst"' + (x.list ? ' checked' : '') + '></label>' +
    '<label class="rowf"><span>Packed</span><input type="checkbox" class="sw" id="gpk"' + (x.on ? ' checked' : '') + '></label>' +
    '<div class="acts"><button class="btn warn" id="gdel">Remove from your gear</button></div>',
    b => { B.notes.bind(b);
      b.querySelector('#glst').onchange = e => { setList(id, e.target.checked); if (!e.target.checked) b.querySelector('#gpk').checked = false; };
      b.querySelector('#gpk').onchange = e => { begin(); const y = read().find(i => i.id === id); if (y) put([{ ...y, on: e.target.checked, list: y.list || e.target.checked }]); if (e.target.checked) b.querySelector('#glst').checked = true; render(); };
      b.querySelector('#gdel').onclick = () => { B.sheet.close(); begin(); B.removeWithUndo(C.store, COL, id, x.n, render); }; });
  B.sheet.onClose = (f => () => { B.sheet.onClose = f; if (f) f(); render(); })(B.sheet.onClose);
}
// For the AI console: the records that add one piece of gear to her library. If she hasn't changed the starter set yet, it's saved along with it.
function planAdd(n, h){
  const xs = read(), items = [], id = B.newId();
  if (!started()){ xs.forEach(x => items.push({ col: COL, id: x.id, fields: fields(x) })); items.push({ col: COL, id: '_list', fields: { on: true } }); }
  items.push({ col: COL, id, fields: { n, h, wx: false, on: false, list: false, ord: xs.reduce((m, x) => Math.max(m, x.ord), 0) + 1 } });
  return { id, items };
}
window.MLGear = { list: () => read(), loadouts: () => LO ? LO.all() : [], planAdd, init(ctx){ C = ctx; bringIn();
  LO = B.loadouts({ store: C.store, col: COL, word: 'loadout', things: 'gear', ph: 'Beach morning, Everglades day', items: () => read().map(x => ({ id: x.id, n: x.n, sub: x.h })),
    current: () => new Set(read().filter(x => x.list).map(x => x.id)), apply, changed: () => { begin(); render(); } });
  C.store.onChange(() => { if (!quiet && B.tabs.current() === 'gear' && !(document.activeElement && document.activeElement.dataset && document.activeElement.dataset.nk)) render(); }); }, render };
})();
