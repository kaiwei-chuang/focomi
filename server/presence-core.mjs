import { randomBytes, timingSafeEqual } from 'node:crypto';

export const PRESENCE_TTL_MS = 60_000;
export const SESSION_TTL_MS = 8 * 60 * 60_000;
export const PRESENCE_STATES = ['online', 'studying', 'on-break'];

export function parseUsers(raw) {
  const users = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!Array.isArray(users) || users.length === 0 || users.length > 50) {
    throw new Error('Configure 1–50 members in FOCOMI_PRESENCE_USERS_JSON.');
  }
  const ids = new Set();
  const tokens = new Set();
  return users.map((user) => {
    if (!user || typeof user !== 'object' ||
      typeof user.id !== 'string' || !/^[a-zA-Z0-9_-]{1,32}$/.test(user.id) ||
      typeof user.name !== 'string' || user.name.trim().length === 0 || user.name.length > 60 ||
      typeof user.token !== 'string' || user.token.length < 32 || user.token.length > 256 ||
      ids.has(user.id) || tokens.has(user.token)) {
      throw new Error('Invalid, duplicate, or weak presence member configuration.');
    }
    ids.add(user.id);
    tokens.add(user.token);
    return { id: user.id, name: user.name.trim(), token: user.token };
  });
}

export function createPresenceStore(users, {
  clock = Date.now,
  presenceTtlMs = PRESENCE_TTL_MS,
  sessionTtlMs = SESSION_TTL_MS,
} = {}) {
  const members = parseUsers(users);
  const sessions = new Map();

  function findUser(token) {
    if (typeof token !== 'string') return null;
    const candidate = Buffer.from(token, 'utf8');
    for (const member of members) {
      const expected = Buffer.from(member.token, 'utf8');
      if (candidate.length === expected.length && timingSafeEqual(candidate, expected)) return member;
    }
    return null;
  }

  function getSession(sid) {
    if (!sid) return null;
    const session = sessions.get(sid);
    if (!session) return null;
    if (clock() >= session.expiresAt) {
      sessions.delete(sid);
      return null;
    }
    return session;
  }

  function login(token) {
    const member = findUser(token);
    if (!member) return null;
    const sid = randomBytes(32).toString('hex');
    sessions.set(sid, {
      userId: member.id, expiresAt: clock() + sessionTtlMs,
      lastHeartbeat: null, mode: 'online',
    });
    return { sid, user: { id: member.id, name: member.name } };
  }

  function user(sid) {
    const session = getSession(sid);
    if (!session) return null;
    const member = members.find((item) => item.id === session.userId);
    return member ? { id: member.id, name: member.name } : null;
  }

  function heartbeat(sid, mode) {
    const session = getSession(sid);
    if (!session || !PRESENCE_STATES.includes(mode)) return false;
    session.mode = mode;
    session.lastHeartbeat = clock();
    return true;
  }

  function friends(sid) {
    const session = getSession(sid);
    if (!session) return null;
    const now = clock();
    return members.filter((member) => member.id !== session.userId).map((member) => {
      let mode = 'offline';
      let latest = -Infinity;
      for (const other of sessions.values()) {
        if (other.userId === member.id && now < other.expiresAt &&
          other.lastHeartbeat !== null &&
          now - other.lastHeartbeat <= presenceTtlMs && other.lastHeartbeat >= latest) {
          mode = other.mode;
          latest = other.lastHeartbeat;
        }
      }
      return { id: member.id, name: member.name, status: mode };
    });
  }

  function logout(sid) {
    sessions.delete(sid);
  }

  return { login, user, heartbeat, friends, logout };
}
