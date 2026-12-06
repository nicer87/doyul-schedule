/*
 * 일정 데이터의 모양을 정하는 곳.
 *
 * ▶ 새 입력 칸을 추가하고 싶을 때: 아래 CUSTOM_FIELDS 에 한 줄만 넣으면
 *   일정 추가·수정 창과 상세 화면에 자동으로 나타나고, 구글 시트의 '추가 항목(JSON)' 열에 저장돼요.
 *   시트 구조나 Apps Script는 건드리지 않아도 돼요.
 *
 *   key    : 영문 이름 (한 번 정하면 바꾸지 않기)
 *   label  : 화면에 보일 이름
 *   type   : 'text' | 'number' | 'select' | 'textarea'
 *   types  : 이 칸을 보여줄 구분 (생략하면 모두)
 *   options: type이 'select'일 때 고를 수 있는 값들
 */
self.SCHEMA = (function () {
  'use strict';

  var CUSTOM_FIELDS = [
    // 예시) { key: 'teacher', label: '선생님', type: 'text', placeholder: '예) 김선생님', types: ['학원'] },
    // 예시) { key: 'bus', label: '셔틀', type: 'select', options: ['타요', '안 타요'], types: ['학원', '기타'] },
  ];

  var DAYS = ['월', '화', '수', '목', '금', '토', '일'];
  var TYPES = ['학교', '학원', '기타'];
  var PLACE = { '학교': '학교명', '학원': '학원명', '기타': '장소명' };
  var PAY_CHIPS = ['카드', '울산페이', '계좌이체', '자동이체'];

  function str(v, max) { return typeof v === 'string' ? v.slice(0, max || 300) : ''; }
  function toMin(s) { var m = /^(\d{1,2}):(\d{2})$/.exec(s || ''); return m ? (+m[1]) * 60 + (+m[2]) : NaN; }
  function titleOf(it) { return it.type === '학교' ? (it.subject || it.place) : (it.place || it.subject); }
  function subOf(it) { return it.type === '학교' ? it.place : (it.place ? it.subject : ''); }

  function cleanExtra(x) {
    var out = {};
    if (!x || typeof x !== 'object' || Array.isArray(x)) return out;
    Object.keys(x).forEach(function (k) {
      var v = x[k];
      if (typeof v === 'string') out[k] = v.slice(0, 500);
      else if (typeof v === 'number' && isFinite(v)) out[k] = v;
      else if (typeof v === 'boolean') out[k] = v;
    });
    return out;
  }

  // 저장소에서 온 값은 믿지 않고 다듬어서 쓴다. 옛 버전 데이터(없는 항목)는 빈 값으로 채운다.
  function normalize(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var days = Array.isArray(raw.days) ? raw.days.filter(function (d) { return d === (d | 0) && d >= 0 && d < 7; }) : [];
    var it = {
      id: str(raw.id, 40),
      type: TYPES.indexOf(raw.type) >= 0 ? raw.type : '기타',
      subject: str(raw.subject, 60), place: str(raw.place, 80), location: str(raw.location, 120),
      contact: str(raw.contact, 40), contactName: str(raw.contactName, 30),
      fee: (typeof raw.fee === 'number' && raw.fee >= 0 && raw.fee < 1e9) ? Math.round(raw.fee) : 0,
      payMethod: str(raw.payMethod, 40),
      mapUrl: /^https:\/\//.test(raw.mapUrl || '') ? str(raw.mapUrl, 300) : '',
      note: str(raw.note, 1000), start: str(raw.start, 5), end: str(raw.end, 5),
      days: days.filter(function (d, i) { return days.indexOf(d) === i; }).sort(),
      extra: cleanExtra(raw.extra),
      updatedAt: str(raw.updatedAt, 40), updatedBy: str(raw.updatedBy, 30),
      pending: !!raw.pending
    };
    if (!it.id || !titleOf(it)) return null;
    if (!it.days.length || isNaN(toMin(it.start)) || isNaN(toMin(it.end)) || toMin(it.end) <= toMin(it.start)) return null;
    return it;
  }

  // 저장소로 보낼 모양 (화면 전용 값은 뺀다)
  function toStored(it) {
    return {
      id: it.id, type: it.type, subject: it.subject, place: it.place, location: it.location, mapUrl: it.mapUrl,
      contactName: it.contactName, contact: it.contact, fee: it.fee, payMethod: it.payMethod,
      days: it.days.slice(), start: it.start, end: it.end, note: it.note, extra: cleanExtra(it.extra)
    };
  }

  return {
    DAYS: DAYS, TYPES: TYPES, PLACE: PLACE, PAY_CHIPS: PAY_CHIPS, CUSTOM_FIELDS: CUSTOM_FIELDS,
    normalize: normalize, toStored: toStored, titleOf: titleOf, subOf: subOf, toMin: toMin
  };
})();
