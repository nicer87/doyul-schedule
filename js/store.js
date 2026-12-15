/*
 * 저장소 연결 — 화면은 이 파일의 Store만 쓴다.
 * 나중에 구글 시트 대신 다른 저장소(Firebase 등)로 바꾸고 싶으면 이 파일만 바꾸면 된다.
 *
 * - 마지막으로 받은 시간표를 기기에 보관 → 인터넷이 끊겨도 볼 수 있음
 * - 저장·삭제는 바로 화면에 반영하고 대기열에 넣어 차례로 보냄 → 오프라인이면 연결될 때 자동 전송
 * - 다른 가족이 먼저 고친 일정은 덮어쓰지 않음(충돌 알림)
 */
self.Store = (function () {
  'use strict';
  var C = self.APP_CONFIG, S = self.SCHEMA;
  var K = { code: 'dy.code', who: 'dy.who', cache: 'dy.cache.v1', queue: 'dy.queue.v1' };

  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 저장 공간 없음: 메모리로만 */ } }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { } }

  var server = lsGet(K.cache, null) || { rev: null, items: [], at: 0 };
  var queue = lsGet(K.queue, []) || [];
  var status = server.at ? 'cached' : 'loading';
  var lastError = null, flushing = null, listeners = [], waiters = {}, pollT = null, started = false;

  /* ---------- 상태 알림 ---------- */
  function emit() { listeners.forEach(function (fn) { try { fn(); } catch (e) { console.error(e); } }); }
  function setStatus(s, err) {
    var changed = s !== status || (err && err !== lastError);
    status = s; lastError = err || null;
    if (changed) emit();
  }

  function view() {
    var map = {}, order = [];
    server.items.forEach(function (it) { map[it.id] = it; order.push(it.id); });
    queue.forEach(function (q) {
      if (q.op === 'save') { if (!map[q.item.id]) order.push(q.item.id); map[q.item.id] = Object.assign({}, q.item, { pending: true, updatedAt: q.base || '' }); }
      else delete map[q.id];
    });
    return order.filter(function (id, i) { return map[id] && order.indexOf(id) === i; })
      .map(function (id) { return S.normalize(map[id]); }).filter(Boolean);
  }

  /* ---------- 서버 호출 ---------- */
  function api(body, codeOverride) {
    if (!C.API_URL) return Promise.reject({ code: 'no_api' });
    body.code = codeOverride != null ? codeOverride : getCode();
    body.who = getWho();
    var ac = (self.AbortController ? new AbortController() : null);
    var tm = ac ? setTimeout(function () { ac.abort(); }, 12000) : null; // 신호가 약할 때 오래 매달리지 않게
    return fetch(C.API_URL, {
      signal: ac ? ac.signal : undefined,
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // 이 형식이어야 구글이 추가 확인 요청 없이 받아줌
      body: JSON.stringify(body), cache: 'no-store', redirect: 'follow'
    }).then(function (r) {
      if (tm) clearTimeout(tm);
      if (!r.ok) throw { code: 'network' };
      return r.text();
    }, function () { if (tm) clearTimeout(tm); throw { code: 'network' }; }).then(function (t) {
      var j;
      try { j = JSON.parse(t); } catch (e) { throw { code: 'bad_deploy' }; } // 로그인 페이지 등이 오면 배포 설정 문제
      if (!j || !j.ok) throw { code: (j && j.error) || 'server', item: j && j.item, message: j && j.message };
      return j;
    });
  }

  function handleErr(e) {
    var c = (e && e.code) || 'server';
    if (c === 'network') setStatus(server.at ? 'offline' : 'offline_empty', e);
    else if (c === 'bad_code') setStatus('auth', e);
    else if (c === 'no_code' || c === 'no_api' || c === 'bad_deploy') setStatus('setup', e);
    else setStatus('error', e);
  }

  /* ---------- 읽기 ---------- */
  var refreshing = null;
  function refresh() {
    if (!hasCode()) { setStatus('auth'); return Promise.resolve(); }
    if (refreshing) return refreshing;
    refreshing = api({ action: 'list', rev: queue.length ? null : server.rev }).then(function (j) {
      var changed = j.changed !== false;
      if (changed) server = { rev: j.rev, items: j.items || [], at: Date.now() };
      else server.at = Date.now();
      lsSet(K.cache, server);
      var wasLive = status === 'live';
      status = 'live'; lastError = null;
      if (changed || !wasLive) emit(); else emitSyncOnly();
      if (queue.length) return flush();
    }, handleErr).then(function () { refreshing = null; }, function () { refreshing = null; });
    return refreshing;
  }
  var syncListeners = [];
  function emitSyncOnly() { syncListeners.forEach(function (fn) { fn(); }); }

  /* ---------- 쓰기 (대기열) ---------- */
  function newId() {
    var a = 'abcdefghijkmnpqrstuvwxyz23456789', s = '';
    var r = (self.crypto && crypto.getRandomValues) ? crypto.getRandomValues(new Uint8Array(16)) : null;
    for (var i = 0; i < 16; i++) s += a.charAt((r ? r[i] : Math.floor(Math.random() * 256)) % a.length);
    return s;
  }
  function baseFor(id) {
    for (var i = 0; i < server.items.length; i++) if (server.items[i].id === id) return server.items[i].updatedAt || '';
    return '';
  }
  function enqueue(op) {
    var id = op.op === 'save' ? op.item.id : op.id;
    // 같은 일정의 아직 안 보낸 작업이 있으면 합친다 (보내는 중인 맨 앞 작업은 건드리지 않음)
    for (var i = queue.length - 1; i >= (flushing ? 1 : 0); i--) {
      var q = queue[i], qid = q.op === 'save' ? q.item.id : q.id;
      if (qid !== id) continue;
      op.base = q.base;
      if (op.op === 'delete' && q.op === 'save' && !q.base && !baseFor(id)) { // 아직 서버에 없는 새 일정을 지움
        queue.splice(i, 1); lsSet(K.queue, queue); resolveWaiter(q.qid, 'saved'); emit(); return Promise.resolve('saved');
      }
      queue.splice(i, 1); resolveWaiter(q.qid, 'saved');
      break;
    }
    op.qid = newId();
    queue.push(op); lsSet(K.queue, queue); emit();
    var p = new Promise(function (res) { waiters[op.qid] = res; });
    flush();
    return p;
  }
  function resolveWaiter(qid, outcome) { var w = waiters[qid]; if (w) { delete waiters[qid]; w(outcome); } }

  function flush() {
    if (flushing) return flushing;
    if (!hasCode() || !C.API_URL) return Promise.resolve();
    flushing = (function next() {
      if (!queue.length) return Promise.resolve();
      var q = queue[0];
      var body = q.op === 'save' ? { action: 'save', item: S.toStored(q.item), base: q.base || '' } : { action: 'delete', id: q.id, base: q.base || '' };
      return api(body).then(function (j) {
        queue.shift();
        if (q.op === 'save' && j.item) {
          var found = false;
          server.items = server.items.map(function (it) { if (it.id === j.item.id) { found = true; return j.item; } return it; });
          if (!found) server.items.push(j.item);
          // 같은 일정의 뒤따르는 작업은 방금 저장된 버전을 기준으로
          queue.forEach(function (o) { if ((o.op === 'save' ? o.item.id : o.id) === j.item.id) o.base = j.item.updatedAt; });
        } else if (q.op === 'delete') {
          server.items = server.items.filter(function (it) { return it.id !== q.id; });
        }
        server.rev = null; lsSet(K.cache, server); lsSet(K.queue, queue);
        status = 'live'; lastError = null;
        resolveWaiter(q.qid, 'saved'); emit();
        return next();
      }, function (e) {
        var c = e && e.code;
        if (c === 'conflict' || c === 'invalid') { // 이 작업은 버리고 최신 내용을 다시 받는다
          queue.shift(); lsSet(K.queue, queue); server.rev = null;
          resolveWaiter(q.qid, c); emit();
          setTimeout(refresh, 50);
          return next();
        }
        handleErr(e); // 네트워크 등: 대기열에 그대로 두고 나중에 다시 보냄
        resolveWaiter(q.qid, c === 'network' ? 'queued' : (c || 'error'));
      });
    })().then(function () { flushing = null; }, function () { flushing = null; });
    return flushing;
  }

  /* ---------- 공개 기능 ---------- */
  function getCode() { return lsGet(K.code, '') || ''; }
  function hasCode() { return !!getCode(); }
  function getWho() { return lsGet(K.who, '') || ''; }

  function start() {
    if (started) return; started = true;
    refresh();
    var ms = Math.max(10, C.POLL_SECONDS || 20) * 1000;
    pollT = setInterval(function () { if (document.visibilityState === 'visible') refresh(); }, ms);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') refresh(); });
    window.addEventListener('online', refresh);
    window.addEventListener('focus', refresh);
  }

  return {
    items: view,
    api: function (body) { return api(body); }, // 가계부·주식 저장소도 같은 창구(가족 코드·이름 포함)로 서버를 부른다
    status: function () { return status; },
    error: function () { return lastError; },
    pending: function () { return queue.length; },
    lastSync: function () { return server.at; },
    hasCode: hasCode, getCode: getCode, getWho: getWho,
    setWho: function (w) { lsSet(K.who, String(w || '').trim().slice(0, 30)); },
    // 가족 코드 확인 후 저장
    join: function (code, who) {
      code = String(code || '').trim().toUpperCase();
      return api({ action: 'list' }, code).then(function (j) {
        lsSet(K.code, code); if (who != null) lsSet(K.who, String(who).trim().slice(0, 30));
        server = { rev: j.rev, items: j.items || [], at: Date.now() }; lsSet(K.cache, server);
        status = 'live'; lastError = null; emit(); start(); flush();
        return 'ok';
      });
    },
    leave: function () { lsDel(K.code); setStatus('auth'); },
    onChange: function (fn) { listeners.push(fn); },
    onSync: function (fn) { syncListeners.push(fn); },
    start: start, refresh: refresh,
    save: function (item) {
      var it = Object.assign({}, item);
      if (!it.id) it.id = newId();
      return enqueue({ op: 'save', item: it, base: baseFor(it.id) });
    },
    remove: function (item) { return enqueue({ op: 'delete', id: item.id, base: baseFor(item.id) }); }
  };
})();
