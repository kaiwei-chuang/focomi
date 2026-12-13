import type { Timer } from '../timer/model';

export type LiveStatus = 'online' | 'studying' | 'on-break' | 'offline';
export interface LiveFriend { id: string; name: string; status: LiveStatus }
export interface LiveUser { id: string; name: string }

export function presenceForTimer(timer: Pick<Timer, 'phase' | 'status'>): Exclude<LiveStatus, 'offline'> {
  if (timer.status !== 'running') return 'online';
  return timer.phase === 'focus' ? 'studying' : 'on-break';
}

export function statusLabel(status: LiveStatus): string {
  switch (status) {
    case 'studying': return 'Studying';
    case 'on-break': return 'On Break';
    case 'online': return 'Online';
    case 'offline': return 'Offline';
  }
}

export function decodeFriends(raw: unknown): LiveFriend[] {
  if (typeof raw !== 'object' || raw === null || !('friends' in raw) || !Array.isArray(raw.friends)) {
    throw new Error('Invalid friend status response');
  }
  return raw.friends.map((entry: unknown) => {
    if (typeof entry !== 'object' || entry === null || !('id' in entry) ||
      !('name' in entry) || !('status' in entry) ||
      typeof entry.id !== 'string' || typeof entry.name !== 'string' ||
      !['online', 'studying', 'on-break', 'offline'].includes(String(entry.status))) {
      throw new Error('Invalid friend status');
    }
    return { id: entry.id, name: entry.name, status: entry.status as LiveStatus };
  });
}
