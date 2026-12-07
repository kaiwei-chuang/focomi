import { describe, expect, it } from 'vitest';
import { nextDay, startOfDay, statistics } from './model';
import { GOAL_OUTCOMES, type StudyRecord } from '../timer/model';

function record(start: string, end: string, completed = true): StudyRecord {
  const interval = { start: new Date(start).getTime(), end: new Date(end).getTime() };
  return { id: crypto.randomUUID(), completed, durationMs: completed ? interval.end - interval.start : 60 * 60_000, intervals: [interval] };
}

describe('local calendar statistics', () => {
  it('shows zero totals and no average for empty data', () => {
    expect(statistics([], Date.now())).toMatchObject({ todayMs: 0, weekMs: 0, completed: 0, averageMs: null });
  });

  it('allocates a session crossing midnight to both local dates', () => {
    const records = [record('2026-11-10T23:50:00', '2026-11-11T00:10:00')];
    const stats = statistics(records, new Date('2026-11-11T12:00:00').getTime());
    expect(stats.todayMs).toBe(10 * 60_000);
    expect(stats.days.slice(-2).map(day => day.totalMs)).toEqual([10 * 60_000, 10 * 60_000]);
    expect(stats.averageMs).toBe(20 * 60_000);
  });

  it('uses Monday week boundaries, splitting a Sunday-to-Monday session', () => {
    const records = [record('2026-11-08T23:50:00', '2026-11-09T00:10:00')];
    expect(statistics(records, new Date('2026-11-09T12:00:00').getTime()).weekMs).toBe(10 * 60_000);
    expect(statistics(records, new Date('2026-11-08T23:59:00').getTime()).weekMs).toBe(10 * 60_000);
  });

  it('includes partial records in totals but excludes them from count and average', () => {
    const records = [record('2026-11-11T10:00:00', '2026-11-11T10:25:00'), record('2026-11-11T11:00:00', '2026-11-11T11:10:00', false)];
    expect(statistics(records, new Date('2026-11-11T12:00:00').getTime())).toMatchObject({ todayMs: 35 * 60_000, weekMs: 35 * 60_000, completed: 1, averageMs: 25 * 60_000 });
  });

  it.each(GOAL_OUTCOMES)('keeps calendar accounting and completed counts independent of goal outcome %s', outcome => {
    const records = [record('2026-11-10T23:50:00', '2026-11-11T00:10:00'), record('2026-11-11T11:00:00', '2026-11-11T11:10:00', false)];
    const time = new Date('2026-11-11T12:00:00').getTime();
    const reviewed = records.map(item => item.completed ? { ...item, goal: 'Read', completedAt: item.intervals.at(-1)!.end, review: { outcome, reflection: 'Tomorrow, continue.' } } : item);
    expect(statistics(reviewed, time)).toEqual(statistics(records, time));
  });

  it('handles the 23-hour spring-forward day using calendar arithmetic', () => {
    const day = startOfDay(new Date('2026-03-08T12:00:00').getTime());
    expect(nextDay(day) - day).toBe(23 * 60 * 60_000);
    const records = [record('2026-03-08T01:30:00-05:00', '2026-03-08T03:30:00-04:00')];
    expect(statistics(records, day).todayMs).toBe(60 * 60_000);
  });

  it('handles the repeated hour on the 25-hour fall-back day', () => {
    const day = startOfDay(new Date('2026-11-01T12:00:00').getTime());
    expect(nextDay(day) - day).toBe(25 * 60 * 60_000);
    const records = [record('2026-11-01T01:30:00-04:00', '2026-11-01T01:30:00-05:00')];
    expect(statistics(records, day).todayMs).toBe(60 * 60_000);
  });
});
