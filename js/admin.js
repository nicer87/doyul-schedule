/* js/admin.js */
/*
 * 사용 권한과 관리자 모드 (SEA TRIAL MATE 관리자 모드와 같은 흐름).
 *  Perm.can(id) : 이 기기에서 그 기능을 쓸 수 있나 → 메인 타일·첫 화면·주소 이동이 모두 이 함수만 봄
 *  기능 목록은 js/apps.js 의 LIST 를 그대로 씀. 새 기능을 넣으면 여기에도 저절로 나타남
 *  권한을 빼면 메뉴만 숨고 기록은 그대로 남아요
 */
(function () {
  'use strict';
  var A = self.FAMILY_APPS, T = self.PermStore, h = self.UI.h, toast = self.UI.toast;
  var root = document.getElementById('adminRoot'), st = { page: 'home', code: '', msg: '', find: '', feat: '*' }, view = null;
  var FT = A.LIST.filter(function (a) { return a.ready; });
  var MSG = { bad_pw: '비밀번호가 맞지 않아요.', wait: '여러 번 틀려서 잠시 막혔어요. 10분 뒤에 다시 해 주세요.', none: '없는 코드예요. 다시 확인해 주세요.', off: '사용이 끊긴 코드예요. 관리자에게 물어봐 주세요.', full: '다른 기기에서 쓰는 코드예요. 기기를 바꿨으면 관리자에게 알려 주세요.', auth: '관리자 등록이 풀렸어요. 비밀번호를 다시 넣어 주세요.' };
  Object.assign(MSG, { old: '구글 시트에 새 코드(Family3.gs)가 아직 없어요. 설치 안내의 구글 시트 순서를 먼저 해 주세요.', network: '인터넷에 연결한 뒤 다시 해 주세요.', bad_family: '가족 코드가 맞지 않아요.', busy: '잠시 뒤 다시 해 주세요.', exists: '다른 폰에서 먼저 비밀번호를 정했어요. 그 비밀번호를 넣어 주세요.', last: '마지막 관리자 기기라서 풀 수 없어요.', many: '사용자는 20명까지 만들 수 있어요.' });
  var legacy = function () { return !!(T.legacy && T.legacy()); };   // 권한을 켜기 전부터 쓰던 기기(시트 버전만)
  function say(e) { return MSG[e && e.code] || '잠시 뒤 다시 해 주세요.'; }
  /* 상세 권한: 'levelup' 은 전체, 'levelup:child' 는 도율이만 */
  function at(f, id) { for (var i = 0; i < f.length; i++) if (f[i].split(':')[0] === id) return i; return -1; }
  function has(f, id) { return f === '*' || at(f, id) >= 0; }
  function lev(f, id) { return f === '*' ? '' : ((f[at(f, id)] || '').split(':')[1] || ''); }
  function level(id) { if (view) return lev(view.feat, id); if (T.isAdmin()) return ''; var m = T.me(); return m && !m.bad ? lev(m.feat, id) : ''; }
  function fname(f) { return f === '*' ? '모든 기능' : FT.filter(function (a) { return has(f, a.id); }).map(function (a) { var l = a.levels && a.levels.filter(function (x) { return x.id === lev(f, a.id); })[0]; return a.name + (l ? '(' + l.name + ')' : ''); }).join(', ') || '없음'; }

  /* ---------- 권한 판단 ---------- */
  function can(id) {
    if (id === 'home') return true;
    if (id === 'admin') return door();
    if (view) return has(view.feat, id);
    if (T.isAdmin() || legacy()) return true;
    var m = T.me();   // 코드가 없는 기기는 아무 기능도 못 씀(코드 입력 화면만 나옴)
    return !!m && !m.bad && has(m.feat, id);
  }
  /* 관리자 모드로 가는 길: 관리자 기기(메인의 칸), 코드 입력 화면(앱 버전 5번).
     코드로 쓰는 중인 기기는 메인에서 못 들어감. 비밀번호를 아직 아무도 안 정했을 때만 메인에서도 열림(처음 한 번 정해야 하므로).
     시험판은 기기가 하나라 길이 막히면 되돌릴 수 없어서 그대로 둠 */
  function door() { return T.isTest || T.isAdmin() || legacy() || !!locked(); }
  /* 아이 폰: 상세 권한이 하나라도 '도율이만'인 코드로 쓰는 기기. 비밀번호를 알아도 관리자 모드에 못 들어감(비밀번호 칸 자체가 없음).
     풀려면 부모님 관리자 기기에서 그 사용자의 기능을 바꿔야 함 */
  function kid() { var m = T.me(); return !T.isAdmin() && !!m && Array.isArray(m.feat) && m.feat.some(function (f) { return f.split(':')[1] === 'child'; }); }
  function locked() { if (view || T.isAdmin() || legacy()) return ''; var m = T.me(); return !m ? 'need' : m.bad || ''; }

  /* ---------- 코드 입력 화면 ---------- */
  var gate = null;
  function cleanCode(s) { s = s.toUpperCase(); var f = s.match(/[A-Z0-9]{4}-[A-Z0-9]{4}/); return f ? f[0] : s.replace(/[^A-Z0-9]/g, '').replace(/^(.{4})/, '$1-').slice(0, 9); }
  function codeForm(done) {
    var inp = h('input', { class: 'in code', type: 'text', autocapitalize: 'characters', autocomplete: 'off', placeholder: 'XXXX-XXXX', 'aria-label': '코드' }), err = h('div', { class: 'err', role: 'alert' });
    return h('form', { novalidate: true, onsubmit: function (e) {
      e.preventDefault(); var c = cleanCode(inp.value), raw = inp.value.trim(); if (T.legacy && !T.hasPw() && c.length !== 9 && /^[A-Za-z0-9]{4,20}$/.test(raw)) { self.Store.join(raw, null).then(function () { done({ name: '가족' }); }, function (x) { err.textContent = x && x.code === 'bad_code' ? MSG.none : say(x); }); return; }   // 권한을 켜기 전이면 가족 코드도 받음
      if (c.length !== 9) { err.textContent = '코드는 8자리예요.'; return; }
      inp.value = c; T.activate(c).then(done, function (x) { err.textContent = say(x); });
    } }, h('div', { class: 'fld' }, inp), err, h('button', { type: 'submit', class: 'btn pri', style: 'width:100%', text: '시작하기' }));
  }
  function logo() { var l = document.querySelector('.homehd .logo').cloneNode(true); return l; }
  function checkGate() {
    var w = location.hash === '#admin' ? '' : locked();
    if (gate) { gate.remove(); gate = null; }
    if (!w) return;
    gate = h('div', { class: 'gate' }, h('div', { class: 'card first' }, logo(), h('h2', { text: A.TITLE }), h('p', { text: w === 'need' ? '받은 코드를 넣어 주세요. 처음 한 번만 넣으면 돼요.' : MSG[w] }),
      codeForm(function (u) { toast(u.name + '님, 반가워요!'); self.Shell.show('home'); }),
      self.PWA && self.PWA.installBox ? self.PWA.installBox() : null,
      self.PWA && self.PWA.updateBtn ? self.PWA.updateBtn() : null,
      h('p', { class: 'appver', 'data-ver': '', text: '앱 버전 ' + A.VERSION })));
    document.body.appendChild(gate);
  }

  /* ---------- 다른 사용자 화면으로 보기 ---------- */
  var bar = null;
  function setView(u) {
    view = u; if (bar) { bar.remove(); bar = null; }
    document.body.classList.toggle('viewas', !!u);
    if (u) { bar = h('div', { class: 'vbar', role: 'status' }, h('span', { text: u.name + ' 화면으로 보는 중' }), h('button', { type: 'button', text: '끝내기', onclick: function () { var c = u.code; setView(null); st.page = 'user'; st.code = c; self.Shell.go('admin'); } })); document.body.appendChild(bar); self.Shell.go('home'); }
  }

  /* ---------- 관리자 화면 ---------- */
  function go(p, o) { Object.assign(st, { msg: '' }, o || {}, { page: p }); render(); window.scrollTo(0, 0); }
  function msg() { return h('p', { class: 'ad-msg', role: 'status', text: st.msg }); }
  function head(t, back) { return h('header', { class: 'ad-hd' }, back ? h('button', { type: 'button', class: 'back', onclick: function () { go(back); }, text: '‹ 뒤로' }) : h('button', { type: 'button', class: 'back', 'data-go': 'home', text: '‹ 메인' }), h('h1', { text: t })); }
  function pwIn(label, ac) { var i = h('input', { class: 'in', type: 'password', autocomplete: ac || 'off', maxLength: 60 }); return { el: h('label', { class: 'fld', style: 'display:block' }, h('span', { class: 'lb', text: label }), i), i: i }; }
  function act(p, then) { p.then(then, function (e) { if (e && e.code === 'auth') { go('in', { msg: say(e) }); return; } st.msg = say(e); render(); }); }
  function pickFeat() {
    var box = h('div', { class: 'ad-fs' });
    function btn(on, name, sub, fn) { return h('button', { type: 'button', class: 'ad-f' + (on ? ' on' : ''), 'aria-pressed': String(on), onclick: fn }, h('i', { 'aria-hidden': 'true' }), h('span', null, h('b', { text: name }), sub ? h('small', { text: sub }) : null)); }
    function draw() {
      box.textContent = '';
      box.appendChild(btn(st.feat === '*', '모든 기능', '앞으로 새로 생기는 기능도 함께', function () { st.feat = st.feat === '*' ? [] : '*'; draw(); }));
      FT.forEach(function (a) { box.appendChild(btn(has(st.feat, a.id), a.name, '', function () {
        var l = st.feat === '*' ? FT.map(function (x) { return x.id; }) : st.feat.slice(), i = at(l, a.id); if (i >= 0) l.splice(i, 1); else l.push(a.id); st.feat = l; draw();
      })); });
      FT.forEach(function (a) { if (!a.levels || !has(st.feat, a.id)) return;
        box.appendChild(h('div', { class: 'ad-lv' }, h('span', { class: 'lb', text: a.name + ' 상세 권한' }), h('div', { class: 'opts', role: 'radiogroup' }, a.levels.map(function (x) { var on = lev(st.feat, a.id) === x.id;
          return h('button', { type: 'button', role: 'radio', 'aria-checked': String(on), class: 'opt' + (on ? ' on' : ''), onclick: function () {
            var l = st.feat === '*' ? FT.map(function (q) { return q.id; }) : st.feat.slice(); l[at(l, a.id)] = a.id + (x.id ? ':' + x.id : ''); st.feat = st.feat === '*' && !x.id ? '*' : l; draw();
          } }, h('span', { class: 'dot' }), h('span', null, h('b', { text: x.name }), h('small', { text: x.desc }))); }))));
      });
    }
    draw(); return h('div', { class: 'fld' }, h('span', { class: 'lb', text: '쓸 수 있는 기능' }), box);
  }
  function forever() { return h('div', { class: 'ad-row' }, h('span', { text: '사용 기한' }), h('b', { text: '영구' })); }
  function badge(u) { return h('i', { class: 'ad-bg' + (u.st === 'off' ? ' off' : ''), text: u.st === 'off' ? '끊음' : '사용 중' }); }
  function twice(b, ask, fn) { if (b.dataset.arm) { fn(); return; } b.dataset.arm = 1; var t = b.textContent; b.textContent = ask; setTimeout(function () { if (b.isConnected) { delete b.dataset.arm; b.textContent = t; } }, 4000); }
  function card() { var c = h('div', { class: 'panel ad-card' }); Array.prototype.slice.call(arguments).forEach(function (x) { if (x) c.appendChild(x); }); return c; }
  var ICON = { add: '<path d="M12 5v14M5 12h14"/>', list: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.5-4 3-6 6.5-6s6 2 6.5 6M16 5a3.5 3.5 0 0 1 0 6.500M18 14.500c2 .8 3.200 2.700 3.500 5.500"/>', phone: '<rect x="7" y="2.500" width="10" height="19" rx="2.500"/><path d="M11 18.500h2"/>', lock: '<rect x="4.500" y="10.500" width="15" height="10" rx="2.500"/><path d="M8 10.500V7.500a4 4 0 0 1 8 0v3"/>' };
  function item(ic, name, sub, fn) { var s = h('span', { class: 'ad-ic', 'aria-hidden': 'true' }); s.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + ICON[ic] + '</svg>'; return h('button', { type: 'button', class: 'panel ad-it', onclick: fn }, s, h('span', { class: 'ad-tx' }, h('b', { text: name }), h('small', { text: sub })), h('em', { text: '›', 'aria-hidden': 'true' })); }

  var PAGE = {
    wait: function (b) {
      b.appendChild(head('관리자 모드'));
      b.appendChild(card(h('p', { class: 'ad-ln', text: '승인을 기다리고 있어요. 이미 등록된 관리자 폰에서 관리자 모드 > 관리자 기기 > 승인을 눌러 주세요.' }),
        h('button', { type: 'button', class: 'btn pri ad-w', text: '승인됐는지 확인', onclick: function () { T.refresh().then(function () { if (!T.isAdmin()) toast('아직 승인 전이에요'); render(); }); } })));
    },
    kid: function (b) {
      b.appendChild(head('관리자 모드'));
      b.appendChild(card(h('p', { class: 'ad-ln', text: '이 폰에서는 관리자 모드를 쓸 수 없어요. 부모님 폰에서 열어 주세요.' })));
      // 시험판은 기록이 이 기기에만 있어서 다른 폰으로 풀 수 없음 → 시험용 출구만 남김
      if (T.isTest) b.appendChild(h('button', { type: 'button', class: 'btn ad-w', text: '시험판 전용: 비밀번호로 들어가기', onclick: function () { st.test = true; render(); } }));
    },
    in: function (b) {
      var first = !T.hasPw(), p = pwIn(first ? '새 비밀번호 (8자 이상)' : '비밀번호'), q = first ? pwIn('한 번 더') : null, fam = first && T.needFam && T.needFam() ? h('input', { class: 'in', type: 'text', autocomplete: 'off', autocapitalize: 'characters', maxLength: 20 }) : null;
      b.appendChild(head('관리자 모드'));
      b.appendChild(card(first ? h('p', { class: 'ad-ln', text: '관리자 비밀번호를 정해 주세요. 이 기기가 관리자 기기로 등록되고, 다음부터는 비밀번호 없이 들어와요.' }) : null,
        h('form', { novalidate: true, onsubmit: function (e) {
          e.preventDefault(); var v = p.i.value;
          if (first && v.length < 8) { m.textContent = '8자 이상으로 정해 주세요.'; return; }
          if (first && v !== q.i.value) { m.textContent = '두 비밀번호가 달라요.'; return; }
          go0.disabled = true; (first ? T.firstPw(v, fam && fam.value) : T.login(v)).then(function () { if (!T.isAdmin()) { render(); return; } go('home', { msg: '이 기기를 관리자 기기로 등록했어요.' }); }, function (x) { go0.disabled = false; m.textContent = say(x); });
        } }, fam && h('label', { class: 'fld', style: 'display:block' }, h('span', { class: 'lb', text: '가족 코드 (구글 시트 설정 탭 B1)' }), fam), p.el, q && q.el, h('button', { type: 'submit', class: 'btn pri ad-w', text: first ? '정하기' : '들어가기' }))));
      var go0 = b.querySelector('.pri'), m = msg(); b.appendChild(m); p.i.focus({ preventScroll: true });
    },
    home: function (b) {
      var U = T.users(), on = U.filter(function (u) { return u.st !== 'off'; }).length, off = U.length - on;
      b.appendChild(head('관리자 모드')); b.appendChild(msg());
      b.appendChild(h('div', { class: 'ad-mn' },
        item('add', '새 사용자 만들기', '이름과 쓸 수 있는 기능 정하기', function () { go('new', { feat: '*' }); }),
        item('list', '사용자 목록', U.length ? '사용 중 ' + on + '명' + (off ? ', 끊음 ' + off + '명' : '') : '아직 없어요', function () { go('list', { find: '' }); }),
        item('phone', '관리자 기기', '등록된 기기 ' + T.adminCount() + '대 (이 기기 포함)' + (T.asks && T.asks().length ? ' · 승인 기다림 ' + T.asks().length : ''), function () { go('dev'); }),
        item('lock', '비밀번호 바꾸기', '8자 이상', function () { go('pw'); })));
      if (T.isTest) b.appendChild(h('p', { class: 'ad-ln', text: '지금은 시험판이라 사용자와 권한도 이 기기에만 저장돼요. 구글 시트에 연결하면 가족 폰에 함께 적용돼요.' }));
    },
    new: function (b) {
      var n = h('input', { class: 'in', type: 'text', maxLength: 20, placeholder: '예) 엄마', autocomplete: 'off' });
      b.appendChild(head('새 사용자 만들기', 'home'));
      b.appendChild(card(h('label', { class: 'fld', style: 'display:block' }, h('span', { class: 'lb', text: '이름' }), n), forever(), pickFeat()));
      b.appendChild(h('button', { type: 'button', class: 'btn pri ad-w', text: '코드 만들기', onclick: function () {
        if (!n.value.trim()) { toast('이름을 넣어 주세요'); n.focus(); return; } if (st.feat !== '*' && !st.feat.length) { toast('기능을 하나 이상 골라 주세요'); return; }
        act(T.create(n.value.trim(), st.feat), function (u) { go('user', { code: u.code, msg: '코드를 만들었어요.' }); });
      } }));
    },
    list: function (b) {
      var U = T.users(), box = h('div', { class: 'ad-mn' }); b.appendChild(head('사용자 목록', 'home')); b.appendChild(msg());
      function draw() {
        box.textContent = ''; var q = st.find.trim().toUpperCase();
        [['ok', '사용 중'], ['off', '끊음']].forEach(function (g) {
          var l = U.filter(function (u) { return u.st === g[0] && (!q || (u.name + u.code).toUpperCase().indexOf(q) >= 0); }); if (!l.length) return;
          box.appendChild(h('h2', { class: 'ad-h2', text: g[1] + ' ' + l.length + '명' }));
          l.forEach(function (u) { box.appendChild(h('button', { type: 'button', class: 'panel ad-it u', onclick: function () { go('user', { code: u.code }); } }, h('span', { class: 'ad-tx' }, h('b', { text: u.name }), h('small', { text: fname(u.feat) })), badge(u), h('em', { text: '›', 'aria-hidden': 'true' }))); });
        });
        if (!box.firstChild) box.appendChild(h('p', { class: 'ad-ln', text: U.length ? '찾는 사용자가 없어요.' : '아직 만든 사용자가 없어요.' }));
      }
      if (U.length > 6) b.appendChild(h('input', { class: 'in', type: 'search', placeholder: '이름, 코드 찾기', 'aria-label': '이름, 코드 찾기', style: 'margin-bottom:10px', oninput: function () { st.find = this.value; draw(); } }));
      draw(); b.appendChild(box);
    },
    user: function (b) {
      var u = T.users().filter(function (x) { return x.code === st.code; })[0]; if (!u) { go('list'); return; }
      function row(k, v) { return h('div', { class: 'ad-row' }, h('span', { text: k }), v.nodeType ? v : h('b', { text: v })); }
      b.appendChild(head(u.name, 'list')); b.appendChild(msg());
      b.appendChild(card(row('코드', u.code), row('상태', badge(u)), forever(), row('기능', fname(u.feat)), row('기기', u.dev ? '등록됨' : '아직 등록 안 됨')));
      b.appendChild(h('div', { class: 'ad-two' },
        h('button', { type: 'button', class: 'btn', text: '기능 바꾸기', onclick: function () { go('feat', { feat: u.feat === '*' ? '*' : u.feat.slice() }); } }),
        h('button', { type: 'button', class: 'btn', text: '이 사용자 화면 보기', onclick: function () { setView(u); } }),
        h('button', { type: 'button', class: 'btn', text: '기기 변경 허용', onclick: function () { var x = this; twice(x, '한 번 더 누르면 풀어요', function () { act(T.resetDev(u.code), function () { go('user', { msg: '등록을 풀었어요. 새 기기에서 같은 코드를 넣으면 돼요.' }); }); }); } }),
        u.st === 'off' ? h('button', { type: 'button', class: 'btn', text: '다시 켜기', onclick: function () { act(T.edit(u.code, { st: 'ok' }), function () { go('user', { msg: '다시 켰어요.' }); }); } })
          : h('button', { type: 'button', class: 'btn dng', text: '사용 끊기', onclick: function () { var x = this; twice(x, '한 번 더 누르면 끊어요', function () { act(T.edit(u.code, { st: 'off' }), function () { go('user', { msg: '끊었어요. 기록은 그대로 남아 있어요.' }); }); }); } }),
        u.st === 'off' ? h('button', { type: 'button', class: 'btn dng ad-full', text: '목록에서 삭제', onclick: function () { var x = this; twice(x, '한 번 더 누르면 지워요', function () { act(T.remove(u.code), function () { go('list', { msg: u.name + '을(를) 목록에서 지웠어요.' }); }); }); } }) : null));
      var t = h('textarea', { class: 'in', readOnly: true, rows: T.isTest ? 7 : 11, 'aria-label': '보낼 메시지', value: '[' + A.TITLE + ']\n' + (T.isTest ? '' : '앱 주소: ' + location.origin + location.pathname.replace(/index\.html$/, '') + '\n') + u.name + '님 코드: ' + u.code + '\n사용 기한: 영구\n쓸 수 있는 기능: ' + fname(u.feat) + (T.isTest ? '\n앱을 열고 처음 한 번만 코드를 넣어 주세요.' : '\n\n주소를 열어 홈 화면에 추가한 다음, 그 앱을 열고 코드를 넣어 주세요. 코드는 처음 한 번만 넣으면 돼요.\n이미 쓰고 있으면 기기 설정에서 최신 버전으로 새로고침한 뒤 코드를 넣어 주세요.') });
      b.appendChild(card(h('span', { class: 'ad-lb', text: '보낼 메시지' }), t, h('button', { type: 'button', class: 'btn pri ad-w', text: '메시지 복사', onclick: function () {
        var bad = function () { t.focus(); t.select(); toast('글을 길게 눌러 복사해 주세요'); }; try { navigator.clipboard.writeText(t.value).then(function () { toast('복사했어요'); }, bad); } catch (e) { bad(); }
      } })));
    },
    feat: function (b) {
      var u = T.users().filter(function (x) { return x.code === st.code; })[0]; if (!u) { go('list'); return; }
      b.appendChild(head('기능 바꾸기', 'user')); b.appendChild(card(h('p', { class: 'ad-ln', text: u.name + '님이 쓸 기능을 골라 주세요. 기능을 빼도 기록은 지워지지 않아요.' }), pickFeat()));
      b.appendChild(h('button', { type: 'button', class: 'btn pri ad-w', text: '바꾸기', onclick: function () { if (st.feat !== '*' && !st.feat.length) { toast('기능을 하나 이상 골라 주세요'); return; } act(T.edit(u.code, { feat: st.feat }), function () { go('user', { msg: '바꿨어요.' }); }); } }));
    },
    dev: function (b) {
      b.appendChild(head('관리자 기기', 'home')); b.appendChild(msg()); (T.asks ? T.asks() : []).forEach(function (p) { b.appendChild(card(h('p', { class: 'ad-ln', text: (p.name || '새 기기') + '에서 관리자 등록을 요청했어요 (' + p.at + '). 직접 요청한 것이 아니면 거절하고 비밀번호를 바꿔 주세요.' }), h('div', { class: 'ad-two' }, h('button', { type: 'button', class: 'btn pri', text: '승인', onclick: function () { act(T.approve(p.id), function () { go('dev', { msg: '승인했어요.' }); }); } }), h('button', { type: 'button', class: 'btn dng', text: '거절', onclick: function () { act(T.deny(p.id), function () { go('dev', { msg: '거절했어요.' }); }); } })))); }); b.appendChild(card(h('div', { class: 'ad-row' }, h('span', { text: '등록된 기기' }), h('b', { text: T.adminCount() + '대 (이 기기 포함)' })), forever(), h('div', { class: 'ad-row' }, h('span', { text: '기능' }), h('b', { text: '모든 기능' }))));
      b.appendChild(h('button', { type: 'button', class: 'btn dng ad-w', text: '이 기기의 관리자 등록 풀기', onclick: function () { twice(this, '한 번 더 누르면 풀어요', function () { T.leave().then(function () { go('in', { msg: '풀었어요. 다시 들어오려면 비밀번호가 필요해요.' }); }, function (e) { toast(say(e)); }); }); } }));
    },
    pw: function (b) {
      var o = pwIn('지금 비밀번호'), n = pwIn('새 비밀번호 (8자 이상)'), m = pwIn('한 번 더'); b.appendChild(head('비밀번호 바꾸기', 'home')); b.appendChild(msg());
      b.appendChild(card(o.el, n.el, m.el)); b.appendChild(h('button', { type: 'button', class: 'btn pri ad-w', text: '바꾸기', onclick: function () {
        if (n.i.value.length < 8) { toast('8자 이상으로 정해 주세요'); return; } if (n.i.value !== m.i.value) { toast('두 비밀번호가 달라요'); return; }
        T.changePw(o.i.value, n.i.value).then(function () { go('home', { msg: '비밀번호를 바꿨어요. 다른 관리자 기기는 등록이 풀렸어요.' }); }, function (e) { toast(say(e)); });
      } }));
    }
  };
  function render() { if (!T.isAdmin()) st.page = kid() && !(T.isTest && st.test) ? 'kid' : T.pending && T.pending() ? 'wait' : 'in'; else { st.test = false; if (st.page === 'in' || st.page === 'kid' || st.page === 'wait') st.page = 'home'; } root.textContent = ''; PAGE[st.page](root); }

  /* 기기 설정 창에 들어가는 '내 사용 권한' */
  function mine() {
    var m = T.me(), adm = T.isAdmin();
    var box = h('div', { class: 'fld' }, h('span', { class: 'lb', text: '내 사용 권한' }), h('p', { class: 'hint', style: 'font-size:13.5px', text: adm ? '관리자 기기 · 영구 · 모든 기능' : m && !m.bad ? m.name + ' · 영구 · ' + fname(m.feat) : legacy() ? '가족 모두 · 모든 기능' : '코드가 필요해요' }));
    if (!adm && !(m && !m.bad) && !legacy()) { var d = h('details', { class: 'help' }, h('summary', { text: '받은 코드 넣기' })); d.appendChild(codeForm(function (u) { self.UI.closeSheet(); toast(u.name + '님 권한으로 바꿨어요'); self.Shell.show('home'); })); box.appendChild(d); }
    return box;
  }
  /* 숨은 관리자 단추: 코드 입력 화면의 '앱 버전' 글자를 5번 이어서 누름. 들어갈 수 있는지는 door() 가 정함 */
  var n = 0, last = 0;
  function onVer(e) { return e.target.closest && e.target.closest('[data-ver]'); }
  function hit() { var now = Date.now(); n = now - last < 1200 ? n + 1 : 1; last = now; if (n >= 5) { n = 0; if (door()) self.Shell.go('admin'); } }
  var sx = 0, sy = 0;
  document.addEventListener('touchstart', function (e) { var t = e.touches[0]; sx = t.clientX; sy = t.clientY; }, { passive: true });
  /* 아이폰은 두 번 누르면 확대하므로, 이 글자 위에서는 손을 뗄 때 바로 세고 확대를 막음(화면을 미는 동작은 빼고) */
  document.addEventListener('touchend', function (e) {
    if (!onVer(e)) return; var t = e.changedTouches[0]; if (Math.abs(t.clientX - sx) > 12 || Math.abs(t.clientY - sy) > 12) return;
    if (e.cancelable) e.preventDefault(); hit();
  }, { passive: false });
  document.addEventListener('click', function (e) { if (onVer(e)) hit(); });
  self.ViewHooks = self.ViewHooks || {};
  self.ViewHooks.admin = function () { st.test = false; if (view) setView(null); if (st.page !== 'user') st.page = 'home'; render(); if (T.refresh) T.refresh(); };
  /* 시트에서 권한이 바뀌면 바로 반영 */
  if (T.onChange) T.onChange(function () { var c = self.Shell && self.Shell.current(); if (!c) return; if (c === 'admin') { if (['home', 'dev', 'in', 'wait', 'kid'].indexOf(st.page) >= 0 && !root.querySelector('input:focus')) render(); return; } checkGate(); if (!locked() && (c === 'home' || !can(c))) self.Shell.show('home'); });
  self.Perm = { on: function () { return !T.isTest && !legacy(); }, can: can, level: level, locked: locked, checkGate: checkGate, mine: mine, viewing: function () { return view; } };
})();
