/*
 * 가계부 저장소 — 구글 시트 [가계부] 탭과 [앱설정] 탭 (Code.gs 의 budget.*)
 * 화면(budget.js)은 이 사용법만 안다. 테스트용 budget-store-local.js 와 같은 사용법.
 */
self.BudgetStore = (function () {
  'use strict';
  var DEFAULT_PEOPLE = [{ id: 'dad', name: '아빠' }, { id: 'mom', name: '엄마' }];
  var R = self.Remote.create({
    ns: 'budget',
    empty: function () { return { entries: [], people: DEFAULT_PEOPLE, carried: {} }; },
    fromServer: function (j) { return { entries: j.entries || [], people: (j.people && j.people.length) ? j.people : DEFAULT_PEOPLE, carried: j.carried || {} }; }
  });
  function S() { return R.state(); }
  function who() { return self.Store.getWho ? self.Store.getWho() : ''; }
  function setPeople(list) { return R.write('people', { people: list }, function (s) { s.people = list; }); }

  return {
    onChange: R.onChange, refresh: R.refresh, pending: R.pending,
    /* 비밀번호 */
    pinIsSet: R.pinIsSet, unlocked: R.unlocked, setFirstPin: R.setFirstPin, unlock: R.unlock, changePin: R.changePin, lock: R.lock,

    /* 사람(열) */
    people: function () { return S().people; },
    addPerson: function (name) { var x = { id: self.Remote.uid(), name: name }; setPeople(S().people.concat([x])); return x; },
    renamePerson: function (id, name) { setPeople(S().people.map(function (p) { return p.id === id ? { id: id, name: name } : p; })); },
    removePerson: function (id) {
      if (S().entries.some(function (e) { return e.person === id; })) return false;
      setPeople(S().people.filter(function (p) { return p.id !== id; })); return true;
    },

    /* 자동 불러오기 기록 */
    months: function () { var o = {}; S().entries.forEach(function (e) { o[e.month] = 1; }); return Object.keys(o).sort(); },
    carried: function (m) { return (S().carried || {})[m] || []; },
    markCarried: function (m, ids) {
      return R.write('carried', { month: m, ids: ids }, function (s) {
        s.carried = s.carried || {};
        s.carried[m] = (s.carried[m] || []).concat(ids).filter(function (x, i, a) { return a.indexOf(x) === i; });
      }, { quiet: true });
    },

    /* 항목 */
    entries: function (m) { return S().entries.filter(function (e) { return e.month === m; }); },
    year: function (y) { y = String(y); return S().entries.filter(function (e) { return String(e.month).slice(0, 4) === y; }); },
    save: function (e, quiet) {
      var it = Object.assign({}, e, { updatedAt: new Date().toISOString(), updatedBy: who() });
      if (!it.id) it.id = self.Remote.uid();
      return R.write('save', { entry: it }, function (s) {
        var i = s.entries.findIndex(function (x) { return x.id === it.id; });
        if (i >= 0) s.entries[i] = it; else s.entries.push(it);
      }, { quiet: quiet });
    },
    remove: function (e) {
      return R.write('delete', { id: e.id }, function (s) { s.entries = s.entries.filter(function (x) { return x.id !== e.id; }); });
    }
  };
})();
