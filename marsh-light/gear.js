// Marsh Light: the Gear tab. A packing list for the next outing, and Amazon searches for camera gear.
// The list is hers to edit. It's in the store, so Backup covers it.
(function(){
const B = window.Base, { $, esc } = B;
let C;
const START = [['Camera body', 'Battery in, settings checked'], ['Long lens', ''], ['Spare battery', 'Charged the night before'], ['Memory cards', 'Cleared, and one extra'], ['Lens cloth', ''], ['Bug spray', ''], ['Water', ''], ['Hat and a layer', '', 'wx']];
const FIND = [['Lens rain cover', 'Keeps the long lens dry'], ['Monopod', 'Steady on the boardwalk'], ['Camera cleaning kit', 'Salt air off the glass'], ['Fast memory card', 'For bursts of birds in flight'], ['Camera harness', 'Takes the weight off your neck'], ['Bean bag camera support', 'For shooting from the car']];
const amazon = q => 'https://www.amazon.com/s?k=' + encodeURIComponent(q);
// Each thing to pack is its own record in the store, so it's in Backup. Until she changes something, the starter list is only shown, not saved.
const COL = 'gear';
const fresh = () => START.map((x, i) => ({ id: 's' + i, n: x[0], h: x[1], wx: x[2] === 'wx', on: false, ord: i }));
const read = () => started() ? C.store.all(COL).filter(x => x.id !== '_list').map(x => ({ id: x.id, n: String(x.n || '').slice(0, 60), h: String(x.h || '').slice(0, 80), wx: !!x.wx, on: !!x.on, ord: +x.ord || 0 })).filter(x => x.n).sort((a, b) => a.ord - b.ord) : fresh();
const started = () => !!C.store.get(COL, '_list');
let quiet = false;
const put = xs => { quiet = true; let ok = true; try { xs.forEach(x => { if (!C.store.put(COL, x.id, { n: x.n, h: x.h, wx: x.wx, on: x.on, ord: x.ord })) ok = false; }); } finally { quiet = false; } return ok; };
const begin = xs => { if (started()) return true; const ok = put(xs || fresh()); quiet = true; const m = ok && C.store.put(COL, '_list', { on: true }); quiet = false; return !!m; };
// v33 and v34 kept the list outside the store. Bring it in once; the old copy goes only after the new one is saved.
function bringIn(){
  let v = null; try { v = JSON.parse(localStorage.getItem('ml:gear')); } catch(e){}
  if (!v || !Array.isArray(v.items)) return;
  if (started() || begin(v.items.filter(x => x && x.n).map((x, i) => ({ id: String(x.id).slice(0, 60), n: String(x.n).slice(0, 60), h: String(x.h || '').slice(0, 80), wx: !!x.wx, on: !!x.on, ord: i })))) localStorage.removeItem('ml:gear');
}
const next = () => C.plans().filter(p => p.date >= B.today()).sort((a, b) => a.date.localeCompare(b.date))[0];
const dayOf = ds => Math.round((new Date(ds + 'T12:00') - new Date(B.today() + 'T12:00')) / 864e5);
// What the morning will be like, once the forecast reaches that far.
function morning(p){
  const d = p ? dayOf(p.date) : 0; if (d > 15) return '';
  const w = B.wx.get(8, d); if (w.none) return '';
  return w.temp + '° at 8 AM' + (w.rain >= 25 ? ', ' + w.rain + '% rain' : '');
}
function render(){
  const el = $('#gear'); if (!el) return;
  const items = read(), n = items.filter(x => x.on).length, p = next(), m = morning(p);
  const day = p ? dayOf(p.date) : 0, when = !p ? '' : day < 2 ? B.wx.dayName(day).toLowerCase() : B.fmtDay(p.date);
  el.innerHTML = '<div class="phead"><h1>Gear</h1></div>' +
    '<p class="gsub">' + (p ? 'Packing for ' + esc(p.spotName || 'your outing') + ', ' + when : 'Your packing list, ready for the next outing') + '</p>' +
    '<div class="pack"><div class="packn"><b>' + n + '</b><small>of ' + items.length + ' packed</small>' + (n ? '<button class="nmore" id="gstart">Start over</button>' : '') + '<span class="pbar"><i style="width:' + (items.length ? n / items.length * 100 : 0) + '%"></i></span></div>' +
      items.map(x => { const nt = B.notes.get('gear:' + x.id).split('\n')[0], h = x.wx && m ? m : x.h || nt; return '<div class="prow' + (x.on ? ' on' : '') + '"><button class="pt" data-g="' + esc(x.id) + '" aria-pressed="' + x.on + '"><span class="pc"></span><span class="tx"><b>' + esc(x.n) + '</b>' + (h ? '<small>' + esc(h) + '</small>' : '') + '</span></button>' +
        '<button class="pnote' + (nt ? ' on' : '') + '" data-gn="' + esc(x.id) + '" aria-label="Notes for ' + esc(x.n) + '"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h14v12l-4 4H5z"/><path d="M9 9h6M9 13h4"/></svg></button>' +
        '<button class="pdel" data-gx="' + esc(x.id) + '" aria-label="Remove ' + esc(x.n) + '"><svg width="12" height="12" viewBox="0 0 14 14" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 2l10 10M12 2 2 12"/></svg></button></div>'; }).join('') +
      '<form class="padd" id="gadd"><input id="gnew" maxlength="60" placeholder="Add something to pack" aria-label="Add something to pack" autocomplete="off" enterkeyhint="done"><button aria-label="Add">Add</button></form></div>' +
    '<div class="sec"><h3>Find gear</h3><form class="gsearch" id="gfind"><input id="gq" type="search" placeholder="Search camera gear on Amazon" aria-label="Search camera gear on Amazon" autocomplete="off" enterkeyhint="search"></form>' +
      '<div class="strip gtiles">' + FIND.map(f => '<a class="gtile" href="' + amazon(f[0]) + '" target="_blank" rel="noopener"><b>' + f[0] + '</b><small>' + f[1] + '</small><span>Amazon</span></a>').join('') + '</div>' +
      '<div class="note">These open a search on Amazon. They aren\'t picks or recommendations.</div></div>';
  el.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { begin(); const x = read().find(i => i.id === b.dataset.g); if (x) put([{ ...x, on: !x.on }]); render(); });
  el.querySelectorAll('[data-gn]').forEach(b => b.onclick = () => openItem(b.dataset.gn));
  el.querySelectorAll('[data-gx]').forEach(b => b.onclick = () => { begin(); B.removeWithUndo(C.store, COL, b.dataset.gx, '', render); });
  const so = el.querySelector('#gstart'); if (so) so.onclick = () => { const was = read().filter(x => x.on); put(was.map(x => ({ ...x, on: false }))); render(); B.toast('All unpacked', { action: 'Undo', run: () => { put(was); render(); } }); };
  el.querySelector('#gadd').onsubmit = e => { e.preventDefault(); const v = $('#gnew').value.trim(); if (!v) return; begin(); const xs = read(); put([{ id: B.newId(), n: v, h: '', wx: false, on: false, ord: xs.reduce((m, x) => Math.max(m, x.ord), 0) + 1 }]); render(); $('#gnew').focus({ preventScroll: true }); };
  el.querySelector('#gfind').onsubmit = e => { e.preventDefault(); const v = $('#gq').value.trim(); window.open(amazon(v || 'bird photography gear'), '_blank', 'noopener'); };
}
// One thing on the list, with room for notes: which lens, the serial number, what to check before going.
function openItem(id){
  const x = read().find(i => i.id === id); if (!x) return;
  B.sheet.open('<div class="shead"><div style="flex:1"><h2>' + esc(x.n) + '</h2>' + (x.h ? '<div class="meta">' + esc(x.h) + '</div>' : '') + '</div>' + B.X + '</div>' +
    B.notes.html('gear:' + x.id, 'Model, serial number, settings, what to check before you go') +
    '<label class="rowf"><span>Packed</span><input type="checkbox" class="sw" id="gpk"' + (x.on ? ' checked' : '') + '></label>',
    b => { B.notes.bind(b); b.querySelector('#gpk').onchange = e => { begin(); const y = read().find(i => i.id === id); if (y) put([{ ...y, on: e.target.checked }]); render(); }; });
  B.sheet.onClose = (f => () => { B.sheet.onClose = f; if (f) f(); render(); })(B.sheet.onClose);
}
// For the AI console: the records that add one thing. If she hasn't changed the starter list yet, it's saved along with it.
function planAdd(n, h){
  const xs = read(), items = [], id = B.newId();
  if (!started()){ xs.forEach(x => items.push({ col: COL, id: x.id, fields: { n: x.n, h: x.h, wx: x.wx, on: x.on, ord: x.ord } })); items.push({ col: COL, id: '_list', fields: { on: true } }); }
  items.push({ col: COL, id, fields: { n, h, wx: false, on: false, ord: xs.reduce((m, x) => Math.max(m, x.ord), 0) + 1 } });
  return { id, items };
}
window.MLGear = { list: () => read(), planAdd, init(ctx){ C = ctx; bringIn(); C.store.onChange(() => { if (!quiet && B.tabs.current() === 'gear' && !(document.activeElement && document.activeElement.dataset && document.activeElement.dataset.nk)) render(); }); }, render };
})();
