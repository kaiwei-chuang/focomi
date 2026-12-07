import { useStudy } from './useStudy';
import { Leaf, Sprout } from './Icons';
import { TimerPanel } from '../features/timer/TimerPanel';
import { StatisticsPanel } from '../features/statistics/StatisticsPanel';
import { MusicPanel } from '../features/music/MusicPanel';
import { FriendsPanel } from '../features/friends/FriendsPanel';
import { SessionReview } from '../features/sessions/SessionReview';
import { SessionHistoryPanel } from '../features/sessions/SessionHistoryPanel';

export function App() {
  const { state, now, warning, dispatch, updatePreferences, updateWeeklyGoal } = useStudy();
  const pending = state.records.filter(record => record.completed && record.review === null).slice().reverse();
  return <div className="app-shell">
    <a className="skip-link" href="#main">Skip to content</a>
    <aside className="sidebar">
      <a className="brand" href="#main"><span className="brand-icon"><Leaf/></span><span>study grove<span className="brand-tagline">a little space to grow</span></span></a>
      <p className="nav-caption">YOUR SPACE</p>
      <nav aria-label="Main navigation"><a className="nav-link active" href="#focus"><span aria-hidden="true">◴</span>Focus space</a><a className="nav-link" href="#progress"><span aria-hidden="true">▥</span>Your progress</a><a className="nav-link" href="#together"><span aria-hidden="true">♧</span>Study together</a></nav>
      <div className="sidebar-bottom"><div className="growth-card"><Sprout/><p>Good things take<br/>a little growing.</p><span>One focused moment at a time.</span></div><p className="local-note"><span aria-hidden="true">◇</span> Your progress stays on this device.</p></div>
    </aside>
    <main id="main" className="main-content">
      <header className="topbar"><span className="workspace-label"><span className="online-dot"/> Your personal study corner</span><div className="header-actions"><time dateTime={new Date(now).toISOString()}>{new Date(now).toLocaleDateString(undefined, { month: 'short', day: 'numeric', weekday: 'short' })}</time><button className="theme-toggle" aria-label={`Switch to ${state.theme === 'light' ? 'dark' : 'light'} mode`} onClick={() => updatePreferences({ theme: state.theme === 'light' ? 'dark' : 'light' })}>{state.theme === 'light' ? '☾' : '☀'}</button></div></header>
      <div className="page-heading"><div><p className="eyebrow">WELCOME TO YOUR GROVE</p><h1>Make room for a little progress<span>.</span></h1><p>Settle in, find your focus, and let your learning grow.</p></div><span className="gentle-badge"><Leaf/> A fresh start, every day</span></div>
      {warning && <p role="alert" className="storage-warning">{warning}</p>}
      <p className="review-notice" role="status">{pending.length > 0
        ? <>{pending.length} completed {pending.length === 1 ? 'session awaits' : 'sessions await'} reflection. <a href="#reviews-heading">Review sessions</a></>
        : state.records.some(record => record.review) ? 'All session reflections saved.' : ''}</p>
      <div className="dashboard-grid">
        <TimerPanel timer={state.timer} settings={state.settings} now={now} dispatch={dispatch}/>
        <MusicPanel selected={state.music} onSelect={music => updatePreferences({ music })}/>
        <StatisticsPanel records={state.records} now={now} goalHours={state.weeklyGoalHours} onSaveGoal={updateWeeklyGoal}/>
        <FriendsPanel/>
      </div>
      <div className="session-panels">
        {pending.length > 0 && <section className="panel session-reviews" aria-labelledby="reviews-heading">
          <p className="eyebrow">A MOMENT TO LOOK BACK</p><h2 id="reviews-heading">Reflect on your focus</h2>
          <p className="section-description">Your session is saved. Review it whenever you are ready; you can keep using the timer.</p>
          {pending.map(record => <SessionReview key={record.id} record={record} dispatch={dispatch}/>)}
        </section>}
        <SessionHistoryPanel records={state.records}/>
      </div>
      <footer><Leaf/><span>A little more focused. A little further along.</span><span className="footer-meta">Made for your own pace.</span></footer>
    </main>
  </div>;
}
