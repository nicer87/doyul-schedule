// Local test server: serves the PWA folder and answers POST /exec with the real Code.gs (in-memory sheet).
const http = require('http'), fs = require('fs'), path = require('path');
const { makeEnv } = require('./gas-stub');
const ROOT = path.resolve(__dirname, '..'), PORT = +process.env.PORT || 8787;
const env = makeEnv(); env.ctx.setup();
const code = env.ss.getSheetByName('설정').getRange('B1').getValue();
let offline = false, delay = 0;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/__ctl') { offline = u.searchParams.get('offline') === '1'; delay = +(u.searchParams.get('delay') || 0); res.end('ok'); return; }
  if (u.pathname === '/__code') { res.end(code); return; }
  if (u.pathname === '/__sheet') { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(env.ss.getSheetByName('일정').data)); return; }
  if (u.pathname === '/__edit') { // simulate another family member saving directly through the API
    let b = ''; req.on('data', c => b += c); req.on('end', () => { res.end(JSON.stringify(env.call(JSON.parse(b)))); }); return;
  }
  if (u.pathname === '/exec') {
    if (offline) { req.destroy(); return; }
    let b = ''; req.on('data', c => b += c);
    req.on('end', () => setTimeout(() => {
      const out = env.ctx.doPost({ postData: { contents: b } }).text;
      res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); res.end(out);
    }, delay));
    return;
  }
  let p = path.join(ROOT, decodeURIComponent(u.pathname));
  if (p.endsWith('/')) p += 'index.html';
  if (!p.startsWith(ROOT) || !fs.existsSync(p)) { res.statusCode = 404; res.end(); return; }
  let body = fs.readFileSync(p);
  if (u.pathname === '/js/config.js') body = Buffer.from(String(body).replace("API_URL: ''", `API_URL: 'http://localhost:${PORT}/exec'`));
  res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream', 'cache-control': 'no-cache' });
  res.end(body);
}).listen(PORT, () => console.log('ready', PORT, code));
