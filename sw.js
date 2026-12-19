importScripts('js/version.js');
const CACHE = 'masroofat-' + self.APP_VERSION;
const FILES = ['./','index.html','css/app.css','css/sar.css','js/version.js','js/engine.js','js/storage.js','js/engine-ext.js','js/ui-core.js','js/screens-main.js','js/screens-hist.js','js/screens-more.js','js/import-db.js','js/import-forms.js','js/archive.js','js/transfers.js','js/cars.js','js/ui-app.js','manifest.json','icons/icon-192.png','icons/apple-touch-icon.png','icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting(); });
self.addEventListener('fetch', e => { e.respondWith(caches.match(e.request).then(r => r || fetch(e.request))); });
