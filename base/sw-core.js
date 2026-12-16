// Shared base: offline cache. Each app's sw.js sets SHELL and CACHE, then imports this.
// Same-origin files: network first, cache when offline, so updates show up right away.
// Fonts: cache first. Maps and weather go straight to the network.
self.addEventListener('install', e => {
  e.waitUntil(caches.open(self.CACHE).then(c => Promise.all(self.SHELL.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(self.CACHE_PREFIX) && k !== self.CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin === location.origin){
    e.respondWith(fetch(r).then(res => {
      if (res.ok){ const copy = res.clone(); caches.open(self.CACHE).then(c => c.put(r, copy)); }
      return res;
    }).catch(() => caches.match(r, { ignoreSearch: true }).then(m => m || caches.match('./'))));
  } else if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com'){
    e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => { const copy = res.clone(); caches.open(self.CACHE).then(c => c.put(r, copy)); return res; })));
  }
});
