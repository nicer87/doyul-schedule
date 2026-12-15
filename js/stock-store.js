/*
 * 주식 저장소 — 구글 시트 [주식계좌] [시세] [지수기록] [하락장계획] [앱설정] 탭 (Code.gs 의 stock.*)
 * 현재가·지수는 시트의 GOOGLEFINANCE 가 채우고, 앱은 열 때마다 받아 온다.
 * 화면(stock.js)은 이 사용법만 안다. 테스트용 stock-store-local.js 와 같은 사용법.
 */
self.StockStore = (function () {
  'use strict';
  var R = self.Remote.create({
    ns: 'stock',
    empty: function () { return { accounts: [], market: null, steps: [], recoverAt: -5, years: [], bearDone: {} }; },
    fromServer: function (j) {
      return { accounts: j.accounts || [], market: j.market || null, steps: j.steps || [], recoverAt: j.recoverAt == null ? -5 : j.recoverAt, years: j.years || [], bearDone: j.bearDone || {} };
    }
  });
  var START = 'fam.stock.start';
  function S() { return R.state(); }
  function get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
  function put(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  var EMPTY_MARKET = { index: 'S&P 500', close: 0, prevClose: 0, high52: 0, low52: 0, etfs: [] };

  return {
    onChange: R.onChange, refresh: R.refresh, pending: R.pending,
    livePrices: true, // 현재가는 시트가 자동으로 가져옴 (화면에서 직접 입력 안 함)
    asOf: function () { var d = new Date(S().at || Date.now()); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); },
    people: function () { return [{ id: 'dad', name: '아빠' }, { id: 'mom', name: '엄마' }, { id: 'doyul', name: '도율' }]; },

    /* 비밀번호 (가계부와 별도) */
    pinIsSet: R.pinIsSet, unlocked: R.unlocked, setFirstPin: R.setFirstPin, unlock: R.unlock, changePin: R.changePin, lock: R.lock,

    /* 첫 화면 (이 기기) */
    startPerson: function () { return get(START) || 'dad'; },
    setStartPerson: function (id) { put(START, id); },

    /* 계좌 */
    accounts: function (person) { return S().accounts.filter(function (a) { return !person || a.owner === person; }); },
    allAccounts: function () { return S().accounts; },
    ownerOf: function (id) { var a = S().accounts.filter(function (x) { return x.id === id; })[0]; return a && a.owner; },
    setOwner: function (id, person) { var a = S().accounts.filter(function (x) { return x.id === id; })[0]; if (a) this.saveAccount(Object.assign({}, a, { owner: person })); },
    saveAccount: function (a) {
      if (!a.id) a.id = 'a' + self.Remote.uid();
      R.write('saveAccount', { account: a }, function (s) {
        var i = s.accounts.findIndex(function (x) { return x.id === a.id; });
        if (i >= 0) s.accounts[i] = a; else s.accounts.push(a);
      });
      return a;
    },
    removeAccount: function (id) { R.write('deleteAccount', { id: id }, function (s) { s.accounts = s.accounts.filter(function (a) { return a.id !== id; }); }); },
    priceOf: function (code) {
      var p = 0; code = String(code).toUpperCase();
      S().accounts.forEach(function (a) { a.groups.forEach(function (g) { g.items.forEach(function (it) { if (String(it.code).toUpperCase() === code && it.price) p = it.price; }); }); });
      return p;
    },

    /* 하락장 대응 */
    market: function () { return S().market || EMPTY_MARKET; },
    steps: function () { return S().steps; },
    recoverAt: function () { return S().recoverAt; },
    reserve: function () { return { deposit: 0 }; }, // 유보금은 앱에서 다루지 않음
    bearDone: function () { return S().bearDone || {}; },
    setBearDone: function (n, date) {
      var d = Object.assign({}, S().bearDone); if (date) d[n] = date; else delete d[n];
      R.write('bear', { done: d }, function (s) { s.bearDone = d; });
    },
    clearBear: function () { R.write('bear', { done: {} }, function (s) { s.bearDone = {}; }); },

    /* 연도별 기록 */
    years: function (person) { return S().years.filter(function (r) { return r.person === person; }).sort(function (a, b) { return a.year - b.year; }); },
    saveYear: function (r) {
      var l = S().years.filter(function (x) { return !(x.person === r.person && x.year === r.year); }).concat([r]);
      R.write('years', { years: l }, function (s) { s.years = l; });
    },
    removeYear: function (person, year) {
      var l = S().years.filter(function (x) { return !(x.person === person && x.year === year); });
      R.write('years', { years: l }, function (s) { s.years = l; });
    }
  };
})();
