import { describe, expect, it } from 'vitest';
import { freshState, loadState, saveState, STORAGE_KEY, validState, type StorageAccess } from './index';
import { GOAL_OUTCOMES, MINUTE, reconcile, transition } from '../../features/timer/model';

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
    const saved = { ...state, ...transition(state, { type: 'start', now }), music: 'apple' as const };
    expect(saveState(saved, access)).toBeNull();
    expect(loadState(access)).toEqual({ state: saved, warning: null });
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

  it('loads an unmodified legacy v1 record without prompting for a review', () => {
    const { access, values } = memory();
    const legacy = { ...freshState('dark'), records: [{ id: 'legacy-session', completed: true,
      durationMs: MINUTE, intervals: [{ start: now - MINUTE, end: now }] }] };
    values.set(STORAGE_KEY, JSON.stringify({ version: 1, state: legacy }));
    expect(loadState(access)).toEqual({ state: legacy, warning: null });
    expect(loadState(access).state.records[0].review).toBeUndefined();
    expect(saveState(legacy, access)).toBeNull();
    expect(loadState(access).state).toEqual(legacy);
  });

  it('round-trips ready and paused goals, then recovers a pending review at the deadline', () => {
    const { access } = memory();
    const state = freshState();
    let current = { ...state, ...transition(state, { type: 'goal', timerId: state.timer.id, goal: '  Learn storage  ', now }) };
    saveState(current, access);
    expect(loadState(access).state.timer.goal).toBe('  Learn storage  ');
    current = { ...current, ...transition(loadState(access).state, { type: 'start', now }) };
    current = { ...current, ...transition(current, { type: 'pause', now: now + MINUTE }) };
    saveState(current, access);
    expect(loadState(access).state.timer).toMatchObject({ status: 'paused', goal: 'Learn storage' });
    current = { ...current, ...transition(loadState(access).state, { type: 'start', now: now + 5 * MINUTE }) };
    saveState(current, access);
    const recovered = loadState(access).state;
    current = { ...recovered, ...reconcile(recovered, now + 100 * MINUTE) };
    saveState(current, access);
    expect(loadState(access).state.records[0]).toMatchObject({ goal: 'Learn storage', completedAt: now + 29 * MINUTE, review: null });
    expect(reconcile(loadState(access).state, now + 200 * MINUTE).records).toHaveLength(1);
  });

  it.each(GOAL_OUTCOMES)('persists saved outcome %s and reflection across refresh', outcome => {
    const { access } = memory();
    const fresh = freshState();
    const ready = transition(fresh, { type: 'goal', timerId: fresh.timer.id, goal: 'Finish reading', now });
    const completed = reconcile(transition(ready, { type: 'start', now }), now + 25 * MINUTE);
    const reviewed = { ...fresh, ...transition(completed, { type: 'review', recordId: completed.records[0].id,
      outcome, reflection: '  Read with fewer distractions.  ', now: now + 30 * MINUTE }) };
    saveState(reviewed, access);
    expect(loadState(access)).toEqual({ state: reviewed, warning: null });
    expect(loadState(access).state.records[0].review).toEqual({ outcome, reflection: 'Read with fewer distractions.' });
  });

  it('preserves multiple pending reviews alongside no-goal and incomplete records', () => {
    const { access } = memory();
    const fresh = freshState();
    let current = transition(fresh, { type: 'start', now });
    current = reconcile(current, now + 25 * MINUTE);
    current = transition(current, { type: 'start', now: now + 30 * MINUTE });
    current = reconcile(current, now + 35 * MINUTE);
    current = transition(current, { type: 'start', now: now + 40 * MINUTE });
    current = reconcile(current, now + 65 * MINUTE);
    current = transition(current, { type: 'start', now: now + 70 * MINUTE });
    current = reconcile(current, now + 75 * MINUTE);
    current = transition(current, { type: 'start', now: now + 80 * MINUTE });
    current = transition(current, { type: 'reset', now: now + 81 * MINUTE });
    const saved = { ...fresh, ...current };
    expect(validState(saved)).toBe(true);
    saveState(saved, access);
    expect(loadState(access).state.records.map(record => record.review)).toEqual([null, null, undefined]);
    const reviewed = { ...saved, ...transition(saved, { type: 'review', recordId: saved.records[0].id,
      outcome: null, reflection: '', now: now + 90 * MINUTE }) };
    saveState(reviewed, access);
    expect(loadState(access).state.records[0].review).toEqual({ outcome: null, reflection: '' });
    expect(loadState(access).state.records[1].review).toBeNull();
  });

  it('rejects malformed goal, timestamp, outcome, and reflection metadata', () => {
    const fresh = freshState();
    const ready = transition(fresh, { type: 'goal', timerId: fresh.timer.id, goal: 'A goal', now });
    const finished = { ...fresh, ...reconcile(transition(ready, { type: 'start', now }), now + 25 * MINUTE) };
    for (const patch of [
      { goal: 123 }, { goal: '' }, { goal: 'x'.repeat(141) }, { goal: ' untrimmed ' },
      { completedAt: now }, { completedAt: null }, { completedAt: undefined, review: null },
      { review: 'completed' }, { review: {} },
      { review: { outcome: 'unknown', reflection: '' } },
      { review: { outcome: null, reflection: '' } },
      { review: { outcome: 'Completed', reflection: 'x'.repeat(501) } },
      { review: { outcome: 'Completed', reflection: ' untrimmed ' } },
      { goal: undefined, review: { outcome: 'Completed', reflection: '' } },
    ]) expect(validState({ ...finished, records: [{ ...finished.records[0], ...patch }] })).toBe(false);
    expect(validState({ ...fresh, timer: { ...fresh.timer, goal: 'x'.repeat(141) } })).toBe(false);
    expect(validState({ ...fresh, timer: { ...fresh.timer, phase: 'break', goal: 'Break goal' } })).toBe(false);
  });
});
