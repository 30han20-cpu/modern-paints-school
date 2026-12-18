/* مدرسة الدهانات والديكورات الحديثة — Service Worker (v3: allowlist + كاش للردود الناجحة فقط) */
const CACHE = 'mps-shell-v4';
const OFFLINE_URL = '/offline.html';

/* الأصول والصفحات العامة المسموح بتخزينها فقط */
const NAV_ALLOWLIST = new Set(['/', '/index.html', '/offline.html']);
const ASSET_ALLOWLIST = new Set([
    '/manifest.json',
    '/assets/banner.webp',
    '/assets/banner-800.webp',
    '/assets/banner-1100.jpg',
    '/assets/banner-blur.jpg',
    '/assets/icons/icon-192.png',
    '/assets/icons/icon-512.png',
    '/assets/icons/icon-512-maskable.png',
    '/assets/icons/apple-touch-icon.png'
]);
const PRECACHE = ['/index.html', OFFLINE_URL, ...ASSET_ALLOWLIST];

/* مسارات ممنوع لمس الكاش نهائيًا */
const DENY_PREFIXES = ['/admin', '/api', '/auth', '/login', '/logout', '/account', '/dashboard', '/functions', '/rest/v1', '/auth/v1'];

function isDenied(pathname) {
    return DENY_PREFIXES.some(function (p) {
        return pathname === p || pathname.indexOf(p + '/') === 0 || pathname.indexOf(p + '.') === 0;
    });
}

/* نقبل في الكاش الردود الناجحة فقط: 200، من نفس الأصل، ونوعها مطابق */
function isCacheable(response, expectedType) {
    if (!response) return false;
    if (!response.ok || response.status !== 200) return false;
    if (response.type !== 'basic') return false;
    const type = response.headers.get('content-type') || '';
    if (expectedType && type.toLowerCase().indexOf(expectedType) !== 0) return false;
    return true;
}

self.addEventListener('install', function (event) {
    event.waitUntil(
        caches.open(CACHE).then(function (cache) {
            return Promise.all(PRECACHE.map(function (url) {
                return fetch(new Request(url, { cache: 'reload' })).then(function (response) {
                    if (isCacheable(response)) return cache.put(url, response);
                }).catch(function () {});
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
    // أي طلب خارج الأصل (Supabase / الخطوط / CDN) لا نتدخّل فيه
    if (url.origin !== self.location.origin) return;

    const path = url.pathname;

    /* 1) التنقّل */
    if (request.mode === 'navigate') {
        // مسارات خاصة أو غير مسموحة: شبكة فقط، ولا تُخزَّن أبدًا
        if (isDenied(path) || !NAV_ALLOWLIST.has(path)) {
            event.respondWith(
                fetch(request).catch(function () { return caches.match(OFFLINE_URL); })
            );
            return;
        }
        event.respondWith(
            fetch(request).then(function (response) {
                if (isCacheable(response, 'text/html')) {
                    const copy = response.clone();
                    const key = path === '/' ? '/index.html' : path;
                    caches.open(CACHE).then(function (cache) { cache.put(key, copy); });
                }
                return response;
            }).catch(function () {
                return caches.match(request).then(function (hit) {
                    return hit || caches.match('/index.html') || caches.match(OFFLINE_URL);
                });
            })
        );
        return;
    }

    /* 2) الأصول الثابتة المسموحة فقط: كاش أولًا مع تحديث في الخلفية */
    if (ASSET_ALLOWLIST.has(path)) {
        event.respondWith(
            caches.match(request).then(function (hit) {
                const network = fetch(request).then(function (response) {
                    if (isCacheable(response)) {
                        const copy = response.clone();
                        caches.open(CACHE).then(function (cache) { cache.put(request, copy); });
                    }
                    return response;
                }).catch(function () { return hit; });
                return hit || network;
            })
        );
        return;
    }

    /* 3) أي شيء آخر: شبكة فقط بدون كاش */
});
