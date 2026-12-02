import { initialStudyState, intervalTotal, validSettings, type Interval, type StudyState, type Timer } from '../../features/timer/model';
import { providers, type MusicProvider } from '../../features/music/providers';
import { validGoalHours } from '../../features/goals/model';

export const STORAGE_KEY = 'study-grove:v1';
export interface AppState extends StudyState { theme: 'light' | 'dark'; music: MusicProvider; weeklyGoalHours: number | null }
interface StoragePort { getItem(key: string): string | null; setItem(key: string, value: string): void }
export type StorageAccess = () => StoragePort;
const browserStorage: StorageAccess = () => window.localStorage;

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function number(value: unknown): value is number { return typeof value === 'number' && Number.isFinite(value) && value >= 0; }
function intervals(value: unknown): value is Interval[] {
  if (!Array.isArray(value)) return false;
  let previous = 0;
  return value.every(item => {
    if (!object(item) || !number(item.start) || !number(item.end)
      || item.end <= item.start || item.start < previous || item.end > 8.64e15) return false;
    previous = item.end;
    return true;
  });
}
function validTimer(value: unknown): value is Timer {
  if (!object(value) || typeof value.id !== 'string' || !value.id
    || (value.phase !== 'focus' && value.phase !== 'break')
    || (value.status !== 'ready' && value.status !== 'paused' && value.status !== 'running')
    || !number(value.durationMs) || value.durationMs < 60_000
    || value.durationMs > (value.phase === 'focus' ? 180 : 60) * 60_000
    || value.durationMs % 60_000 !== 0
    || !number(value.remainingMs) || value.remainingMs > value.durationMs || value.remainingMs === 0
    || !intervals(value.intervals)) return false;
  if (value.status === 'running') {
    if (!number(value.runningSince) || value.runningSince > 8.64e15
      || value.intervals.some(interval => interval.end > (value.runningSince as number))) return false;
  } else if (value.runningSince !== null) return false;
  if (value.phase === 'focus' && intervalTotal(value.intervals) !== value.durationMs - value.remainingMs) return false;
  if (value.phase === 'break' && value.intervals.length !== 0) return false;
  return value.status !== 'ready' || (value.remainingMs === value.durationMs && value.intervals.length === 0);
}

export function validState(value: unknown): value is AppState {
  if (!object(value) || !object(value.settings) || !number(value.settings.focus) || !number(value.settings.break)
    || !validSettings({ focus: value.settings.focus, break: value.settings.break })
    || (value.theme !== 'light' && value.theme !== 'dark')
    || (value.weeklyGoalHours !== null && !validGoalHours(value.weeklyGoalHours))
    || !providers.some(provider => provider.id === value.music)
    || !validTimer(value.timer) || !Array.isArray(value.records)) return false;
  const ids = new Set([value.timer.id]);
  return value.records.every(record => {
    if (!object(record) || typeof record.id !== 'string' || !record.id || ids.has(record.id)
      || typeof record.completed !== 'boolean' || !number(record.durationMs)
      || record.durationMs < 60_000 || record.durationMs > 180 * 60_000 || record.durationMs % 60_000 !== 0
      || !intervals(record.intervals)) return false;
    ids.add(record.id);
    const total = intervalTotal(record.intervals);
    return total > 0 && (record.completed ? total === record.durationMs : total < record.durationMs);
  });
}

export function freshState(theme: 'light' | 'dark' = 'light'): AppState {
  return { ...initialStudyState(), theme, music: 'spotify', weeklyGoalHours: null };
}

export function loadState(access: StorageAccess = browserStorage, theme: 'light' | 'dark' = 'light'): { state: AppState; warning: string | null } {
  try {
    const raw = access().getItem(STORAGE_KEY);
    if (raw === null) return { state: freshState(theme), warning: null };
    const data: unknown = JSON.parse(raw);
    if (!object(data) || data.version !== 1 || !object(data.state)) throw new Error('Invalid saved data');
    const savedGoal = data.state.weeklyGoalHours;
    const invalidGoal = savedGoal !== undefined && savedGoal !== null && !validGoalHours(savedGoal);
    const state = { ...data.state, weeklyGoalHours: validGoalHours(savedGoal) ? savedGoal : null };
    if (!validState(state)) throw new Error('Invalid saved data');
    return { state, warning: invalidGoal ? 'The saved weekly goal was invalid and has been cleared. Your study history and other settings were preserved.' : null };
  } catch {
    return { state: freshState(theme), warning: 'Saved data could not be loaded. You can still study, but previous progress may be unavailable.' };
  }
}

export function saveState(state: AppState, access: StorageAccess = browserStorage): string | null {
  try {
    access().setItem(STORAGE_KEY, JSON.stringify({ version: 1, state }));
    return null;
  } catch {
    return 'Progress could not be saved in this browser. Keep this page open; changes may be lost on reload.';
  }
}
