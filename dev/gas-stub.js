// Minimal in-memory stand-ins for the Apps Script services Code.gs uses.
// Loads Code.gs in a vm context so the real server code is exercised.
const fs = require('fs'), vm = require('vm'), crypto = require('crypto');

function makeSheet(name) {
  const data = []; // array of rows (arrays)
  const sh = {
    name,
    data,
    getLastRow() { let n = data.length; while (n > 0 && data[n - 1].every(v => v === '' || v == null)) n--; return n; },
    getLastColumn() { let w = 0; data.forEach(r => { for (let i = r.length - 1; i >= 0; i--) if (r[i] !== '' && r[i] != null) { w = Math.max(w, i + 1); break; } }); return w; },
    getMaxRows() { return Math.max(1000, data.length); },
    getRange(a, b, c, d) {
      let r, col, nr = 1, nc = 1;
      if (typeof a === 'string') {
        const m = /^([A-Z])(\d+)(?::([A-Z])(\d+))?$/.exec(a);
        col = m[1].charCodeAt(0) - 64; r = +m[2];
        if (m[3]) { nc = m[3].charCodeAt(0) - 64 - col + 1; nr = +m[4] - r + 1; }
      } else { r = a; col = b; nr = c || 1; nc = d || 1; }
      const rg = {
        getValues() { const out = []; for (let i = 0; i < nr; i++) { const row = data[r - 1 + i] || []; const o = []; for (let j = 0; j < nc; j++) o.push(row[col - 1 + j] ?? ''); out.push(o); } return out; },
        setValues(v) { if (v.length !== nr || v[0].length !== nc) throw new Error(`setValues size mismatch ${v.length}x${v[0].length} vs ${nr}x${nc}`); for (let i = 0; i < nr; i++) { while (data.length < r + i) data.push([]); const row = data[r - 1 + i]; for (let j = 0; j < nc; j++) row[col - 1 + j] = v[i][j]; } return rg; },
        getValue() { return rg.getValues()[0][0]; },
        setValue(x) { return rg.setValues([[x]]); },
        setNumberFormat() { return rg; }, setFontWeight() { return rg; }, setBackground() { return rg; }
      };
      return rg;
    },
    appendRow(row) { const n = sh.getLastRow(); data.length = n; data.push(row.slice()); },
    deleteRows(start, n) { data.splice(start - 1, n); },
    setFrozenRows() {}, setColumnWidth() {}
  };
  return sh;
}

function makeEnv() {
  const sheets = [];
  const ss = {
    getSheetByName: n => sheets.find(s => s.name === n) || null,
    insertSheet(n, idx) { const s = makeSheet(n); if (idx === 0) sheets.unshift(s); else sheets.push(s); return s; },
    getName: () => '도율 시간표', getId: () => 'x', getSpreadsheetTimeZone: () => 'Asia/Seoul'
  };
  const ctx = {
    SpreadsheetApp: { getActiveSpreadsheet: () => ss },
    Utilities: { getUuid: () => crypto.randomUUID(), formatDate: (d, tz, f) => f === 'HH:mm' ? String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0') : '' },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ text: t, setMimeType() { return this; } }) },
    Logger: { log: m => ctx.__log.push(m) }, __log: [],
    console, Date, JSON, Math, String, Number, Object, Array, isFinite
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(process.env.CODE_GS || require('path').resolve(__dirname, '../apps-script/Code.gs'), 'utf8'), ctx);
  const call = body => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(body) } }).text);
  return { ctx, ss, sheets, call };
}
module.exports = { makeEnv };
