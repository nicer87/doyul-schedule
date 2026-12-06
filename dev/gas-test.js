const assert = require('assert');
const { makeEnv } = require('./gas-stub');
const env = makeEnv();
const { ctx, ss, call } = env;
let n = 0; const ok = (c, m) => { assert(c, m); n++; };

// before setup: no code configured
ok(call({ action: 'list', code: 'x' }).error === 'no_code', 'no_code before setup');
ctx.setup();
const code = ss.getSheetByName('설정').getRange('B1').getValue();
ok(/^[A-Z2-9]{6}$/.test(code), 'code generated: ' + code);
ok(call({ action: 'list', code: 'WRONG' }).error === 'bad_code', 'bad code rejected');

let r = call({ action: 'list', code });
ok(r.ok && r.items.length === 0 && r.changed, 'empty list');
const rev0 = r.rev;
ok(call({ action: 'list', code, rev: rev0 }).changed === false, 'unchanged rev');

// save new
const base = { id: 'abc12345', type: '학원', place: '탑클래스 수학학원', subject: '수학', days: [0, 2, 4], start: '16:00', end: '17:30',
  location: '탑클래스수학학원', mapUrl: 'https://naver.me/x', contactName: '원장님', contact: '010-1234-5678', fee: 280000, payMethod: '카드', note: '교재', extra: { teacher: '김' } };
r = call({ action: 'save', code, who: '아빠', item: base });
ok(r.ok && r.item.updatedAt && r.item.updatedBy === '아빠', 'saved');
const v1 = r.item.updatedAt;
r = call({ action: 'list', code, rev: rev0 });
ok(r.changed && r.items.length === 1, 'list after save');
const it = r.items[0];
ok(it.days.join() === '0,2,4' && it.start === '16:00' && it.fee === 280000 && it.extra.teacher === '김' && it.contact === '010-1234-5678', 'roundtrip fields');
const row = ss.getSheetByName('일정').data[1];
ok(row.includes('월,수,금'), 'days stored as Korean');

// edit with correct base
r = call({ action: 'save', code, who: '엄마', item: { ...it, end: '18:00' }, base: v1 });
ok(r.ok, 'edit ok');
const v2 = r.item.updatedAt;
// stale edit -> conflict
r = call({ action: 'save', code, who: '아빠', item: { ...it, note: 'stale' }, base: v1 });
ok(!r.ok && r.error === 'conflict' && r.item.end === '18:00', 'conflict detected');

// invalid items
ok(call({ action: 'save', code, item: { ...base, id: 'zzz99999', days: [] } }).error === 'invalid', 'no days invalid');
ok(call({ action: 'save', code, item: { ...base, id: 'zzz99999', start: '18:00', end: '17:00' } }).error === 'invalid', 'end before start');
ok(call({ action: 'save', code, item: { ...base, id: 'zzz99999', type: '학원', place: '', subject: '' } }).error === 'invalid', 'no title');

// second item, new id from server when missing
r = call({ action: 'save', code, who: '아빠', item: { type: '학교', subject: '정규수업', place: '햇빛초', days: [0, 1, 2, 3, 4], start: '08:40', end: '14:30' } });
ok(r.ok && /^[a-f0-9]{32}$/.test(r.item.id), 'server-generated id');
const schoolId = r.item.id;

// delete with stale base -> conflict, with right base ok
ok(call({ action: 'delete', code, id: 'abc12345', base: v1 }).error === 'conflict', 'stale delete conflict');
ok(call({ action: 'delete', code, id: 'abc12345', base: v2, who: '엄마' }).ok, 'delete ok');
r = call({ action: 'list', code });
ok(r.items.length === 1 && r.items[0].id === schoolId, 'deleted hidden');
ok(ss.getSheetByName('일정').data[1].includes('Y'), 'soft delete flag');
// editing a deleted item -> conflict
ok(call({ action: 'save', code, item: { ...it }, base: v2 }).error === 'conflict', 'save on deleted conflicts');

// manual sheet edit changes rev (e.g. un-delete by clearing Y)
const before = call({ action: 'list', code }).rev;
const sh = ss.getSheetByName('일정');
const dcol = sh.data[0].findIndex(h => /\(deleted\)/.test(h));
sh.data[1][dcol] = '';
r = call({ action: 'list', code, rev: before });
ok(r.changed && r.items.length === 2, 'manual undelete visible');

// schema migration: remove a column header & add custom order; new column auto-added
sh.data.forEach(row => row.splice(dcol, 1)); // drop 'deleted' column entirely
r = call({ action: 'list', code });
ok(r.ok, 'list after dropping column');
ok(sh.data[0].some(h => /\(deleted\)/.test(h)), 'missing column re-added on the right');
ok(r.items.length === 2, 'items survive migration');
// columns reordered by hand still work
sh.data.forEach(row => { const a = row[1]; row[1] = row[2]; row[2] = a; });
r = call({ action: 'list', code });
ok(r.items.find(x => x.id === schoolId).type === '학교', 'reordered columns still map');

// time stored as Date by sheet is normalized
const sc = sh.data[0].findIndex(h => /\(start\)/.test(h));
const rowIdx = sh.data.findIndex(rw => rw.includes(schoolId));
sh.data[rowIdx][sc] = new Date(1899, 11, 30, 8, 40);
r = call({ action: 'list', code });
ok(r.items.find(x => x.id === schoolId).start === '08:40', 'Date time normalized');

// log written
ok(ss.getSheetByName('변경이력').data.length >= 5, 'log rows');
ok(call({ action: 'nope', code }).error === 'bad_action', 'bad action');
ok(JSON.parse(ctx.doGet().text).ok, 'doGet health');
console.log('ALL PASS', n, 'checks');
