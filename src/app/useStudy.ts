import { useEffect, useState } from 'react';
import { reconcile, transition, type TimerAction } from '../features/timer/model';
import { loadState, saveState, type AppState } from '../lib/storage';
import { validGoalHours } from '../features/goals/model';

export function useStudy() {
  const [initial] = useState(() => {
    const loaded = loadState(undefined, window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    return { ...loaded, state: { ...loaded.state, ...reconcile(loaded.state, Date.now()) } };
  });
  const [state, setState] = useState<AppState>(initial.state);
  const [warning, setWarning] = useState(initial.warning);
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const error = saveState(state);
    if (error) setWarning(error);
  }, [state]);

  useEffect(() => {
    document.documentElement.dataset.theme = state.theme;
    document.documentElement.style.colorScheme = state.theme;
  }, [state.theme]);

  useEffect(() => {
    const tick = () => {
      const time = Date.now();
      setNow(time);
      setState(current => {
        const next = reconcile(current, time);
        return next === current ? current : { ...current, ...next };
      });
    };
    const interval = window.setInterval(tick, 250);
    window.addEventListener('focus', tick);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', tick);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);

  function dispatch(action: TimerAction) {
    setNow(action.now);
    setState(current => {
      const next = transition(current, action);
      return next === current ? current : { ...current, ...next };
    });
  }

  function updatePreferences(values: Partial<Pick<AppState, 'theme' | 'music'>>) {
    setState(current => ({ ...current, ...values }));
  }

  function updateWeeklyGoal(hours: number): boolean {
    if (!validGoalHours(hours)) return false;
    setState(current => ({ ...current, weeklyGoalHours: hours }));
    return true;
  }

  return { state, now, warning, dispatch, updatePreferences, updateWeeklyGoal };
}
