/*
 * 가계부 화면.
 * 위: 월 선택 · 총수입 / 총지출(고정 지출 · 고정 저축 · 일반 지출) · 남는 돈
 * 아래: 가로 = 사람(아빠 · 엄마 · [+ 열 추가]), 세로 = 수입(작게) / 지출
 * 들어갈 때 4자리 비밀번호 (기기가 기억, 비밀번호가 바뀌면 다시 물음)
 * 저장은 BudgetStore 에 맡긴다.
 */
(function () {
  'use strict';
  var B = self.BudgetStore, h = self.UI.h, toast = self.UI.toast, sheet = self.UI.sheet;
  var root = document.getElementById('budgetRoot');
  if (!root || !B) return;

  var CATS = [
    { id: 'fixed', name: '고정 지출', ph: '예) 관리비, 통신비, 보험료' },
    { id: 'saving', name: '고정 저축', ph: '예) 적금, 청약, 연금' },
    { id: 'spend', name: '일반 지출', ph: '예) 장보기, 외식, 학원 교재' }
  ];
  var INCOME_CHIPS = ['월급', '상여금', '부수입'];
  function catName(id) { return id === 'income' ? '수입' : (CATS.filter(function (c) { return c.id === id; })[0] || {}).name || ''; }

  var now = new Date();
  var month = ym(now.getFullYear(), now.getMonth() + 1);
  var mode = 'month';                 // 'month' | 'year'
  var REPEATS = [{ id: 'once', name: '이번 달만' }, { id: 'until', name: '기간 정하기' }, { id: 'forever', name: '계속' }];
  function repeats(e) { return e.repeat === 'until' || e.repeat === 'forever'; }
  // 반복 항목이 그 달에도 이어지는지 (기간이 끝났으면 false)
  function activeIn(e, m) { return e.repeat === 'forever' || (e.repeat === 'until' && e.until && e.until >= m); }
  function shortYM(m) { return String(m).slice(2, 4) + '.' + String(m).slice(5, 7); }
  // 지난달에서 이번 달로 이어 올 반복 항목 (이미 불러온 것, 기간이 끝난 것은 뺌)
  function carryList(m) {
    var have = {}; B.entries(m).forEach(function (e) { have[e.series || e.id] = 1; });
    B.carried(m).forEach(function (id) { have[id] = 1; });
    return B.entries(shift(m, -1)).filter(function (e) { return repeats(e) && activeIn(e, m) && !have[e.series || e.id]; });
  }
  // 그 달을 열면 지난달 반복 항목을 자동으로 넣는다. 사이에 안 열어 본 달이 있으면 차례로 채운다.
  // 한 번 불러온 항목은 기록해 두어, 그 달에서 지워도 다시 생기지 않는다.
  function autoCarry(m) {
    var ms = B.months().filter(function (x) { return x < m; });
    if (!ms.length) return 0;
    var from = ms[ms.length - 1], n = 0, guard = 0, cur = shift(from, 1);
    while (cur <= m && guard++ < 36) {
      var l = carryList(cur);
      l.forEach(function (e) {
        B.save({ month: cur, kind: e.kind, cat: e.cat, person: e.person, name: e.name, amount: e.amount, date: cur + String(e.date || '-01').slice(7), note: e.note || '',
          repeat: e.repeat, until: e.until || '', series: e.series || e.id }, true);
      });
      if (l.length) B.markCarried(cur, l.map(function (e) { return e.series || e.id; }));
      if (cur === m) n = l.length;
      cur = shift(cur, 1);
    }
    return n;
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ym(y, m) { return y + '-' + pad(m); }
  function shift(m, d) { var y = +m.slice(0, 4), mm = +m.slice(5) + d; while (mm < 1) { mm += 12; y--; } while (mm > 12) { mm -= 12; y++; } return ym(y, mm); }
  function label(m) { return +m.slice(0, 4) + '년 ' + (+m.slice(5)) + '월'; }
  function won(n) { return (n || 0).toLocaleString('ko-KR') + '원'; }
  function sum(list) { return list.reduce(function (t, e) { return t + (+e.amount || 0); }, 0); }
  function todayIn(m) { var t = new Date(), s = t.getFullYear() + '-' + pad(t.getMonth() + 1) + '-' + pad(t.getDate()); return s.slice(0, 7) === m ? s : m + '-01'; }

  /* ---------- 비밀번호 ---------- */
  var pinPad = self.UI.pinPad;
  function errMsg(e) { return self.Remote ? self.Remote.message(e) : '비밀번호가 맞지 않아요.'; }

  function showGate() {
    root.textContent = '';
    if (!B.pinIsSet()) {
      var first = null;
      root.appendChild(pinPad('가계부 비밀번호 정하기', '가계부에 쓸 숫자 4자리를 정해 주세요.', function step(v, reset) {
        if (!first) { first = v; reset(); root.querySelector('.pmsg').textContent = '한 번 더 입력해 주세요.'; return; }
        if (v !== first) { first = null; reset('두 번 입력한 숫자가 달라요. 처음부터 다시 정해 주세요.'); return; }
        B.setFirstPin(v).then(function () { toast('비밀번호를 정했어요'); render(); }, function (e) { first = null; reset(errMsg(e)); });
      }));
      return;
    }
    root.appendChild(pinPad('가계부 잠금', '비밀번호 4자리를 입력해 주세요. 이 기기는 다음부터 묻지 않아요.', function (v, reset) {
      B.unlock(v).then(function () { render(); }, function (e) { reset(errMsg(e)); });
    }));
  }

  /* ---------- 화면 ---------- */
  function tabs() {
    return h('div', { class: 'btabs', role: 'tablist' }, [['month', '월별'], ['year', '연간']].map(function (t) {
      return h('button', { type: 'button', role: 'tab', 'aria-selected': String(mode === t[0]), class: mode === t[0] ? 'on' : '', text: t[1],
        onclick: function () { mode = t[0]; window.scrollTo(0, 0); render(); } });
    }));
  }
  function render() {
    if (!B.unlocked()) { showGate(); return; }
    if (mode === 'year') { renderYear(); return; }
    var y = window.scrollY;
    var carried = autoCarry(month);
    root.textContent = '';
    var list = B.entries(month), ppl = B.people();
    var inc = list.filter(function (e) { return e.kind === 'in'; });
    var out = list.filter(function (e) { return e.kind === 'out'; });
    var byCat = {}; CATS.forEach(function (c) { byCat[c.id] = sum(out.filter(function (e) { return e.cat === c.id; })); });
    var tIn = sum(inc), tOut = sum(out), left = tIn - tOut;

    // 월 선택 + 월별/연간
    root.appendChild(h('div', { class: 'btop' }, h('div', { class: 'bmon' },
      h('button', { type: 'button', class: 'mbtn', 'aria-label': '이전 달', text: '‹', onclick: function () { month = shift(month, -1); render(); } }),
      h('b', { text: label(month) }),
      h('button', { type: 'button', class: 'mbtn', 'aria-label': '다음 달', text: '›', onclick: function () { month = shift(month, 1); render(); } })), tabs()));
    if (carried) setTimeout(function () { toast('지난달 반복 항목 ' + carried + '개를 넣었어요'); }, 50);


    // 요약 (한 줄)
    root.appendChild(h('section', { class: 'msum' },
      h('div', { class: 'ms tin' }, h('span', { text: '총수입' }), h('b', { text: won(tIn) })),
      h('div', { class: 'ms tout' }, h('span', { text: '총지출' }), h('b', { text: won(tOut) })),
      h('div', { class: 'ms' + (left < 0 ? ' neg' : '') }, h('span', { text: '수입−지출' }), h('b', { text: (left < 0 ? '−' : '') + won(Math.abs(left)) })),
      h('div', { class: 'mcats' }, CATS.map(function (c) { return h('span', { class: 'c-' + c.id }, h('i'), h('em', { text: c.name + ' ' + won(byCat[c.id]) })); }))));

    // 보드: 사람마다 큰 네모 틀 하나 (이름 · 수입 · 지출). 틀끼리 수입/지출 줄 높이를 맞춘다(subgrid)
    var cols = ppl.length;
    var board = h('div', { class: 'board', style: '--n:' + cols });
    ppl.forEach(function (p) {
      var mi = inc.filter(function (e) { return e.person === p.id; });
      var mo = out.filter(function (e) { return e.person === p.id; });
      board.appendChild(h('section', { class: 'pbox', 'aria-label': p.name },
        h('div', { class: 'phd', text: p.name }),
        h('div', { class: 'sl binc', text: '수입' }),
        h('div', { class: 'cell cinc' }, mi.map(row),
          h('button', { type: 'button', class: 'addrow', text: '+ 수입', onclick: function () { openForm({ kind: 'in', person: p.id }); } })),
        h('div', { class: 'sl bexp', text: '지출' }),
        // 분류 순서로 정렬, 분류는 왼쪽 색 점과 금액 색으로 표시 (금액은 입력한 항목만)
        h('div', { class: 'cell cexp' }, CATS.map(function (c) {
          return mo.filter(function (e) { return e.cat === c.id; }).map(row);
        }), h('button', { type: 'button', class: 'addrow', text: '+ 지출', onclick: function () { openForm({ kind: 'out', person: p.id }); } }))));
    });
    root.appendChild(h('div', { class: 'bwrap' }, board));

    root.appendChild(h('div', { class: 'foot' },
      h('button', { type: 'button', text: '가계부 설정', onclick: openSettings })));
    window.scrollTo(0, y);
  }

  /* ---------- 연간 ---------- */
  function renderYear() {
    var sy = window.scrollY;
    root.textContent = '';
    var yr = +month.slice(0, 4);
    root.appendChild(h('div', { class: 'btop' }, h('div', { class: 'bmon' },
      h('button', { type: 'button', class: 'mbtn', 'aria-label': '이전 해', text: '‹', onclick: function () { month = (yr - 1) + month.slice(4); render(); } }),
      h('b', { text: yr + '년' }),
      h('button', { type: 'button', class: 'mbtn', 'aria-label': '다음 해', text: '›', onclick: function () { month = (yr + 1) + month.slice(4); render(); } })), tabs()));
    var all = B.year(yr), ppl = B.people();
    var inc = all.filter(function (e) { return e.kind === 'in'; }), out = all.filter(function (e) { return e.kind === 'out'; });
    var byCat = {}; CATS.forEach(function (c) { byCat[c.id] = sum(out.filter(function (e) { return e.cat === c.id; })); });
    var tIn = sum(inc), tOut = sum(out), left = tIn - tOut;
    root.appendChild(h('section', { class: 'bsum' },
      h('div', { class: 'tot tin' }, h('span', { text: yr + '년 총수입' }), h('b', { text: won(tIn) })),
      h('div', { class: 'tot tout' }, h('span', { text: yr + '년 총지출' }), h('b', { text: won(tOut) }),
        h('ul', null, CATS.map(function (c) { return h('li', { class: 'c-' + c.id }, h('i'), h('span', { text: c.name }), h('em', { text: won(byCat[c.id]) })); }))),
      h('div', { class: 'left' + (left < 0 ? ' neg' : '') }, h('span', { text: '수입 − 지출' }), h('b', { text: (left < 0 ? '−' : '') + won(Math.abs(left)) }))));

    // 월별 추이: 달마다 수입 막대 + 지출 막대(분류별로 쌓음)
    var months = []; for (var i = 1; i <= 12; i++) months.push(yr + '-' + pad(i));
    var data = months.map(function (m) {
      var l = all.filter(function (e) { return e.month === m; }), o = {};
      CATS.forEach(function (c) { o[c.id] = sum(l.filter(function (e) { return e.kind === 'out' && e.cat === c.id; })); });
      return { m: m, inc: sum(l.filter(function (e) { return e.kind === 'in'; })), out: o, tout: CATS.reduce(function (t, c) { return t + o[c.id]; }, 0) };
    });
    var max = Math.max.apply(null, data.map(function (d) { return Math.max(d.inc, d.tout); }).concat([1]));
    function short(n) { return n >= 10000 ? Math.round(n / 10000).toLocaleString('ko-KR') + '만' : n ? n.toLocaleString('ko-KR') : ''; }
    var chart = h('div', { class: 'trend', role: 'img', 'aria-label': yr + '년 월별 수입과 지출' });
    data.forEach(function (d) {
      chart.appendChild(h('button', { type: 'button', class: 'tmo' + (d.m === month ? ' cur' : ''), title: label(d.m) + ' 수입 ' + won(d.inc) + ', 지출 ' + won(d.tout),
        onclick: function () { month = d.m; mode = 'month'; window.scrollTo(0, 0); render(); } },
        h('div', { class: 'tbars' },
          h('div', { class: 'tb inc', style: 'height:' + (d.inc / max * 100) + '%' }),
          h('div', { class: 'tb exp', style: 'height:' + (d.tout / max * 100) + '%' }, CATS.map(function (c) {
            return d.out[c.id] ? h('i', { class: 'c-' + c.id, style: 'height:' + (d.out[c.id] / (d.tout || 1) * 100) + '%' }) : null;
          }))),
        h('small', { text: (+d.m.slice(5)) + '월' })));
    });
    root.appendChild(h('section', { class: 'panel tpanel' },
      h('div', { class: 'thd' }, h('b', { text: '월별 추이' }),
        h('span', { class: 'tleg' }, h('i', { class: 'li inc' }), '수입', h('i', { class: 'li c-fixed' }), '고정 지출', h('i', { class: 'li c-saving' }), '고정 저축', h('i', { class: 'li c-spend' }), '일반 지출')),
      chart,
      h('p', { class: 'hint', text: '막대를 누르면 그 달 가계부로 가요.' })));

    // 월별 표
    var tb = h('tbody');
    data.forEach(function (d) {
      if (!d.inc && !d.tout) return;
      tb.appendChild(h('tr', { onclick: function () { month = d.m; mode = 'month'; window.scrollTo(0, 0); render(); } },
        h('td', { text: (+d.m.slice(5)) + '월' }), h('td', { class: 'n inc', text: short(d.inc) }), h('td', { class: 'n', text: short(d.tout) }),
        h('td', { class: 'n c-saving', text: short(d.out.saving) }), h('td', { class: 'n' + (d.inc - d.tout < 0 ? ' neg' : ''), text: (d.inc - d.tout < 0 ? '−' : '') + short(Math.abs(d.inc - d.tout)) })));
    });
    root.appendChild(h('section', { class: 'panel ytab' },
      tb.children.length ? h('table', null, h('thead', null, h('tr', null, ['월', '수입', '지출', '저축', '수입−지출'].map(function (t) { return h('th', { text: t }); }))), tb)
        : h('p', { class: 'none', text: yr + '년에는 아직 기록이 없어요.' })));

    // 사람별 연간
    root.appendChild(h('section', { class: 'panel ytab' }, h('table', null,
      h('thead', null, h('tr', null, ['사람', '수입', '지출', '저축'].map(function (t) { return h('th', { text: t }); }))),
      h('tbody', null, ppl.map(function (p) {
        var mi = inc.filter(function (e) { return e.person === p.id; }), mo = out.filter(function (e) { return e.person === p.id; });
        return h('tr', null, h('td', { text: p.name }), h('td', { class: 'n inc', text: won(sum(mi)) }), h('td', { class: 'n', text: won(sum(mo)) }),
          h('td', { class: 'n c-saving', text: won(sum(mo.filter(function (e) { return e.cat === 'saving'; }))) }));
      })))));
    root.appendChild(h('div', { class: 'foot' }, h('button', { type: 'button', text: '가계부 설정', onclick: openSettings })));
    window.scrollTo(0, sy);
  }

  function row(e) {
    return h('button', { type: 'button', class: 'erow c-' + e.cat, onclick: function () { openForm(e); } }, e.kind === 'out' ? h('i', { class: 'cd', title: catName(e.cat) }) : null,
      h('span', null, e.name || catName(e.cat), e.repeat === 'until' ? h('i', { class: 'rp' + (activeIn(e, shift(month, 1)) ? '' : ' end'), text: '~' + shortYM(e.until) }) : null),
      h('b', { text: won(+e.amount) }));
  }

  /* ---------- 입력 / 수정 ---------- */
  function openForm(e) {
    var isNew = !e.id;
    var d = { kind: e.kind || 'out', cat: e.cat || (e.kind === 'in' ? 'income' : ''), person: e.person, name: e.name || '', amount: e.amount || '', date: e.date || todayIn(month), note: e.note || '', repeat: e.repeat || 'once', until: e.until || '' };
    sheet(function (box, close) {
      var err = h('p', { class: 'err' });
      var name = h('input', { class: 'in', type: 'text', maxLength: 30, value: d.name, placeholder: '항목 이름' });
      var amt = h('input', { class: 'in', type: 'text', inputMode: 'numeric', placeholder: '0', value: d.amount ? (+d.amount).toLocaleString('ko-KR') : '' });
      amt.addEventListener('input', function () { var n = amt.value.replace(/\D/g, '').slice(0, 10); amt.value = n ? (+n).toLocaleString('ko-KR') : ''; });
      var date = h('input', { class: 'in', type: 'date', value: d.date });
      var note = h('textarea', { class: 'in', rows: 2, maxLength: 200, placeholder: '메모 (선택)', value: d.note });

      function seg(opts, cur, onPick) {
        var w = h('div', { class: 'seg' });
        opts.forEach(function (o) {
          w.appendChild(h('button', { type: 'button', class: o.id === cur ? 'on' : '', 'aria-pressed': String(o.id === cur), text: o.name, onclick: function () {
            [].forEach.call(w.children, function (b) { b.className = ''; b.setAttribute('aria-pressed', 'false'); });
            this.className = 'on'; this.setAttribute('aria-pressed', 'true'); onPick(o.id);
          } }));
        });
        return w;
      }
      function fld(l, x, req) { return h('div', { class: 'fld' }, h('span', { class: 'lb' }, l, req ? h('em', { text: ' *' }) : null), x); }

      // 반복(기간): 수입, 고정 지출, 고정 저축에서만
      var untilIn = h('input', { class: 'in', type: 'month', value: d.until || shift(month, 11), 'aria-label': '끝나는 달' });
      var repBox = h('div');
      function drawRepeat() {
        repBox.textContent = '';
        var show = d.kind === 'in' || d.cat === 'fixed' || d.cat === 'saving';
        if (!show) { d.repeat = 'once'; return; }
        var untilWrap = h('div', { class: 'until', hidden: d.repeat !== 'until' }, h('span', { text: '끝나는 달' }), untilIn);
        repBox.appendChild(fld('매달 반복', h('div', null,
          seg(REPEATS, d.repeat, function (id) { d.repeat = id; untilWrap.hidden = id !== 'until'; }),
          untilWrap,
          h('p', { class: 'hint', text: '반복 항목은 다음 달에 [지난달 고정 항목 불러오기]로 이어져요. 끝나는 달이 지나면 더 이상 불러오지 않아요.' }))));
      }
      var kindBox = h('div');
      function drawKind() {
        kindBox.textContent = '';
        if (d.kind === 'in') {
          d.cat = 'income';
          kindBox.appendChild(fld('빠른 선택', h('div', { class: 'chips' }, INCOME_CHIPS.map(function (t) {
            return h('button', { type: 'button', class: 'chip' + (t === '월급' ? ' main' : ''), text: t, onclick: function () { name.value = t; if (t === '월급' && d.repeat === 'once') { d.repeat = 'forever'; drawRepeat(); } amt.focus(); } });
          }))));
          name.placeholder = '예) 월급';
        } else {
          if (d.cat === 'income') d.cat = '';
          kindBox.appendChild(fld('지출 분류', seg(CATS, d.cat, function (id) { d.cat = id; name.placeholder = CATS.filter(function (c) { return c.id === id; })[0].ph; if (isNew && d.repeat === 'once' && id !== 'spend') d.repeat = 'forever'; drawRepeat(); }), true));
          var c0 = CATS.filter(function (c) { return c.id === d.cat; })[0];
          name.placeholder = c0 ? c0.ph : '항목 이름';
        }
      }
      drawKind();

      var form = h('form', { novalidate: true },
        fld('누구', seg(B.people(), d.person, function (id) { d.person = id; }), true),
        fld('구분', seg([{ id: 'in', name: '수입' }, { id: 'out', name: '지출' }], d.kind, function (id) { d.kind = id; drawKind(); drawRepeat(); }), true),
        kindBox,
        fld('항목', name, true),
        fld('금액', h('div', { class: 'won' }, amt, h('span', { text: '원' })), true),
        repBox,
        fld('날짜', date),
        fld('메모', note),
        err,
        h('div', { class: 'acts' },
          isNew ? null : h('button', { type: 'button', class: 'btn dng', text: '삭제', onclick: function () {
            if (this.dataset.sure) { B.remove(e).then(function () { close(); toast('삭제했어요'); }); return; }
            this.dataset.sure = '1'; this.textContent = '한 번 더 누르면 삭제';
          } }),
          h('span', { class: 'sp' }),
          h('button', { type: 'button', class: 'btn', text: '취소', onclick: close }),
          h('button', { type: 'submit', class: 'btn pri', text: '저장' })));
      drawRepeat();
      form.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var a = +amt.value.replace(/\D/g, '');
        if (!d.person) { err.textContent = '누구의 항목인지 골라 주세요.'; return; }
        if (d.kind === 'out' && !d.cat) { err.textContent = '지출 분류를 골라 주세요.'; return; }
        if (!name.value.trim()) { err.textContent = '항목 이름을 넣어 주세요.'; name.focus(); return; }
        if (!a) { err.textContent = '금액을 넣어 주세요.'; amt.focus(); return; }
        var m = (date.value || '').slice(0, 7) || month;
        if (d.repeat === 'until' && (!untilIn.value || untilIn.value < m)) { err.textContent = '끝나는 달은 이 항목의 달(' + label(m) + ') 이후로 골라 주세요.'; return; }
        B.save({ id: e.id, month: m, kind: d.kind, cat: d.kind === 'in' ? 'income' : d.cat, person: d.person, name: name.value.trim(), amount: a, date: date.value, note: note.value.trim(), repeat: d.repeat, until: d.repeat === 'until' ? untilIn.value : '', series: e.series || '' })
          .then(function () { close(); toast(isNew ? '추가했어요' : '수정했어요'); if (m !== month) { month = m; render(); } });
      });
      box.appendChild(h('h3', { text: isNew ? (d.kind === 'in' ? '수입 추가' : '지출 추가') : '항목 수정' }));
      box.appendChild(form);
      if (isNew) setTimeout(function () { name.focus({ preventScroll: true }); }, 60);
    });
  }

  /* ---------- 사람(열) ---------- */
  function addPerson() {
    sheet(function (box, close) {
      var name = h('input', { class: 'in', type: 'text', maxLength: 10, placeholder: '예) 도율' });
      var err = h('p', { class: 'err' });
      box.appendChild(h('h3', { text: '열 추가' }));
      box.appendChild(h('p', { class: 'hint', style: 'margin:-6px 0 12px', text: '가계부에 사람(열)을 하나 더 만들어요.' }));
      var f = h('form', { novalidate: true }, h('div', { class: 'chips', style: 'margin-bottom:10px' }, ['도율', '할머니', '공동'].map(function (t) { return h('button', { type: 'button', class: 'chip', text: t, onclick: function () { name.value = t; } }); })),
        name, err, h('div', { class: 'acts', style: 'margin-top:14px' }, h('span', { class: 'sp' }), h('button', { type: 'button', class: 'btn', text: '취소', onclick: close }), h('button', { type: 'submit', class: 'btn pri', text: '추가' })));
      f.addEventListener('submit', function (ev) {
        ev.preventDefault(); var v = name.value.trim();
        if (!v) { err.textContent = '이름을 넣어 주세요.'; return; }
        if (B.people().some(function (p) { return p.name === v; })) { err.textContent = '같은 이름이 이미 있어요.'; return; }
        B.addPerson(v); close(); toast(v + ' 열을 추가했어요');
      });
      box.appendChild(f);
    });
  }
  function editPerson(p) {
    sheet(function (box, close) {
      var name = h('input', { class: 'in', type: 'text', maxLength: 10, value: p.name });
      var err = h('p', { class: 'err' });
      box.appendChild(h('h3', { text: '열 이름 바꾸기' }));
      var f = h('form', { novalidate: true }, name, err, h('div', { class: 'acts', style: 'margin-top:14px' },
        h('button', { type: 'button', class: 'btn dng', text: '열 삭제', onclick: function () {
          if (B.removePerson(p.id)) { close(); toast(p.name + ' 열을 지웠어요'); }
          else err.textContent = '이 사람의 항목이 남아 있어서 지울 수 없어요. 항목을 먼저 지워 주세요.';
        } }),
        h('span', { class: 'sp' }), h('button', { type: 'button', class: 'btn', text: '취소', onclick: close }), h('button', { type: 'submit', class: 'btn pri', text: '저장' })));
      f.addEventListener('submit', function (ev) { ev.preventDefault(); var v = name.value.trim(); if (!v) { err.textContent = '이름을 넣어 주세요.'; return; } B.renamePerson(p.id, v); close(); });
      box.appendChild(f);
    });
  }

  /* ---------- 가계부 설정 ---------- */
  function openSettings() {
    sheet(function (box, close) {
      box.appendChild(h('h3', { text: '가계부 설정' }));
      box.appendChild(h('div', { class: 'fld' }, h('span', { class: 'lb', text: '사람(열)' }),
        h('div', { class: 'plist' }, B.people().map(function (p) {
          return h('button', { type: 'button', class: 'pitem', onclick: function () { editPerson(p); } }, h('b', { text: p.name }), h('small', { text: '이름 바꾸기 · 삭제' }));
        }), h('button', { type: 'button', class: 'pitem add', onclick: addPerson }, h('b', { text: '+ 사람 추가' }), h('small', { text: '예) 도율' })))));
      var cur = h('input', { class: 'in', type: 'password', inputMode: 'numeric', maxLength: 4, placeholder: '지금 비밀번호' });
      var nw = h('input', { class: 'in', type: 'password', inputMode: 'numeric', maxLength: 4, placeholder: '새 비밀번호 4자리' });
      var nw2 = h('input', { class: 'in', type: 'password', inputMode: 'numeric', maxLength: 4, placeholder: '새 비밀번호 한 번 더' });
      var err = h('p', { class: 'err' });
      box.appendChild(h('div', { class: 'fld' }, h('span', { class: 'lb', text: '비밀번호 바꾸기' }),
        h('div', { class: 'pinform' }, cur, nw, nw2), err,
        h('p', { class: 'hint', text: '바꾸면 이 기기를 포함해 모든 가족 기기에서 새 비밀번호를 한 번 다시 넣어야 해요.' }),
        h('div', { class: 'acts', style: 'margin-top:8px' }, h('button', { type: 'button', class: 'btn', text: '비밀번호 바꾸기', onclick: function () {
          if (!/^\d{4}$/.test(nw.value)) { err.textContent = '새 비밀번호는 숫자 4자리예요.'; return; }
          if (nw.value !== nw2.value) { err.textContent = '새 비밀번호 두 칸이 달라요.'; return; }
          B.changePin(cur.value, nw.value).then(function () { close(); toast('비밀번호를 바꿨어요. 새 비밀번호를 넣어 주세요'); render(); },
            function (e) { err.textContent = e && e.code === 'bad_pin' ? '지금 비밀번호가 맞지 않아요.' : errMsg(e); });
        } }))));
      box.appendChild(h('div', { class: 'fld' }, h('span', { class: 'lb', text: '이 기기' }),
        h('div', { class: 'acts' }, h('button', { type: 'button', class: 'btn dng', text: '이 기기에서 가계부 잠그기', onclick: function () { B.lock(); close(); render(); } })),
        h('p', { class: 'hint', text: '잠그면 다음에 가계부에 들어올 때 비밀번호를 다시 물어요.' })));
      box.appendChild(h('div', { class: 'acts', style: 'margin-top:12px' }, h('span', { class: 'sp' }), h('button', { type: 'button', class: 'btn', text: '닫기', onclick: close })));
    });
  }

  B.onChange(function () { if (!document.getElementById('view-budget').hidden) render(); });
  self.ViewHooks = self.ViewHooks || {};
  self.ViewHooks.budget = function () { render(); if (B.refresh) B.refresh(); }; // 열 때마다 시트에서 최신 내용 받기
})();
