import { describe, expect, it } from 'vitest';
import { activeFocusTime, createTimer, initialStudyState, intervalTotal, MINUTE, reconcile, remainingTime, transition, type StudyState } from './model';

const START = new Date('2026-11-11T10:00:00Z').getTime();
function fresh(): StudyState {
  return { ...initialStudyState(), settings: { focus: 1, break: 1 }, timer: createTimer('focus', MINUTE) };
}

describe('timestamp-based timer', () => {
  it('starts, pauses, resumes, and excludes every paused interval', () => {
    let state = transition(fresh(), { type: 'start', now: START });
    state = transition(state, { type: 'pause', now: START + 20_000 });
    expect(remainingTime(state.timer, START + 900_000)).toBe(40_000);
    expect(activeFocusTime(state.timer, START + 900_000)).toBe(20_000);
    state = transition(state, { type: 'start', now: START + 900_000 });
    state = reconcile(state, START + 940_000);
    expect(state.timer).toMatchObject({ phase: 'break', status: 'ready' });
    expect(state.records).toHaveLength(1);
    expect(state.records[0].completed).toBe(true);
    expect(state.records[0].intervals).toEqual([
      { start: START, end: START + 20_000 },
      { start: START + 900_000, end: START + 940_000 },
    ]);
  });

  it('reconciles a delayed callback to its original deadline without auto-starting', () => {
    const state = transition(fresh(), { type: 'start', now: START });
    const completed = reconcile(state, START + 10 * MINUTE);
    expect(completed.records[0].intervals).toEqual([{ start: START, end: START + MINUTE }]);
    expect(completed.timer).toMatchObject({ phase: 'break', status: 'ready', remainingMs: MINUTE });
    expect(reconcile(completed, START + 100 * MINUTE)).toBe(completed);
  });

  it('makes repeated starts, pauses, and reconciliation idempotent', () => {
    const running = transition(fresh(), { type: 'start', now: START });
    expect(transition(running, { type: 'start', now: START + 1000 })).toBe(running);
    const paused = transition(running, { type: 'pause', now: START + 1000 });
    expect(transition(paused, { type: 'pause', now: START + 2000 })).toBe(paused);
    const resumed = transition(paused, { type: 'start', now: START + 3000 });
    const completed = reconcile(resumed, START + 20 * MINUTE);
    expect(reconcile(completed, START + 30 * MINUTE).records).toHaveLength(1);
  });

  it('saves partial focus time on reset without marking it completed', () => {
    const running = transition(fresh(), { type: 'start', now: START });
    const reset = transition(running, { type: 'reset', now: START + 15_000 });
    expect(reset.records[0]).toMatchObject({ completed: false });
    expect(intervalTotal(reset.records[0].intervals)).toBe(15_000);
    expect(reset.timer).toMatchObject({ status: 'ready', remainingMs: MINUTE });
    expect(transition(reset, { type: 'reset', now: START + 16_000 }).records).toHaveLength(1);
  });

  it('excludes paused time when a paused focus session is reset', () => {
    const running = transition(fresh(), { type: 'start', now: START });
    const paused = transition(running, { type: 'pause', now: START + 10_000 });
    const reset = transition(paused, { type: 'reset', now: START + 500_000 });
    expect(intervalTotal(reset.records[0].intervals)).toBe(10_000);
  });

  it('counts no break time, including paused and reset breaks', () => {
    let state = { ...fresh(), timer: createTimer('break', MINUTE) };
    state = transition(state, { type: 'start', now: START });
    expect(activeFocusTime(state.timer, START + 20_000)).toBe(0);
    state = transition(state, { type: 'pause', now: START + 20_000 });
    state = transition(state, { type: 'reset', now: START + 25_000 });
    expect(state.records).toEqual([]);
    state = transition(state, { type: 'start', now: START + MINUTE });
    state = reconcile(state, START + 3 * MINUTE);
    expect(state.records).toEqual([]);
    expect(state.timer.phase).toBe('focus');
  });

  it('preserves active lengths and applies settings to subsequent sessions', () => {
    const running = transition(fresh(), { type: 'start', now: START });
    const changed = transition(running, { type: 'settings', now: START + 1000, settings: { focus: 3, break: 2 } });
    expect(changed.timer.durationMs).toBe(MINUTE);
    const completed = reconcile(changed, START + MINUTE);
    expect(completed.timer.durationMs).toBe(2 * MINUTE);
    const reset = transition(changed, { type: 'reset', now: START + 2000 });
    expect(reset.timer.durationMs).toBe(3 * MINUTE);
    const paused = transition(changed, { type: 'pause', now: START + 3000 });
    expect(transition(paused, { type: 'settings', now: START + 4000, settings: { focus: 4, break: 3 } }).timer).toBe(paused.timer);
  });

  it.each([{ focus: 0, break: 1 }, { focus: 181, break: 1 }, { focus: 1.5, break: 1 }, { focus: 1, break: 61 }, { focus: 1, break: NaN }])('rejects invalid settings %j', settings => {
    const state = fresh();
    expect(transition(state, { type: 'settings', now: START, settings })).toBe(state);
  });

  it('does not start the next phase from a stale click at the deadline', () => {
    const running = transition(fresh(), { type: 'start', now: START });
    const result = transition(running, { type: 'start', now: START + MINUTE });
    expect(result.timer).toMatchObject({ phase: 'break', status: 'ready' });
  });

  it('clamps backward clock changes and avoids overlapping intervals on resume', () => {
    const running = transition(fresh(), { type: 'start', now: START });
    expect(remainingTime(running.timer, START - 1000)).toBe(MINUTE);
    const paused = transition(running, { type: 'pause', now: START + 20_000 });
    const resumed = transition(paused, { type: 'start', now: START + 5000 });
    const finished = reconcile(resumed, START + MINUTE);
    expect(intervalTotal(finished.records[0].intervals)).toBe(MINUTE);
    expect(finished.records[0].intervals[1].start).toBe(START + 20_000);
  });
});
