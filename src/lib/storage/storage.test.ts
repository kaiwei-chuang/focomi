import { describe, expect, it } from 'vitest';
import { freshState, loadState, saveState, STORAGE_KEY, validState, type StorageAccess } from './index';
import { MINUTE, reconcile, transition } from '../../features/timer/model';

function memory() {
  const values = new Map<string, string>();
  const access: StorageAccess = () => ({ getItem: key => values.get(key) ?? null, setItem: (key, value) => { values.set(key, value); } });
  return { access, values };
}
const now = 1_790_000_000_000;

describe('versioned browser storage', () => {
  it('round-trips theme, provider, settings, and a running timer', () => {
    const { access } = memory();
    const state = freshState('dark');
    const saved = { ...state, ...transition(state, { type: 'start', now }), music: 'apple' as const, weeklyGoalHours: 2.5 };
    expect(saveState(saved, access)).toBeNull();
    expect(loadState(access)).toEqual({ state: saved, warning: null });
  });

  it('starts with an optional unset goal and persists creation, edits, and timer changes', () => {
    const { access } = memory();
    const state = freshState();
    expect(state.weeklyGoalHours).toBeNull();
    saveState({ ...state, weeklyGoalHours: 3 }, access);
    const restored = loadState(access).state;
    const changed = { ...restored, ...transition(restored, { type: 'start', now }), weeklyGoalHours: 0.75 };
    saveState(changed, access);
    expect(loadState(access).state).toEqual(changed);
  });

  it('loads legacy saves without a goal and preserves all existing data', () => {
    const { access, values } = memory();
    const state = freshState('dark');
    const running = transition(state, { type: 'start', now });
    const finished = { ...state, ...reconcile(running, now + 25 * MINUTE), music: 'apple' as const };
    const legacy: Record<string, unknown> = { ...finished };
    delete legacy.weeklyGoalHours;
    values.set(STORAGE_KEY, JSON.stringify({ version: 1, state: legacy }));
    expect(loadState(access)).toEqual({ state: finished, warning: null });
  });

  it.each([0, -1, '3', true, {}, [], 1e-8, 1e300])('recovers invalid goal-only data without discarding valid history: %j', weeklyGoalHours => {
    const { access, values } = memory();
    const state = freshState('dark');
    const running = transition(state, { type: 'start', now });
    const finished = { ...state, ...reconcile(running, now + 25 * MINUTE), music: 'youtube' as const };
    values.set(STORAGE_KEY, JSON.stringify({ version: 1, state: { ...finished, weeklyGoalHours } }));
    const loaded = loadState(access);
    expect(loaded.state).toEqual(finished);
    expect(loaded.warning).toContain('weekly goal');
    expect(validState({ ...finished, weeklyGoalHours })).toBe(false);
    saveState(loaded.state, access);
    expect(loadState(access)).toEqual({ state: finished, warning: null });
  });

  it('does not treat invalid base state as a recoverable goal-only error', () => {
    const { access, values } = memory();
    values.set(STORAGE_KEY, JSON.stringify({ version: 1, state: { ...freshState(), theme: 'invalid', weeklyGoalHours: -1 } }));
    expect(loadState(access).warning).toContain('could not be loaded');
  });

  it('recovers an expired focus exactly once across repeated reloads', () => {
    const { access } = memory();
    const state = freshState();
    const running = { ...state, ...transition(state, { type: 'start', now }) };
    saveState(running, access);
    const recovered = loadState(access).state;
    const completed = { ...recovered, ...reconcile(recovered, now + 30 * MINUTE) };
    saveState(completed, access);
    expect(loadState(access).state.records).toHaveLength(1);
    expect(reconcile(loadState(access).state, now + 90 * MINUTE).records).toHaveLength(1);
  });

  it('keeps paused timers paused after reload', () => {
    const { access } = memory();
    const state = freshState();
    const running = transition(state, { type: 'start', now });
    const paused = { ...state, ...transition(running, { type: 'pause', now: now + MINUTE }) };
    saveState(paused, access);
    expect(reconcile(loadState(access).state, now + 100 * MINUTE).timer).toMatchObject({ status: 'paused', remainingMs: 24 * MINUTE });
  });

  it.each(['{', 'null', '{"version":2,"state":{}}', '{"version":1,"state":{"timer":null}}'])('recovers from malformed or unsupported data: %s', raw => {
    const { access, values } = memory();
    values.set(STORAGE_KEY, raw);
    const result = loadState(access);
    expect(result.warning).toBeTruthy();
    expect(validState(result.state)).toBe(true);
  });

  it('handles storage access and quota failures without throwing', () => {
    const unavailable = () => { throw new Error('SecurityError'); };
    expect(loadState(unavailable).warning).toBeTruthy();
    expect(saveState(freshState(), unavailable)).toBeTruthy();
    expect(saveState(freshState(), () => ({ getItem: () => null, setItem: () => { throw new Error('QuotaExceededError'); } }))).toBeTruthy();
  });

  it('rejects inconsistent accounting, duplicate sessions, and malformed intervals', () => {
    const state = freshState();
    const running = transition(state, { type: 'start', now });
    const finished = { ...state, ...reconcile(running, now + 25 * MINUTE) };
    expect(validState(finished)).toBe(true);
    expect(validState({ ...finished, records: [...finished.records, ...finished.records] })).toBe(false);
    expect(validState({ ...state, timer: { ...state.timer, remainingMs: MINUTE } })).toBe(false);
    expect(validState({ ...state, theme: ['light'] })).toBe(false);
    expect(validState({ ...state, timer: { ...state.timer, intervals: [{ start: 2, end: 1 }] } })).toBe(false);
  });
});
