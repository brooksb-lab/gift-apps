// Marsh Light: the Gear tab. A packing list for the next outing, and Amazon searches for camera gear.
// The list is hers to edit. It's kept on this phone only, under ml:gear, and is not part of Backup.
(function(){
const B = window.Base, { $, esc } = B, KEY = 'gear';
let C;
const START = [['Camera body', 'Battery in, settings checked'], ['Long lens', ''], ['Spare battery', 'Charged the night before'], ['Memory cards', 'Cleared, and one extra'], ['Lens cloth', ''], ['Bug spray', ''], ['Water', ''], ['Hat and a layer', '', 'wx']];
const FIND = [['Lens rain cover', 'Keeps the long lens dry'], ['Monopod', 'Steady on the boardwalk'], ['Camera cleaning kit', 'Salt air off the glass'], ['Fast memory card', 'For bursts of birds in flight'], ['Camera harness', 'Takes the weight off your neck'], ['Bean bag camera support', 'For shooting from the car']];
const amazon = q => 'https://www.amazon.com/s?k=' + encodeURIComponent(q);
const fresh = () => START.map((x, i) => ({ id: 's' + i, n: x[0], h: x[1], wx: x[2] === 'wx', on: false }));
function read(){
  let v = null; try { v = JSON.parse(localStorage.getItem('ml:' + KEY)); } catch(e){}
  if (!v || !Array.isArray(v.items)) return fresh();
  return v.items.filter(x => x && x.n).map(x => ({ id: String(x.id), n: String(x.n).slice(0, 60), h: String(x.h || '').slice(0, 80), wx: !!x.wx, on: !!x.on }));
}
const save = items => { try { localStorage.setItem('ml:' + KEY, JSON.stringify({ items })); } catch(e){} };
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
      items.map(x => { const h = x.wx && m ? m : x.h; return '<div class="prow' + (x.on ? ' on' : '') + '"><button class="pt" data-g="' + esc(x.id) + '" aria-pressed="' + x.on + '"><span class="pc"></span><span class="tx"><b>' + esc(x.n) + '</b>' + (h ? '<small>' + esc(h) + '</small>' : '') + '</span></button>' +
        '<button class="pdel" data-gx="' + esc(x.id) + '" aria-label="Remove ' + esc(x.n) + '"><svg width="12" height="12" viewBox="0 0 14 14" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 2l10 10M12 2 2 12"/></svg></button></div>'; }).join('') +
      '<form class="padd" id="gadd"><input id="gnew" maxlength="60" placeholder="Add something to pack" aria-label="Add something to pack" autocomplete="off" enterkeyhint="done"><button aria-label="Add">Add</button></form></div>' +
    '<div class="sec"><h3>Find gear</h3><form class="gsearch" id="gfind"><input id="gq" type="search" placeholder="Search camera gear on Amazon" aria-label="Search camera gear on Amazon" autocomplete="off" enterkeyhint="search"></form>' +
      '<div class="strip gtiles">' + FIND.map(f => '<a class="gtile" href="' + amazon(f[0]) + '" target="_blank" rel="noopener"><b>' + f[0] + '</b><small>' + f[1] + '</small><span>Amazon</span></a>').join('') + '</div>' +
      '<div class="note">These open a search on Amazon. They aren\'t picks or recommendations.</div></div>';
  el.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { const xs = read(), x = xs.find(i => i.id === b.dataset.g); if (x) x.on = !x.on; save(xs); render(); const f = el.querySelector('[data-g="' + CSS.escape(b.dataset.g) + '"]'); if (f) f.focus({ preventScroll: true }); });
  el.querySelectorAll('[data-gx]').forEach(b => b.onclick = () => { const was = read(); save(was.filter(i => i.id !== b.dataset.gx)); render(); B.toast('Removed', { action: 'Undo', run: () => { save(was); render(); } }); });
  const so = el.querySelector('#gstart'); if (so) so.onclick = () => { const was = read(); save(was.map(x => ({ ...x, on: false }))); render(); B.toast('All unpacked', { action: 'Undo', run: () => { save(was); render(); } }); };
  el.querySelector('#gadd').onsubmit = e => { e.preventDefault(); const v = $('#gnew').value.trim(); if (!v) return; const xs = read(); xs.push({ id: 'u' + Date.now(), n: v, h: '', on: false }); save(xs); render(); $('#gnew').focus({ preventScroll: true }); };
  el.querySelector('#gfind').onsubmit = e => { e.preventDefault(); const v = $('#gq').value.trim(); window.open(amazon(v || 'bird photography gear'), '_blank', 'noopener'); };
}
window.MLGear = { init(ctx){ C = ctx; C.store.onChange(() => { if (B.tabs.current() === 'gear') render(); }); }, render };
})();
