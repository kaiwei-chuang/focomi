import { useState, type FormEvent } from 'react';
import { formatDuration } from '../statistics/model';
import { validGoalHours, weeklyGoalProgress } from './model';

interface Props { goalHours: number | null; studiedMs: number; onSave(hours: number): boolean }

export function WeeklyGoalPanel({ goalHours, studiedMs, onSave }: Props) {
  const [hours, setHours] = useState(goalHours?.toString() ?? '');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const progress = weeklyGoalProgress(goalHours, studiedMs);
  const targetLabel = `${goalHours} ${goalHours === 1 ? 'hour' : 'hours'}`;

  function submit(event: FormEvent) {
    event.preventDefault();
    const next = Number(hours);
    if (!hours.trim() || !validGoalHours(next) || !onSave(next)) {
      setError('Enter a positive number of hours within the supported range.');
      setMessage('');
      return;
    }
    setError('');
    setMessage('Weekly goal saved.');
  }

  return <section className="panel weekly-goal-panel" aria-labelledby="weekly-goal-heading">
    <div className="panel-heading"><div><p className="eyebrow">A LITTLE FOCUS, EVERY WEEK</p><h2 id="weekly-goal-heading">Weekly goal</h2></div><span className="subtle-badge">Monday–Sunday</span></div>
    {!progress && <p className="section-description">No weekly goal yet. Set one whenever you’re ready.</p>}
    <dl className="goal-totals">
      {progress && <div><dt>Weekly target</dt><dd>{targetLabel}</dd></div>}
      <div><dt>Studied this week</dt><dd>{formatDuration(studiedMs)}</dd></div>
      {progress && <div><dt>Remaining study time</dt><dd>{formatDuration(progress.remainingMs)}</dd></div>}
    </dl>
    {progress && <div className="goal-progress">
      <div className="goal-percentage"><span>Weekly goal progress</span><strong>{progress.percentage}%</strong></div>
      <div className="goal-track" role="progressbar" aria-label="Weekly goal progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress.percentage} aria-valuetext={`${progress.percentage}% · ${formatDuration(studiedMs)} studied of ${targetLabel}`}><div style={{ width: `${progress.percentage}%` }}/></div>
    </div>}
    <p className="goal-achievement" role="status">{progress?.achieved ? 'Weekly goal achieved! Every focused moment adds up.' : ''}</p>
    <form className="goal-form" onSubmit={submit} noValidate>
      <div className="goal-fields">
        <label htmlFor="weekly-goal-hours">Weekly goal in hours<input id="weekly-goal-hours" type="number" step="any" required value={hours} aria-invalid={error ? true : undefined} aria-describedby={`weekly-goal-help${error ? ' weekly-goal-error' : ''}`} onChange={event => { setHours(event.target.value); setError(''); setMessage(''); }}/></label>
        <button className="secondary" type="submit">Save weekly goal</button>
      </div>
      {error && <p id="weekly-goal-error" className="goal-error small" role="alert">{error}</p>}
      <p className="small goal-save-message" role="status">{message}</p>
      <p id="weekly-goal-help" className="small">Optional. Fractional hours are welcome. Weeks start Monday in your local time.</p>
    </form>
    <p className="small goal-accounting-note">Focus time is added when a session finishes or is reset. Pauses and breaks do not count.</p>
  </section>;
}
