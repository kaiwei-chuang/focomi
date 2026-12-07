import { useId, useState, type FormEvent } from 'react';
import { GOAL_OUTCOMES, REFLECTION_MAX_LENGTH, type GoalOutcome, type StudyRecord, type TimerAction } from '../timer/model';
import { formatDuration } from '../statistics/model';

interface Props { record: StudyRecord; dispatch(action: TimerAction): void }

export function SessionReview({ record, dispatch }: Props) {
  const id = useId();
  const [outcome, setOutcome] = useState<GoalOutcome | ''>('');
  const [reflection, setReflection] = useState('');
  const date = new Date(record.completedAt ?? record.intervals.at(-1)!.end);
  function submit(event: FormEvent) {
    event.preventDefault();
    if (record.goal && !outcome) return;
    dispatch({ type: 'review', recordId: record.id, outcome: record.goal && outcome ? outcome : null, reflection, now: Date.now() });
  }
  return <form className="session-review" aria-label={`Review session from ${date.toLocaleString()}`} onSubmit={submit}>
    <p className="session-text"><strong>{record.goal || 'No goal set'}</strong></p>
    <p className="small session-meta">{formatDuration(record.durationMs)} · <time dateTime={date.toISOString()}>{date.toLocaleString()}</time></p>
    {record.goal && <fieldset className="goal-outcomes">
      <legend>Did you achieve your goal?</legend>
      {GOAL_OUTCOMES.map(value => <label key={value}>
        <input type="radio" name={`${id}-outcome`} value={value} required checked={outcome === value} onChange={() => setOutcome(value)}/>{value}
      </label>)}
    </fieldset>}
    <label className="reflection-field" htmlFor={`${id}-reflection`}>Reflection <span className="small">(optional, {REFLECTION_MAX_LENGTH} characters max)</span></label>
    <textarea id={`${id}-reflection`} rows={3} maxLength={REFLECTION_MAX_LENGTH} value={reflection} onChange={event => setReflection(event.target.value)} placeholder="What went well? What will you try next?"/>
    <button type="submit" className="secondary">Save reflection</button>
  </form>;
}
