/*
 * 공통 화면 도구 — 모든 기능(시간표, 가계부, …)이 같이 써요.
 *  UI.h(tag, props, ...children)  요소 만들기
 *  UI.toast(msg)                  아래쪽 짧은 알림
 *  UI.sheet(build)                아래에서 올라오는 창. 열려 있는 동안 뒤 화면은 스크롤되지 않아요.
 */
self.UI = (function () {
  'use strict';

  function h(tag, props) {
    var el = document.createElement(tag);
    if (props) Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (v == null || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'style') el.setAttribute('style', v);
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (k in el && k !== 'list' && k !== 'type') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    });
    (function add(c) {
      if (c == null || c === false) return;
      if (Array.isArray(c)) { c.forEach(add); return; }
      el.appendChild(c instanceof Node ? c : document.createTextNode(String(c)));
    })(Array.prototype.slice.call(arguments, 2));
    return el;
  }

  var toastT;
  function toast(msg) {
    var old = document.querySelector('.toast'); if (old) old.remove();
    var t = h('div', { class: 'toast', role: 'status', text: msg });
    document.body.appendChild(t); clearTimeout(toastT);
    toastT = setTimeout(function () { t.remove(); }, 3000);
  }

  /* ---- 뒤 화면 고정 ----
   * 창이 열리면 body 를 현재 위치에 그대로 고정(position:fixed)해서,
   * 창 안을 끝까지 스크롤해도 뒤의 시간표가 따라 움직이지 않게 한다. (아이폰 사파리 포함)
   * 닫으면 원래 스크롤 위치로 되돌린다. */
  var lockY = 0, locked = false;
  function lock() {
    if (locked) return; locked = true;
    lockY = window.scrollY || window.pageYOffset || 0;
    var b = document.body.style;
    b.position = 'fixed'; b.top = -lockY + 'px'; b.left = '0'; b.right = '0'; b.width = '100%'; b.overflow = 'hidden';
    document.documentElement.classList.add('locked');
  }
  function unlock() {
    if (!locked) return; locked = false;
    var b = document.body.style;
    b.position = ''; b.top = ''; b.left = ''; b.right = ''; b.width = ''; b.overflow = '';
    document.documentElement.classList.remove('locked');
    window.scrollTo(0, lockY);
  }

  var open = null;
  function sheet(build) {
    if (open) open.close();
    var prev = document.activeElement;
    var ov = h('div', { class: 'ov' }), box = h('div', { class: 'sh', role: 'dialog', 'aria-modal': 'true' });
    function close() {
      if (!ov.parentNode) return;
      ov.remove(); document.removeEventListener('keydown', key); open = null; unlock();
      if (prev && prev.focus) try { prev.focus({ preventScroll: true }); } catch (e) { }
    }
    function key(e) { if (e.key === 'Escape') close(); }
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    // 어두운 배경을 끌어도 뒤 화면이 움직이지 않게
    ov.addEventListener('touchmove', function (e) { if (e.target === ov) e.preventDefault(); }, { passive: false });
    document.addEventListener('keydown', key);
    box.appendChild(h('div', { class: 'grab' }));
    build(box, close);
    ov.appendChild(box);
    lock();
    document.body.appendChild(ov);
    open = { close: close };
    return close;
  }

  function lockIcon() {
    var s = h('span', { class: 'plock', 'aria-hidden': 'true' });
    s.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/><circle cx="12" cy="15.5" r="1.3" fill="currentColor"/></svg>';
    return s;
  }
  // 4자리 비밀번호 입력판 (가계부·주식 공통). onDone(값, reset) — reset(오류문구) 로 다시 입력
  function pinPad(title, sub, onDone, color) {
    var val = '', dots = h('div', { class: 'pdots' }), msg = h('p', { class: 'pmsg', text: sub });
    function draw() { dots.textContent = ''; for (var i = 0; i < 4; i++) dots.appendChild(h('i', { class: i < val.length ? 'on' : '' })); }
    function press(k) {
      if (k === 'del') val = val.slice(0, -1);
      else if (val.length < 4) val += k;
      draw();
      if (val.length === 4) { var v = val; setTimeout(function () { onDone(v, function (err) { val = ''; draw(); if (err) { msg.textContent = err; msg.className = 'pmsg err'; box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake'); } }); }, 120); }
    }
    var keys = h('div', { class: 'pkeys' });
    ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'].forEach(function (k) {
      if (!k) { keys.appendChild(h('span')); return; }
      keys.appendChild(h('button', { type: 'button', class: 'pk', 'aria-label': k === 'del' ? '지우기' : k, text: k === 'del' ? '⌫' : k, onclick: function () { press(k); } }));
    });
    var box = h('div', { class: 'pin', style: color ? '--pc:' + color : null }, lockIcon(), h('h2', { text: title }), msg, dots, keys);
    function onKey(e) { if (!box.isConnected) { document.removeEventListener('keydown', onKey); return; } if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') press('del'); }
    document.addEventListener('keydown', onKey);
    draw();
    return box;
  }


  return { h: h, toast: toast, sheet: sheet, pinPad: pinPad, closeSheet: function () { if (open) open.close(); } };
})();
