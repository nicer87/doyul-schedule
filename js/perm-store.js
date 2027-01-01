/*
 * 사용 권한 저장소 — 구글 시트 버전 (Family3.gs 의 perm.*). 아티팩트용 perm-store-local.js 와 같은 사용법.
 *
 * - 비밀번호 확인과 사용자 목록은 시트 쪽에만 있고, 이 기기에는 기기 열쇠와 마지막으로 받은 상태만 둠 → 인터넷이 없어도 열림
 * - 여기서 쓰는 열쇠는 fam.perm.v3 하나. 시간표·가계부·주식·LEVEL UP 기록은 건드리지 않음
 * - legacy: 시트에 Family3.gs 를 붙이기 전이거나 관리자 비밀번호를 아직 안 정했으면, 전부터 쓰던 폰은 지금처럼 모든 기능을 씀
 */
self.PermStore = (function () {
  'use strict';
  var K = 'fam.perm.v3', S = { t: '', set: false, ready: false, kind: '', me: null, admins: 0, users: [], pend: [] }, fns = [];
  try { Object.assign(S, JSON.parse(localStorage.getItem(K)) || {}); } catch (e) { }
  function keep() { try { localStorage.setItem(K, JSON.stringify(S)); } catch (e) { } }
  function emit() { fns.forEach(function (f) { f(); }); }
  function who() { return self.Store.getWho() || (/iP(hone|ad)/.test(navigator.userAgent) ? '아이폰' : /Android/.test(navigator.userAgent) ? '안드로이드 폰' : '컴퓨터'); }
  function call(op, o) {
    return self.Store.api(Object.assign({ action: 'perm.' + op, t: S.t }, o || {})).then(take, function (e) {
      var c = e && e.code; if (c === 'bad_action' || c === 'bad_code' || c === 'no_code') throw { code: 'old' };   // 시트에 아직 새 코드가 없음
      throw e;
    });
  }
  function take(j) {
    var was = JSON.stringify(S);
    if (j.t) S.t = j.t;
    S.ready = true; S.set = !!j.set; S.kind = j.kind || ''; S.users = j.users || []; S.pend = j.pend || []; S.admins = j.admins || 0;
    if (j.me) S.me = j.me; else if (S.kind === 'admin') S.me = null; else if (S.me && S.kind !== 'user') S.me = Object.assign({}, S.me, { bad: 'none' });
    if (S.me && !S.me.bad && S.me.st === 'off') S.me.bad = 'off';
    keep();
    if (j.fam && self.Store.getCode() !== j.fam) self.Store.join(j.fam, self.Store.getWho() || (S.me && S.me.name) || '').catch(function () { });  // 가족 코드는 저절로 받음
    if (was !== JSON.stringify(S)) emit();
    return j;
  }
  var busy = null;
  function refresh() { if (busy) return busy; var end = function (x) { busy = null; return x; }; busy = call('me').then(end, function (e) { busy = null; if (e.code === 'old' && !S.set) S.old = true; }); return busy; }
  function legacy() { return !S.set && !S.kind && self.Store.hasCode(); }
  var T = {
    isTest: false, hasPw: function () { return S.set; }, needFam: function () { return !self.Store.hasCode(); },
    isAdmin: function () { return S.kind === 'admin'; }, adminCount: function () { return S.admins; }, pending: function () { return S.kind === 'pending'; }, asks: function () { return S.pend; },
    legacy: legacy, onChange: function (f) { fns.push(f); }, refresh: refresh,
    firstPw: function (pw, fam) { return call('first', { pw: pw, fam: fam || self.Store.getCode(), name: who() }); },
    login: function (pw) { return call('login', { pw: pw, name: who() }); },
    changePw: function (o, n) { return call('pw', { old: o, pw: n }); },
    leave: function () { return call('leave'); },
    approve: function (id) { return call('approve', { id: id }); }, deny: function (id) { return call('deny', { id: id }); },
    users: function () { return S.kind === 'admin' ? S.users : []; },
    create: function (name, feat) { return call('create', { name: name, feat: feat }).then(function (j) { return j.made; }); },
    edit: function (code, o) { return call('edit', Object.assign({ ucode: code }, o)); },
    resetDev: function (code) { return call('reset', { ucode: code }); },
    remove: function (code) { return call('remove', { ucode: code }); },
    activate: function (code) {
      return call('activate', { ucode: code }).then(function (j) { return j.me; });
    },
    me: function () { return S.me; },
    token: function () { return S.kind === 'admin' || S.kind === 'user' && S.me && !S.me.bad ? S.t : ''; }
  };
  window.addEventListener('online', refresh);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') refresh(); });
  setTimeout(refresh, 300);
  return T;
})();
