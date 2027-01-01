/*
 * 앱 뼈대 — 메인 화면, 화면 이동(#schedule, #budget …), 첫 화면 설정.
 * 각 화면 맨 위의 [‹ 메인] 버튼(data-go="home")으로 메인에 돌아가요.
 * 휴대폰 뒤로가기도 메인으로 돌아가요.
 */
(function () {
  'use strict';
  var A = self.FAMILY_APPS, h = self.UI.h, toast = self.UI.toast;
  var KEY = 'fam.start';
  var can = self.Perm.can, VIEWS = ['home', 'admin'].concat(A.LIST.map(function (a) { return a.id; }));
  var TITLES = { home: A.TITLE, admin: '관리자 모드' };
  A.LIST.forEach(function (a) { TITLES[a.id] = a.name; });

  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function put(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }
  function startView() { var v = get(KEY); return v && v !== 'home' && find(v) && find(v).ready && can(v) ? v : 'home'; }
  function find(id) { return A.LIST.filter(function (a) { return a.id === id; })[0]; }

  /* ---------- 화면 이동 ---------- */
  var current = null;
  function show(id) {
    if (VIEWS.indexOf(id) < 0) id = 'home';
    if (!can(id)) { id = 'home'; if (!self.Perm.locked()) toast('이 기능은 쓸 수 없어요. 관리자에게 물어봐 주세요.'); try { history.replaceState(null, '', '#home'); } catch (e) { } }
    if (id !== 'levelup') self.LevelUp.close();
    self.UI.closeSheet();
    VIEWS.forEach(function (v) { var el = document.getElementById('view-' + v); if (el) el.hidden = v !== id; });
    document.title = id === 'home' ? A.TITLE : TITLES[id] + ' · ' + A.TITLE;
    if (current !== id) window.scrollTo(0, 0);
    current = id;
    if (id === 'home') renderHome();
    var hook = (self.ViewHooks || {})[id]; if (hook) hook(); self.Perm.checkGate();          // 각 화면이 열릴 때 할 일 (예: 가계부 잠금 확인)
  }
  function routeOf(hash) { var m = /^#\/?([a-z][a-z0-9-]*)$/.exec(hash || ''); return m ? m[1] : null; }
  function go(id) {
    var hash = '#' + id;
    if (location.hash !== hash) { try { history.pushState(null, '', hash); } catch (e) { location.hash = hash; return; } }
    show(id);
  }
  window.addEventListener('popstate', function () { show(routeOf(location.hash) || 'home'); });
  window.addEventListener('hashchange', function () { var r = routeOf(location.hash); if (r && r !== current) show(r); });
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-go]');
    if (b) { e.preventDefault(); go(b.getAttribute('data-go')); }
  });

  /* ---------- 메인 화면 ---------- */
  function icon(path, cls) {
    var s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor');
    s.setAttribute('stroke-width', '1.9'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
    s.innerHTML = path; if (cls) s.setAttribute('class', cls);
    return s;
  }
  function renderHome() {
    var d = new Date(), wd = '일월화수목금토'.charAt(d.getDay());
    document.getElementById('today').textContent = (d.getMonth() + 1) + '월 ' + d.getDate() + '일 ' + wd + '요일';
    var box = document.getElementById('apps'); box.textContent = '';
    var L = A.LIST.filter(function (a) { return can(a.id); });
    L.forEach(function (a) {
      box.appendChild(h('button', { type: 'button', class: 'tile' + (a.ready ? '' : ' soon'), style: '--c:' + a.color, 'data-go': a.id, 'aria-label': a.name },
        h('span', { class: 'ti' }, icon(a.icon)),
        h('b', { text: a.name }),
        h('small', { text: a.ready ? a.desc : '준비 중' })));
    });
    var adm = self.PermStore.isAdmin() && !self.Perm.viewing(), cnt = L.length + (adm ? 1 : 0);   // 관리자 기기에만 보이는 칸
    if (adm) box.appendChild(h('button', { type: 'button', class: 'tile', style: '--c:#1f2a44', 'data-go': 'admin' }, h('span', { class: 'ti' }, icon('<path d="M12 3l7 2.500v5.500c0 4.800-3 8.200-7 10-4-1.800-7-5.200-7-10V5.500z"/><path d="M9 12l2.200 2.200L15.200 10"/>')), h('b', { text: '관리자 모드' }), h('small', { text: '사용자와 기능 권한' })));
    document.getElementById('homeVer').textContent = '앱 버전 ' + A.VERSION;
    for (var i = cnt; i < (L.length === A.LIST.length ? A.SLOTS : 0); i++) {
      box.appendChild(h('div', { class: 'tile empty', 'aria-hidden': 'true' },
        h('span', { class: 'ti' }, icon('<path d="M12 6v12M6 12h12"/>')), h('small', { text: '추가 예정' })));
    }
    var sv = startView();
    document.getElementById('startBtn').textContent = '첫 화면: ' + (sv === 'home' ? '메인' : TITLES[sv]);
    var ver = document.getElementById('ver'), hs = document.getElementById('homeSet');
    if (hs) hs.textContent = '기기 설정' + (ver && ver.textContent ? ' · ' + ver.textContent : '');
  }

  /* ---------- 첫 화면 설정 ---------- */
  function openStart() {
    self.UI.sheet(function (box, close) {
      var cur = startView();
      box.appendChild(h('h3', { text: '첫 화면 설정' }));
      box.appendChild(h('p', { class: 'hint', style: 'margin:-6px 0 12px', text: '이 어플을 열면 가장 먼저 보일 화면을 골라요. 이 기기에만 적용돼요.' }));
      var opts = [{ id: 'home', name: '메인 화면', desc: '기능 목록' }].concat(A.LIST.filter(function (a) { return a.ready && can(a.id); }));
      var list = h('div', { class: 'opts', role: 'radiogroup' });
      opts.forEach(function (o) {
        list.appendChild(h('button', { type: 'button', role: 'radio', 'aria-checked': String(o.id === cur), class: 'opt' + (o.id === cur ? ' on' : ''),
          onclick: function () {
            put(KEY, o.id); renderHome(); close();
            toast('첫 화면을 ' + (o.id === 'home' ? '메인' : o.name) + '(으)로 정했어요');
          } },
          h('span', { class: 'dot' }), h('span', null, h('b', { text: o.name }), h('small', { text: o.desc }))));
      });
      box.appendChild(list);
      box.appendChild(h('div', { class: 'acts', style: 'margin-top:14px' }, h('span', { class: 'sp' }),
        h('button', { type: 'button', class: 'btn', text: '닫기', onclick: close })));
    });
  }
  document.getElementById('startBtn').addEventListener('click', openStart);
  // 메인에서도 기기 설정(이름·초대 링크·최신 버전으로 새로고침)을 열 수 있게: 시간표 화면의 같은 버튼을 대신 누름
  var homeSet = document.getElementById('homeSet');
  if (homeSet) homeSet.addEventListener('click', function () { var b = document.getElementById('setBtn'); if (b) b.click(); });

  /* ---------- 시작 ---------- */
  self.Shell = { go: go, show: show, current: function () { return current; } };
  var first = routeOf(location.hash);
  if (/^#join=/.test(location.hash)) show('schedule');          // 초대 링크로 들어오면 시간표
  else if (first) show(first);                                   // 주소에 화면이 있으면 그 화면
  else {
    var sv = startView();
    if (sv !== 'home') {
      try { history.replaceState(null, '', '#home'); history.pushState(null, '', '#' + sv); } catch (e) { } // 뒤로가기 → 메인
    }
    show(sv);
  }

})();
