// Shared base: Google Maps with our own HTML pins (an OverlayView), so each app
// styles its pins and base map its own way. The key comes from ../config.js,
// which the deploy writes from a GitHub secret. It is never in the repo.
(function(){
const B = window.Base = window.Base || {};

function loadScript(key){
  if (window.google && google.maps && google.maps.OverlayView) return Promise.resolve(google);
  if (loadScript.p) return loadScript.p;
  loadScript.p = new Promise((res, rej) => {
    const cb = '__gmapReady' + Date.now();
    window[cb] = () => { delete window[cb]; res(window.google); };
    window.gm_authFailure = () => rej(new Error('Maps key refused'));
    const s = document.createElement('script');
    s.src = 'https://maps.googleapis.com/maps/api/js?key='+encodeURIComponent(key)+'&v=weekly&loading=async&callback='+cb;
    s.async = true; s.onerror = () => rej(new Error('Maps did not load'));
    document.head.appendChild(s);
    setTimeout(() => rej(new Error('Maps timed out')), 15000);
  });
  return loadScript.p;
}
B.loadMaps = loadScript;

// How wide a label really is, so it can be kept clear of buttons and the screen edge.
let pen = null; const widths = new Map();
function labelWidth(t){
  if (!pen){ pen = document.createElement('canvas').getContext('2d'); pen.font = '600 13px ' + getComputedStyle(document.body).getPropertyValue('--font-ui');
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => widths.clear()); }
  if (!widths.has(t)) widths.set(t, Math.ceil(pen.measureText(t).width) + 4);
  return widths.get(t);
}
// "Community of Hope" -> "Community…", for when the whole name doesn't fit anywhere.
function shorter(t){
  const w = t.split(' '); if (w.length < 2 || t.length <= 14) return ''; // a short name is shown whole or not at all
  while (w.length > 1 && (w.join(' ').length > 14 || w.join(' ') === t || /^(of|the|at|and|&)$/i.test(w[w.length - 1]))) w.pop();
  const s = w.join(' ').replace(/[,.·-]+$/, ''); return s.length > 3 ? s + '…' : '';
}

/* opts: { avoid: selector for what floats over the map; labels stay out from under it. el, key, styles, center:{lat,lon}, zoom, labelZoom, onTap(id), onIdle() }
   returns a map wrapper, or rejects if Maps can't load (no key, offline, key refused). */
B.createMap = async function(opts){
  if (!opts.key) throw new Error('No Maps key');
  const g = await loadScript(opts.key);
  const map = new g.maps.Map(opts.el, {
    center: { lat: opts.center.lat, lng: opts.center.lon }, zoom: opts.zoom || 9,
    styles: (B.dark && B.dark() && opts.darkStyles) || opts.styles || null, disableDefaultUI: true, gestureHandling: 'greedy',
    clickableIcons: false, keyboardShortcuts: false, backgroundColor: (B.dark && B.dark() && opts.darkBg) || opts.bg || '#D3E3DF', ...(opts.smooth ? { isFractionalZoomEnabled: true } : {}),
  });

  class PinLayer extends g.maps.OverlayView {
    constructor(){ super(); this.box = document.createElement('div'); this.box.className = 'gpins'; this.items = []; this.els = new Map(); this.sel = null; }
    onAdd(){ this.getPanes().overlayMouseTarget.appendChild(this.box); }
    onRemove(){ this.box.remove(); }
    setItems(items, sel){
      this.items = items; this.sel = sel;
      const keep = new Set(items.map(d => d.id));
      this.els.forEach((el, id) => { if (!keep.has(id)){ el.remove(); this.els.delete(id); } });
      items.forEach(d => {
        let el = this.els.get(d.id);
        if (!el){
          el = document.createElement('button'); el.className = 'gpin'; el.type = 'button';
          el.innerHTML = '<span class="dot"></span><span class="lbl"></span>';
          el.addEventListener('click', e => { e.stopPropagation(); if (this.spread){ this.spread = null; this.draw(); } if (opts.onTap && !d.static) opts.onTap(el.dataset.id); });
          g.maps.OverlayView.preventMapHitsFrom(el);
          this.box.appendChild(el); this.els.set(d.id, el);
        }
        el.dataset.id = d.id;
        el.className = 'gpin ' + (d.cls || '') + (d.id === sel ? ' sel' : '');
        el.querySelector('.lbl').textContent = d.label || '';
        const dot = el.querySelector('.dot'); dot.dataset.g = d.glyph || '';
        if (el._ic !== (d.icon || '')) dot.innerHTML = el._ic = d.icon || '';
        el.setAttribute('aria-label', d.label || '');
        el.style.zIndex = d.id === sel ? 5 : (d.z || 1);
      });
      this.draw();
    }
    draw(){
      const pr = this.getProjection(); if (!pr) return;
      const zoom = map.getZoom(), showAll = zoom >= (opts.labelZoom || 10);
      const taken = [], pts = new Map();
      // Screen position of the layer's own coordinates, then everything a label must stay clear of.
      const c0 = map.getCenter(), dv = c0 && pr.fromLatLngToDivPixel(c0), cv = c0 && pr.fromLatLngToContainerPixel(c0), R = opts.el.getBoundingClientRect();
      const ox = dv ? dv.x - cv.x : 0, oy = dv ? dv.y - cv.y : 0;
      const edge = { x0: ox + 6, x1: ox + R.width - 6, y0: oy + 4, y1: oy + R.height - 4 };
      const bar = document.querySelector('.topbar'); if (bar) edge.y0 = oy + bar.getBoundingClientRect().top - R.top - 8; // not behind the clock
      if (opts.avoid) document.querySelectorAll(opts.avoid).forEach(e => { const r = e.getBoundingClientRect();
        if (r.width && r.height) taken.push({ x0: r.left - R.left + ox - 4, x1: r.right - R.left + ox + 4, y0: r.top - R.top + oy - 4, y1: r.bottom - R.top + oy + 4, id: 'ui' }); });
      this.items.forEach(d => pts.set(d.id, pr.fromLatLngToDivPixel(new g.maps.LatLng(d.lat, d.lon))));
      // Places on the very same spot fan out around it when their number is tapped, each tied back to the spot by a line.
      const fan = this.spread ? this.items.filter(d => this.spread.has(d.id)) : [];
      if (this.spread && fan.length < 2) this.spread = null;
      const hub = this.spread ? fan.reduce((a, d) => ({ x: a.x + pts.get(d.id).x / fan.length, y: a.y + pts.get(d.id).y / fan.length }), { x: 0, y: 0 }) : null;
      if (hub){
        const n = fan.length, r = n === 2 ? 40 : Math.min(110, 34 + n * 7), a0 = n === 2 ? Math.PI : -Math.PI / 2;
        fan.forEach((d, i) => { const a = a0 + i * 2 * Math.PI / n; pts.set(d.id, { x: hub.x + r * Math.cos(a), y: hub.y + r * Math.sin(a), dx: Math.cos(a), dy: Math.sin(a) }); });
      }
      if (!this.web){ this.web = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); this.web.setAttribute('class', 'gspider'); this.box.prepend(this.web); }
      this.web.innerHTML = hub ? fan.map(d => { const q = pts.get(d.id); return '<line x1="' + hub.x + '" y1="' + hub.y + '" x2="' + q.x + '" y2="' + q.y + '"/>'; }).join('') + '<circle cx="' + hub.x + '" cy="' + hub.y + '" r="4"/>' : '';
      if (hub) taken.push({ x0: hub.x - 6, x1: hub.x + 6, y0: hub.y - 6, y1: hub.y + 6, id: 'hub' });
      const order = this.items.slice().sort((a,b) => (b.id===this.sel) - (a.id===this.sel) || (b.rank||0) - (a.rank||0));
      // Pins closer than a fingertip join a group: one numbered bubble that zooms in when tapped.
      const groups = [];
      order.forEach(d => {
        const p = pts.get(d.id);
        const fanned = !!(this.spread && this.spread.has(d.id));
        const gr = d.static || d.dim || d.id === this.sel || fanned ? null : groups.find(x => !x.lock && Math.hypot(x.x - p.x, x.y - p.y) < 30);
        if (gr) gr.m.push(d); else groups.push({ x: p.x, y: p.y, m: [d], lock: !!d.static || !!d.dim || d.id === this.sel || fanned });
      });
      this.clusters = this.clusters || [];
      let ci = 0;
      const hidden = new Set();
      groups.filter(x => x.m.length > 1).forEach(x => {
        x.m.forEach(d => hidden.add(d.id));
        let el = this.clusters[ci];
        if (!el){
          el = document.createElement('button'); el.type = 'button'; el.innerHTML = '<span class="dot"></span>';
          el.addEventListener('click', e => { e.stopPropagation(); this.spread = null; if (this.sameSpot(el._m)){ this.spread = new Set(el._m.map(d => d.id)); this.draw(); } else this.zoomTo(el._m); });
          g.maps.OverlayView.preventMapHitsFrom(el);
          this.box.appendChild(el); this.clusters[ci] = el;
        }
        el._m = x.m; el.className = 'gpin cluster ' + (x.m[0].cls || '').replace(/\bsel\b/, '');
        el.querySelector('.dot').textContent = x.m.length;
        el.setAttribute('aria-label', x.m.length + (this.sameSpot(x.m) ? ' places at this spot. Tap to show them.' : ' places here. Tap to zoom in.'));
        el.style.left = x.x + 'px'; el.style.top = x.y + 'px'; el.style.display = ''; el.style.zIndex = 4;
        taken.push({ x0:x.x-14, x1:x.x+14, y0:x.y-14, y1:x.y+14, id:'c'+ci });
        ci++;
      });
      for (; ci < this.clusters.length; ci++) this.clusters[ci].style.display = 'none';
      order.forEach(d => { if (!hidden.has(d.id) && !d.dim){ const p = pts.get(d.id); taken.push({ x0:p.x-9, x1:p.x+9, y0:p.y-9, y1:p.y+9, id:d.id }); } });
      order.forEach(d => {
        const el = this.els.get(d.id), p = pts.get(d.id), lbl = el.querySelector('.lbl');
        el.style.display = hidden.has(d.id) ? 'none' : '';
        if (hidden.has(d.id)) return;
        el.style.left = p.x+'px'; el.style.top = p.y+'px'; el.classList.toggle('fan', p.dx != null);
        lbl.className = 'lbl';
        if (!d.label || (d.dim && d.id !== this.sel && p.dx == null) || !(showAll || d.id === this.sel || d.alwaysLabel || p.dx != null)){ lbl.style.display = 'none'; return; }
        const isSel = d.id === this.sel;
        if (!isSel && taken.some(t => t.id === 'ui' && p.x > t.x0 && p.x < t.x1 && p.y > t.y0 && p.y < t.y1)){ lbl.style.display = 'none'; return; } // its pin is behind a button
        const o = isSel ? (/\bkind\b/.test(d.cls) ? 23 : 16) : /\bkind\b/.test(d.cls) ? 17 : /\bhome\b/.test(d.cls) ? 14 : 12;
        const around = t => { const w = labelWidth(t); return [
          { x0:p.x+o, x1:p.x+o+w, y0:p.y-9, y1:p.y+9, side:'r', t },
          { x0:p.x-o-w, x1:p.x-o, y0:p.y-9, y1:p.y+9, side:'l', t },
          { x0:p.x-w/2, x1:p.x+w/2, y0:p.y+o-1, y1:p.y+o+15, side:'b', t },
          { x0:p.x-w/2, x1:p.x+w/2, y0:p.y-o-15, y1:p.y-o+1, side:'t', t } ]; };
        const sh = shorter(d.label), cands = around(d.label).concat(sh ? around(sh) : []);
        if (p.dx != null){ const out = Math.abs(p.dx) >= Math.abs(p.dy) ? (p.dx < 0 ? 'l' : 'r') : (p.dy < 0 ? 't' : 'b'); cands.sort((a, b) => (b.side === out) - (a.side === out)); } // a fanned name reads away from the spot
        const inside = b => b.x0 >= edge.x0 && b.x1 <= edge.x1 && b.y0 >= edge.y0 && b.y1 <= edge.y1;
        const free = b => inside(b) && !taken.some(t => t.id !== d.id && b.x0 < t.x1 && b.x1 > t.x0 && b.y0 < t.y1 && b.y1 > t.y0);
        let b = cands.find(free);
        if (!b && (d.id === this.sel || d.alwaysLabel || p.dx != null)) b = cands.find(inside) || cands[0];
        if (!b){ lbl.style.display = 'none'; return; }
        taken.push(b); lbl.textContent = b.t; lbl.style.display = ''; lbl.classList.add(b.side);
      });
    }
  }
  // Within about 30 m of each other: zooming in would never pull them apart.
  PinLayer.prototype.sameSpot = function(m){
    return m.every(d => Math.abs(d.lat - m[0].lat) < 0.0003 && Math.abs(d.lon - m[0].lon) < 0.0003) || map.getZoom() >= 18;
  };
  PinLayer.prototype.zoomTo = function(m){
    const b = new g.maps.LatLngBounds(); m.forEach(d => b.extend({ lat: d.lat, lng: d.lon }));
    const z = map.getZoom();
    map.fitBounds(b, opts.pad ? { top: opts.pad().top + 40, bottom: opts.pad().bottom + 40, left: 60, right: 60 } : { top: 120, bottom: 120, left: 60, right: 60 });
    g.maps.event.addListenerOnce(map, 'idle', () => { if (map.getZoom() <= z) map.setZoom(z + 2); });
  };
  const layer = new PinLayer(); layer.setMap(map);
  map.addListener('zoom_changed', () => layer.draw());
  map.addListener('idle', () => layer.draw()); // after a drag, names move clear of the buttons again
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => layer.draw());
  map.addListener('click', () => { if (layer.spread){ layer.spread = null; layer.draw(); return; } if (opts.onMapTap) opts.onMapTap(); });
  if (opts.onIdle) map.addListener('idle', opts.onIdle);


  const el = opts.el;
  let waiting = null;
  if (window.ResizeObserver) new ResizeObserver(() => { if (waiting && el.clientHeight >= 200) api.fitBox(...waiting); }).observe(el);
  // Light or dark follows the phone.
  if (opts.darkStyles && B.onDark) B.onDark(d => map.setOptions({ styles: d ? opts.darkStyles : opts.styles, backgroundColor: d ? (opts.darkBg || '#111') : (opts.bg || '#D3E3DF') }));
  const api = {
    google: g, map,
    setPins(items, sel){ layer.setItems(items, sel); },
    fitBox(box, pad){
      if (el.clientHeight < 200){ waiting = [box, pad]; return; } // not laid out yet: fitting now would show the whole world
      waiting = null;
      const b = new g.maps.LatLngBounds({ lat: box[0][1], lng: box[0][0] }, { lat: box[1][1], lng: box[1][0] });
      map.fitBounds(b, pad || (opts.pad ? { ...opts.pad(), left: 24, right: 24 } : { top: 80, bottom: 70, left: 24, right: 24 }));
    },
    // Put a point in the upper part of the screen, above the open card.
    flyTo(lat, lon, zoom){
      if (zoom && map.getZoom() < zoom) map.setZoom(zoom);
      map.panTo({ lat, lng: lon });
      // On a wide landscape screen the card docks on the left: put the point in the middle of the open part instead.
      const side = matchMedia('(min-width:1100px) and (orientation:landscape)').matches;
      setTimeout(() => side ? map.panBy(-232, 0) : map.panBy(0, el.clientHeight * 0.2), 350);
    },
    // Show a circle of `miles` around a point, in the part of the map nothing covers. No animation: call it every frame.
    reach(at, miles){
      const p = opts.pad ? opts.pad() : { top: 80, bottom: 70 }, w = el.clientWidth, h = el.clientHeight; if (h < 200) return;
      const px = Math.min(w * .45, (h - p.top - p.bottom) * .48) / miles, cos = Math.cos(at.lat * Math.PI / 180);
      const zoom = Math.log2(px * 24901 * cos / 256), dy = (p.top - p.bottom) / 2; // px per mile to zoom; how far the open part sits from the middle
      map.moveCamera({ center: { lat: at.lat + dy / px / 69, lng: at.lon }, zoom });
    },
    ring(at, miles, style){
      if (!api._ring) api._ring = new g.maps.Circle({ map, clickable: false, fillOpacity: 0, ...style });
      api._ring.setOptions({ center: { lat: at.lat, lng: at.lon }, radius: miles * 1609.34 });
    },
    center(){ const c = map.getCenter(); return { lat: +c.lat().toFixed(5), lon: +c.lng().toFixed(5) }; },
    setCenter(lat, lon, zoom){ map.setCenter({ lat, lng: lon }); if (zoom) map.setZoom(zoom); },
    zoom(){ return map.getZoom(); },
    // A see-through canvas over the map and under the pins, the size of the screen. place() keeps it still while the map moves;
    // xy(lat, lon) is where a point sits on it. Used for rain and wind.
    canvas(){
      const cv = document.createElement('canvas'), L = { cv, c: cv.getContext('2d'), W: 0, H: 0, dpr: Math.min(2, devicePixelRatio || 1), zoom: () => map.getZoom() };
      cv.className = 'wxlayer'; cv.setAttribute('aria-hidden', 'true');
      const o = new g.maps.OverlayView(); o.onAdd = () => o.getPanes().overlayLayer.appendChild(cv); o.draw = () => L.place(); o.onRemove = () => cv.remove(); o.setMap(map);
      L.xy = (lat, lon) => { const p = o.getProjection().fromLatLngToContainerPixel(new g.maps.LatLng(lat, lon)); return { x: p.x, y: p.y }; };
      L.place = () => {
        const w = el.clientWidth, h = el.clientHeight, pr = o.getProjection(); if (!pr || !w || !h) return false;
        if (w !== L.W || h !== L.H){ L.W = w; L.H = h; cv.width = w * L.dpr; cv.height = h * L.dpr; cv.style.width = w + 'px'; cv.style.height = h + 'px'; }
        const ll = map.getCenter(), a = pr.fromLatLngToDivPixel(ll), b = pr.fromLatLngToContainerPixel(ll); if (!a || !b) return false;
        cv.style.transform = 'translate(' + (a.x - b.x) + 'px,' + (a.y - b.y) + 'px)'; return true;
      };
      return L;
    },
    setSatellite(on){ map.setMapTypeId(on ? 'hybrid' : 'roadmap'); },
  };
  return api;
};
})();
