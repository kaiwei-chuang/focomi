import { describe, expect, it } from 'vitest';
import { goalTargetMs, validGoalHours, weeklyGoalProgress } from './model';
import { statistics } from '../statistics/model';
import { MINUTE, reconcile, transition, type StudyRecord } from '../timer/model';
import { freshState, loadState, saveState, type AppState, type StorageAccess } from '../../lib/storage';

const at = (date: string) => new Date(date).getTime();

describe('weekly goal validation and progress', () => {
  it.each([1, 2.5, 0.1, 1 / 3, 1 / 3_600_000, 2_000_000_000])('accepts positive hours with safe millisecond conversion: %s', hours => {
    expect(validGoalHours(hours)).toBe(true);
    expect(goalTargetMs(hours)).toBe(Math.round(hours * 3_600_000));
  });

  it.each([null, undefined, '', '1', {}, [], true, 0, -1, NaN, Infinity, -Infinity, Number.MAX_VALUE, Number.MAX_SAFE_INTEGER, Number.MIN_VALUE, 1e-8])('rejects invalid targets: %j', hours => {
    expect(validGoalHours(hours)).toBe(false);
    expect(goalTargetMs(hours)).toBeNull();
  });

  it('leaves an unset goal optional and shows full remaining time for empty history', () => {
    expect(weeklyGoalProgress(null, 0)).toBeNull();
    expect(weeklyGoalProgress(0, 0)).toBeNull();
    expect(weeklyGoalProgress(2.5, 0)).toEqual({ targetMs: 9_000_000, studiedMs: 0, remainingMs: 9_000_000, percentage: 0, achieved: false });
  });

  it('floors percentages and never achieves a below-target goal', () => {
    expect(weeklyGoalProgress(1, 2_399_999)).toMatchObject({ percentage: 66, achieved: false, remainingMs: 1_200_001 });
    expect(weeklyGoalProgress(0.1, 359_999)).toMatchObject({ percentage: 99, achieved: false, remainingMs: 1 });
    const target = goalTargetMs(2_000_000_000)!;
    expect(weeklyGoalProgress(2_000_000_000, target - 1)).toMatchObject({ percentage: 99, achieved: false, remainingMs: 1 });
  });

  it('caps exact/exceeded goals while retaining actual studied time', () => {
    expect(weeklyGoalProgress(0.5, 30 * MINUTE)).toMatchObject({ studiedMs: 30 * MINUTE, percentage: 100, achieved: true, remainingMs: 0 });
    expect(weeklyGoalProgress(0.5, 90 * MINUTE)).toMatchObject({ studiedMs: 90 * MINUTE, percentage: 100, achieved: true, remainingMs: 0 });
  });

  it('recalculates immediately when a goal is lowered or raised', () => {
    expect(weeklyGoalProgress(2, 60 * MINUTE)).toMatchObject({ percentage: 50, achieved: false });
    expect(weeklyGoalProgress(0.5, 60 * MINUTE)).toMatchObject({ percentage: 100, achieved: true });
    expect(weeklyGoalProgress(4, 60 * MINUTE)).toMatchObject({ percentage: 25, achieved: false });
  });
});

describe('weekly goal integration with finalized statistics', () => {
  it('counts partial resets and completions once, excludes active focus, pauses, and breaks across reloads', () => {
    const now = at('2026-11-11T10:00:00');
    let saved: string | null = null;
    const access: StorageAccess = () => ({ getItem: () => saved, setItem: (_key, value) => { saved = value; } });
    let state: AppState = { ...freshState(), weeklyGoalHours: 1 };
    const act = (type: 'start' | 'pause' | 'reset' | 'reconcile', time: number) => {
      state = { ...state, ...transition(state, { type, now: time }) };
    };
    const progress = (time: number) => weeklyGoalProgress(state.weeklyGoalHours, statistics(state.records, time).weekMs);
    act('start', now);
    act('pause', now + 5 * MINUTE);
    expect(progress(now + 10 * MINUTE)?.studiedMs).toBe(0);
    act('reset', now + 10 * MINUTE);
    expect(progress(now + 10 * MINUTE)?.studiedMs).toBe(5 * MINUTE);
    act('reset', now + 11 * MINUTE);
    act('start', now + 11 * MINUTE);
    act('reconcile', now + 50 * MINUTE);
    expect(progress(now + 50 * MINUTE)?.studiedMs).toBe(30 * MINUTE);
    act('start', now + 50 * MINUTE); // break
    act('pause', now + 51 * MINUTE);
    act('reset', now + 55 * MINUTE);
    act('start', now + 55 * MINUTE);
    act('reconcile', now + 65 * MINUTE);
    for (let index = 0; index < 3; index++) {
      act('reconcile', now + 70 * MINUTE);
      saveState(state, access);
      state = loadState(access).state;
    }
    expect(state.records).toHaveLength(2);
    expect(statistics(state.records, now + 70 * MINUTE)).toMatchObject({ completed: 1, averageMs: 25 * MINUTE, todayMs: 30 * MINUTE, weekMs: 30 * MINUTE });
    expect(progress(now + 70 * MINUTE)).toMatchObject({ percentage: 50, remainingMs: 30 * MINUTE });
    expect(state.weeklyGoalHours).toBe(1);
  });

  it('splits Sunday-to-Monday focus and rolls over without deleting history or the goal', () => {
    const start = at('2026-11-08T23:50:00');
    const running = transition(freshState(), { type: 'start', now: start });
    const state = { ...freshState(), ...reconcile(running, start + 25 * MINUTE), weeklyGoalHours: 1 };
    expect(weeklyGoalProgress(state.weeklyGoalHours, statistics(state.records, at('2026-11-08T23:59:59')).weekMs)?.studiedMs).toBe(10 * MINUTE);
    expect(weeklyGoalProgress(state.weeklyGoalHours, statistics(state.records, at('2026-11-09T00:15:00')).weekMs)?.studiedMs).toBe(15 * MINUTE);
    expect(weeklyGoalProgress(state.weeklyGoalHours, statistics(state.records, at('2026-11-16T00:00:00')).weekMs)).toMatchObject({ studiedMs: 0, remainingMs: 60 * MINUTE, percentage: 0 });
    expect(state.records).toHaveLength(1);
    expect(state.weeklyGoalHours).toBe(1);
  });

  it.each([
    ['2026-03-08T01:30:00-05:00', '2026-03-08T03:30:00-04:00', '2026-03-08T23:59:59', '2026-03-09T00:00:00'],
    ['2026-11-01T01:30:00-04:00', '2026-11-01T01:30:00-05:00', '2026-11-01T23:59:59', '2026-11-02T00:00:00'],
    ['2026-12-31T23:30:00', '2027-01-01T00:30:00', '2027-01-03T23:59:59', '2027-01-04T00:00:00'],
  ])('uses local calendar boundaries through DST/year changes: %s', (start, end, sunday, monday) => {
    const record: StudyRecord = { id: 'history', durationMs: 60 * MINUTE, completed: true, intervals: [{ start: at(start), end: at(end) }] };
    expect(weeklyGoalProgress(1, statistics([record], at(sunday)).weekMs)).toMatchObject({ studiedMs: 60 * MINUTE, achieved: true });
    expect(weeklyGoalProgress(1, statistics([record], at(monday)).weekMs)).toMatchObject({ studiedMs: 0, achieved: false });
  });
});
