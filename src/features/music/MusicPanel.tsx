import { providers, type MusicProvider } from './providers';

export function MusicPanel({ selected, onSelect }: { selected: MusicProvider; onSelect(value: MusicProvider): void }) {
  const provider = providers.find(item => item.id === selected)!;
  return <section className="panel music-panel" aria-labelledby="music-heading">
    <div className="panel-heading"><div><p className="eyebrow">SET THE MOOD</p><h2 id="music-heading">Find your soundtrack</h2></div><span className="music-note" aria-hidden="true">♫</span></div>
    <p className="section-description">A good rhythm for a focused mind.</p>
    <fieldset className="music-options"><legend className="sr-only">Music service</legend>{providers.map(item => <label className={`music-option ${selected === item.id ? 'selected' : ''}`} key={item.id}><input type="radio" name="music" value={item.id} checked={selected === item.id} onChange={() => onSelect(item.id)}/><span className="provider-mark" style={{ background: item.color }} aria-hidden="true">{item.mark}</span><span>{item.name}</span><span className="radio-indicator" aria-hidden="true"/></label>)}</fieldset>
    <a className="music-link" href={provider.url} target="_blank" rel="noopener noreferrer">Open {provider.name}<span aria-hidden="true">↗</span><span className="sr-only"> (opens in a new tab)</span></a>
    <p className="small external-note">Your music opens in a new tab.</p>
  </section>;
}
