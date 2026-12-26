// Bei jeder neuen Version die Nummer erhöhen
const CACHE = 'garmin-pulse-1.1';
const FILES = ['./', 'index.html', 'style.css', 'demo-data.js', 'app.js', 'boot.js', 'import.js', 'game.js', 'coach.js', 'cloud.js', 'analysis.js', 'manifest.json', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k.startsWith('garmin-pulse-') && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  // Nur eigene Dateien zwischenspeichern, nie Antworten von Supabase
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, {ignoreSearch: true})));
});
