'use strict';
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');

const PORT = +process.env.PORT || 3000;
const STAFF_CODE = process.env.STAFF_CODE || '';
const VISIT_KEY = process.env.VISIT_KEY || '';            // optional: must be in the QR link as ?k=...
const TZ = process.env.TZ_NAME || 'Europe/Vilnius';
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const RETENTION_DAYS = process.env.RETENTION_DAYS === undefined ? 90 : +process.env.RETENTION_DAYS; // 0 = keep forever
const TRUST_PROXY = process.env.TRUST_PROXY === '1';

if (STAFF_CODE.length < 6) { console.error('Set the STAFF_CODE environment variable (at least 6 characters).'); process.exit(1); }
fs.mkdirSync(DATA_DIR, { recursive: true });
const FILE = path.join(DATA_DIR, 'visits.jsonl');

/* ---------- storage (append-only JSON lines, kept in memory too) ---------- */
let visits = [];
if (fs.existsSync(FILE)) {
  visits = fs.readFileSync(FILE, 'utf8').split('\n').filter(Boolean).map(l => { try { return JSON.parse(l) } catch { return null } }).filter(Boolean);
}
const dateFmt = new Intl.DateTimeFormat('sv-SE', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const today = () => dateFmt.format(new Date());
function purge() {
  if (!RETENTION_DAYS) return;
  const cutoff = Date.now() - RETENTION_DAYS * 864e5;
  const keep = visits.filter(v => v.ts >= cutoff);
  if (keep.length === visits.length) return;
  visits = keep;
  fs.writeFileSync(FILE + '.tmp', keep.map(v => JSON.stringify(v)).join('\n') + (keep.length ? '\n' : ''));
  fs.renameSync(FILE + '.tmp', FILE);
}
purge(); setInterval(purge, 6 * 36e5).unref();

/* ---------- helpers ---------- */
const buckets = new Map();
function limited(key, max, windowMs) {
  const now = Date.now(); let b = buckets.get(key);
  if (!b || b.reset < now) { b = { n: 0, reset: now + windowMs }; buckets.set(key, b); }
  return ++b.n > max;
}
setInterval(() => { const n = Date.now(); for (const [k, b] of buckets) if (b.reset < n) buckets.delete(k); }, 6e4).unref();

const sessions = new Map(); // token -> expiry
const SESSION_MS = 3 * 36e5;
const sha = s => crypto.createHash('sha256').update(String(s)).digest();
const same = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));
const ipOf = req => (TRUST_PROXY && String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) || req.socket.remoteAddress || '?';
const isHttps = req => !!req.socket.encrypted || (TRUST_PROXY && req.headers['x-forwarded-proto'] === 'https');
function authed(req) {
  const m = /(?:^|; )sid=([a-f0-9]{64})/.exec(req.headers.cookie || '');
  const exp = m && sessions.get(m[1]);
  if (!exp) return false;
  if (exp < Date.now()) { sessions.delete(m[1]); return false; }
  return true;
}
function send(res, code, body, type, extra) {
  res.writeHead(code, Object.assign({
    'Content-Type': type || 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY',
    'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; frame-ancestors 'none'",
    'Cache-Control': 'no-store'
  }, extra || {}));
  res.end(body);
}
const json = (res, code, obj, extra) => send(res, code, JSON.stringify(obj), null, extra);
function readJson(req) {
  return new Promise(resolve => {
    if (!/^application\/json/i.test(req.headers['content-type'] || '')) return resolve(null);
    let s = '';
    req.on('data', c => { s += c; if (s.length > 2048) { req.destroy(); resolve(null); } });
    req.on('end', () => { try { resolve(JSON.parse(s)) } catch { resolve(null) } });
    req.on('error', () => resolve(null));
  });
}
const csvCell = v => { v = String(v); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };

/* ---------- static files ---------- */
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png' };
const files = {};
for (const f of fs.readdirSync(path.join(__dirname, 'public'))) files['/' + f] = { body: fs.readFileSync(path.join(__dirname, 'public', f)), type: types[path.extname(f)] || 'application/octet-stream' };
files['/'] = files['/index.html']; files['/darbuotojai'] = files['/staff.html'];
delete files['/index.html']; delete files['/staff.html'];

