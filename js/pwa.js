/*
 * 앱 설치·업데이트 담당.
 * - 서비스워커 등록: 인터넷이 끊겨도 앱이 열리게
 * - 새 버전 알림: version.json 의 version 이 바뀌면 화면 위에 "새 버전이 있어요" 표시
 */
self.PWA = (function () {
  'use strict';
  var loaded = null, bannerShown = false;

  function fetchVersion() {
    return fetch('version.json?t=' + Date.now(), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }

  function hardReload() {
    var jobs = [];
    if ('caches' in self) jobs.push(caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return caches.delete(k); })); }));
    if (navigator.serviceWorker) jobs.push(navigator.serviceWorker.getRegistration().then(function (r) { return r && r.update(); }));
    Promise.all(jobs).catch(function () { }).then(function () { location.reload(); });
  }

  function showBanner(v) {
    if (bannerShown) return; bannerShown = true;
    var el = document.createElement('div');
    el.className = 'upd'; el.setAttribute('role', 'status');
    var t = document.createElement('span');
    t.textContent = '새 버전이 있어요' + (v && v.notes ? ' · ' + String(v.notes).slice(0, 40) : '');
    var b = document.createElement('button');
    b.type = 'button'; b.textContent = '새로고침';
    b.addEventListener('click', hardReload);
    el.appendChild(t); el.appendChild(b);
    document.body.appendChild(el);
  }

  function check() {
    fetchVersion().then(function (v) {
      if (!v || !v.version) return;
      if (!loaded) { loaded = v.version; var el = document.getElementById('ver'); if (el) el.textContent = 'v' + loaded; return; }
      if (v.version !== loaded) showBanner(v);
    });
  }

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () { }); });
  }
  check();
  setInterval(function () { if (document.visibilityState === 'visible') check(); }, 10 * 60 * 1000);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') check(); });

  return { version: function () { return loaded; }, hardReload: hardReload, check: check };
})();
