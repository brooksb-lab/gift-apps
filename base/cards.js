// Shared base: the row of nearby cards on the map, a photo of a place from Google, the small satellite
// map on a card, and the title bar that comes in when a page is scrolled.
(function(){
const B = window.Base, { esc } = B;

/* ---------- nearby cards ---------- */
// B.nearby(el, { list() -> [{ id, name, sub, thumb }], open(id, thumbEl) }) returns a redraw. sub and thumb are HTML.
B.nearby = (el, { list, open }) => {
  let was = '';
  el.addEventListener('click', e => { const c = e.target.closest('.ncard'); if (c && c.dataset.all){ document.getElementById('listbtn').click(); return; } if (c) open(c.dataset.id, c.querySelector('.nth')); });
  return () => {
    const h = list().map(x => '<button class="ncard lg" data-id="' + esc(x.id) + '"><span class="nth">' + x.thumb + '</span><span class="ntx"><b>' + esc(x.name) + '</b><small>' + x.sub + '</small></span></button>').join('');
    const all = h && document.getElementById('listbtn') ? '<button class="ncard lg nall" data-all="1"><span class="ntx"><b>See all</b><small>The full list</small></span></button>' : '';
    if (h === was) return; was = h; el.innerHTML = h + all; el.scrollLeft = 0; el.hidden = !h; document.body.classList.toggle('hasnear', !!h);
  };
};
// The picture on a tapped card grows into the top of the sheet that just opened.
B.growInto = (from, to) => {
  const img = from && from.querySelector('img'), sheet = B.$('#sheet'); if (!img || !img.naturalWidth || !to || B.calm()) return;
  const a = img.getBoundingClientRect(), s = sheet.getBoundingClientRect(), t = to.getBoundingClientRect(), H = sheet.offsetHeight, top = innerHeight - (sheet.dataset.at === 'half' && innerWidth < 760 ? Math.min(H, innerHeight * .6) : H) + (t.top - s.top);
  const c = img.cloneNode(); c.className = 'grower'; Object.assign(c.style, { left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px' });
  document.body.appendChild(c);
  const an = c.animate([{ left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px', borderRadius: '15px' }, { left: t.left + 'px', top: top + 'px', width: t.width + 'px', height: t.height + 'px', borderRadius: '34px 34px 0 0' }], { duration: 460, easing: 'cubic-bezier(.2,.9,.25,1)', fill: 'forwards' });
  an.onfinish = () => { c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' }).onfinish = () => c.remove(); };
  setTimeout(() => c.remove(), 1500);
};

/* ---------- a photo of a place, from Google Places ---------- */
// Google doesn't allow keeping these, so they're only remembered until the app closes. Gives null when there's no good match.
const seen = new Map();
B.placePhoto = (key, { id, name, where, lat, lon, within = 1 }) => {
  if (!key || navigator.onLine === false) return Promise.resolve(null);
  if (!seen.has(id)) seen.set(id, (async () => {
    const g = await B.loadMaps(key), P = await g.maps.importLibrary('places');
    const { places } = await P.Place.searchByText({ textQuery: name + (where ? ', ' + where : ''), fields: ['location', 'photos'], maxResultCount: 1, locationBias: { center: { lat, lng: lon }, radius: 5000 } });
    const p = places && places[0]; if (!p || !p.photos || !p.photos.length) return null;
    if (B.miles({ lat, lon }, { lat: p.location.lat(), lon: p.location.lng() }) > within) return null; // a different place with a similar name
    const ph = p.photos.find(x => x.widthPx > x.heightPx) || p.photos[0], by = (ph.authorAttributions || [])[0];
    return { url: ph.getURI({ maxWidth: 1000, maxHeight: 800 }), by: by ? by.displayName : '', link: by && /^https:/.test(by.uri || '') ? by.uri : by && /^\/\//.test(by.uri || '') ? 'https:' + by.uri : '' };
  })().catch(e => { console.warn('Place photo:', e.message); seen.delete(id); return null; }));
  return seen.get(id);
};

/* ---------- small satellite map ---------- */
// One map, moved from card to card, so opening ten cards still counts as one map with Google.
let mini = null;
B.satellite = async (el, { key, lat, lon, zoom = 16 }) => {
  if (!key || navigator.onLine === false) return false;
  try {
    const g = await B.loadMaps(key), at = { lat, lng: lon };
    if (!el.isConnected) return false;
    if (!mini){
      const d = document.createElement('div'); d.className = 'minimap'; el.appendChild(d);
      mini = { d, map: new g.maps.Map(d, { center: at, zoom, mapTypeId: 'satellite', tilt: 0, disableDefaultUI: true, gestureHandling: 'none', keyboardShortcuts: false, clickableIcons: false, backgroundColor: '#1B2A22' }) };
    } else { mini.d.classList.remove('on'); el.appendChild(mini.d); mini.map.setCenter(at); mini.map.setZoom(zoom); }
    const m = mini; let done = false;
    await new Promise(ok => { const end = () => { if (!done){ done = true; ok(); } }; g.maps.event.addListenerOnce(m.map, 'tilesloaded', end); setTimeout(end, 3500); });
    if (m.d.parentNode !== el) return false;
    m.d.classList.add('on'); el.classList.add('sat'); return true;
  } catch(e){ return false; }
};

/* ---------- title bar ---------- */
// The page's title, on glass under the clock, once the big one has scrolled away.
const bar = document.createElement('div'); bar.className = 'tbar'; bar.setAttribute('aria-hidden', 'true'); bar.innerHTML = '<span></span>';
let cur = null;
// Dec 25: driven by how far the page has scrolled, not by where the big title sits. The bar is as tall as the space above the big
// title's baseline, so measuring the title said "60% scrolled" before the page moved, and both titles showed at once. Now the
// bar stays clear until the big title has gone up under the clock, then the two swap: the big one fades as the small one arrives.
const paint = () => { const h = cur && cur.querySelector('h1'), y = cur ? cur.scrollTop : 0, p = h && !cur.classList.contains('off') ? Math.max(0, Math.min(1, (y - 22) / 22)) : 0;
  if (h){ if (p) bar.firstChild.textContent = h.textContent; h.style.opacity = p ? String(1 - p) : ''; }
  bar.style.setProperty('--p', p); bar.classList.toggle('on', p > .02); };
document.addEventListener('scroll', e => { const t = e.target; if (t.classList && t.classList.contains('page')){ cur = t; paint(); } }, { capture: true, passive: true });
B.titleBar = () => { document.querySelector('.app').appendChild(bar); };
B.titleFor = id => { cur = document.getElementById(id); paint(); };
})();

/* ---------- notes on a card ---------- */
// A free text box on any card: places, courses, gear, discs, birds. One record per item in the store's
// 'notes' collection (id like 'spot:abc'), so Backup and the file export carry it. It saves as they type.
(function(){
const B = window.Base, { esc } = B; let S = null;
B.notes = {
  init(store){ S = store; },
  // key is 'kind:id' in the notes collection, or pass rec { col, id, field } to keep the text on the item's own record.
  get(key, rec){ const r = S && (rec ? S.get(rec.col, rec.id) : S.get('notes', key)); return r ? String((rec ? r[rec.field] : r.text) || '') : ''; },
  html(key, ph, rec){
    if (!S || !key) return '';
    const at = rec ? ' data-nc="' + esc(rec.col) + '" data-ni="' + esc(rec.id) + '" data-nf="' + esc(rec.field) + '"' : '';
    return '<label class="inote"><span class="mlabel">Notes</span><textarea data-nk="' + esc(String(key).slice(0, 78)) + '"' + at + ' rows="2" maxlength="' + (rec ? 1000 : 4000) + '" placeholder="' + esc(ph || 'Anything worth remembering') + '" enterkeyhint="done">' + esc(B.notes.get(key, rec)) + '</textarea></label>';
  },
  bind(root){
    if (!S || !root) return;
    root.querySelectorAll('textarea[data-nk]').forEach(t => {
      const k = t.dataset.nk, rec = t.dataset.nc ? { col: t.dataset.nc, id: t.dataset.ni, field: t.dataset.nf } : null; let tm = 0, last = t.value;
      const fit = () => { t.style.height = 'auto'; t.style.height = Math.min(320, t.scrollHeight + 2) + 'px'; };
      const save = () => { clearTimeout(tm); const v = t.value.replace(/\s+$/, '').slice(0, rec ? 1000 : 4000); if (v === last) return; last = v; if (rec){ if (S.get(rec.col, rec.id)) S.put(rec.col, rec.id, { [rec.field]: v }); return; } if (!v && !S.get('notes', k)) return; S.put('notes', k, { text: v }); };
      t.addEventListener('input', () => { fit(); clearTimeout(tm); tm = setTimeout(save, 900); });
      t.addEventListener('blur', save); t.addEventListener('keydown', e => { if (e.key === 'Enter' && e.metaKey) t.blur(); });
      requestAnimationFrame(fit);
    });
  },
};
})();
