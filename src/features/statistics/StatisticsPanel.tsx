import { statistics, formatDuration } from './model';
import type { StudyRecord } from '../timer/model';
import { WeeklyGoalPanel } from '../goals/WeeklyGoalPanel';

interface Props { records: StudyRecord[]; now: number; goalHours: number | null; onSaveGoal(hours: number): boolean }

export function StatisticsPanel({ records, now, goalHours, onSaveGoal }: Props) {
  const stats = statistics(records, now);
  const metrics = [
    { label: 'Studied today', value: formatDuration(stats.todayMs), note: 'A little progress counts', icon: '◷' },
    { label: 'This week', value: formatDuration(stats.weekMs), note: 'Your Monday–Sunday total', icon: '▥' },
    { label: 'Sessions completed', value: String(stats.completed), note: 'All-time focus sessions', icon: '✓' },
    { label: 'Average focus', value: stats.averageMs === null ? '—' : formatDuration(stats.averageMs), note: 'Per completed session', icon: '◎' },
  ];
  const max = Math.max(30 * 60_000, ...stats.days.map(day => day.totalMs));
  return <>
    <section className="metrics" aria-label="Learning statistics">
      {metrics.map(metric => <article className="metric panel" key={metric.label}><div className="metric-label"><h2>{metric.label}</h2><span aria-hidden="true">{metric.icon}</span></div><p className="metric-value">{metric.value}</p><p className="small">{metric.note}</p></article>)}
    </section>
    <WeeklyGoalPanel goalHours={goalHours} studiedMs={stats.weekMs} onSave={onSaveGoal}/>
    <section className="panel activity-panel" aria-labelledby="activity-heading" id="progress">
      <div className="panel-heading"><div><p className="eyebrow">SMALL STEPS, STEADY GROWTH</p><h2 id="activity-heading">Your study rhythm</h2></div><span className="subtle-badge">Last 7 days</span></div>
      <div className="chart" role="img" aria-label={stats.days.map(day => `${new Date(day.start).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}: ${formatDuration(day.totalMs)}`).join('; ')}>
        <div className="chart-axis" aria-hidden="true"><span>{Math.ceil(max / 60_000)}m</span><span>{Math.ceil(max / 120_000)}m</span><span>0m</span></div>
        <div className="chart-bars" aria-hidden="true">{stats.days.map((day, index) => <div className={`chart-column ${index === 6 ? 'today' : ''}`} key={day.start}><span className="bar-value">{day.totalMs ? formatDuration(day.totalMs) : '—'}</span><div className="bar-track"><div className="bar" style={{ height: `${day.totalMs / max * 100}%` }}/></div><span className="bar-day">{new Date(day.start).toLocaleDateString(undefined, { weekday: 'short' })}</span></div>)}</div>
      </div>
      <p className="chart-note"><span className="legend-dot"/> Focus time · {records.length ? 'Every session is a step forward.' : 'Your first session is a fresh start.'}</p>
      <details className="activity-table"><summary>View activity as a table</summary><table><caption>Finalized study time over the last seven days</caption><thead><tr><th scope="col">Date</th><th scope="col">Study time</th></tr></thead><tbody>{stats.days.map(day => <tr key={day.start}><th scope="row">{new Date(day.start).toLocaleDateString()}</th><td>{formatDuration(day.totalMs)}</td></tr>)}</tbody></table></details>
    </section>
  </>;
}
