/* مدرسة الدهانات والديكورات الحديثة — Service Worker */
const CACHE = 'mps-shell-v1';
const PRECACHE = [
    '/',
    '/index.html',
    '/offline.html',
    '/manifest.json',
    '/assets/banner.webp',
    '/assets/banner-800.webp',
    '/assets/banner-blur.jpg',
    '/assets/icons/icon-192.png',
    '/assets/icons/icon-512.png'
];

self.addEventListener('install', function (event) {
    event.waitUntil(
        caches.open(CACHE).then(function (cache) {
            return Promise.all(PRECACHE.map(function (url) {
                return cache.add(new Request(url, { cache: 'reload' })).catch(function () {});
            }));
        }).then(function () { return self.skipWaiting(); })
    );
});

self.addEventListener('activate', function (event) {
    event.waitUntil(
        caches.keys().then(function (keys) {
            return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
        }).then(function () { return self.clients.claim(); })
    );
});

self.addEventListener('fetch', function (event) {
    const request = event.request;
    if (request.method !== 'GET') return;

    let url;
    try { url = new URL(request.url); } catch (e) { return; }
    // لا نتدخّل في الطلبات الخارجية (Supabase / الخطوط / مكتبات CDN)
    if (url.origin !== self.location.origin) return;

    // التنقّل: الشبكة أولًا، ثم النسخة المخزّنة، ثم صفحة عدم الاتصال
    if (request.mode === 'navigate') {
        event.respondWith(
            fetch(request).then(function (response) {
                const copy = response.clone();
                caches.open(CACHE).then(function (cache) { cache.put('/index.html', copy); });
                return response;
            }).catch(function () {
                return caches.match(request).then(function (hit) {
                    return hit || caches.match('/index.html') || caches.match('/offline.html');
                });
            })
        );
        return;
    }

    // الملفات الثابتة: المخزّن أولًا مع تحديث في الخلفية
    event.respondWith(
        caches.match(request).then(function (hit) {
            const network = fetch(request).then(function (response) {
                if (response && response.ok && response.type === 'basic') {
                    const copy = response.clone();
                    caches.open(CACHE).then(function (cache) { cache.put(request, copy); });
                }
                return response;
            }).catch(function () { return hit; });
            return hit || network;
        })
    );
});
