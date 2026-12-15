/*
 * 기능별 저장소의 공통 뼈대 (가계부·주식이 같이 씀. 다음 기능도 이걸로 만들면 됨)
 *
 * Remote.create({ ns, empty, fromServer }) 로 하나 만들면:
 *  - 서버에서 받은 상태를 기기에 보관 → 인터넷이 끊겨도 보임
 *  - 고치면 화면에 바로 반영(write) + 대기열에 넣어 차례로 서버로 보냄 → 오프라인이면 연결될 때 자동 전송
 *  - 대기열이 비면 서버에서 다시 받아 맞춤 (다른 가족이 고친 것도 이때 들어옴)
 *  - 4자리 비밀번호: 기기에 기억. 서버가 bad_pin 이라고 하면(누가 비밀번호를 바꿈) 잊고 다시 물음
 *
 * 서버 쪽은 Code.gs 의 '<ns>.<동작>' (예: budget.list, budget.save)
 */
self.Remote = (function () {
  'use strict';
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { } }

  // 서버 오류 코드 → 사람이 읽을 문장
  var MSG = {
    bad_pin: '비밀번호가 맞지 않아요.',
    locked: '비밀번호를 여러 번 틀렸어요. 10분 뒤에 다시 해 주세요.',
    network: '인터넷에 연결되지 않았어요. 연결된 뒤 다시 해 주세요.',
    bad_action: '구글 시트 코드(Code.gs)가 아직 2.0이 아니에요. 업데이트 안내의 1단계를 먼저 해 주세요.',
    pin_exists: '다른 가족이 먼저 비밀번호를 정했어요. 그 비밀번호를 넣어 주세요.',
    no_api: '앱 설정(js/config.js)에 구글 시트 주소가 없어요.',
    bad_code: '가족 코드가 바뀌었어요. 새 가족 코드를 넣어 주세요.',
    busy: '다른 가족이 저장 중이에요. 잠시 뒤 다시 해 주세요.',
    invalid: '입력한 내용을 확인해 주세요.'
  };
  function message(e) { return (e && (e.message || MSG[e.code])) || '잠시 뒤 다시 해 주세요.'; }

  function create(o) {
    var K = { cache: 'fam.' + o.ns + '.cache.v2', pin: 'fam.' + o.ns + '.pin', queue: 'fam.' + o.ns + '.queue.v2' };
    var state = lsGet(K.cache, null) || o.empty();
    var queue = lsGet(K.queue, []) || [];
    var listeners = [], flushing = null, loading = null, lastError = null;

    function emit() { listeners.forEach(function (fn) { try { fn(); } catch (e) { console.error(e); } }); }
    function save() { lsSet(K.cache, state); lsSet(K.queue, queue); }
    function pin() { return lsGet(K.pin, '') || ''; }
    function call(action, payload, withPin) {
      var body = Object.assign({ action: o.ns + '.' + action }, payload || {});
      if (withPin !== false) body.pin = withPin || pin();
      return self.Store.api(body).then(function (j) { return j; });
    }
    function onAuthError(e) {
      if (e && (e.code === 'bad_pin' || e.code === 'no_pin')) {
        lsDel(K.pin); state.pinSet = e.code !== 'no_pin'; save(); emit();
        return true;
      }
      return false;
    }

    // 서버에서 다시 받기
    function refresh() {
      if (!pin()) return probe();
      if (queue.length) return flush();
      if (loading) return loading;
      loading = call('list').then(function (j) {
        state = Object.assign(o.fromServer(j), { pinSet: true, at: Date.now() }); lastError = null; save(); emit();
      }, function (e) { if (!onAuthError(e)) { lastError = e; emit(); } })
        .then(function () { loading = null; });
      return loading;
    }
    // 잠긴 상태에서 '비밀번호가 정해져 있는지'만 확인 (틀린 횟수에 안 셈)
    function probe() {
      return call('list', {}, '').then(function () { }, function (e) {
        var set = !(e && e.code === 'no_pin');
        if (state.pinSet !== set) { state.pinSet = set; save(); emit(); }
      });
    }

    // 고치기: 화면에 바로 반영하고 서버로 보낼 일을 대기열에 넣는다
    function write(action, payload, applyLocal, opts) {
      if (applyLocal) applyLocal(state);
      queue.push({ action: action, payload: payload });
      save();
      if (!(opts && opts.quiet)) emit();
      flush();
      return Promise.resolve('saved');
    }
    function flush() {
      if (flushing) return flushing;
      flushing = (function next() {
        if (!queue.length) return refresh();
        if (!pin()) return Promise.resolve();
        var q = queue[0];
        return call(q.action, q.payload).then(function () {
          queue.shift(); save(); return next();
        }, function (e) {
          if (onAuthError(e)) return;
          if (e && (e.code === 'network' || e.code === 'busy')) { lastError = e; emit(); return; } // 나중에 다시
          queue.shift(); save(); lastError = e; emit(); // 서버가 거절한 것은 버리고 다음
          if (self.UI) self.UI.toast('저장하지 못한 항목이 있어요: ' + message(e));
          return next();
        });
      })().then(function () { flushing = null; }, function () { flushing = null; });
      return flushing;
    }
    window.addEventListener('online', function () { flush(); });

    return {
      state: function () { return state; },
      write: write, refresh: refresh, flush: flush,
      pending: function () { return queue.length; },
      error: function () { return lastError; },
      onChange: function (fn) { listeners.push(fn); },
      emit: emit,
      /* 비밀번호 */
      pinIsSet: function () { return state.pinSet !== false; },
      unlocked: function () { return !!pin(); },
      unlock: function (p) {
        return call('list', {}, p).then(function (j) {
          lsSet(K.pin, p); state = Object.assign(o.fromServer(j), { pinSet: true, at: Date.now() }); save(); emit(); flush();
          return 'ok';
        }, function (e) { if (e && e.code === 'no_pin') { state.pinSet = false; save(); emit(); } throw e; });
      },
      setFirstPin: function (p) {
        return call('setPin', { newPin: p }, false).then(function () { return this.unlock(p); }.bind(this));
      },
      changePin: function (oldPin, newPin) {
        return call('changePin', { newPin: newPin }, oldPin).then(function () { lsDel(K.pin); emit(); return 'ok'; });
      },
      lock: function () { lsDel(K.pin); emit(); }
    };
  }

  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  return { create: create, message: message, uid: uid };
})();
