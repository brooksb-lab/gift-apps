// Shared base: offline cache. Each app's sw.js sets SHELL and CACHE, then imports this.
// Same-origin files: network first, but give up after 3 seconds and use the cached copy,
// so a weak signal in a marsh or on a course never hangs the app. Fonts and the Firebase
// library: cache first. Caches an app names in KEEP survive its updates. Maps and weather go straight to the network.
const timed = (p, ms) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error('slow')), ms); p.then(v => { clearTimeout(t); ok(v); }, e => { clearTimeout(t); no(e); }); });
self.addEventListener('install', e => {
  e.waitUntil(caches.open(self.CACHE).then(c => Promise.all(self.SHELL.map(u => c.add(new Request(u, { cache: 'reload' })).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(self.CACHE_PREFIX) && k !== self.CACHE && !(self.KEEP || []).includes(k)).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin === location.origin && u.pathname.startsWith('/api/')) return; // live answers: weather, Ask
  if (u.origin === location.origin){
    // Revalidate with the server so a new page never pairs with a stale browser-cached file.
    const net = fetch(r, { cache: 'no-cache' }).then(res => {
      if (res.ok){ const copy = res.clone(); caches.open(self.CACHE).then(c => c.put(r, copy)); }
      return res;
    });
    const fromCache = () => caches.match(r, { ignoreSearch: true });
    e.respondWith(timed(net, 3000).catch(() => fromCache().then(m => m || net.catch(() => caches.match('./')))));
  } else if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com' || (u.hostname === 'www.gstatic.com' && u.pathname.startsWith('/firebasejs/'))){
    e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => { const copy = res.clone(); caches.open(self.CACHE).then(c => c.put(r, copy)); return res; })));
  }
});
