import { useState } from 'react';
import { type StudyRecord } from '../timer/model';
import { formatDuration } from '../statistics/model';

export function SessionHistoryPanel({ records }: { records: StudyRecord[] }) {
  const [limit, setLimit] = useState(10);
  const completed = records.filter(record => record.completed).sort((a, b) =>
    (b.completedAt ?? b.intervals.at(-1)!.end) - (a.completedAt ?? a.intervals.at(-1)!.end));
  return <section className="panel session-history" aria-labelledby="history-heading" id="sessions">
    <div className="panel-heading"><div><p className="eyebrow">ONE SESSION AT A TIME</p><h2 id="history-heading">Session history</h2></div></div>
    {completed.length === 0 ? <p className="section-description">Your completed focus sessions will appear here.</p>
      : <ol className="session-list" aria-label="Completed focus sessions">
        {completed.slice(0, limit).map(record => {
          const date = new Date(record.completedAt ?? record.intervals.at(-1)!.end);
          return <li key={record.id}>
            <p className="session-text"><strong>{record.goal || 'No goal set'}</strong></p>
            <p className="small session-meta">{formatDuration(record.durationMs)} · <time dateTime={date.toISOString()}>{date.toLocaleString()}</time></p>
            <p className="small">Focus session completed</p>
            {record.goal && record.review && <p className="session-outcome">Goal: {record.review.outcome}</p>}
            {record.review === null && <p className="small">Reflection pending — review this session above.</p>}
            {record.review === undefined && <p className="small">No reflection recorded</p>}
            {record.review && <p className="session-text">{record.review.reflection || 'No reflection added'}</p>}
          </li>;
        })}
      </ol>}
    {completed.length > limit && <button className="secondary" onClick={() => setLimit(current => current + 10)}>Show older</button>}
  </section>;
}
