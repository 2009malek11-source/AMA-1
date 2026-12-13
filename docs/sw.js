/* sw.js — خدمة PWA: تخزين هيكل التطبيق والمكتبات لتسريع التحميل. لا يتدخل في طلبات Supabase. */
const CACHE = 'am1-v2';
const SHELL = ['./', 'index.html', 'style.css', 'config.js', 'world-data.js', 'physics.js', 'catalog.js', 'names.js', 'garage.js', 'vehicles.js', 'world.js',
  'showroom.js', 'audio.js', 'cloud.js', 'help.js', 'extras.js', 'script.js', 'manifest.webmanifest', 'logo.png', 'icon-192.png', 'icon-512.png'];
const CDN = ['cdnjs.cloudflare.com', 'cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url), same = u.origin === location.origin, cdn = CDN.includes(u.hostname);
  if (!same && !cdn) return;                                   // Supabase وغيره: مباشرة من الشبكة
  if (same) {                                                  // ملفات اللعبة: الشبكة أولاً (لتصل التحديثات) ثم الذاكرة
    e.respondWith(fetch(r).then(res => { const cp = res.clone(); caches.open(CACHE).then(c => c.put(r, cp)); return res; }).catch(() => caches.match(r).then(m => m || caches.match('index.html'))));
  } else {                                                     // المكتبات: الذاكرة أولاً
    e.respondWith(caches.match(r, { ignoreVary: true }).then(m => m || fetch(r).then(res => { const cp = res.clone(); caches.open(CACHE).then(c => c.put(r, cp)); return res; })));
  }
});

/* تحميل مسبق للعمل بدون إنترنت: تُرسل الصفحة قائمة الروابط (ملفات اللعبة + المكتبات + الخطوط) فنخزّنها ونعيد التقدّم */
self.addEventListener('message', e => {
  const d = e.data || {}; if (d.type !== 'precache') return; const src = e.source;
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE); let done = 0, ok = 0; const total = d.urls.length;
    for (const u of d.urls) {
      try { const same = new URL(u, location.href).origin === location.origin; const res = await fetch(new Request(u, { mode: same ? 'same-origin' : 'no-cors' })); await cache.put(u, res); ok++; } catch (err) { }
      done++; if (src) src.postMessage({ type: 'precache-progress', done, total });
    }
    if (src) src.postMessage({ type: 'precache-done', ok, total });
  })());
});
