import { intervalTotal, type StudyRecord } from '../timer/model';

export function startOfDay(timestamp: number): number {
  const date = new Date(timestamp);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

export function nextDay(timestamp: number, offset = 1): number {
  const date = new Date(startOfDay(timestamp));
  date.setDate(date.getDate() + offset);
  return date.getTime();
}

export function timeInRange(records: StudyRecord[], start: number, end: number): number {
  return records.reduce((sum, record) => sum + record.intervals.reduce((total, interval) =>
    total + Math.max(0, Math.min(interval.end, end) - Math.max(interval.start, start)), 0), 0);
}

export function statistics(records: StudyRecord[], now: number) {
  const today = startOfDay(now);
  const weekday = new Date(today).getDay();
  const monday = nextDay(today, -((weekday + 6) % 7));
  const completed = records.filter(record => record.completed);
  return {
    completed: completed.length,
    todayMs: timeInRange(records, today, nextDay(today)),
    weekMs: timeInRange(records, monday, nextDay(monday, 7)),
    averageMs: completed.length ? completed.reduce((sum, record) => sum + intervalTotal(record.intervals), 0) / completed.length : null,
    days: Array.from({ length: 7 }, (_, index) => {
      const start = nextDay(today, index - 6);
      return { start, totalMs: timeInRange(records, start, nextDay(start)) };
    }),
  };
}

export function formatDuration(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  if (ms > 0 && minutes === 0) return '<1 min';
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}
