/* رقم الإصدار هنا يتغير مع كل نسخة ليتغير هذا الملف نفسه فيُثبّت المتصفح النسخة الجديدة */
const CACHE = 'masroofat-0.2.96';
const FILES = ['./','index.html','css/app.css','css/sar.css','js/version.js','js/engine.js','js/storage.js','js/engine-ext.js','js/ui-core.js','js/charter.js','js/screens-main.js','js/things.js','js/entities.js','js/sites.js','js/orders.js','js/screens-hist.js','js/screens-more.js','js/import-db.js','js/import-forms.js','js/archive.js','js/dec-review.js','js/transfers.js','js/diff.js','js/budget.js','js/cars.js','js/export-csv.js','js/projects.js','js/attach.js','js/drive-test.js','js/drive-sync.js','js/fx.js','js/reminders.js','js/edit-entry.js','js/settings-lean.js','js/marks.js','js/ui-app.js','manifest.json','icons/icon-192.png','icons/apple-touch-icon.png','icons/icon-512.png'];
/* cache:'reload' يتجاوز ذاكرة المتصفح المؤقتة فلا تُخزَّن ملفات قديمة تحت اسم النسخة الجديدة */
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => Promise.all(FILES.map(f => fetch(f, { cache: 'reload' }).then(r => r.ok ? c.put(f, r) : null).catch(() => null))))); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('message', e => { if (e.data === 'skip') self.skipWaiting(); });
self.addEventListener('fetch', e => { e.respondWith(caches.match(e.request).then(r => r || fetch(e.request))); });
