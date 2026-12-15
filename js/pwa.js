/*
 * 앱 설치·업데이트 담당.
 * - 서비스워커 등록: 인터넷이 끊기거나 게시 주소가 사라져도 앱이 열리게
 * - 업데이트는 [기기 설정 → 최신 버전으로 새로고침]을 눌렀을 때만.
 *   새 파일을 모두 받아 본 뒤, 전부 정상일 때만 바꾼다. 하나라도 실패하면 지금 버전을 그대로 둔다.
 * - 받을 파일 목록은 version.json 의 files (없으면 아래 기본 목록)
 */
self.PWA = (function () {
  'use strict';
  var CACHE = 'doyul-app'; // sw.js 와 같은 이름
  var FILES = ['index.html', 'css/app.css', 'js/config.js', 'js/schema.js', 'js/store.js', 'js/app.js', 'js/pwa.js',
    'manifest.webmanifest', 'version.json', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'sw.js'];
  var loaded = null;

  function abs(p) { return new URL(p, location.href.split('#')[0]).href; }
  function get(p, ms) {
    var ac = self.AbortController ? new AbortController() : null;
    var t = ac ? setTimeout(function () { ac.abort(); }, ms || 15000) : null;
    return fetch(p + (p.indexOf('?') < 0 ? '?' : '&') + 'u=' + Date.now(), { cache: 'no-store', signal: ac ? ac.signal : undefined })
      .then(function (r) { if (t) clearTimeout(t); if (!r.ok) throw new Error(p + ' ' + r.status); return r; },
        function (e) { if (t) clearTimeout(t); throw e; });
  }

  // 지금 설치된 버전 (폰에 저장된 version.json)
  function showVersion() {
    return fetch('version.json').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
      .then(function (v) { if (v && v.version) { loaded = v.version; var el = document.getElementById('ver'); if (el) el.textContent = 'v' + loaded; var hs = document.getElementById('homeSet'); if (hs) hs.textContent = '기기 설정 · v' + loaded; } });
  }

  // 업데이트: 결과를 { ok, msg } 로 알려줌
  function update() {
    if (!('caches' in self)) { location.reload(); return Promise.resolve({ ok: true }); }
    var nv;
    return get('version.json', 10000).then(function (r) { return r.json(); }).then(function (v) {
      if (!v || !v.version) throw new Error('version');
      nv = v;
      var list = (Array.isArray(v.files) && v.files.length ? v.files : FILES).slice();
      if (list.indexOf('index.html') < 0) list.push('index.html');
      if (list.indexOf('version.json') < 0) list.push('version.json');
      return Promise.all(list.map(function (p) {
        return (p === 'version.json' ? Promise.resolve(new Response(JSON.stringify(nv), { headers: { 'Content-Type': 'application/json' } })) : get(p))
          .then(function (r) { return r.blob().then(function (b) { return { p: p, b: b, type: r.headers.get('Content-Type') || '' }; }); });
      }));
    }).then(function (got) {
      // 받은 index.html 이 정상 앱 화면인지 확인 (오류 페이지로 바꿔 끼우지 않게)
      var idx = got.filter(function (g) { return g.p === 'index.html'; })[0];
      return idx.b.text().then(function (t) {
        if (t.indexOf('js/app.js') < 0) throw new Error('index');
        return caches.open(CACHE).then(function (c) {
          return Promise.all(got.map(function (g) {
            var res = function () { return new Response(g.b, { headers: { 'Content-Type': g.type } }); };
            var jobs = [c.put(abs(g.p), res())];
            if (g.p === 'index.html') jobs.push(c.put(abs('./'), res()));
            return Promise.all(jobs);
          }));
        });
      });
    }).then(function () {
      var same = nv.version === loaded;
      if (navigator.serviceWorker) navigator.serviceWorker.getRegistration().then(function (r) { return r && r.update(); }).catch(function () { });
      return { ok: true, msg: same ? '이미 최신 버전이에요 (v' + nv.version + ')' : 'v' + nv.version + ' 로 업데이트했어요', reload: !same };
    }).catch(function () {
      return { ok: false, msg: '지금은 업데이트할 수 없어요. 지금 버전은 그대로 쓸 수 있어요' };
    });
  }

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () { }); });
  }
  showVersion();

  return { version: function () { return loaded; }, update: update, hardReload: function () { return update().then(function (r) { location.reload(); return r; }); } };
})();
