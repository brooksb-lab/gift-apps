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

/* opts: { el, key, styles, center:{lat,lon}, zoom, labelZoom, onTap(id), onIdle() }
   returns a map wrapper, or rejects if Maps can't load (no key, offline, key refused). */
B.createMap = async function(opts){
  if (!opts.key) throw new Error('No Maps key');
  const g = await loadScript(opts.key);
  const map = new g.maps.Map(opts.el, {
    center: { lat: opts.center.lat, lng: opts.center.lon }, zoom: opts.zoom || 9,
    styles: opts.styles || null, disableDefaultUI: true, gestureHandling: 'greedy',
    clickableIcons: false, keyboardShortcuts: false, backgroundColor: opts.bg || '#D3E3DF',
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
          el.addEventListener('click', e => { e.stopPropagation(); if (opts.onTap && !d.static) opts.onTap(el.dataset.id); });
          g.maps.OverlayView.preventMapHitsFrom(el);
          this.box.appendChild(el); this.els.set(d.id, el);
        }
        el.dataset.id = d.id;
        el.className = 'gpin ' + (d.cls || '') + (d.id === sel ? ' sel' : '');
        el.querySelector('.lbl').textContent = d.label || '';
        el.querySelector('.dot').dataset.g = d.glyph || '';
        el.setAttribute('aria-label', d.label || '');
        el.style.zIndex = d.id === sel ? 5 : (d.z || 1);
      });
      this.draw();
    }
    draw(){
      const pr = this.getProjection(); if (!pr) return;
      const zoom = map.getZoom(), showAll = zoom >= (opts.labelZoom || 10);
      const taken = [], pts = new Map();
      this.items.forEach(d => pts.set(d.id, pr.fromLatLngToDivPixel(new g.maps.LatLng(d.lat, d.lon))));
      const order = this.items.slice().sort((a,b) => (b.id===this.sel) - (a.id===this.sel) || (b.rank||0) - (a.rank||0));
      // Pins closer than a fingertip join a group: one numbered bubble that zooms in when tapped.
      const groups = [];
      order.forEach(d => {
        const p = pts.get(d.id);
        const gr = d.static || d.id === this.sel ? null : groups.find(x => !x.lock && Math.hypot(x.x - p.x, x.y - p.y) < 30);
        if (gr) gr.m.push(d); else groups.push({ x: p.x, y: p.y, m: [d], lock: !!d.static || d.id === this.sel });
      });
      this.clusters = this.clusters || [];
      let ci = 0;
      const hidden = new Set();
      groups.filter(x => x.m.length > 1).forEach(x => {
        x.m.forEach(d => hidden.add(d.id));
        let el = this.clusters[ci];
        if (!el){
          el = document.createElement('button'); el.type = 'button'; el.innerHTML = '<span class="dot"></span>';
          el.addEventListener('click', e => { e.stopPropagation(); this.zoomTo(el._m); });
          g.maps.OverlayView.preventMapHitsFrom(el);
          this.box.appendChild(el); this.clusters[ci] = el;
        }
        el._m = x.m; el.className = 'gpin cluster ' + (x.m[0].cls || '').replace(/\bsel\b/, '');
        el.querySelector('.dot').textContent = x.m.length;
        el.setAttribute('aria-label', x.m.length + ' places here. Tap to zoom in.');
        el.style.left = x.x + 'px'; el.style.top = x.y + 'px'; el.style.display = ''; el.style.zIndex = 4;
        taken.push({ x0:x.x-14, x1:x.x+14, y0:x.y-14, y1:x.y+14, id:'c'+ci });
        ci++;
      });
      for (; ci < this.clusters.length; ci++) this.clusters[ci].style.display = 'none';
      order.forEach(d => { if (!hidden.has(d.id)){ const p = pts.get(d.id); taken.push({ x0:p.x-9, x1:p.x+9, y0:p.y-9, y1:p.y+9, id:d.id }); } });
      order.forEach(d => {
        const el = this.els.get(d.id), p = pts.get(d.id), lbl = el.querySelector('.lbl');
        el.style.display = hidden.has(d.id) ? 'none' : '';
        if (hidden.has(d.id)) return;
        el.style.left = p.x+'px'; el.style.top = p.y+'px';
        lbl.className = 'lbl';
        if (!d.label || !(showAll || d.id === this.sel || d.alwaysLabel)){ lbl.style.display = 'none'; return; }
        const w = d.label.length * 7.1 + 6;
        const cands = [
          { x0:p.x+12, x1:p.x+12+w, y0:p.y-9, y1:p.y+9, side:'r' },
          { x0:p.x-12-w, x1:p.x-12, y0:p.y-9, y1:p.y+9, side:'l' },
          { x0:p.x-w/2, x1:p.x+w/2, y0:p.y+10, y1:p.y+28, side:'b' },
          { x0:p.x-w/2, x1:p.x+w/2, y0:p.y-28, y1:p.y-10, side:'t' } ];
        const free = b => !taken.some(t => t.id !== d.id && b.x0 < t.x1 && b.x1 > t.x0 && b.y0 < t.y1 && b.y1 > t.y0);
        let b = cands.find(free);
        if (!b && (d.id === this.sel || d.alwaysLabel)) b = cands[0];
        if (!b){ lbl.style.display = 'none'; return; }
        taken.push(b); lbl.style.display = ''; lbl.classList.add(b.side);
      });
    }
  }
  PinLayer.prototype.zoomTo = function(m){
    const b = new g.maps.LatLngBounds(); m.forEach(d => b.extend({ lat: d.lat, lng: d.lon }));
    const z = map.getZoom();
    map.fitBounds(b, { top: 120, bottom: 120, left: 60, right: 60 });
    g.maps.event.addListenerOnce(map, 'idle', () => { if (map.getZoom() <= z) map.setZoom(z + 2); });
  };
  const layer = new PinLayer(); layer.setMap(map);
  map.addListener('zoom_changed', () => layer.draw());
  map.addListener('click', () => { if (opts.onMapTap) opts.onMapTap(); });
  if (opts.onIdle) map.addListener('idle', opts.onIdle);

  const el = opts.el;
  let waiting = null;
  if (window.ResizeObserver) new ResizeObserver(() => { if (waiting && el.clientHeight >= 200) api.fitBox(...waiting); }).observe(el);
  const api = {
    google: g, map,
    setPins(items, sel){ layer.setItems(items, sel); },
    fitBox(box, pad){
      if (el.clientHeight < 200){ waiting = [box, pad]; return; } // not laid out yet: fitting now would show the whole world
      waiting = null;
      const b = new g.maps.LatLngBounds({ lat: box[0][1], lng: box[0][0] }, { lat: box[1][1], lng: box[1][0] });
      map.fitBounds(b, pad || { top: 80, bottom: 70, left: 24, right: 24 });
    },
    // Put a point in the upper part of the screen, above the open card.
    flyTo(lat, lon, zoom){
      if (zoom && map.getZoom() < zoom) map.setZoom(zoom);
      map.panTo({ lat, lng: lon });
      setTimeout(() => map.panBy(0, el.clientHeight * 0.2), 350);
    },
    center(){ const c = map.getCenter(); return { lat: +c.lat().toFixed(5), lon: +c.lng().toFixed(5) }; },
    setCenter(lat, lon, zoom){ map.setCenter({ lat, lng: lon }); if (zoom) map.setZoom(zoom); },
    zoom(){ return map.getZoom(); },
    setSatellite(on){ map.setMapTypeId(on ? 'hybrid' : 'roadmap'); },
  };
  return api;
};
})();
