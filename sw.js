/* Game Tool Portal 的 service worker：網路優先，離線時用上次看過的檔案。
 * 只處理 /gametool_portal/ 底下的檔案；各工具抓的外部資料由工具自己快取。 */
const CACHE = 'gametool-shell-v1';
const FILES = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png',
  ...['er', 'dota2'].flatMap(d => ['', 'index.html', 'style.css', 'core.js', 'skills.js', 'app.js'].map(f => `./${d}/${f}`)), './er/data/snapshot.js', './dota2/data/dota.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('gametool-shell-') && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = e.request.url.split(/[?#]/)[0];
  if (e.request.method !== 'GET' || !url.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(url, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(url, copy)).catch(() => {})); }
    return r;
  }).catch(() => caches.match(url).then(r => r || Response.error())));
});
