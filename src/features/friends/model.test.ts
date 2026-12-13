import { describe, expect, it } from 'vitest';
import { decodeFriends, presenceForTimer, statusLabel } from './model';

describe('live friend status', () => {
  it('derives only active study/break states; paused timers count as online', () => {
    expect(presenceForTimer({ phase: 'focus', status: 'running' })).toBe('studying');
    expect(presenceForTimer({ phase: 'break', status: 'running' })).toBe('on-break');
    expect(presenceForTimer({ phase: 'focus', status: 'paused' })).toBe('online');
    expect(presenceForTimer({ phase: 'break', status: 'ready' })).toBe('online');
  });
  it('accepts a trusted roster response without inferring a user status', () => {
    expect(decodeFriends({ friends: [{ id: '1', name: 'Friend', status: 'offline' }] }))
      .toEqual([{ id: '1', name: 'Friend', status: 'offline' }]);
    expect(statusLabel('on-break')).toBe('On Break');
  });
  it('rejects malformed or unknown presence responses', () => {
    expect(() => decodeFriends({ friends: [{ id: '1', name: 'A', status: 'fake' }] })).toThrow();
    expect(() => decodeFriends({ friends: null })).toThrow();
  });
});
