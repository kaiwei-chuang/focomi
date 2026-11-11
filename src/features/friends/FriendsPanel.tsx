import { mockFriends } from './mock';

export function FriendsPanel() {
  return <section className="panel friends-panel" aria-labelledby="friends-heading" id="together">
    <div className="panel-heading"><div><p className="eyebrow">BETTER TOGETHER</p><h2 id="friends-heading">In good company</h2></div><span className="subtle-badge">Demo data</span></div>
    <p className="section-description">A little company, wherever you study.</p>
    <ul className="friends-list">{mockFriends.map(friend => <li key={friend.id}><span className={`avatar ${friend.color}`} aria-hidden="true">{friend.initials}</span><div className="friend-detail"><h3>{friend.name}</h3><p>{friend.subject}</p></div><span className={`friend-status ${friend.status === 'Studying' ? 'studying' : friend.status === 'On Break' ? 'on-break' : 'offline'}`}><span aria-hidden="true"/>{friend.status}</span></li>)}</ul>
    <p className="demo-note">A glimpse of studying together. Live friend updates are coming later.</p>
  </section>;
}
