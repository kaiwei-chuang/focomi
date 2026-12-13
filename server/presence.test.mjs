import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPresenceStore, parseUsers } from './presence-core.mjs';
import { createPresenceServer } from './presence.mjs';

const users = [
  { id: 'kai', name: 'Kai', token: 'a'.repeat(48) },
  { id: 'mira', name: 'Mira', token: 'b'.repeat(48) },
];
const origin = 'http://127.0.0.1:5173';

test('requires unique, strong credentials and safe member identities', () => {
  assert.throws(() => parseUsers([{ id: 'x', name: 'X', token: 'short' }]));
  assert.throws(() => parseUsers([...users, users[0]]));
  assert.throws(() => parseUsers([{ ...users[0], id: '../bad' }]));
  assert.equal(parseUsers(users).length, 2);
});

test('online status expires without heartbeat; per-user sessions do not interfere', () => {
  let now = 1000;
  const presence = createPresenceStore(users, { clock: () => now, presenceTtlMs: 100 });
  const kai = presence.login(users[0].token);
  const mira = presence.login(users[1].token);
  assert.equal(presence.friends(kai.sid)[0].status, 'offline');
  assert.equal(presence.heartbeat(mira.sid, 'studying'), true);
  assert.equal(presence.friends(kai.sid)[0].status, 'studying');
  now += 101;
  assert.equal(presence.friends(kai.sid)[0].status, 'offline');
  assert.equal(presence.heartbeat(mira.sid, 'on-break'), true);
  assert.equal(presence.friends(kai.sid)[0].status, 'on-break');
  presence.logout(mira.sid);
  assert.equal(presence.friends(kai.sid)[0].status, 'offline');
});

test('API login, private roster, heartbeat, logout and origin checks', async (t) => {
  const server = createPresenceServer({ users, allowedOrigins: [origin], publicDir: '/missing-focomi-build' });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => new Promise((done) => server.close(done)));
  const base = 'http://127.0.0.1:' + server.address().port;
  const post = (path, token, data = {}) => fetch(base + path, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': 'application/json', ...(token ? { Cookie: token } : {}) },
    body: JSON.stringify(data),
  });
  const anonymous = await fetch(base + '/api/presence/friends');
  assert.equal(anonymous.status, 401);
  const rejected = await fetch(base + '/api/presence/login', {
    method: 'POST', headers: { Origin: 'https://attacker.example', 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: users[0].token }),
  });
  assert.equal(rejected.status, 403);
  const loginKai = await post('/api/presence/login', null, { token: users[0].token });
  assert.equal(loginKai.status, 200);
  const cookieKai = loginKai.headers.get('set-cookie').split(';')[0];
  assert.match(loginKai.headers.get('set-cookie'), /HttpOnly; SameSite=Strict/);
  const loginMira = await post('/api/presence/login', null, { token: users[1].token });
  const cookieMira = loginMira.headers.get('set-cookie').split(';')[0];
  const heartbeat = await post('/api/presence/heartbeat', cookieMira, { status: 'studying' });
  assert.equal(heartbeat.status, 200);
  const response = await fetch(base + '/api/presence/friends', { headers: { Cookie: cookieKai } });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { friends: [{ id: 'mira', name: 'Mira', status: 'studying' }] });
  assert.equal((await post('/api/presence/heartbeat', cookieMira, { status: 'not-valid' })).status, 400);
  assert.equal((await post('/api/presence/logout', cookieMira)).status, 200);
  const offline = await fetch(base + '/api/presence/friends', { headers: { Cookie: cookieKai } });
  assert.deepEqual(await offline.json(), { friends: [{ id: 'mira', name: 'Mira', status: 'offline' }] });
  assert.equal((await fetch(base + '/api/presence/me', { headers: { Cookie: cookieMira } })).status, 401);
});
