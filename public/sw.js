// Uygulama dosyaları: önce ağ, ağ yoksa telefondaki kopya. Tahmin verisini isci.js saklar.
const AD = 'konfor-rota-v4', L = 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet';
const DOSYA = ['./', 'stil.css', 'ekran.js', 'motor.js', 'tekne.js', 'takip.js', 'hava.js', 'isci.js', 'bolge.js', 'kaba.dat', 'manifest.webmanifest', 'simge-192.png', 'simge-512.png', L + '.css', L + '.js'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(AD).then(c => c.addAll(DOSYA))); });
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('konfor-rota-v') && k !== AD) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('fetch', e => {
  const u = e.request.url;
  if (u.includes('/derinlik/')) return; // karoları isci.js saklar
  if (e.request.method !== 'GET' || !(u.startsWith(self.registration.scope) || u.startsWith(L))) return;
  e.respondWith((async () => {
    const c = await caches.open(AD);
    if (u.startsWith(L)) { const h = await c.match(u); if (h) return h; }
    try { const r = await fetch(e.request, { signal: AbortSignal.timeout(6000) }); if (r.ok) e.waitUntil(c.put(e.request, r.clone())); return r; }
    catch (x) { const h = await c.match(e.request, { ignoreSearch: true }); if (h) return h; throw x; }
  })());
});
