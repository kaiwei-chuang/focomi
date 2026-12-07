import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { App } from './App';
import { freshState, STORAGE_KEY } from '../lib/storage';
import { transition, MINUTE } from '../features/timer/model';
import { SessionHistoryPanel } from '../features/sessions/SessionHistoryPanel';

function browser(saved: string | null = null, unavailable = false) {
  vi.stubGlobal('window', {
    matchMedia: () => ({ matches: false }),
    get localStorage() {
      if (unavailable) throw new Error('Storage disabled');
      return { getItem: (key: string) => key === STORAGE_KEY ? saved : null };
    },
  });
}

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('dashboard composition smoke tests', () => {
  it('renders all four MVP features with empty real statistics and demo labels', () => {
    browser();
    const html = renderToStaticMarkup(<App/>);
    for (const label of ['Your focus space', 'Your study rhythm', 'Find your soundtrack', 'In good company', 'Demo data', 'Studying', 'On Break', 'Offline', '25:00', '0 min']) expect(html).toContain(label);
    expect(html).toContain('https://open.spotify.com/');
    expect(html).toContain('Skip to content');
  });

  it('restores a completed closed-page session before showing statistics', () => {
    const time = new Date('2026-11-11T10:00:00').getTime();
    const fresh = freshState();
    const ready = transition(fresh, { type: 'goal', timerId: fresh.timer.id, goal: 'Read a chapter', now: time });
    const state = { ...fresh, ...transition(ready, { type: 'start', now: time }) };
    browser(JSON.stringify({ version: 1, state }));
    vi.useFakeTimers();
    vi.setSystemTime(time + 30 * MINUTE);
    const html = renderToStaticMarkup(<App/>);
    expect(html).toContain('Start break');
    expect(html).toContain('25 min');
    expect(html).toContain('05:00');
    expect(html).toContain('Reflect on your focus');
    expect(html).toContain('Read a chapter');
    expect(html).toContain('Partially Completed');
    expect(html).toContain('Not Completed');
    expect(html).toContain('Session history');
  });

  it('renders an accessible warning and usable controls if storage is disabled', () => {
    browser(null, true);
    const html = renderToStaticMarkup(<App/>);
    expect(html).toContain('role="alert"');
    expect(html).toContain('Start focus');
  });

  it('offers a reflection without achievement controls for a no-goal session', () => {
    const fresh = freshState();
    const time = Date.now() - 30 * MINUTE;
    browser(JSON.stringify({ version: 1, state: { ...fresh, ...transition(fresh, { type: 'start', now: time }) } }));
    const html = renderToStaticMarkup(<App/>);
    expect(html).toContain('No goal set');
    expect(html).toContain('Save reflection');
    expect(html).not.toContain('Did you achieve your goal?');
  });

  it('shows the newest ten completed records, legacy timestamps, and access to older records', () => {
    const start = Date.now() - 30 * MINUTE;
    const records = Array.from({ length: 12 }, (_, index) => ({ id: `session-${index}`, completed: true,
      durationMs: MINUTE, intervals: [{ start: start + index * MINUTE, end: start + (index + 1) * MINUTE }], goal: `Goal ${index}` }));
    const html = renderToStaticMarkup(<SessionHistoryPanel records={[...records, {
      id: 'cancelled', completed: false, durationMs: MINUTE, intervals: [{ start, end: start + 1000 }], goal: 'Cancelled goal',
    }]}/>);
    expect(html.match(/<li>/g)).toHaveLength(10);
    expect(html.indexOf('Goal 11')).toBeLessThan(html.indexOf('Goal 10'));
    expect(html).toContain('Goal 2');
    expect(html).not.toContain('>Goal 1<');
    expect(html).not.toContain('Cancelled goal');
    expect(html).toContain('Show older');
    expect(html).toContain('No reflection recorded');
    expect(html).not.toContain('Reflection pending');
    expect(html).toContain(new Date(start + 12 * MINUTE).toISOString());
  });
});