/* ---------- server ---------- */
http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x'), p = url.pathname, ip = ipOf(req);
  try {
    if (req.method === 'GET' && files[p]) {
      return send(res, 200, files[p].body, files[p].type, p === '/logo.png' ? { 'Cache-Control': 'public, max-age=86400' } : null);
    }
    if (req.method === 'POST' && p === '/api/visit') {
      if (limited('v' + ip, 60, 6e4)) return json(res, 429, { error: 'rate' });
      const b = await readJson(req);
      if (!b) return json(res, 400, { error: 'bad' });
      if (VISIT_KEY && !(typeof b.key === 'string' && same(b.key, VISIT_KEY))) return json(res, 403, { error: 'key' });
      const name = typeof b.name === 'string' ? b.name.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim() : '';
      if (!name || name.length > 60 || !/^([01]\d|2[0-3]):[0-5]\d$/.test(b.time || '')) return json(res, 400, { error: 'bad' });
      let ts = Date.now(); while (visits.some(x => x.ts === ts)) ts++;
      const v = { name, time: b.time, date: today(), ts };
      fs.appendFileSync(FILE, JSON.stringify(v) + '\n'); visits.push(v);
      return json(res, 200, { ok: true });
    }
    if (req.method === 'POST' && p === '/api/staff/login') {
      if (limited('l' + ip, 8, 10 * 6e4)) return json(res, 429, { error: 'rate' });
      const b = await readJson(req);
      if (!b || typeof b.code !== 'string' || !same(b.code, STAFF_CODE)) return json(res, 401, { error: 'code' });
      const t = crypto.randomBytes(32).toString('hex'); sessions.set(t, Date.now() + SESSION_MS);
      return json(res, 200, { ok: true }, { 'Set-Cookie': `sid=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MS / 1000}` + (isHttps(req) ? '; Secure' : '') });
    }
    if (p.startsWith('/api/staff/')) {
      if (!authed(req)) return json(res, 401, { error: 'auth' });
      if (req.method === 'POST' && p === '/api/staff/logout') {
        const m = /(?:^|; )sid=([a-f0-9]{64})/.exec(req.headers.cookie || ''); if (m) sessions.delete(m[1]);
        return json(res, 200, { ok: true }, { 'Set-Cookie': 'sid=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' });
      }
      if (req.method === 'GET' && p === '/api/staff/visits') {
        const d = /^\d{4}-\d{2}-\d{2}$/.test(url.searchParams.get('date') || '') ? url.searchParams.get('date') : today();
        return json(res, 200, { date: d, visits: visits.filter(v => v.date === d).sort((a, b) => a.time.localeCompare(b.time)).map(v => ({ id: v.ts, name: v.name, time: v.time })) });
      }
      if (req.method === 'POST' && p === '/api/staff/delete') {
        const b = await readJson(req);
        if (!b || !Number.isInteger(b.id)) return json(res, 400, { error: 'bad' });
        const keep = visits.filter(v => v.ts !== b.id);
        if (keep.length === visits.length) return json(res, 404, { error: 'not found' });
        visits = keep;
        fs.writeFileSync(FILE + '.tmp', keep.map(v => JSON.stringify(v)).join('\n') + (keep.length ? '\n' : ''));
        fs.renameSync(FILE + '.tmp', FILE);
        return json(res, 200, { ok: true });
      }
      if (req.method === 'GET' && p === '/api/staff/export.csv') {
        const rows = ['Data;Laikas;Vardas'].concat(visits.map(v => [v.date, v.time, csvCell(v.name)].join(';')));
        return send(res, 200, '\ufeff' + rows.join('\r\n'), 'text/csv; charset=utf-8', { 'Content-Disposition': 'attachment; filename="lankytojai.csv"' });
      }
    }
    json(res, 404, { error: 'not found' });
  } catch (e) { console.error(e); json(res, 500, { error: 'server' }); }
}).listen(PORT, () => console.log('RŪSYS registration running on port ' + PORT));
