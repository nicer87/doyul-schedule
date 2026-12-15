/*
 * 주식(연금계좌) 화면.
 * 비밀번호(가계부와 별도) → 아빠/엄마 선택(첫 화면은 기기마다 설정)
 * 위: 모든 계좌 합계(원금·평가액·수익·수익률)
 * 계좌별 보유 현황(분류별 목표 비중 대비) · 연도별 수익률 · 연금 계산기
 * 저장·데이터는 StockStore 에 맡긴다.
 */
(function () {
  'use strict';
  var T = self.StockStore, h = self.UI.h, toast = self.UI.toast, sheet = self.UI.sheet;
  var root = document.getElementById('stockRoot');
  if (!root || !T) return;
  var person = null;
  function errMsg(e) { return self.Remote ? self.Remote.message(e) : '비밀번호가 맞지 않아요.'; }
  var open = {};                         // 펼친 계좌
  var GC = ['#3a6ff0', '#d4573b', '#1f9d6a', '#9a6a1c', '#8b5cf6', '#0e9aa7', '#c026d3'];

  function won(n) { return Math.round(n || 0).toLocaleString('ko-KR') + '원'; }
  function signWon(n) { return (n > 0 ? '+' : n < 0 ? '−' : '') + won(Math.abs(n)); }
  function pct(x, d) { return (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x * 100).toFixed(d == null ? 1 : d) + '%'; }
  function man(n) { var a = Math.abs(n); return (n < 0 ? '−' : '') + (a >= 10000 ? Math.round(a / 10000).toLocaleString('ko-KR') + '만원' : won(a)); }
  function val(it) { return (+it.price || 0) * (+it.qty || 0); }
  function pname(id) { var p = T.people().filter(function (x) { return x.id === id; })[0]; return p ? p.name : ''; }
  function acctVal(a) { return a.groups.reduce(function (t, g) { return t + g.items.reduce(function (s, it) { return s + val(it); }, 0); }, 0); }
  function cls(n) { return n > 0 ? 'up' : n < 0 ? 'down' : ''; }
  function num(el) { return +String(el.value).replace(/[^\d.]/g, '') || 0; }
  function commas(el) { el.addEventListener('input', function () { var n = el.value.replace(/\D/g, '').slice(0, 13); el.value = n ? (+n).toLocaleString('ko-KR') : ''; }); }

  /* ---------- 잠금 ---------- */
  function gate() {
    root.textContent = '';
    if (!T.pinIsSet()) {
      var first = null;
      root.appendChild(self.UI.pinPad('주식 비밀번호 정하기', '주식 화면에 쓸 숫자 4자리를 정해 주세요. 가계부와 따로예요.', function (v, reset) {
        if (!first) { first = v; reset(); root.querySelector('.pmsg').textContent = '한 번 더 입력해 주세요.'; return; }
        if (v !== first) { first = null; reset('두 번 입력한 숫자가 달라요. 처음부터 다시 정해 주세요.'); return; }
        T.setFirstPin(v).then(function () { toast('비밀번호를 정했어요'); render(); }, function (e) { first = null; reset(errMsg(e)); });
      }, '#7c3aed'));
      return;
    }
    root.appendChild(self.UI.pinPad('주식 잠금', '비밀번호 4자리를 입력해 주세요. 이 기기는 다음부터 묻지 않아요.', function (v, reset) {
      T.unlock(v).then(render, function (e) { reset(errMsg(e)); });
    }, '#7c3aed'));
  }

  /* ---------- 화면 ---------- */
  function render() {
    if (!T.unlocked()) { gate(); return; }
    if (!person) person = T.startPerson();
    var sy = window.scrollY;
    root.textContent = '';
    var accts = T.accounts(person);
    var total = accts.reduce(function (t, a) { return t + acctVal(a); }, 0);
    var prin = accts.reduce(function (t, a) { return t + a.principal; }, 0);
    var gain = total - prin, rate = prin ? gain / prin : 0;

    // 사람 선택
    root.appendChild(h('div', { class: 'btop' },
      h('div', { class: 'btabs who', role: 'tablist' }, T.people().map(function (p) {
        return h('button', { type: 'button', role: 'tab', 'aria-selected': String(p.id === person), class: p.id === person ? 'on' : '', text: p.name,
          onclick: function () { person = p.id; render(); } });
      })),
      h('span', { class: 'asof', text: T.asOf().slice(5).replace('-', '/') + ' 기준' + (T.pending && T.pending() ? ' · 저장 대기 ' + T.pending() : '') })));

    // 합계
    root.appendChild(h('section', { class: 'ssum' },
      h('span', { class: 'sl', text: pname(person) + ' 모든 계좌 평가액' }),
      h('b', { class: 'big', text: won(total) }),
      h('div', { class: 'srow' },
        h('div', null, h('span', { text: '원금' }), h('b', { text: won(prin) })),
        h('div', null, h('span', { text: '수익' }), h('b', { class: cls(gain), text: signWon(gain) })),
        h('div', null, h('span', { text: '수익률' }), h('b', { class: cls(gain), text: pct(rate) })))));

    root.appendChild(bear());

    if (!accts.length) {
      root.appendChild(h('section', { class: 'panel soon' }, h('b', { text: '아직 계좌가 없어요' }),
        h('p', { text: '아래 [+ 계좌 추가]로 만들거나, 주식 설정에서 계좌 주인을 바꿔 주세요.' })));
    }

    // 계좌별
    accts.forEach(function (a) { root.appendChild(account(a)); });
    root.appendChild(h('button', { type: 'button', class: 'addacct', text: '+ ' + pname(person) + ' 계좌 추가', onclick: function () {
      editAccount({ name: '', owner: person, principal: 0, groups: [{ name: '주식', target: 100, items: [] }] });
    } }));

    if (accts.length) { root.appendChild(yearly(total)); root.appendChild(calculator(total)); }
    root.appendChild(h('div', { class: 'foot' }, h('button', { type: 'button', text: '주식 설정', onclick: settings })));
    window.scrollTo(0, sy);
  }

  // 계좌 카드: A(줄 목록) + B(분류 제목에 비중 막대·목표 눈금). 종목 줄을 누르면 그 종목 편집
  function account(a) {
    var v = acctVal(a), g = v - a.principal, r = a.principal ? g / a.principal : 0;
    var isOpen = open[a.id] !== false;
    var groups = a.groups.map(function (gr, i) {
      var gv = gr.items.reduce(function (s, it) { return s + val(it); }, 0);
      return { g: gr, gi: i, v: gv, cur: v ? gv / v : 0, diff: gv - v * gr.target / 100, color: GC[i % GC.length] };
    }).filter(function (x) { return x.v > 0 || x.g.target > 0; });
    var scale = Math.max.apply(null, groups.map(function (x) { return Math.max(x.cur * 100, x.g.target); }).concat([10])) * 1.12;
    var body = h('div', { class: 'abody', hidden: !isOpen },
      groups.map(function (x) {
        var ok = Math.abs(x.diff) < 50000;
        return h('div', { class: 'sg' },
          h('div', { class: 'sgh' },
            h('i', { class: 'dot', style: 'background:' + x.color }), h('b', { text: x.g.name }),
            h('span', { class: 'wt', text: '현재 ' + (x.cur * 100).toFixed(1) + '% · 목표 ' + x.g.target + '%' }),
            h('em', { class: 'df ' + (ok ? 'ok' : x.diff < 0 ? 'buy' : 'sell'), text: ok ? '맞음' : (x.diff < 0 ? man(-x.diff) + ' 부족' : man(x.diff) + ' 초과') })),
          h('div', { class: 'tbar', 'aria-hidden': 'true' },
            h('i', { style: 'width:' + (x.cur * 100 / scale * 100) + '%;background:' + x.color }),
            x.g.target ? h('b', { style: 'left:' + (x.g.target / scale * 100) + '%' }) : null),
          x.g.items.map(function (it, ii) {
            if (!(it.qty > 0)) return null;
            return h('button', { type: 'button', class: 'srow2', onclick: function () { editStock(a, x.gi, ii); } },
              h('span', { class: 'sl2' }, h('b', { text: it.name || it.code }), h('small', { text: it.qty.toLocaleString('ko-KR') + '주 · ' + (+it.price ? (+it.price).toLocaleString('ko-KR') + '원' : '시세 불러오는 중') })),
              h('span', { class: 'sr2' }, h('b', { text: won(val(it)) }), h('small', { text: v ? (val(it) / v * 100).toFixed(1) + '%' : '' })));
          }));
      }),
      h('div', { class: 'afoot' },
        h('button', { type: 'button', text: '+ 종목 추가', onclick: function () { editStock(a, -1, -1); } }),
        h('button', { type: 'button', text: '계좌 설정', onclick: function () { editAccount(JSON.parse(JSON.stringify(a))); } })),
      h('p', { class: 'hint', text: '막대는 지금 비중, 세로 눈금은 목표 비중. 부족·초과는 5만원 미만이면 맞음으로 보여요.' }));
    return h('section', { class: 'acct' },
      h('button', { type: 'button', class: 'ahd', 'aria-expanded': String(isOpen), onclick: function () { open[a.id] = !isOpen; render(); } },
        h('span', { class: 'an' }, h('b', { text: a.name }), h('small', { text: '원금 ' + won(a.principal) })),
        h('span', { class: 'av' }, h('b', { text: won(v) }), h('small', { class: cls(g), text: signWon(g) + ' (' + pct(r) + ')' })),
        h('span', { class: 'chev', text: isOpen ? '▴' : '▾' })),
      body);
  }

  // 종목 하나 편집 (gi < 0 이면 새 종목)
  function editStock(acct, gi, ii) {
    var a = JSON.parse(JSON.stringify(acct)), isNew = gi < 0;
    var it = isNew ? { code: '', name: '', qty: '', price: '' } : a.groups[gi].items[ii];
    var gsel = isNew ? 0 : gi;
    sheet(function (box, close) {
      var code = h('input', { class: 'in', type: 'text', maxLength: 12, value: it.code, placeholder: '360750 또는 SCHD', autocapitalize: 'characters' });
      var nm = h('input', { class: 'in', type: 'text', maxLength: 30, value: it.name, placeholder: '종목 이름' });
      var qty = h('input', { class: 'in', type: 'text', inputMode: 'numeric', value: it.qty === '' ? '' : (+it.qty).toLocaleString('ko-KR'), placeholder: '0' });
      var pr = h('input', { class: 'in', type: 'text', inputMode: 'numeric', value: +it.price ? (+it.price).toLocaleString('ko-KR') : '', placeholder: '테스트용 직접 입력' });
      [qty, pr].forEach(commas);
      code.addEventListener('change', function () { code.value = code.value.trim().toUpperCase(); var p = T.priceOf(code.value); if (p && !num(pr)) pr.value = p.toLocaleString('ko-KR'); });
      var gs = h('select', { class: 'in' }, a.groups.map(function (g, i) { return h('option', { value: i, text: g.name + ' (목표 ' + g.target + '%)', selected: i === gsel }); }));
      var err = h('p', { class: 'err' });
      var val0 = h('p', { class: 'hint' });
      function preview() { val0.textContent = num(pr) ? '평가금 ' + won(num(qty) * num(pr)) : ''; }
      [qty, pr].forEach(function (el) { el.addEventListener('input', preview); }); preview();
      function fld(l, x, hint) { return h('div', { class: 'fld' }, h('span', { class: 'lb', text: l }), x, hint ? h('p', { class: 'hint', text: hint }) : null); }
      var f = h('form', { novalidate: true },
        h('div', { class: 'two' }, fld('종목코드 · 티커', code), fld('주수', h('div', { class: 'won' }, qty, h('span', { text: '주' })))),
        fld('종목 이름', nm),
        fld('분류', gs),
        T.livePrices ? h('p', { class: 'hint', text: +it.price ? '현재가 ' + won(+it.price) + ' (구글 시트가 자동으로 가져와요)' : '현재가는 저장한 뒤 구글 시트가 자동으로 가져와요 (1~2분).' })
          : fld('현재가', h('div', { class: 'won' }, pr, h('span', { text: '원' })), '테스트 버전이라 직접 넣어요. 실제 앱에서는 시트가 자동으로 가져와요.'),
        val0, err,
        h('div', { class: 'acts' },
          isNew ? null : h('button', { type: 'button', class: 'btn dng', text: '삭제', onclick: function () {
            if (this.dataset.sure) { a.groups[gi].items.splice(ii, 1); T.saveAccount(a); close(); toast('종목을 지웠어요'); return; }
            this.dataset.sure = '1'; this.textContent = '한 번 더 누르면 삭제';
          } }),
          h('span', { class: 'sp' }), h('button', { type: 'button', class: 'btn', text: '취소', onclick: close }), h('button', { type: 'submit', class: 'btn pri', text: '저장' })));
      f.addEventListener('submit', function (e) {
        e.preventDefault();
        var c = code.value.trim().toUpperCase();
        if (!c) { err.textContent = '종목코드를 넣어 주세요.'; code.focus(); return; }
        if (!/^(\d{6}|[A-Z0-9][A-Z0-9.\-:]{0,11})$/.test(c)) { err.textContent = '종목코드 형식을 확인해 주세요. 국내 6자리 또는 미국 티커예요.'; return; }
        var ni = { code: c, name: nm.value.trim() || c, qty: Math.round(num(qty)), price: T.livePrices ? (c === it.code ? +it.price || 0 : T.priceOf(c)) : num(pr) };
        var to = +gs.value;
        if (isNew) a.groups[to].items.push(ni);
        else if (to === gi) a.groups[gi].items[ii] = ni;
        else { a.groups[gi].items.splice(ii, 1); a.groups[to].items.push(ni); }
        T.saveAccount(a); close(); toast(isNew ? '종목을 추가했어요' : '저장했어요');
      });
      box.appendChild(h('h3', { text: isNew ? a.name + ' · 종목 추가' : (it.name || it.code) }));
      box.appendChild(f);
      if (isNew) setTimeout(function () { code.focus({ preventScroll: true }); }, 60);
    });
  }

  /* ---------- 하락장 대응 (BEAR PLAN) ---------- */
  // 단계: 52주 최고 종가 대비 하락률이 각 단계 기준 이하이면 그 단계. 판정은 확정된 최근 종가로.
  function bearState() {
    var m = T.market(), steps = T.steps();
    var dd = (m.close / m.high52 - 1) * 100, prevDd = (m.prevClose / m.high52 - 1) * 100, up = (m.close / m.low52 - 1) * 100;
    var stage = 0; steps.forEach(function (st) { if (dd <= st.dd + 1e-9) stage = st.n; });
    var status = dd <= -20 ? '약세장' : dd <= -10 ? '조정장' : up >= 20 ? '강세장' : '정상';
    var next = steps.filter(function (st) { return st.n === stage + 1; })[0];
    return { m: m, steps: steps, dd: dd, prevDd: prevDd, up: up, stage: stage, status: status, next: next };
  }
  function acctById(id) { return T.allAccounts().filter(function (a) { return a.id === id; })[0]; }
  function actAmount(act, acctId) {
    if (!act) return 0;
    if (act.base === 'reserve') return T.reserve().deposit * act.pct / 100;
    var a = acctById(acctId); return a ? acctVal(a) * act.pct / 100 : 0;
  }
  function amtText(act, acctId) { return act.base === 'reserve' ? '' : '≈ ' + man(actAmount(act, acctId)); }
  function actLine(label, act, acctId) {
    return act ? h('div', { class: 'act' }, h('span', { class: 'al', text: label }), h('span', { class: 'at', text: act.text }), h('b', { text: amtText(act, acctId) })) : null;
  }
  function bear() {
    if (!(T.market().close > 0 && T.market().high52 > 0)) return h('section', { class: 'bear' }, h('div', { class: 'bh' }, h('b', { text: '하락장 대응' })), h('p', { class: 'hint', text: 'S&P 500 기록을 불러오는 중이에요. 구글 시트의 [지수기록] 탭에 값이 있는지 확인해 주세요.' }));
    var b = bearState(), done = T.bearDone();
    var cls2 = { '정상': 'bk-ok', '강세장': 'bk-ok', '조정장': 'bk-warn', '약세장': 'bk-bad' }[b.status];
    var pending = b.steps.filter(function (st) { return st.n <= b.stage && !done[st.n]; });
    var anyDone = Object.keys(done).length > 0;
    var maxDd = 50, pos = Math.min(100, Math.max(0, -b.dd / maxDd * 100));
    var box = h('section', { class: 'bear ' + cls2 },
      h('div', { class: 'bh' }, h('b', { text: '하락장 대응' }), h('span', { class: 'pill ' + cls2, text: b.status }),
        h('button', { type: 'button', class: 'mini', text: '전체 계획', onclick: planSheet })),
      h('div', { class: 'bdd' }, h('b', { class: b.dd < 0 ? 'down' : 'up', text: (b.dd < 0 ? '−' : '+') + Math.abs(b.dd).toFixed(1) + '%' }),
        h('span', { text: b.m.index + ' 최근 종가 ' + b.m.close.toLocaleString('ko-KR') + ' · 52주 최고 ' + b.m.high52.toLocaleString('ko-KR') })),
      // 단계 눈금
      h('div', { class: 'ruler', 'aria-hidden': 'true' },
        h('div', { class: 'zone z1' }), h('div', { class: 'zone z2' }),
        b.steps.map(function (st) { return h('i', { class: 'tick' + (done[st.n] ? ' done' : ''), style: 'left:' + (-st.dd / maxDd * 100) + '%' }); }),
        h('em', { class: 'mark', style: 'left:' + pos + '%' })),
      h('div', { class: 'rlab' }, h('span', { text: '0%' }), h('span', { text: '−10% 조정장' }), h('span', { text: '−20% 약세장' }), h('span', { text: '−50%' })),
      h('p', { class: 'bnext', text: b.stage
        ? '지금 ' + b.stage + '단계 (' + b.steps[b.stage - 1].dd + '% 이하)' + (b.next ? ' · 다음 ' + b.next.n + '단계까지 ' + (b.dd - b.next.dd).toFixed(1) + '%p' : '')
        : '1단계(−10%)까지 ' + (b.dd + 10).toFixed(1) + '%p 남았어요' }));
    if (pending.length) {
      box.appendChild(h('div', { class: 'todo' }, h('b', { text: '할 일 (확정 종가 기준, 하루 뒤 실행)' }), pending.map(function (st) {
        return h('div', { class: 'tstep' }, h('div', { class: 'tsh' }, h('b', { text: st.n + '단계 · ' + st.dd + '%' }),
          h('button', { type: 'button', class: 'mini pri', text: '실행함', onclick: function () { T.setBearDone(st.n, today()); toast(st.n + '단계를 실행함으로 표시했어요'); } })),
          actLine('연금저축', st.pension, 'pension'), actLine('IRP', st.irp, 'irp'), st.memo ? h('small', { text: '목표 비중 메모: ' + st.memo }) : null);
      })));
    }
    if (anyDone && b.dd > T.recoverAt()) {
      box.appendChild(h('p', { class: 'recover', text: '회복: 하락률이 ' + T.recoverAt() + '% 위로 돌아왔어요. 하락장 때 옮긴 비중을 원래 목표 비중으로 되돌릴지 검토하세요. 정리했으면 전체 계획에서 실행 기록을 지우면 돼요.' }));
    }
    return box;
  }
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function planSheet() {
    var b = bearState(), done = T.bearDone();
    sheet(function (box, close) {
      box.appendChild(h('h3', { text: '하락장 대응 계획 (BEAR PLAN)' }));
      box.appendChild(h('div', { class: 'rules' },
        h('p', null, h('b', { text: '판정 ' }), b.m.index + ' 확정 종가가 52주 최고 종가에서 얼마나 내려왔는지로 정해요. 장중 숫자가 아니라 종가를 보고 하루 뒤에 실행해요.'),
        h('p', null, h('b', { text: '상태 ' }), '−10% 이하 조정장, −20% 이하 약세장, 52주 최저가보다 20% 이상 오르면 강세장, 나머지는 정상이에요.'),
        h('p', null, h('b', { text: '단계 ' }), '−10%부터 3%p마다 한 단계, 14단계(−49%)까지예요. 실행한 단계는 기록해서 같은 단계를 두 번 하지 않아요.'),
        h('p', null, h('b', { text: '회복 (새로 추가) ' }), '실행한 단계가 있는데 하락률이 ' + T.recoverAt() + '% 위로 돌아오면 원래 목표 비중으로 되돌릴지 알려 줘요.')));
      var tb = h('tbody', null, b.steps.map(function (st) {
        var lvl = b.m.high52 * (1 + st.dd / 100);
        return h('tr', { class: st.n <= b.stage ? 'hit' : '' },
          h('td', null, h('b', { text: st.n }), h('small', { text: st.dd + '%' }), h('small', { text: Math.round(lvl).toLocaleString('ko-KR') })),
          h('td', null, st.pension ? [h('span', { text: st.pension.text }), h('small', { text: amtText(st.pension, 'pension') })] : '-'),
          h('td', null, st.irp ? [h('span', { text: st.irp.text }), h('small', { text: amtText(st.irp, 'irp') })] : '-'),
          h('td', null, h('button', { type: 'button', class: 'mini' + (done[st.n] ? ' pri' : ''), text: done[st.n] ? done[st.n].slice(5).replace('-', '/') : '—', 'aria-label': st.n + '단계 실행 기록',
            onclick: function () { T.setBearDone(st.n, done[st.n] ? null : today()); close(); planSheet(); } })));
      }));
      box.appendChild(h('div', { class: 'ytab plan' }, h('table', null, h('thead', null, h('tr', null, ['단계 · 지수', '연금저축', 'IRP', '실행'].map(function (t) { return h('th', { text: t }); }))), tb)));
      box.appendChild(h('p', { class: 'hint', text: '금액은 그 계좌의 지금 평가액으로 계산한 대략값이에요. 실행 칸을 누르면 오늘 날짜로 기록되고, 다시 누르면 지워져요.' }));
      box.appendChild(h('div', { class: 'fld', style: 'margin-top:10px' }, h('span', { class: 'lb', text: '국내상장 ETF 52주 최고가 대비' }),
        h('div', { class: 'etfs' }, b.m.etfs.map(function (e) { var d = (e.price / e.high52 - 1) * 100; return h('div', null, h('span', { text: e.name }), h('b', { class: 'down', text: '−' + Math.abs(d).toFixed(1) + '%' })); })),
        h('p', { class: 'hint', text: '환율이 같이 움직여서 S&P 500 지수와 하락률이 다를 수 있어요. 판정은 지수로만 해요.' })));
      box.appendChild(h('div', { class: 'acts', style: 'margin-top:12px' },
        Object.keys(done).length ? h('button', { type: 'button', class: 'btn dng', text: '실행 기록 모두 지우기', onclick: function () { T.clearBear(); close(); toast('실행 기록을 지웠어요'); } }) : null,
        h('span', { class: 'sp' }), h('button', { type: 'button', class: 'btn', text: '닫기', onclick: close })));
    });
  }

  /* ---------- 연도별 수익률 (적립식) ---------- */
  // 수정 디츠(Modified Dietz): 그해 수익 ÷ (연초 평가액 + 그해 납입액 × 1/2)
  // 납입이 1년 동안 고르게 들어갔다고 보고, 넣은 돈 때문에 생긴 증가는 수익에서 뺀다.
  function yearly(total) {
    var rows = T.years(person);
    var tb = h('tbody', null, rows.map(function (r) {
      var gain = r.end - r.start - r.paid, base = r.start + r.paid / 2, rt = base ? gain / base : 0;
      return h('tr', { onclick: function () { editYear(r, total); } }, h('td', { text: r.year + '년' }), h('td', { class: 'n', text: man(r.end) }),
        h('td', { class: 'n', text: man(r.paid) }), h('td', { class: 'n ' + cls(gain), text: man(gain) }), h('td', { class: 'n ' + cls(gain), text: pct(rt) }));
    }));
    return h('section', { class: 'panel scard' },
      h('div', { class: 'thd' }, h('b', { text: '연도별 수익률' }), h('button', { type: 'button', class: 'mini', text: '+ 기록', onclick: function () { editYear(null, total); } })),
      rows.length ? h('div', { class: 'ytab' }, h('table', null, h('thead', null, h('tr', null, ['연도', '연말', '납입', '수익', '수익률'].map(function (t) { return h('th', { text: t }); }))), tb))
        : h('p', { class: 'none', text: '연말마다 평가액과 그해 넣은 돈을 기록하면, 넣은 돈을 뺀 실제 수익률이 연도별로 나와요.' }),
      h('p', { class: 'hint', text: '적립식은 원금이 계속 늘어서 "평가액 ÷ 원금"으로는 해마다 비교가 안 돼요. 그래서 그해 수익(연말 − 연초 − 납입)을 연초 평가액 + 납입액의 절반으로 나눠요(수정 디츠 방식).' }));
  }
  function editYear(r, total) {
    var isNew = !r, prev = T.years(person).filter(function (x) { return !r || x.year < r.year; }).pop();
    var y0 = new Date().getFullYear();
    sheet(function (box, close) {
      var yr = h('input', { class: 'in', type: 'number', inputMode: 'numeric', min: 2000, max: 2100, value: r ? r.year : (prev ? prev.year + 1 : y0) });
      var st = h('input', { class: 'in', type: 'text', inputMode: 'numeric', value: r ? r.start.toLocaleString('ko-KR') : prev ? prev.end.toLocaleString('ko-KR') : '' });
      var pd = h('input', { class: 'in', type: 'text', inputMode: 'numeric', value: r ? r.paid.toLocaleString('ko-KR') : '' });
      var en = h('input', { class: 'in', type: 'text', inputMode: 'numeric', value: r ? r.end.toLocaleString('ko-KR') : Math.round(total).toLocaleString('ko-KR') });
      [st, pd, en].forEach(commas);
      var err = h('p', { class: 'err' });
      function fld(l, x, hint) { return h('div', { class: 'fld' }, h('span', { class: 'lb', text: l }), x, hint ? h('p', { class: 'hint', text: hint }) : null); }
      var f = h('form', { novalidate: true },
        fld('연도', yr),
        fld('연초 평가액', st, '그해 1월 1일 무렵 모든 계좌 평가액 (처음 시작한 해는 0)'),
        fld('그해 넣은 돈', pd, '그해 납입한 금액 합계 (세액공제 내역이나 증권사 앱의 연도별 납입액)'),
        fld('연말 평가액', en, '12월 31일 무렵 모든 계좌 평가액 (올해는 지금 평가액이 들어가 있어요)'),
        err,
        h('div', { class: 'acts' }, isNew ? null : h('button', { type: 'button', class: 'btn dng', text: '삭제', onclick: function () { T.removeYear(person, r.year); close(); } }),
          h('span', { class: 'sp' }), h('button', { type: 'button', class: 'btn', text: '취소', onclick: close }), h('button', { type: 'submit', class: 'btn pri', text: '저장' })));
      f.addEventListener('submit', function (e) {
        e.preventDefault();
        var y = Math.round(+yr.value);
        if (!(y >= 2000 && y <= 2100)) { err.textContent = '연도를 확인해 주세요.'; return; }
        if (!num(en)) { err.textContent = '연말 평가액을 넣어 주세요.'; return; }
        if (r && r.year !== y) T.removeYear(person, r.year);
        T.saveYear({ person: person, year: y, start: num(st), paid: num(pd), end: num(en) }); close(); toast('저장했어요');
      });
      box.appendChild(h('h3', { text: isNew ? '연도별 기록 추가' : r.year + '년 기록' }));
      box.appendChild(f);
    });
  }

  /* ---------- 연금 계산기 ---------- */
  function calculator(total) {
    var now = h('input', { class: 'in', type: 'text', inputMode: 'numeric', value: Math.round(total).toLocaleString('ko-KR') });
    var wait = h('input', { class: 'in', type: 'number', inputMode: 'numeric', min: 0, max: 40, value: 0 });
    var add = h('input', { class: 'in', type: 'text', inputMode: 'numeric', value: '' , placeholder: '0' });
    var g1 = h('input', { class: 'in', type: 'number', inputMode: 'decimal', step: 0.5, value: 5 });
    var g2 = h('input', { class: 'in', type: 'number', inputMode: 'decimal', step: 0.5, value: 3 });
    var yrs = h('input', { class: 'in', type: 'number', inputMode: 'numeric', min: 10, max: 50, value: 30 });
    var tax = h('select', { class: 'in' }, h('option', { value: 5.5, text: '만 55~69세 5.5%' }), h('option', { value: 4.4, text: '만 70~79세 4.4%' }), h('option', { value: 3.3, text: '만 80세 이상 3.3%' }));
    [now, add].forEach(commas);
    var out = h('div', { class: 'cout' });
    function f(l, x, u) { return h('label', { class: 'cf' }, h('span', { text: l }), h('span', { class: 'cu' }, x, u ? h('em', { text: u }) : null)); }
    function calc() {
      var P = num(now), n = Math.max(0, +wait.value || 0), C = num(add), r1 = (+g1.value || 0) / 100, r2 = (+g2.value || 0) / 100, Y = Math.max(1, +yrs.value || 30);
      var m1 = Math.pow(1 + r1, 1 / 12) - 1, m2 = Math.pow(1 + r2, 1 / 12) - 1, N = Y * 12, k = n * 12;
      var fv = P * Math.pow(1 + m1, k) + (m1 ? C * (Math.pow(1 + m1, k) - 1) / m1 : C * k);
      var pay = m2 ? fv * m2 / (1 - Math.pow(1 + m2, -N)) : fv / N;
      var t = +tax.value / 100, yearPay = pay * 12;
      out.textContent = '';
      out.appendChild(h('div', { class: 'cbig' }, h('span', { text: '매달 받는 돈 (세전)' }), h('b', { text: won(pay) })));
      out.appendChild(h('div', { class: 'srow' },
        h('div', null, h('span', { text: '세후 약' }), h('b', { text: won(pay * (1 - t)) })),
        h('div', null, h('span', { text: '1년' }), h('b', { text: man(yearPay) })),
        h('div', null, h('span', { text: n ? n + '년 뒤 모인 돈' : '총 받는 돈' }), h('b', { text: man(n ? fv : pay * N) }))));
      if (yearPay > 15000000) out.appendChild(h('p', { class: 'warn', text: '1년에 1,500만원을 넘어요. 넘으면 종합과세나 16.5% 분리과세 중 골라야 해서 세금이 늘 수 있어요. 받는 기간을 늘리거나 나눠 받는 방법을 확인해 보세요.' }));
    }
    [now, wait, add, g1, g2, yrs, tax].forEach(function (el) { el.addEventListener('input', calc); el.addEventListener('change', calc); });
    calc();
    return h('section', { class: 'panel scard calc' },
      h('div', { class: 'thd' }, h('b', { text: '연금 계산기' })),
      h('div', { class: 'cgrid' },
        f('지금 평가액', now, '원'), f('받기 시작까지', wait, '년'),
        f('그동안 매달 더 넣을 돈', add, '원'), f('모으는 동안 연 수익률', g1, '%'),
        f('받는 동안 연 수익률', g2, '%'), f('받는 기간', yrs, '년'),
        f('받을 때 나이 (세율)', tax)),
      out,
      h('p', { class: 'hint', text: '받는 기간 동안 남은 돈도 계속 굴린다고 보고, 매달 같은 금액을 받아 기간 끝에 0원이 되게 계산했어요. 세금은 전액에 세율을 곱한 대략값이에요(세액공제 받지 않은 납입금은 실제로는 비과세). 참고용이며 실제 금액은 증권사 연금 수령 조회로 확인하세요.' }));
  }

  /* ---------- 계좌·종목 편집 ---------- */
  // 종목코드(국내 6자리 또는 미국 티커), 이름, 주수, 분류·목표 비중을 고친다.
  // 현재가: PWA 에서는 시트의 GOOGLEFINANCE 가 자동으로 채움. 테스트 버전에서는 같은 종목이 이미 있으면 그 값, 없으면 직접 입력.
  function editAccount(a) {
    var isNew = !a.id;
    sheet(function (box, close) {
      var name = h('input', { class: 'in', type: 'text', maxLength: 20, value: a.name, placeholder: '예) 엄마 연금저축' });
      var prin = h('input', { class: 'in', type: 'text', inputMode: 'numeric', value: a.principal ? a.principal.toLocaleString('ko-KR') : '', placeholder: '0' });
      commas(prin);
      var owner = a.owner || person;
      var gbox = h('div', { class: 'gedit' }), sumEl = h('p', { class: 'hint' }), err = h('p', { class: 'err' });
      function sumTarget() { var t = a.groups.reduce(function (s, g) { return s + (+g.target || 0); }, 0); sumEl.textContent = '목표 비중 합계 ' + (Math.round(t * 100) / 100) + '%' + (Math.abs(t - 100) > 0.5 ? ' (100%가 아니에요)' : ''); sumEl.className = 'hint' + (Math.abs(t - 100) > 0.5 ? ' bad' : ''); }
      function inp(o, k, attrs, onv) {
        var el = h('input', Object.assign({ class: 'in' }, attrs, { value: o[k] == null ? '' : o[k] }));
        el.addEventListener('input', function () { o[k] = attrs.inputMode === 'numeric' || attrs.inputMode === 'decimal' ? el.value.replace(/[^\d.]/g, '') : el.value; if (onv) onv(); });
        return el;
      }
      function draw() {
        gbox.textContent = '';
        a.groups.forEach(function (g, gi) {
          gbox.appendChild(h('div', { class: 'ghead' },
            inp(g, 'name', { type: 'text', maxLength: 20, placeholder: '분류 이름 (예: 나스닥)', 'aria-label': '분류 이름' }),
            h('label', { class: 'tg' }, h('span', { text: '목표' }), inp(g, 'target', { type: 'text', inputMode: 'decimal', 'aria-label': '목표 비중' }, sumTarget), h('em', { text: '%' })),
            h('button', { type: 'button', class: 'x', 'aria-label': '분류 삭제', text: '×', onclick: function () {
              if (g.items.length) { err.textContent = '종목이 남은 분류(' + g.name + ')는 지울 수 없어요. 종목을 다른 분류로 옮기거나 지워 주세요.'; return; }
              a.groups.splice(gi, 1); draw();
            } })));
        });
        gbox.appendChild(h('button', { type: 'button', class: 'addrow', text: '+ 분류', onclick: function () { a.groups.push({ name: '', target: 0, items: [] }); draw(); } }));
        sumTarget();
      }
      draw();
      var f = h('form', { novalidate: true },
        h('div', { class: 'fld' }, h('span', { class: 'lb', text: '계좌 이름' }), name),
        h('div', { class: 'fld' }, h('span', { class: 'lb', text: '납입원금' }), h('div', { class: 'won' }, prin, h('span', { text: '원' }))),
        h('div', { class: 'fld' }, h('span', { class: 'lb', text: '분류 · 목표 비중' }), gbox, sumEl,
          h('p', { class: 'hint', text: '종목은 계좌 화면에서 종목 줄을 눌러 고쳐요.' })),
        err,
        h('div', { class: 'acts' },
          isNew ? null : h('button', { type: 'button', class: 'btn dng', text: '계좌 삭제', onclick: function () {
            if (this.dataset.sure) { T.removeAccount(a.id); close(); toast('계좌를 지웠어요'); return; }
            this.dataset.sure = '1'; this.textContent = '한 번 더 누르면 삭제';
          } }),
          h('span', { class: 'sp' }), h('button', { type: 'button', class: 'btn', text: '취소', onclick: close }), h('button', { type: 'submit', class: 'btn pri', text: '저장' })));
      f.addEventListener('submit', function (e) {
        e.preventDefault();
        if (!name.value.trim()) { err.textContent = '계좌 이름을 넣어 주세요.'; name.focus(); return; }
        var bad = null;
        a.groups.forEach(function (g) {
          if (!String(g.name).trim()) bad = bad || '분류 이름을 넣어 주세요.';
          g.target = +g.target || 0;
          g.items.forEach(function (it) {
            it.code = String(it.code || '').trim().toUpperCase(); it.name = String(it.name || '').trim() || it.code;
            it.qty = Math.max(0, Math.round(+it.qty || 0)); it.price = +it.price || 0;
            if (!it.code) bad = bad || '종목코드를 넣어 주세요.';
            else if (!/^(\d{6}|[A-Z0-9][A-Z0-9.\-:]{0,11})$/.test(it.code)) bad = bad || it.code + ': 종목코드 형식을 확인해 주세요.';
          });
        });
        if (bad) { err.textContent = bad; return; }
        a.name = name.value.trim(); a.principal = num(prin); a.owner = owner;
        T.saveAccount(a); if (owner !== person) person = owner;
        close(); toast(isNew ? '계좌를 추가했어요' : '저장했어요');
      });
      box.appendChild(h('h3', { text: isNew ? pname(owner) + ' 계좌 추가' : a.name + ' 설정' }));
      box.appendChild(f);
    });
  }

  /* ---------- 주식 설정 ---------- */
  function settings() {
    sheet(function (box, close) {
      box.appendChild(h('h3', { text: '주식 설정' }));
      function seg(opts, cur, pick) {
        var w = h('div', { class: 'seg' });
        opts.forEach(function (o) { w.appendChild(h('button', { type: 'button', class: o.id === cur ? 'on' : '', text: o.name, onclick: function () { [].forEach.call(w.children, function (b) { b.className = ''; }); this.className = 'on'; pick(o.id); } })); });
        return w;
      }
      box.appendChild(h('div', { class: 'fld' }, h('span', { class: 'lb', text: '주식 첫 화면 (이 기기)' }),
        seg(T.people(), T.startPerson(), function (id) { T.setStartPerson(id); toast('주식 첫 화면을 ' + pname(id) + '(으)로 정했어요'); })));
      box.appendChild(h('div', { class: 'fld' }, h('span', { class: 'lb', text: '계좌 주인' }),
        h('div', { class: 'plist' }, T.accounts().map(function (a) {
          return h('div', { class: 'own' }, h('b', { text: a.name }), seg(T.people(), T.ownerOf(a.id), function (id) { T.setOwner(a.id, id); }));
        }))));
      var cur = h('input', { class: 'in', type: 'password', inputMode: 'numeric', maxLength: 4, placeholder: '지금 비밀번호' });
      var nw = h('input', { class: 'in', type: 'password', inputMode: 'numeric', maxLength: 4, placeholder: '새 비밀번호 4자리' });
      var nw2 = h('input', { class: 'in', type: 'password', inputMode: 'numeric', maxLength: 4, placeholder: '새 비밀번호 한 번 더' });
      var err = h('p', { class: 'err' });
      box.appendChild(h('div', { class: 'fld' }, h('span', { class: 'lb', text: '비밀번호 바꾸기' }), h('div', { class: 'pinform' }, cur, nw, nw2), err,
        h('p', { class: 'hint', text: '바꾸면 모든 가족 기기에서 새 비밀번호를 한 번 다시 넣어야 해요.' }),
        h('div', { class: 'acts', style: 'margin-top:8px' },
          h('button', { type: 'button', class: 'btn', text: '비밀번호 바꾸기', onclick: function () {
            if (!/^\d{4}$/.test(nw.value)) { err.textContent = '새 비밀번호는 숫자 4자리예요.'; return; }
            if (nw.value !== nw2.value) { err.textContent = '새 비밀번호 두 칸이 달라요.'; return; }
            T.changePin(cur.value, nw.value).then(function () { close(); toast('비밀번호를 바꿨어요. 새 비밀번호를 넣어 주세요'); render(); }, function (e) { err.textContent = e && e.code === 'bad_pin' ? '지금 비밀번호가 맞지 않아요.' : errMsg(e); });
          } }),
          h('button', { type: 'button', class: 'btn dng', text: '이 기기에서 잠그기', onclick: function () { T.lock(); close(); render(); } }))));
      box.appendChild(h('div', { class: 'acts', style: 'margin-top:12px' }, h('span', { class: 'sp' }), h('button', { type: 'button', class: 'btn', text: '닫기', onclick: close })));
    });
  }

  T.onChange(function () { if (!document.getElementById('view-stock').hidden) render(); });
  self.ViewHooks = self.ViewHooks || {};
  self.ViewHooks.stock = function () { person = null; render(); if (T.refresh) T.refresh(); }; // 열 때마다 최신 시세
})();
