/*
 * 서비스워커 — 앱 파일 보관 담당.
 * - 앱 파일은 폰에 저장된 것만 써요(인터넷을 기다리지 않음 → 오프라인에서도 바로 열림).
 * - 게시 주소(GitHub 등)가 사라져도 저장된 파일로 계속 열려요.
 * - 업데이트는 오직 [기기 설정 → 최신 버전으로 새로고침]에서만 (js/pwa.js).
 *   이 파일이 바뀌어도 저장된 앱 파일은 바꾸지 않아요.
 * - 구글 시트 저장 요청(POST)은 저장하지 않아요.
 */
var CACHE = 'doyul-app';          // 이름을 바꾸지 마세요 (바꾸면 저장된 앱 파일을 잃어요)
var FONT_CACHE = 'doyul-font-v1';
var CORE = ["./", "index.html", "family3.css", "level-up.html", "css/app.css", "js/config.js", "js/apps.js", "js/ui.js", "js/schema.js", "js/store.js", "js/remote.js", "js/pwa.js", "js/perm-store.js", "js/app.js", "js/budget-store.js", "js/budget.js", "js/stock-store.js", "js/stock.js", "js/admin.js", "js/levelup.js", "js/shell.js", "js/notify.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/icon-512-maskable.png", "icons/apple-touch-icon.png", "version.json"]; // 새 파일을 만들면 여기와 version.json 의 files 에 같이 넣기
var OLD = ['doyul-app-v1', 'doyul-app-v2'];

function fill(c) {
  // 처음 설치할 때만 파일을 받아 둔다. 이미 있으면 건드리지 않는다.
  return c.match('index.html').then(function (hit) {
    if (hit) return;
    return Promise.all(CORE.map(function (p) {
      return fetch(p, { cache: 'no-store' }).then(function (r) { if (r.ok) return c.put(p, r); });
    }));
  });
}

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(fill).catch(function () { }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return OLD.indexOf(k) >= 0; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);

  if (url.origin === self.location.origin) {
    if (url.searchParams.has('u')) return; // 업데이트 버튼이 새 파일을 받을 때는 저장본을 거치지 않음
    e.respondWith(caches.open(CACHE).then(function (c) {
      return c.match(req, { ignoreSearch: true }).then(function (hit) {
        if (hit) return hit;
        if (req.mode === 'navigate') {
          return c.match('./').then(function (home) {
            return home || fetch(req);
          });
        }
        // 저장본에 없는 파일만 인터넷에서 받아 저장
        return fetch(req).then(function (res) { if (res && res.ok) c.put(req, res.clone()); return res; });
      });
    }).catch(function () { return Response.error(); }));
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
