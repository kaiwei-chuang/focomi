import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createPresenceStore, parseUsers, SESSION_TTL_MS, PRESENCE_STATES } from './presence-core.mjs';

const COOKIE = 'focomi_presence';
const dist = resolve(dirname(fileURLToPath(import.meta.url)), '../dist');

const mimeTypes = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
  '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json',
};

function json(res, status, data, extra = {}) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...extra,
  });
  res.end(JSON.stringify(data));
}

function sessionCookie(sid, secure) {
  return COOKIE + '=' + (sid ?? '') +
    '; HttpOnly; SameSite=Strict; Path=/api/presence; ' +
    (sid ? 'Max-Age=' + (SESSION_TTL_MS / 1000) : 'Max-Age=0') +
    (secure ? '; Secure' : '');
}

function cookieValue(req) {
  const part = (req.headers.cookie ?? '').split(';').map((item) => item.trim())
    .find((item) => item.startsWith(COOKIE + '='));
  return part?.slice(COOKIE.length + 1) ?? null;
}

async function parseBody(req) {
  if (!(req.headers['content-type'] ?? '').startsWith('application/json')) {
    throw new Error('Expected application/json.');
  }
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 2048) throw new Error('Body too large.');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

async function serveStatic(req, res, pathname, publicDir) {
  let decoded;
  try { decoded = decodeURIComponent(pathname); } catch { return json(res, 400, { error: 'Invalid path.' }); }
  if (decoded.includes('\0')) return json(res, 400, { error: 'Invalid path.' });
  const name = decoded === '/' ? '/index.html' : decoded;
  const target = resolve(publicDir, '.' + name);
  if (!(target === publicDir || target.startsWith(publicDir + sep))) {
    return json(res, 403, { error: 'Forbidden.' });
  }
  let info;
  try { info = await stat(target); } catch { return json(res, 404, { error: 'File not found. Run npm run build first.' }); }
  if (!info.isFile()) return json(res, 404, { error: 'File not found.' });
  res.writeHead(200, {
    'Content-Type': mimeTypes[extname(target)] ?? 'application/octet-stream',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': extname(target) === '.html' ? 'no-store' : 'public, max-age=3600',
  });
  if (req.method === 'HEAD') return res.end();
  createReadStream(target).on('error', () => res.destroy()).pipe(res);
}

export function createPresenceServer({
  users, allowedOrigins = ['http://127.0.0.1:5173', 'http://localhost:5173', 'http://127.0.0.1:8787'],
  secureCookie = false, publicDir = dist, clock = Date.now,
} = {}) {
  const store = createPresenceStore(users, { clock });
  const origins = new Set(allowedOrigins);
  const loginAttempts = new Map();

  return createServer((req, res) => {
    void (async () => {
      const pathname = new URL(req.url ?? '/', 'http://127.0.0.1').pathname;
      if (!pathname.startsWith('/api/presence/')) {
        if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'Method not allowed.' });
        return serveStatic(req, res, pathname, publicDir);
      }

      const post = req.method === 'POST';
      if (post && !origins.has(req.headers.origin)) return json(res, 403, { error: 'Origin not allowed.' });
      if (post && !(req.headers['content-type'] ?? '').startsWith('application/json')) {
        return json(res, 415, { error: 'JSON required.' });
      }
      const sid = cookieValue(req);
      if (req.method === 'GET' && pathname === '/api/presence/me') {
        const current = store.user(sid);
        return current ? json(res, 200, { user: current }) : json(res, 401, { error: 'Not connected.' });
      }
      if (req.method === 'GET' && pathname === '/api/presence/friends') {
        const friends = store.friends(sid);
        return friends ? json(res, 200, { friends }) : json(res, 401, { error: 'Not connected.' });
      }
      if (post && pathname === '/api/presence/login') {
        const ip = req.socket.remoteAddress ?? 'unknown';
        const now = clock();
        const old = loginAttempts.get(ip);
        const bucket = old && now - old.since < 60_000 ? old : { since: now, count: 0 };
        bucket.count++;
        loginAttempts.set(ip, bucket);
        if (loginAttempts.size > 1024) {
          for (const [key, value] of loginAttempts) if (now - value.since >= 60_000) loginAttempts.delete(key);
        }
        if (bucket.count > 10) return json(res, 429, { error: 'Too many attempts. Try again shortly.' });
        const body = await parseBody(req);
        const result = store.login(body?.token);
        if (!result) return json(res, 401, { error: 'Invalid invite token.' });
        return json(res, 200, { user: result.user }, { 'Set-Cookie': sessionCookie(result.sid, secureCookie) });
      }
      if (post && pathname === '/api/presence/logout') {
        store.logout(sid);
        return json(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie(null, secureCookie) });
      }
      if (post && pathname === '/api/presence/heartbeat') {
        if (!store.user(sid)) return json(res, 401, { error: 'Not connected.' });
        const body = await parseBody(req);
        if (!PRESENCE_STATES.includes(body?.status)) return json(res, 400, { error: 'Invalid status.' });
        store.heartbeat(sid, body.status);
        return json(res, 200, { ok: true });
      }
      return json(res, 404, { error: 'Not found.' });
    })().catch(() => {
      if (!res.headersSent) json(res, 400, { error: 'Invalid request.' });
      else res.destroy();
    });
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const users = parseUsers(process.env.FOCOMI_PRESENCE_USERS_JSON);
    const allowedOrigins = (process.env.FOCOMI_ALLOWED_ORIGINS ??
      'http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:8787')
      .split(',').map((value) => value.trim()).filter(Boolean);
    const host = process.env.FOCOMI_PRESENCE_HOST ?? '127.0.0.1';
    const port = Number(process.env.FOCOMI_PRESENCE_PORT ?? '8787');
    if (!Number.isSafeInteger(port) || port < 1 || port > 65535) throw new Error('Invalid port.');
    createPresenceServer({
      users, allowedOrigins,
      secureCookie: process.env.FOCOMI_COOKIE_SECURE === '1',
    }).listen(port, host, () => {
      console.log('Focomi presence listening on ' + host + ':' + port);
    });
  } catch (error) {
    console.error('Presence configuration failed:', error.message);
    process.exitCode = 1;
  }
}
