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

  /* ---------- 홈 화면에 추가 ----------
     안드로이드: 브라우저가 설치할 수 있다고 알려 주면(beforeinstallprompt) 버튼 하나로 설치.
     아이폰은 버튼으로 설치할 수 없어서 방법만 안내. 카카오톡 안의 창에서는 설치가 안 되므로 바깥 브라우저로 엶 */
  var ask = null, box = null, done = false;
  function standalone() { return (self.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; }
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); ask = e; draw(); });
  window.addEventListener('appinstalled', function () { done = true; ask = null; draw(); });
  function draw() {
    if (!box) return; var h = self.UI.h, ua = navigator.userAgent, ios = /iP(hone|ad|od)/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    box.textContent = '';
    if (standalone()) return;
    function btn(t, fn) { box.appendChild(h('button', { type: 'button', class: 'btn', text: t, onclick: fn })); }
    function tip(t) { box.appendChild(h('p', { text: t })); }
    if (done) tip('홈 화면에 추가했어요. 홈 화면의 우리가족 어플을 열어 주세요.');
    else if (/KAKAOTALK/i.test(ua)) btn('인터넷 앱으로 열기', function () { location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(location.href.split('#')[0]); });
    else if (ask) btn('홈 화면에 추가', function () { var a = ask; ask = null; a.prompt(); a.userChoice.then(function () { draw(); }); });
    else if (ios) tip('홈 화면에 추가하기: 사파리 공유 버튼 → 홈 화면에 추가. 코드는 추가한 앱을 열어서 넣어 주세요.');
    else if (/Android/.test(ua) || navigator.maxTouchPoints > 1) tip('홈 화면에 추가하기: 크롬 메뉴(점 세 개) → 홈 화면에 추가');
  }
  function installBox() { box = self.UI.h('div', { class: 'inst' }); draw(); return box; }
  /* 코드 화면용 업데이트 버튼 (기기 설정에 들어갈 수 없을 때도 새 버전을 받게) */
  function updateBtn() {
    return self.UI.h('button', { type: 'button', class: 'gupd', text: '최신 버전으로 새로고침', onclick: function () {
      var b = this; if (b.disabled) return; b.disabled = true; b.textContent = '확인하는 중…';
      update().then(function (r) { self.UI.toast(r.msg); if (r.ok && r.reload) setTimeout(function () { location.reload(); }, 900); else { b.disabled = false; b.textContent = '최신 버전으로 새로고침'; } });
    } });
  }

  return { installBox: installBox, updateBtn: updateBtn, version: function () { return loaded; }, update: update, hardReload: function () { return update().then(function (r) { location.reload(); return r; }); } };
})();
