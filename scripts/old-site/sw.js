// The apps moved to brooks-gifts.vercel.app. This replaces the old offline copy at the GitHub Pages address:
// it clears the old caches, removes itself and sends any open window to the new address.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) await caches.delete(k);
  await self.registration.unregister();
  for (const c of await self.clients.matchAll({ type: 'window' })) c.navigate(c.url.replace(/^https:\/\/brooksb-lab\.github\.io\/gift-apps/, 'https://brooks-gifts.vercel.app'));
})()));
