export type Phase = 'focus' | 'break';
export type TimerStatus = 'ready' | 'running' | 'paused';
export interface Settings { focus: number; break: number }
export interface Interval { start: number; end: number }
export const GOAL_MAX_LENGTH = 140;
export const REFLECTION_MAX_LENGTH = 500;
export const GOAL_OUTCOMES = ['Completed', 'Partially Completed', 'Not Completed'] as const;
export type GoalOutcome = typeof GOAL_OUTCOMES[number];
export interface SessionReview { outcome: GoalOutcome | null; reflection: string }
export interface Timer {
  id: string;
  phase: Phase;
  status: TimerStatus;
  durationMs: number;
  remainingMs: number;
  runningSince: number | null;
  intervals: Interval[];
  goal?: string;
}
export interface StudyRecord {
  id: string;
  completed: boolean;
  durationMs: number;
  intervals: Interval[];
  goal?: string;
  completedAt?: number;
  // Missing metadata belongs to legacy records; null means a review is pending.
  review?: SessionReview | null;
}
export interface StudyState { settings: Settings; timer: Timer; records: StudyRecord[] }
export type TimerAction =
  | { type: 'start' | 'pause' | 'reset' | 'reconcile'; now: number }
  | { type: 'settings'; settings: Settings; now: number }
  | { type: 'goal'; timerId: string; goal: string; now: number }
  | { type: 'review'; recordId: string; outcome: GoalOutcome | null; reflection: string; now: number };

export const MINUTE = 60_000;
export const DEFAULT_SETTINGS: Settings = { focus: 25, break: 5 };

export function createTimer(phase: Phase, durationMs: number): Timer {
  return { id: crypto.randomUUID(), phase, durationMs, remainingMs: durationMs,
    status: 'ready', runningSince: null, intervals: [] };
}

export function initialStudyState(): StudyState {
  return { settings: { ...DEFAULT_SETTINGS }, timer: createTimer('focus', 25 * MINUTE), records: [] };
}

export function validSettings(settings: Settings): boolean {
  return Number.isInteger(settings.focus) && settings.focus >= 1 && settings.focus <= 180
    && Number.isInteger(settings.break) && settings.break >= 1 && settings.break <= 60;
}

export function intervalTotal(intervals: Interval[]): number {
  return intervals.reduce((total, interval) => total + interval.end - interval.start, 0);
}

export function remainingTime(timer: Timer, now: number): number {
  const elapsed = timer.runningSince === null ? 0 : Math.max(0, now - timer.runningSince);
  return Math.max(0, timer.remainingMs - elapsed);
}

export function activeFocusTime(timer: Timer, now: number): number {
  return timer.phase === 'focus' ? timer.durationMs - remainingTime(timer, now) : 0;
}

function closeInterval(timer: Timer, now: number): Timer {
  if (timer.runningSince === null) return timer;
  const end = Math.min(Math.max(now, timer.runningSince), timer.runningSince + timer.remainingMs);
  return {
    ...timer, remainingMs: remainingTime(timer, now), runningSince: null,
    intervals: end > timer.runningSince && timer.phase === 'focus'
      ? [...timer.intervals, { start: timer.runningSince, end }] : timer.intervals,
  };
}

function addRecord(state: StudyState, timer: Timer, completed: boolean): StudyRecord[] {
  if (timer.phase !== 'focus' || intervalTotal(timer.intervals) === 0
    || state.records.some(record => record.id === timer.id)) return state.records;
  return [...state.records, {
    id: timer.id, completed, durationMs: timer.durationMs, intervals: timer.intervals,
    ...(timer.goal ? { goal: timer.goal } : {}),
    ...(completed ? { completedAt: timer.intervals.at(-1)!.end, review: null } : {}),
  }];
}

export function reconcile(state: StudyState, now: number): StudyState {
  if (state.timer.status !== 'running' || remainingTime(state.timer, now) > 0) return state;
  const finished = closeInterval(state.timer, now);
  const phase = finished.phase === 'focus' ? 'break' : 'focus';
  return {
    ...state, records: addRecord(state, finished, true),
    timer: createTimer(phase, state.settings[phase] * MINUTE),
  };
}

export function transition(previous: StudyState, action: TimerAction): StudyState {
  const state = reconcile(previous, action.now);
  const timer = state.timer;
  switch (action.type) {
    case 'reconcile': return state;
    case 'start':
      // A stale click at a deadline must not start the next phase automatically.
      if (state !== previous || timer.status === 'running') return state;
      return { ...state, timer: { ...timer, goal: timer.goal?.trim() || undefined, status: 'running', runningSince: Math.max(action.now, timer.intervals.at(-1)?.end ?? 0) } };
    case 'pause':
      return timer.status !== 'running' ? state : {
        ...state, timer: { ...closeInterval(timer, action.now), status: 'paused' },
      };
    case 'reset': {
      const stopped = closeInterval(timer, action.now);
      return { ...state, records: addRecord(state, stopped, false),
        timer: createTimer(timer.phase, state.settings[timer.phase] * MINUTE) };
    }
    case 'settings':
      if (!validSettings(action.settings)) return state;
      return { ...state, settings: { ...action.settings }, timer: timer.status === 'ready'
        ? { ...createTimer(timer.phase, action.settings[timer.phase] * MINUTE), ...(timer.goal !== undefined ? { goal: timer.goal } : {}) } : timer };
    case 'goal':
      if (timer.id !== action.timerId || timer.phase !== 'focus' || timer.status !== 'ready'
        || action.goal.length > GOAL_MAX_LENGTH) return state;
      return { ...state, timer: { ...timer, goal: action.goal } };
    case 'review': {
      const record = state.records.find(item => item.id === action.recordId);
      if (!record?.completed || record.review !== null || action.reflection.length > REFLECTION_MAX_LENGTH
        || (record.goal ? !GOAL_OUTCOMES.some(outcome => outcome === action.outcome) : action.outcome !== null)) return state;
      return { ...state, records: state.records.map(item => item.id === record.id
        ? { ...item, review: { outcome: action.outcome, reflection: action.reflection.trim() } } : item) };
    }
  }
}
