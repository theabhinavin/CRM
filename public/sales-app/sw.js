// Only this demo's shell and public product assets. Never store CRM pages or API responses.
const cacheName = 'spartan-field-v1';
const root = '/sales-app/';
self.addEventListener('install', (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      const page = await fetch(root, { cache: 'reload' });
      const html = await page.clone().text();
      if (!page.ok || !html.includes('Spartan India • Field Sales')) throw Error('Invalid sales shell');
      const bundles = [...html.matchAll(/(?:href|src)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
      await cache.addAll([
        ...new Set([
          ...bundles,
          root + 'manifest.webmanifest',
          root + 'icon-192.png',
          root + 'icon-512.png',
          '/spartan/logo.png',
          '/spartan/hero.webp',
          ...[
            'bar-bending-machine-manufacturer',
            'bar-cutting-machine-manufacturer',
            'firemen-evacuation-lift',
            'single-cage-passenger-material-hoists',
            'twin-cage-passenger-material-hoists',
          ].map((name) => '/spartan/' + name + '.webp'),
        ]),
      ]);
      await cache.put(root, page);
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin) return;
  const page = url.pathname === root || url.pathname === root + 'index.html';
  if (!page && !/^\/(assets|spartan|sales-app)\//.test(url.pathname)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      const key = page ? root : event.request;
      const saved = await cache.match(key);
      if (!page && saved) return saved;
      try {
        const res = await fetch(event.request);
        if (res.ok && (page || !res.headers.get('Content-Type')?.includes('text/html')))
          await cache.put(key, res.clone());
        return res;
      } catch (err) {
        if (saved) return saved;
        throw err;
      }
    })(),
  );
});
