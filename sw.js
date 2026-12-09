// Minimal service worker so the site can be installed as an app.
// It never caches anything: files and the catalog are always fetched fresh.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
