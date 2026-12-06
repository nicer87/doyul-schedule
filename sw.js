/*
 * 서비스워커 — 이 파일은 거의 고칠 일이 없어요.
 * 앱 파일은 '인터넷 우선'으로 받아서 올리면 바로 새 버전이 보이고,
 * 인터넷이 끊기면 저장해 둔 파일로 앱을 연다.
 * 구글 시트 저장 요청(POST)과 version.json 은 저장하지 않는다.
 */
var CACHE = 'doyul-app-v1';
var FONT_CACHE = 'doyul-font-v1';
var CORE = ['./', 'index.html', 'css/app.css', 'js/config.js', 'js/schema.js', 'js/store.js', 'js/app.js', 'js/pwa.js',
  'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(CORE); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE && k !== FONT_CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function timeout(ms) { return new Promise(function (_, rej) { setTimeout(function () { rej(new Error('timeout')); }, ms); }); }

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);

  if (url.origin === self.location.origin) {
    if (/\/version\.json$/.test(url.pathname)) return; // 항상 서버에서
    e.respondWith(
      Promise.race([fetch(req, { cache: 'no-cache' }), timeout(4000)]).then(function (res) {
        if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
        return res;
      }).catch(function () {
        return caches.match(req, { ignoreSearch: true }).then(function (hit) {
          return hit || (req.mode === 'navigate' ? caches.match('index.html') : Response.error());
        });
      })
    );
    return;
  }

  // 글꼴(Pretendard): 한 번 받으면 저장해 두고 씀
  if (url.hostname === 'cdn.jsdelivr.net') {
    e.respondWith(caches.open(FONT_CACHE).then(function (c) {
      return c.match(req).then(function (hit) {
        return hit || fetch(req).then(function (res) { if (res.ok || res.type === 'opaque') c.put(req, res.clone()); return res; });
      });
    }));
  }
});
