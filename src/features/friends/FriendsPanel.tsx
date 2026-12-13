import { useEffect, useState, type FormEvent } from 'react';
import type { Timer } from '../timer/model';
import { decodeFriends, presenceForTimer, statusLabel, type LiveFriend, type LiveUser } from './model';

type Connection = 'checking' | 'disconnected' | 'connected';
const ROOT = '/api/presence';

async function request(path: string, options?: RequestInit): Promise<Response> {
  return fetch(ROOT + path, { credentials: 'same-origin', cache: 'no-store', ...options });
}
function post(path: string, payload: Record<string, string> = {}): Promise<Response> {
  return request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}
function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase();
}

export function FriendsPanel({ timer }: { timer: Pick<Timer, 'phase' | 'status'> }) {
  const [connection, setConnection] = useState<Connection>('checking');
  const [user, setUser] = useState<LiveUser | null>(null);
  const [friends, setFriends] = useState<LiveFriend[]>([]);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const mode = presenceForTimer(timer);

  useEffect(() => {
    let active = true;
    void request('/me').then(async response => {
      if (!active) return;
      if (!response.ok) { setConnection('disconnected'); return; }
      const data: { user: LiveUser } = await response.json();
      if (!active) return;
      setUser(data.user);
      setConnection('connected');
    }).catch(() => {
      if (active) {
        setConnection('disconnected');
        setMessage('Presence server unavailable. Start it to connect with friends.');
      }
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (connection !== 'connected') return;
    let active = true;
    const synchronize = async () => {
      if (document.visibilityState === 'hidden') return;
      try {
        const heartbeat = await post('/heartbeat', { status: mode });
        if (!active) return;
        if (heartbeat.status === 401) {
          setConnection('disconnected');
          setUser(null);
          setFriends([]);
          setMessage('Your friend connection expired. Connect again.');
          return;
        }
        if (!heartbeat.ok) throw new Error('heartbeat');
        const response = await request('/friends');
        if (!active) return;
        if (!response.ok) throw new Error('friends');
        const data: unknown = await response.json();
        if (!active) return;
        setFriends(decodeFriends(data));
        setMessage('');
      } catch {
        if (active) {
          setFriends([]);
          setMessage('Could not refresh live status. Friends may see you as offline.');
        }
      }
    };
    void synchronize();
    const interval = window.setInterval(() => { void synchronize(); }, 20_000);
    document.addEventListener('visibilitychange', synchronize);
    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', synchronize);
    };
  }, [connection, mode]);

  async function connect(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !token.trim()) return;
    setBusy(true);
    setMessage('');
    try {
      const response = await post('/login', { token: token.trim() });
      if (!response.ok) {
        setMessage(response.status === 401 ? 'Invite token not recognized.' :
          response.status === 429 ? 'Too many attempts. Try again shortly.' :
          'Could not connect. Check your presence server configuration.');
        return;
      }
      const data: { user: LiveUser } = await response.json();
      setToken('');
      setUser(data.user);
      setConnection('connected');
    } catch {
      setMessage('Presence server unavailable. Check the setup instructions.');
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    setBusy(true);
    try {
      const response = await post('/logout');
      if (!response.ok) throw new Error('logout');
      setConnection('disconnected');
      setUser(null);
      setFriends([]);
      setMessage('');
    } catch {
      setMessage('Could not disconnect. Retry when the presence server is available.');
    } finally {
      setBusy(false);
    }
  }

  const liveCount = friends.filter(friend => friend.status !== 'offline').length;
  return <section className="panel friends-panel" aria-labelledby="friends-heading" id="together">
    <div className="panel-heading">
      <div><p className="eyebrow">BETTER TOGETHER</p><h2 id="friends-heading">In good company</h2></div>
      <span className="subtle-badge">Live friends</span>
    </div>
    <p className="section-description">See when your study circle is around, without sharing your study history.</p>
    {connection === 'checking' ? <p className="small" role="status">Checking friend connection…</p> :
      connection === 'disconnected' ? <form className="presence-connect" onSubmit={event => { void connect(event); }}>
        <label htmlFor="friend-invite">Your private invite token</label>
        <input id="friend-invite" type="password" autoComplete="off" value={token}
          onChange={event => setToken(event.target.value)} placeholder="Paste your invite token" required />
        <button className="secondary" type="submit" disabled={busy}>{busy ? 'Connecting…' : 'Connect to friends'}</button>
        <p className="small">Each member needs a token from the same Focomi presence server. No public account is required.</p>
      </form> :
        <>
          <div className="presence-account">
            <p className="small">Connected as <strong>{user?.name}</strong> · {statusLabel(mode)}</p>
            <button type="button" className="presence-disconnect" onClick={() => { void disconnect(); }} disabled={busy}>Disconnect</button>
          </div>
          <p className="presence-summary" role="status">{liveCount} of {friends.length} friends online</p>
          {friends.length > 0 ?
            <ul className="friends-list">
              {friends.map(friend => <li key={friend.id}>
                <span className="avatar sage" aria-hidden="true">{initials(friend.name)}</span>
                <div className="friend-detail"><h3>{friend.name}</h3><p>{friend.status === 'offline' ? 'Not connected right now' : 'Sharing presence'}</p></div>
                <span className={`friend-status ${friend.status}`}>
                  <span aria-hidden="true"/>{statusLabel(friend.status)}
                </span>
              </li>)}
            </ul> : <p className="small presence-empty">No other members configured yet.</p>}
        </>}
    {message && <p className="presence-message" role="alert">{message}</p>}
    <p className="demo-note">Status updates while this tab is visible. Friends appear offline after 60 seconds without a heartbeat.</p>
  </section>;
}
