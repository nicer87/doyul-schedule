/*
 * 화면 — Claude 아티팩트 버전과 같은 화면·동작.
 * 저장은 Store(js/store.js), 데이터 모양은 SCHEMA(js/schema.js)에 맡긴다.
 */
(function () {
  'use strict';
  var C = self.APP_CONFIG, S = self.SCHEMA, Store = self.Store;
  var DAYS = S.DAYS, TYPES = S.TYPES, PLACE = S.PLACE, titleOf = S.titleOf, subOf = S.subOf, toMin = S.toMin;
  var state = { items: [] };
  var selDay = todayIdx();
  var $ = function (id) { return document.getElementById(id); };

  /* ---------- 유틸 ---------- */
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
  function todayIdx() { return (new Date().getDay() + 6) % 7; }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function hhmm(t) { var d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function fmtDur(a, b) { var d = toMin(b) - toMin(a), hh = Math.floor(d / 60), mm = d % 60; return (hh ? hh + '시간' : '') + (mm ? (hh ? ' ' : '') + mm + '분' : ''); }
  function won(n) { return n.toLocaleString('ko-KR') + '원'; }
  var toastT;
  function toast(msg) {
    var old = document.querySelector('.toast'); if (old) old.remove();
    var t = h('div', { class: 'toast', role: 'status', text: msg });
    document.body.appendChild(t); clearTimeout(toastT);
    toastT = setTimeout(function () { t.remove(); }, 3000);
  }
  function editable() { var s = Store.status(); return Store.hasCode() && s !== 'auth' && s !== 'setup' && s !== 'loading'; }

  /* ---------- 상단 상태 ---------- */
  function syncText() {
    var s = Store.status(), p = Store.pending(), at = Store.lastSync();
    var t = s === 'live' ? '가족과 공유 중 · ' + hhmm(at) + ' 동기화'
      : s === 'offline' ? '오프라인 · ' + (at ? hhmm(at) + '까지 내용' : '저장된 내용')
      : s === 'cached' || s === 'loading' ? '불러오는 중…'
      : s === 'error' ? '연결이 불안정해요 · 자동으로 다시 시도해요'
      : s === 'offline_empty' ? '인터넷 연결을 확인해 주세요' : '연결 설정이 필요해요';
    return p ? t + ' · 저장 대기 ' + p + '건' : t;
  }
  function renderStatus() {
    var s = Store.status(), el = $('sync'), txt = el.querySelector('span');
    el.className = 'sync' + (s === 'live' && !Store.pending() ? ' ok' : s === 'loading' || s === 'cached' ? '' : ' warn');
    txt.textContent = syncText();
    $('addBtn').disabled = !editable();
    var n = $('notice'); n.textContent = '';
    if (s === 'setup') {
      var c = (Store.error() || {}).code;
      n.appendChild(h('div', { class: 'note warn', text:
        c === 'no_api' ? '설정이 아직 안 됐어요. js/config.js 파일의 API_URL에 Apps Script 웹 앱 주소를 넣어 주세요.'
        : c === 'no_code' ? '구글 시트의 [설정] 탭 B1 칸에 가족 코드를 넣어 주세요.'
        : 'Apps Script 배포 설정을 확인해 주세요. "액세스 권한이 있는 사용자"가 "모든 사용자"여야 해요.' }));
    }
    if (s === 'auth' || !Store.hasCode()) showGate();
  }

  /* ---------- 주간 시간표 ---------- */
  function range() {
    var a = 8 * 60, b = 21 * 60;
    state.items.forEach(function (it) { a = Math.min(a, toMin(it.start)); b = Math.max(b, toMin(it.end)); });
    return [Math.floor(a / 60), Math.ceil(b / 60)];
  }
  function lanes(list) {
    var evs = list.map(function (it) { return { it: it, s: toMin(it.start), e: toMin(it.end), lane: 0, n: 1 }; }).sort(function (x, y) { return x.s - y.s || y.e - x.e; });
    var group = [], gEnd = -1, ends = [];
    function close() { var m = 0; group.forEach(function (g) { m = Math.max(m, g.lane + 1); }); group.forEach(function (g) { g.n = m; }); group = []; ends = []; }
    evs.forEach(function (ev) {
      if (group.length && ev.s >= gEnd) close();
      var l = 0; while (ends[l] != null && ends[l] > ev.s) l++;
      ev.lane = l; ends[l] = ev.e; group.push(ev); gEnd = Math.max(gEnd, ev.e);
    });
    close(); return evs;
  }
  function renderGrid() {
    var g = $('grid'); g.textContent = '';
    var mobile = window.matchMedia('(max-width:520px)').matches;
    var HR = mobile ? 46 : 56;
    var r = range(), sh = r[0], eh = r[1], H = (eh - sh) * HR, td = todayIdx();
    g.appendChild(h('div', { class: 'dh' }));
    DAYS.forEach(function (d, i) { g.appendChild(h('div', { class: 'dh' + (i > 4 ? ' we' : '') + (i === td ? ' td' : '') }, h('b', { text: d }))); });
    var tc = h('div', { class: 'tcol', style: 'height:' + H + 'px' });
    for (var x = sh + 1; x < eh; x++) tc.appendChild(h('span', { style: 'top:' + ((x - sh) * HR) + 'px', text: pad(x) + '시' }));
    g.appendChild(tc);
    var now = new Date(), nm = now.getHours() * 60 + now.getMinutes();
    for (var d = 0; d < 7; d++) {
      var col = h('div', { class: 'dcol' + (d === td ? ' td' : ''), style: 'height:' + H + 'px' });
      for (var k = 1; k < (eh - sh) * 2; k++) col.appendChild(h('div', { class: 'hl' + (k % 2 ? ' half' : ''), style: 'top:' + (k * HR / 2) + 'px' }));
      lanes(state.items.filter(function (it) { return it.days.indexOf(d) >= 0; })).forEach(function (ev) {
        var it = ev.it, top = (ev.s - sh * 60) * HR / 60, ht = Math.max((ev.e - ev.s) * HR / 60 - 2, 20), w = 100 / ev.n;
        col.appendChild(h('button', {
          type: 'button', class: 'ev k-' + it.type, 'aria-label': DAYS[d] + '요일 ' + it.start + ' ' + titleOf(it),
          style: 'top:' + (top + 1) + 'px;height:' + ht + 'px;left:calc(' + (ev.lane * w) + '% + 2px);width:calc(' + w + '% - 4px)' + (it.pending ? ';opacity:.7' : ''),
          onclick: function () { openDetail(it); }
        },
          h('span', { class: 's', text: titleOf(it) }),
          ht >= 40 ? h('span', { class: 't', text: it.start + '–' + it.end }) : null,
          ht >= 58 && subOf(it) ? h('span', { class: 'p', text: subOf(it) }) : null));
      });
      if (d === td && nm >= sh * 60 && nm <= eh * 60) col.appendChild(h('div', { class: 'now', style: 'top:' + ((nm - sh * 60) * HR / 60) + 'px' }));
      g.appendChild(col);
    }
    var st = Store.status();
    if (!state.items.length && st !== 'loading' && st !== 'cached')
      g.appendChild(h('div', { class: 'wempty', text: editable() ? '아직 일정이 없어요. 오른쪽 위 “일정 추가”로 시작해 보세요.' : '아직 등록된 일정이 없어요.' }));
  }

  /* ---------- 요일별 상세 ---------- */
  function telHref(v) { var d = (v || '').replace(/[^\d+]/g, ''); return d ? 'tel:' + d : null; }
  function mapHref(it) {
    if (/^https:\/\/([a-z0-9-]+\.)*(naver\.me|naver\.com)\//i.test(it.mapUrl || '')) return it.mapUrl;
    var q = it.location || it.place; return q ? 'https://map.naver.com/p/search/' + encodeURIComponent(q) : null;
  }
  function stop(e) { e.stopPropagation(); }
  function telLink(it, cls) {
    var href = telHref(it.contact);
    var kids = ['☎ ', it.contactName ? h('span', { class: 'cn', text: it.contactName }) : null, it.contact];
    return href ? h('a', { class: cls, href: href, onclick: stop }, kids) : h('span', { class: cls }, kids);
  }
  function mapLink(it, cls) {
    var href = mapHref(it);
    return href ? h('a', { class: cls, href: href, target: '_blank', rel: 'noopener', onclick: stop, text: '📍 ' + (it.location || '지도에서 보기') }) : null;
  }
  function renderAgenda() {
    var tabs = $('tabs'); tabs.textContent = '';
    DAYS.forEach(function (d, i) {
      var n = state.items.filter(function (it) { return it.days.indexOf(i) >= 0; }).length;
      tabs.appendChild(h('button', {
        type: 'button', role: 'tab', 'aria-selected': String(i === selDay), class: 'tab' + (i === selDay ? ' on' : '') + (i === todayIdx() ? ' td' : ''),
        onclick: function () { selDay = i; renderAgenda(); }
      }, d, h('small', { text: i === todayIdx() ? '오늘' : n ? n + '개' : '–' })));
    });
    var list = $('list'); list.textContent = '';
    var day = state.items.filter(function (it) { return it.days.indexOf(selDay) >= 0; }).sort(function (a, b) { return toMin(a.start) - toMin(b.start); });
    if (!day.length) { list.appendChild(h('div', { class: 'panel lempty', text: DAYS[selDay] + '요일에는 일정이 없어요.' })); return; }
    day.forEach(function (it) {
      var sub = subOf(it);
      list.appendChild(h('div', {
        class: 'panel item', role: 'button', tabindex: '0', onclick: function () { openDetail(it); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(it); } }
      },
        h('div', { class: 'tm' }, it.start, h('small', { text: '~ ' + it.end })),
        h('div', { class: 'bd c-' + it.type },
          h('div', { class: 'tt' }, h('b', { text: titleOf(it) }), h('span', { class: 'badge k-' + it.type, text: it.type }),
            it.pending ? h('small', { class: 'pend', text: '저장 대기' }) : null),
          sub ? h('div', { class: 'mt', text: sub }) : null,
          it.location || it.mapUrl ? mapLink(it, 'lk') : null,
          it.contact ? telLink(it, 'lk') : null,
          it.note ? h('div', { class: 'nt', text: it.note }) : null)));
    });
  }
  function renderAll() {
    state.items = Store.items();
    document.title = C.TITLE; $('title').textContent = C.TITLE; $('subtitle').textContent = C.SUBTITLE;
    renderStatus(); renderGrid(); renderAgenda();
  }

  /* ---------- 시트(팝업) ---------- */
  var openSheet = null;
  function sheet(build) {
    if (openSheet) openSheet.close();
    var prev = document.activeElement;
    var ov = h('div', { class: 'ov' }), box = h('div', { class: 'sh', role: 'dialog', 'aria-modal': 'true' });
    function close() { ov.remove(); document.removeEventListener('keydown', key); openSheet = null; if (prev && prev.focus) try { prev.focus(); } catch (e) { } }
    function key(e) { if (e.key === 'Escape') close(); }
    ov.addEventListener('click', function (e) { if (e.target === ov) close(); });
    document.addEventListener('keydown', key);
    box.appendChild(h('div', { class: 'grab' }));
    build(box, close);
    ov.appendChild(box); document.body.appendChild(ov);
    openSheet = { close: close };
    return close;
  }
  function customFor(type) { return S.CUSTOM_FIELDS.filter(function (c) { return !c.types || c.types.indexOf(type) >= 0; }); }
  function openDetail(it) {
    sheet(function (box, close) {
      var dl = h('dl', { class: 'dl' });
      function row(k, v) { if (!v && v !== 0) return; dl.appendChild(h('dt', { text: k })); dl.appendChild(h('dd', null, v)); }
      if (it.type !== '학교') row(PLACE[it.type], it.place);
      row('과목', it.subject);
      row('요일', it.days.map(function (d) { return DAYS[d]; }).join(' · '));
      row('시간', it.start + ' ~ ' + it.end + '  (' + fmtDur(it.start, it.end) + ')');
      if (it.type === '학교') row(PLACE[it.type], it.place);
      if (it.location || it.mapUrl) row('위치', mapLink(it, 'lk'));
      if (it.contact) row('연락처', [telLink(it, 'lk'),
        telHref(it.contact) ? h('a', { class: 'mini call', href: telHref(it.contact), text: '전화 연결' }) : null]);
      if (it.fee) row('월 학원비', won(it.fee));
      row('수납방법', it.payMethod);
      customFor(it.type).forEach(function (c) { var v = it.extra[c.key]; if (v !== undefined && v !== '') row(c.label, c.type === 'number' ? Number(v).toLocaleString('ko-KR') : String(v)); });
      row('특이사항', it.note);
      box.appendChild(h('h3', null, h('span', { class: 'badge k-' + it.type, text: it.type }), titleOf(it)));
      box.appendChild(dl);
      if (it.updatedBy) box.appendChild(h('p', { class: 'hint', style: 'margin:-6px 2px 14px', text: '마지막 수정: ' + it.updatedBy + (it.updatedAt ? ' · ' + new Date(it.updatedAt).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '') }));
      box.appendChild(h('div', { class: 'acts' }, h('span', { class: 'sp' }),
        h('button', { type: 'button', class: 'btn', text: '닫기', onclick: close }),
        editable() ? h('button', { type: 'button', class: 'btn pri', text: '수정', onclick: function () { openForm(it); } }) : null));
    });
  }
  function fmtPhone(v) {
    var d = v.replace(/\D/g, '').slice(0, 11), n = d.length;
    if (d.slice(0, 2) === '02') {
      if (n <= 2) return d; if (n <= 5) return d.slice(0, 2) + '-' + d.slice(2);
      if (n <= 9) return d.slice(0, 2) + '-' + d.slice(2, 5) + '-' + d.slice(5);
      return d.slice(0, 2) + '-' + d.slice(2, 6) + '-' + d.slice(6, 10);
    }
    if (n === 8 && /^1[5-9]/.test(d)) return d.slice(0, 4) + '-' + d.slice(4);
    if (n <= 3) return d; if (n <= 7) return d.slice(0, 3) + '-' + d.slice(3);
    if (n === 10) return d.slice(0, 3) + '-' + d.slice(3, 6) + '-' + d.slice(6);
    return d.slice(0, 3) + '-' + d.slice(3, 7) + '-' + d.slice(7);
  }
  function openForm(it) {
    var isNew = !it;
    var d = it ? { type: it.type, days: it.days.slice() } : { type: '학원', days: [] };
    sheet(function (box, close) {
      var f = {
        place: h('input', { class: 'in', type: 'text', maxLength: 80, value: it ? it.place : '' }),
        subject: h('input', { class: 'in', type: 'text', maxLength: 60, value: it ? it.subject : '' }),
        location: h('input', { class: 'in', type: 'text', maxLength: 120, value: it ? it.location : '' }),
        mapUrl: h('input', { class: 'in', type: 'text', inputMode: 'url', maxLength: 300, placeholder: '네이버지도 공유 링크 붙여넣기', value: it ? it.mapUrl : '' }),
        contactName: h('input', { class: 'in', type: 'text', maxLength: 30, placeholder: '담당 (예: 원장님)', value: it ? it.contactName : '' }),
        contact: h('input', { class: 'in', type: 'tel', inputMode: 'numeric', maxLength: 13, placeholder: '010-0000-0000', value: it ? fmtPhone(it.contact) : '' }),
        start: h('input', { class: 'in', type: 'time', step: 300, value: it ? it.start : '16:00' }),
        end: h('input', { class: 'in', type: 'time', step: 300, value: it ? it.end : '17:00' }),
        note: h('textarea', { class: 'in', maxLength: 1000, placeholder: '예) 준비물, 셔틀 시간, 휴원일, 숙제 등' })
      };
      f.note.value = it ? it.note : '';
      f.contact.addEventListener('input', function () { f.contact.value = fmtPhone(f.contact.value); });
      // [내 연락처] 폰 연락처에서 한 명 골라 번호(+이름) 채우기. 직접 입력도 그대로 가능
      var canPick = !!(navigator.contacts && navigator.contacts.select);
      var pickBtn = h('button', { type: 'button', class: 'mini pick', text: '내 연락처', title: '휴대폰 연락처에서 고르기', onclick: function () {
        if (!canPick) { toast('이 휴대폰 브라우저는 연락처 불러오기를 지원하지 않아요. 번호를 직접 입력해 주세요'); return; }
        navigator.contacts.select(['name', 'tel'], { multiple: false }).then(function (list) {
          var c = list && list[0]; if (!c) return;
          var tels = (c.tel || []).map(function (t) { return String(t).replace(/^\s*\+82[\s-]*/, '0'); });
          var tel = tels.filter(function (t) { return /^01/.test(t.replace(/\D/g, '')); })[0] || tels[0] || '';
          var name = String((c.name || [])[0] || '').trim();
          if (!tel) { toast('그 연락처에는 전화번호가 없어요'); return; }
          f.contact.value = fmtPhone(tel);
          if (name && !f.contactName.value.trim()) f.contactName.value = name.slice(0, 30);
          toast((name || '연락처') + ' 번호를 넣었어요');
        }).catch(function () { });
      } });
      var finder = h('a', { class: 'btn ghost', target: '_blank', rel: 'noopener', text: '네이버지도에서 찾기' });
      function syncFinder() { var q = f.location.value.trim() || f.place.value.trim(); finder.href = 'https://map.naver.com/p/search/' + encodeURIComponent(q || ''); }
      f.place.addEventListener('input', syncFinder); syncFinder();
      function takeMap(text) {
        var m = /https:\/\/\S+/.exec(text || '');
        if (!m) return false;
        var lines = text.replace(m[0], '').split(/\r?\n/).map(function (x) { return x.trim(); }).filter(function (x) { return x && !/^\[?\s*네이버\s*지도\s*\]?$/.test(x); });
        f.mapUrl.value = m[0]; f.location.value = lines[0] || ''; showLoc(); syncFinder(); return true;
      }
      f.mapUrl.addEventListener('paste', function (e) {
        var t = e.clipboardData && e.clipboardData.getData('text');
        if (t && takeMap(t)) e.preventDefault();
      });
      f.mapUrl.addEventListener('change', function () {
        if (!f.mapUrl.value.trim()) { f.location.value = ''; showLoc(); }
        else if (!/^https:\/\//.test(f.mapUrl.value.trim())) takeMap(f.mapUrl.value);
      });
      var placeLb = h('span', { class: 'lb' }), subjLb = h('span', { class: 'lb' });
      var placeFld = h('div', { class: 'fld' }, placeLb, f.place), subjFld = h('div', { class: 'fld' }, subjLb, f.subject);
      var segs = TYPES.map(function (t) {
        return h('button', {
          type: 'button', class: 'c-' + t + (d.type === t ? ' on' : ''), 'aria-pressed': String(d.type === t), text: t, onclick: function () {
            d.type = t; segs.forEach(function (b) { var on = b.textContent === t; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }); applyType();
          }
        });
      });
      var dayBtns = DAYS.map(function (n, i) {
        return h('button', {
          type: 'button', class: d.days.indexOf(i) >= 0 ? 'on' : '', 'aria-pressed': String(d.days.indexOf(i) >= 0), text: n, onclick: function (e) {
            var k = d.days.indexOf(i); if (k >= 0) d.days.splice(k, 1); else d.days.push(i);
            e.currentTarget.classList.toggle('on', k < 0); e.currentTarget.setAttribute('aria-pressed', String(k < 0));
          }
        });
      });
      var err = h('div', { class: 'err', role: 'alert' });
      var save = h('button', { type: 'submit', class: 'btn pri', text: '저장' });
      var armed = false;
      var del = isNew ? null : h('button', {
        type: 'button', class: 'btn dng', text: '삭제', onclick: function (e) {
          if (!armed) { armed = true; e.currentTarget.textContent = '한 번 더 누르면 삭제'; return; }
          close();
          report(Store.remove(it), '삭제했어요');
        }
      });
      function fld(label, input, req) { return h('div', { class: 'fld' }, h('span', { class: 'lb' }, label, req ? h('em', { text: ' *' }) : null), input); }
      f.fee = h('input', { class: 'in', type: 'text', inputMode: 'numeric', placeholder: '예) 250,000', value: it && it.fee ? it.fee.toLocaleString('ko-KR') : '' });
      f.fee.addEventListener('input', function () { var n = f.fee.value.replace(/\D/g, '').slice(0, 9); f.fee.value = n ? (+n).toLocaleString('ko-KR') : ''; });
      f.pay = h('input', { class: 'in', type: 'text', maxLength: 40, placeholder: '직접 입력 (예: 매월 5일 계좌이체)', value: it ? it.payMethod || '' : '' });
      var payChips = S.PAY_CHIPS.map(function (t) { return h('button', { type: 'button', text: t, onclick: function () { f.pay.value = t; } }); });
      var feeFld = h('div', { class: 'fld' },
        h('span', { class: 'lb', text: '월 학원비' }), h('div', { class: 'won' }, f.fee, h('span', { text: '원' })),
        h('span', { class: 'lb', style: 'margin-top:12px', text: '수납방법' }), h('div', { class: 'chips2' }, payChips), f.pay);
      var locView = h('div', { class: 'locv' });
      function showLoc() {
        locView.textContent = '';
        var has = !!(f.location.value || f.mapUrl.value);
        if (f.location.value) locView.append('📍 ', h('b', { text: f.location.value }));
        else if (f.mapUrl.value) locView.append('📍 지도 링크 저장됨 (위치명은 못 가져왔어요)');
        var bt = h('span', { class: 'locb' });
        if (has) bt.append(h('button', { type: 'button', class: 'mini', text: '지우기', onclick: function () { f.location.value = ''; f.mapUrl.value = ''; showLoc(); } }));
        locView.append(bt);
      }
      var locFld = h('div', { class: 'fld' }, h('span', { class: 'lb', text: '위치' }),
        h('div', { class: 'maprow' }, finder, f.mapUrl), locView,
        h('p', { class: 'hint', text: '네이버지도에서 장소 → 공유 → 복사한 뒤 위 칸에 붙여넣으면 위치명이 자동으로 들어가요.' }));
      showLoc();
      // schema.js 의 CUSTOM_FIELDS 로 추가한 칸
      var custom = {}, customBox = h('div');
      function buildCustom() {
        customBox.textContent = '';
        customFor(d.type).forEach(function (c) {
          var cur = custom[c.key] ? custom[c.key].value : (it && it.extra[c.key] != null ? String(it.extra[c.key]) : '');
          var input;
          if (c.type === 'select') {
            input = h('select', { class: 'in' }, h('option', { value: '', text: '선택 안 함' }), (c.options || []).map(function (o) { return h('option', { value: o, text: o }); }));
            input.value = cur;
          } else if (c.type === 'textarea') { input = h('textarea', { class: 'in', placeholder: c.placeholder || '' }); input.value = cur; }
          else input = h('input', { class: 'in', type: 'text', inputMode: c.type === 'number' ? 'numeric' : 'text', placeholder: c.placeholder || '', value: cur });
          custom[c.key] = input;
          customBox.appendChild(fld(c.label, input));
        });
      }
      function applyType() {
        var school = d.type === '학교';
        placeLb.textContent = ''; placeLb.append(PLACE[d.type], school ? '' : h('em', { text: ' *' }));
        subjLb.textContent = ''; subjLb.append('과목', school ? h('em', { text: ' *' }) : '');
        f.place.placeholder = school ? '예) 햇빛초등학교' : d.type === '학원' ? '예) 탑클래스 수학학원' : '예) 용인 태권도장';
        f.subject.placeholder = school ? '예) 정규수업, 방과후 영어' : '예) 수학, 피아노 (선택)';
        feeFld.style.display = school ? 'none' : '';
        if (school) form.insertBefore(placeFld, locFld); else form.insertBefore(placeFld, subjFld);
        buildCustom();
      }
      var form = h('form', { novalidate: true },
        fld('구분', h('div', { class: 'seg' }, segs), true),
        subjFld,
        fld('요일 (여러 개 선택 가능)', h('div', { class: 'days' }, dayBtns), true),
        fld('시간', h('div', { class: 'two' }, f.start, f.end), true),
        locFld,
        h('div', { class: 'fld' }, h('span', { class: 'lb lbrow' }, h('span', { text: '연락처' }), pickBtn), h('div', { class: 'ctc' }, f.contactName, f.contact)),
        feeFld,
        customBox,
        fld('특이사항', f.note),
        err,
        h('div', { class: 'acts' }, del, h('span', { class: 'sp' }), h('button', { type: 'button', class: 'btn', text: '취소', onclick: close }), save));
      applyType();
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var subj = f.subject.value.trim(), pl = f.place.value.trim(), school = d.type === '학교';
        if (school && !subj) { err.textContent = '과목을 입력해 주세요.'; f.subject.focus(); return; }
        if (!school && !pl) { err.textContent = PLACE[d.type] + '을 입력해 주세요.'; f.place.focus(); return; }
        if (!d.days.length) { err.textContent = '요일을 하나 이상 골라 주세요.'; return; }
        var s = f.start.value, en = f.end.value;
        if (isNaN(toMin(s)) || isNaN(toMin(en))) { err.textContent = '시작·종료 시간을 입력해 주세요.'; return; }
        if (toMin(en) <= toMin(s)) { err.textContent = '종료 시간이 시작 시간보다 늦어야 해요.'; f.end.focus(); return; }
        var mu = f.mapUrl.value.trim();
        if (mu && !/^https:\/\//.test(mu)) { err.textContent = '지도 링크는 https:// 로 시작하는 주소여야 해요.'; f.mapUrl.focus(); return; }
        var extra = Object.assign({}, it ? it.extra : {});
        customFor(d.type).forEach(function (c) {
          var v = custom[c.key].value.trim();
          if (!v) delete extra[c.key];
          else extra[c.key] = c.type === 'number' ? (+v.replace(/[^\d.-]/g, '') || 0) : v;
        });
        var body = {
          id: it ? it.id : '', type: d.type, subject: subj, place: pl, location: f.location.value.trim(), mapUrl: mu, contactName: f.contactName.value.trim(),
          contact: fmtPhone(f.contact.value), fee: school ? 0 : (+f.fee.value.replace(/\D/g, '') || 0), payMethod: school ? '' : f.pay.value.trim(),
          days: d.days.slice().sort(), start: s, end: en, note: f.note.value.trim(), extra: extra
        };
        selDay = body.days.indexOf(selDay) >= 0 ? selDay : body.days[0];
        close();
        report(Store.save(body), isNew ? '일정을 추가했어요' : '수정했어요');
      });
      box.appendChild(h('h3', { text: isNew ? '일정 추가' : '일정 수정' }));
      box.appendChild(form);
      if (isNew) setTimeout(function () { (d.type === '학교' ? f.subject : f.place).focus(); }, 60);
    });
  }

  // 저장 결과 알림 (화면에는 이미 반영돼 있음)
  function report(p, okMsg) {
    p.then(function (r) {
      if (r === 'saved') toast(okMsg);
      else if (r === 'queued') toast('지금은 오프라인이에요. 연결되면 자동으로 저장돼요');
      else if (r === 'conflict') toast('다른 가족이 먼저 이 일정을 바꿨어요. 최신 내용을 확인해 주세요');
      else if (r === 'invalid') toast('저장할 수 없는 내용이에요. 다시 확인해 주세요');
      else if (r === 'bad_code') toast('가족 코드가 바뀌었어요. 새 코드를 입력해 주세요');
      else toast('저장이 늦어지고 있어요. 자동으로 다시 시도해요');
    });
  }

  /* ---------- 가족 코드 화면 ---------- */
  var gateEl = null;
  function joinCodeFromHash() {
    var m = /^#join=([A-Za-z0-9]{4,20})$/.exec(location.hash || '');
    if (m) { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { } return m[1].toUpperCase(); }
    return '';
  }
  var hashCode = joinCodeFromHash();
  function showGate() {
    if (gateEl) return;
    var code = h('input', { class: 'in code', type: 'text', maxLength: 20, autocapitalize: 'characters', autocomplete: 'off', placeholder: '예) K7P2QX', value: hashCode });
    var who = h('input', { class: 'in', type: 'text', maxLength: 30, placeholder: '예) 아빠, 엄마, 할머니', value: Store.getWho() });
    var err = h('div', { class: 'err', role: 'alert' });
    var go = h('button', { type: 'submit', class: 'btn pri', text: '시작하기' });
    var form = h('form', { novalidate: true },
      h('div', { class: 'fld' }, h('span', { class: 'lb', text: '가족 코드' }), code),
      h('div', { class: 'fld' }, h('span', { class: 'lb', text: '이 기기를 쓰는 사람 (선택)' }), who,
        h('p', { class: 'hint', text: '누가 일정을 고쳤는지 기록에 남아요.' })),
      err, go);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var c = code.value.trim();
      if (!c) { err.textContent = '가족 코드를 입력해 주세요.'; code.focus(); return; }
      go.disabled = true; go.textContent = '확인 중…'; err.textContent = '';
      Store.join(c, who.value).then(function () {
        gateEl.remove(); gateEl = null; toast('시간표를 불러왔어요');
      }, function (e2) {
        var k = e2 && e2.code;
        err.textContent = k === 'bad_code' ? '가족 코드가 맞지 않아요.' : k === 'network' ? '인터넷 연결을 확인해 주세요.'
          : k === 'no_api' ? '앱 설정(js/config.js의 API_URL)이 아직 안 됐어요.' : k === 'no_code' ? '구글 시트 [설정] 탭 B1에 가족 코드가 없어요.'
          : k === 'bad_deploy' ? 'Apps Script 배포 설정을 확인해 주세요.' : '잠시 후 다시 시도해 주세요.';
        go.disabled = false; go.textContent = '시작하기';
      });
    });
    gateEl = h('div', { class: 'gate' }, h('div', { class: 'card' },
      h('h2', { text: C.TITLE }), h('p', { text: '가족 코드를 입력하면 가족과 같은 시간표를 함께 보고 고칠 수 있어요.' }), form));
    document.body.appendChild(gateEl);
    setTimeout(function () { (hashCode ? who : code).focus(); }, 50);
  }

  /* ---------- 기기 설정 ---------- */
  function openSettings() {
    sheet(function (box, close) {
      var who = h('input', { class: 'in', type: 'text', maxLength: 30, value: Store.getWho(), placeholder: '예) 아빠' });
      var link = location.origin + location.pathname + '#join=' + Store.getCode();
      var linkIn = h('input', { class: 'in', type: 'text', readOnly: true, value: link });
      box.appendChild(h('h3', { text: '기기 설정' }));
      box.appendChild(h('div', { class: 'fld' }, h('span', { class: 'lb', text: '이 기기를 쓰는 사람' }), who));
      box.appendChild(h('div', { class: 'fld' }, h('span', { class: 'lb', text: '가족 초대 링크' }), linkIn,
        h('p', { class: 'hint', text: '이 링크를 가족에게 보내면 코드가 자동으로 들어가요.' }),
        h('div', { class: 'acts', style: 'margin-top:8px' },
          h('button', { type: 'button', class: 'btn', text: '링크 복사', onclick: function () {
            var done = function () { toast('초대 링크를 복사했어요'); };
            try { navigator.clipboard.writeText(link).then(done, function () { linkIn.select(); toast('링크를 길게 눌러 복사해 주세요'); }); }
            catch (e) { linkIn.select(); toast('링크를 길게 눌러 복사해 주세요'); }
          } }),
          navigator.share ? h('button', { type: 'button', class: 'btn', text: '공유하기', onclick: function () {
            navigator.share({ title: C.TITLE, text: C.TITLE + ' 함께 보기', url: link }).catch(function () { });
          } }) : null)));
      box.appendChild(h('div', { class: 'fld' }, h('span', { class: 'lb', text: '문제가 있을 때' }),
        h('div', { class: 'acts', style: 'flex-wrap:wrap' },
          h('button', { type: 'button', class: 'btn', text: '최신 버전으로 새로고침', onclick: function () {
            var b = this; if (!self.PWA || b.disabled) return;
            b.disabled = true; b.textContent = '확인하는 중…';
            self.PWA.update().then(function (r) {
              toast(r.msg);
              if (r.ok && r.reload) setTimeout(function () { location.reload(); }, 900);
              else { b.disabled = false; b.textContent = '최신 버전으로 새로고침'; }
            });
          } }),
          h('button', { type: 'button', class: 'btn dng', text: '가족 코드 다시 입력', onclick: function () { close(); Store.leave(); } }))));
      box.appendChild(h('p', { class: 'hint', text: '앱 버전 ' + ((self.PWA && self.PWA.version()) || '-') }));
      box.appendChild(h('div', { class: 'acts', style: 'margin-top:12px' }, h('span', { class: 'sp' }),
        h('button', { type: 'button', class: 'btn', text: '닫기', onclick: close }),
        h('button', { type: 'button', class: 'btn pri', text: '저장', onclick: function () { Store.setWho(who.value); toast('저장했어요'); close(); } })));
    });
  }

  /* ---------- 연결 ---------- */
  $('addBtn').addEventListener('click', function () { openForm(null); });
  $('setBtn').addEventListener('click', openSettings);
  $('sumBtn').addEventListener('click', function () {
    var rows = state.items.filter(function (it) { return it.fee > 0; }).sort(function (a, b) { return b.fee - a.fee; });
    var total = rows.reduce(function (t, it) { return t + it.fee; }, 0);
    sheet(function (box, close) {
      box.appendChild(h('div', { class: 'sumtop' }, h('div', { class: 'sl', text: '한 달 학원비 합계' }), h('div', { class: 'sv', text: won(total) }), h('div', { class: 'sl', text: rows.length + '곳' })));
      if (!rows.length) box.appendChild(h('div', { class: 'lempty', text: '학원비가 입력된 일정이 없어요. 일정 수정에서 월 학원비를 넣어 주세요.' }));
      var ul = h('div', { class: 'sumlist' });
      rows.forEach(function (it) {
        ul.appendChild(h('div', { class: 'sumrow' },
          h('div', null, h('b', { text: titleOf(it) }), h('small', { text: [subOf(it), it.payMethod].filter(Boolean).join(' · ') })),
          h('span', { class: 'amt', text: won(it.fee) })));
      });
      box.appendChild(ul);
      box.appendChild(h('div', { class: 'acts' }, h('span', { class: 'sp' }), h('button', { type: 'button', class: 'btn', text: '닫기', onclick: close })));
    });
  });
  var lastW = window.innerWidth;
  window.addEventListener('resize', function () { if (Math.abs(window.innerWidth - lastW) > 40) { lastW = window.innerWidth; renderGrid(); } });
  setInterval(renderGrid, 60000);
  Store.onChange(renderAll);
  Store.onSync(renderStatus);
  renderAll();
  if (Store.hasCode()) Store.start(); else showGate();
})();
