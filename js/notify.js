/*
 * 부모님 폰 팝업: 도율이가 미션을 했거나 쿠폰을 쓰고 싶다고 하면, 앱 어느 화면에 있든 위쪽에 알려 줌.
 *  - LEVEL UP 을 '도율이 + 부모님' 권한으로 쓰는 기기에서만. 도율이 폰에는 안 뜸
 *  - 앱이 화면에 보일 때만 EVERY 마다 시트를 확인 (바뀐 것만 받음). 앱을 닫아 두면 안 뜸
 *  - 여기서 쓰는 열쇠는 fam.notify 하나. LEVEL UP 기록은 읽거나 바꾸지 않음
 */
self.Notify = (function () {
  'use strict';
  var EVERY = 12000, K = 'fam.notify', S = { ep: '', rev: 0, t: '', asks: {} }, h = self.UI.h, el = null, closed = {}, busy = false, tm = 0, fail = 0;
  try { Object.assign(S, JSON.parse(localStorage.getItem(K)) || {}); } catch (e) { }
  function on() { return !!self.PermStore.token() && !self.Perm.viewing() && self.Perm.can('levelup') && self.Perm.level('levelup') !== 'child'; }
  function lu() { var f = document.querySelector('#luBox iframe'), w = f && f.contentWindow; try { return w && w.UI && w.Store && w.Store.ready ? w : null; } catch (e) { return null; } }

  function take(r) {
    if (r.full) S.asks = {};
    (r.d || []).forEach(function (e) {
      if (!/^(logs|wallet)\//.test(e[0])) return;
      var v = e[1]; if (v && v.status === 'ask') S.asks[e[0]] = { title: String(v.title || '').slice(0, 40), at: v.askTs || v.ts || 0 }; else delete S.asks[e[0]];
    });
    S.ep = r.ep; S.rev = r.rev; try { localStorage.setItem(K, JSON.stringify(S)); } catch (e) { }
    draw();
  }
  function check() {
    clearTimeout(tm); if (document.hidden) return; if (!on()) { hide(); plan(); return; } if (busy) return;
    var t = self.PermStore.token(); if (S.t !== t) { S.t = t; S.ep = ''; S.rev = 0; }
    busy = true;
    self.Store.api({ action: 'lu.sync', t: t, ep: S.ep, since: S.rev, w: [] }).then(function (r) { busy = false; fail = 0; take(r); plan(); }, function () { busy = false; fail++; plan(); });
  }
  function plan() { clearTimeout(tm); tm = setTimeout(check, Math.min(120000, EVERY * Math.pow(2, Math.min(fail, 4)))); }

  function beep() {
    if (navigator.vibrate) try { navigator.vibrate([120, 70, 120]); } catch (e) { }
    try { var C = self.AudioContext || self.webkitAudioContext, c = beep.c || (beep.c = new C()); if (c.state === 'suspended') c.resume();
      [660, 880].forEach(function (f, i) { var o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * 0.16; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3); o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.32); });
    } catch (e) { }
  }
  function hide() { if (el) { el.remove(); el = null; } }
  function key(k) { return k + '@' + S.asks[k].at; }
  function draw() {
    var w = lu(), U = w && w.UI, L = Object.keys(S.asks).filter(function (k) { return !closed[key(k)]; }).sort(function (a, b) { return S.asks[b].at - S.asks[a].at; });
    /* 이미 확인 화면을 보고 있으면 띄우지 않음. 놀이 중이거나 도율이가 이 폰을 쓰는 중이면 끝난 뒤에 */
    if (!L.length || U && (U.mode === 'parent' && U.ptab === 'ok' || w.document.querySelector('.game') || U.mode === 'child' && U.role !== 'parent')) { hide(); return; }
    var id = L.map(key).join(); if (el && el.dataset.id === id) return;
    var fresh = !el || L.some(function (k) { return el.dataset.id.indexOf(key(k)) < 0; }), a = L[0], cp = a.indexOf('wallet/') === 0, more = L.length - 1;
    hide();
    el = h('div', { class: 'ntf', role: 'alertdialog', 'aria-label': '도율이 알림', 'data-id': id },
      h('div', { class: 'ntx' }, h('b', { text: cp ? '도율이가 쿠폰을 쓰고 싶대요!' : '도율이가 미션을 했대요!' }), h('p', { text: '‘' + (S.asks[a].title || (cp ? '쿠폰' : '미션')) + '’' + (more ? ' 말고도 ' + more + '개가 더 있어요' : '') })),
      h('div', { class: 'nbt' }, h('button', { type: 'button', class: 'btn', text: '나중에', onclick: function () { L.forEach(function (k) { closed[key(k)] = 1; }); hide(); } }),
        h('button', { type: 'button', class: 'btn pri', text: '확인하러 가기', onclick: function () { L.forEach(function (k) { closed[key(k)] = 1; }); hide(); open(); } })));
    document.body.appendChild(el); if (fresh) beep();
  }
  /* LEVEL UP 부모님 확인 화면 열기. 부모님 폰으로 정하지 않은 기기는 비밀번호를 먼저 물음 */
  function open() {
    self.Shell.go('levelup'); var n = 0;
    (function wait() { var w = lu(); if (!w) { if (++n < 150) setTimeout(wait, 100); return; } if (w.UI.role === 'parent') { w.UI.mode = 'parent'; w.UI.ptab = 'ok'; w.go(); } else if (w.UI.role) w.ACT.gate(); })();
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { fail = 0; check(); } });
  window.addEventListener('online', function () { fail = 0; check(); });
  setInterval(function () { if (!document.hidden && on()) draw(); }, 1500);
  setTimeout(check, 1500);
  return { check: check };
})();
