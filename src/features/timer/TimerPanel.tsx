import { useState, type FormEvent } from 'react';
import { GOAL_MAX_LENGTH, activeFocusTime, remainingTime, validSettings, type Settings, type Timer, type TimerAction } from './model';
import { formatDuration } from '../statistics/model';
import { Leaf } from '../../app/Icons';

interface Props { timer: Timer; settings: Settings; now: number; dispatch(action: TimerAction): void }

function DurationSettings({ settings, dispatch }: Pick<Props, 'settings' | 'dispatch'>) {
  const [focus, setFocus] = useState(settings.focus.toString());
  const [rest, setRest] = useState(settings.break.toString());
  const [message, setMessage] = useState('');
  function submit(event: FormEvent) {
    event.preventDefault();
    const next = { focus: Number(focus), break: Number(rest) };
    if (!validSettings(next)) {
      setMessage('Use whole minutes: focus 1–180, break 1–60.');
      return;
    }
    dispatch({ type: 'settings', settings: next, now: Date.now() });
    setMessage('Saved. Running or paused sessions keep their original duration.');
  }
  return <details className="duration-settings">
    <summary>Adjust session lengths <span aria-hidden="true">⌄</span></summary>
    <form onSubmit={submit}>
      <div className="duration-fields">
        <label>Focus minutes<input type="number" min="1" max="180" step="1" required value={focus} onChange={event => setFocus(event.target.value)}/></label>
        <label>Break minutes<input type="number" min="1" max="60" step="1" required value={rest} onChange={event => setRest(event.target.value)}/></label>
        <button className="secondary" type="submit">Save</button>
      </div>
      <p className="small" role="status">{message || 'New lengths apply to the next session.'}</p>
    </form>
  </details>;
}

export function TimerPanel({ timer, settings, now, dispatch }: Props) {
  const remaining = remainingTime(timer, now);
  const seconds = Math.ceil(remaining / 1000);
  const display = `${Math.floor(seconds / 60).toString().padStart(2, '0')}:${(seconds % 60).toString().padStart(2, '0')}`;
  const focus = timer.phase === 'focus';
  const status = timer.status === 'ready' ? 'Ready when you are' : timer.status === 'running' ? (focus ? 'Time to grow your mind' : 'A little time to recharge') : 'Paused. Take your time.';
  return <section className="panel timer-panel" aria-labelledby="timer-heading" id="focus">
    <div className="panel-heading"><div><p className="eyebrow">ONE THING AT A TIME</p><h2 id="timer-heading">Your focus space</h2></div><span className={`phase-pill ${focus ? '' : 'break'}`}>{focus ? 'Focus session' : 'Break time'}</span></div>
    <div className="timer-orbit">
      <svg className="timer-ring" viewBox="0 0 300 300" aria-hidden="true"><circle className="ring-track" cx="150" cy="150" r="137"/><circle className="ring-progress" cx="150" cy="150" r="137" pathLength="100" strokeDasharray="100" strokeDashoffset={100 * (1 - remaining / timer.durationMs)}/></svg>
      <div className="timer-content"><Leaf/><span className="timer-digits" role="timer" aria-label={`${focus ? 'Focus' : 'Break'} time remaining`}>{display}</span><span className="timer-state" role="status">{timer.status.charAt(0).toUpperCase() + timer.status.slice(1)}</span></div>
    </div>
    <p className="timer-caption">{status}</p>
    {focus && (timer.status === 'ready'
      ? <label className="session-goal">Session goal <span className="small">(optional, {GOAL_MAX_LENGTH} characters max)</span>
        <input type="text" maxLength={GOAL_MAX_LENGTH} value={timer.goal ?? ''} placeholder="What would you like to work on?"
          onChange={event => dispatch({ type: 'goal', timerId: timer.id, goal: event.target.value, now: Date.now() })}/>
      </label>
      : <p className="active-goal"><strong>Session goal</strong><span>{timer.goal || 'No goal set'}</span></p>)}
    <div className="timer-actions">
      <button className="primary" onClick={() => dispatch({ type: timer.status === 'running' ? 'pause' : 'start', now: Date.now() })}><span aria-hidden="true">{timer.status === 'running' ? 'Ⅱ' : '▶'}</span>{timer.status === 'running' ? 'Pause' : timer.status === 'paused' ? 'Resume' : focus ? 'Start focus' : 'Start break'}</button>
      <button className="reset-button" onClick={() => dispatch({ type: 'reset', now: Date.now() })} aria-label="Reset timer"><span aria-hidden="true">↺</span>Reset</button>
    </div>
    <p className="active-time">This focus: <strong>{formatDuration(activeFocusTime(timer, now))}</strong><span> · added to totals when finished or reset</span></p>
    <DurationSettings settings={settings} dispatch={dispatch}/>
  </section>;
}
