import { test, expect, type Page } from '@playwright/test';

const START = new Date('2026-11-11T10:00:00');
const STORAGE_KEY = 'study-grove:v1';

async function open(page: Page) {
  await page.clock.install({ time: new Date(START.getTime() - 60_000) });
  await page.clock.pauseAt(START);
  await page.goto('/');
}

async function shortSessions(page: Page) {
  await page.getByText('Adjust session lengths').click();
  await page.getByLabel('Focus minutes', { exact: true }).fill('1');
  await page.getByLabel('Break minutes', { exact: true }).fill('1');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
}

function metric(page: Page, heading: string) {
  return page.getByRole('article').filter({ has: page.getByRole('heading', { name: heading, exact: true }) }).locator('.metric-value');
}

test('pause, reload, resume, and reset preserve only actual focus time', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Start focus' }).click();
  await page.clock.fastForward(60_000);
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await page.clock.fastForward(5 * 60_000);
  await page.reload();
  await expect(page.getByRole('timer')).toHaveText('24:00');
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
  await page.getByRole('button', { name: 'Resume' }).click();
  await page.clock.fastForward(60_000);
  await page.getByRole('button', { name: 'Reset timer' }).click();
  await expect(metric(page, 'Studied today')).toHaveText('2 min');
  await expect(metric(page, 'Sessions completed')).toHaveText('0');
  await page.reload();
  await expect(metric(page, 'Studied today')).toHaveText('2 min');
  await expect(page.getByRole('timer')).toHaveText('25:00');
});

test('focus completes once, break waits, and break time never counts', async ({ page }) => {
  await open(page);
  await shortSessions(page);
  await page.getByRole('button', { name: 'Start focus' }).click();
  await page.clock.fastForward(30 * 60_000);
  await expect(page.getByText('Break time', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Start break' })).toBeVisible();
  await expect(metric(page, 'Sessions completed')).toHaveText('1');
  await expect(metric(page, 'Studied today')).toHaveText('1 min');
  await page.reload();
  await expect(metric(page, 'Sessions completed')).toHaveText('1');
  await page.getByRole('button', { name: 'Start break' }).click();
  await page.clock.fastForward(20_000);
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await expect(page.getByRole('timer')).toHaveText('00:40');
  await page.getByRole('button', { name: 'Resume' }).click();
  await page.clock.fastForward(40_000);
  await expect(page.getByRole('button', { name: 'Start focus' })).toBeVisible();
  await expect(metric(page, 'Studied today')).toHaveText('1 min');
  await expect(metric(page, 'Average focus')).toHaveText('1 min');
});

test('recovers a running timer after reload and reconciles an expired deadline', async ({ page }) => {
  await open(page);
  await shortSessions(page);
  await page.getByLabel(/^Session goal/).fill('Recover a closed session');
  await page.getByRole('button', { name: 'Start focus' }).click();
  await page.clock.fastForward(20_000);
  await page.reload();
  await expect(page.getByRole('timer')).toHaveText('00:40');
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
  // Change wall time without firing interval callbacks, as with a suspended page.
  await page.clock.setSystemTime(new Date(START.getTime() + 5 * 60_000));
  await page.reload();
  await expect(metric(page, 'Sessions completed')).toHaveText('1');
  await expect(page.getByRole('button', { name: 'Start break' })).toBeVisible();
  await expect(page.locator('.session-review')).toContainText('Recover a closed session');
  await page.reload();
  await expect(metric(page, 'Sessions completed')).toHaveText('1');
  await expect(page.locator('.session-review')).toHaveCount(1);
});

test('reconciles on visibility change without relying on interval callbacks', async ({ page }) => {
  await open(page);
  await shortSessions(page);
  await page.getByLabel(/^Session goal/).fill('Recover in the background');
  await page.getByRole('button', { name: 'Start focus' }).click();
  await page.clock.setSystemTime(new Date(START.getTime() + 65_000));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(metric(page, 'Sessions completed')).toHaveText('1');
  await expect(page.getByRole('button', { name: 'Start break' })).toBeVisible();
  await expect(page.locator('.session-review')).toHaveCount(1);
  await expect(page.locator('.session-review')).toContainText('Recover in the background');
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.locator('.session-list li')).toHaveCount(1);
});

test('settings validate whole-minute bounds and preserve the active session', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Start focus' }).click();
  await page.getByText('Adjust session lengths').click();
  const focus = page.getByLabel('Focus minutes', { exact: true });
  await focus.fill('0');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  expect(await focus.evaluate((element: HTMLInputElement) => element.validity.valid)).toBe(false);
  await focus.fill('1.5');
  expect(await focus.evaluate((element: HTMLInputElement) => element.validity.valid)).toBe(false);
  await focus.fill('1');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('timer')).toHaveText('25:00');
  await page.getByRole('button', { name: 'Reset timer' }).click();
  await expect(page.getByRole('timer')).toHaveText('01:00');
});

test('music links, theme, and provider selection persist; friends are labeled demos', async ({ page }) => {
  await open(page);
  const dark = page.getByRole('button', { name: 'Switch to dark mode' });
  if (await dark.count()) await dark.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  for (const [name, url] of [['Spotify', 'https://open.spotify.com/'], ['YouTube Music', 'https://music.youtube.com/'], ['Apple Music', 'https://music.apple.com/']]) {
    await page.getByRole('radio', { name }).check();
    const link = page.getByRole('link', { name: `Open ${name}`, exact: false });
    await expect(link).toHaveAttribute('href', url);
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  }
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Apple Music' })).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByText('Demo data', { exact: true })).toBeVisible();
  for (const status of ['Studying', 'On Break', 'Offline']) await expect(page.getByText(status, { exact: true })).toBeVisible();
});

test('invalid saved data gives a warning and leaves the app usable', async ({ page }) => {
  await page.addInitScript(key => localStorage.setItem(key, '{broken'), STORAGE_KEY);
  await open(page);
  await expect(page.getByRole('alert')).toContainText('could not be loaded');
  await page.getByRole('button', { name: 'Start focus' }).click();
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
});

test('unavailable storage gives a warning and timer controls still work', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Blocked', 'SecurityError'); } }));
  await open(page);
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByRole('button', { name: 'Start focus' }).click();
  await page.clock.fastForward(1000);
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await expect(page.getByRole('timer')).toHaveText('24:59');
  await page.getByRole('button', { name: 'Reset timer' }).click();
  await shortSessions(page);
  await page.getByLabel(/^Session goal/).fill('An in-memory session');
  await page.getByRole('button', { name: 'Start focus' }).click();
  await page.clock.fastForward(60_000);
  await page.getByRole('radio', { name: 'Completed', exact: true }).check();
  await page.getByLabel(/^Reflection/).fill('Saved for this open page.');
  await page.getByRole('button', { name: 'Save reflection' }).click();
  await expect(page.locator('.session-history')).toContainText('Saved for this open page.');
  await expect(page.getByRole('alert')).toBeVisible();
});

test('keyboard users can skip navigation and start and pause the timer', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Enter');
  const start = page.getByRole('button', { name: 'Start focus' });
  for (let i = 0; i < 12 && !(await start.evaluate(element => element === document.activeElement)); i++) await page.keyboard.press('Tab');
  await expect(start).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Resume' })).toBeVisible();
});

for (const width of [360, 768, 1440]) {
  for (const theme of ['light', 'dark'] as const) {
    test(`layout at ${width}px in ${theme} mode`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: 1000 });
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
      await open(page);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await expect(page.getByRole('heading', { name: 'Your focus space' })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Open Spotify', exact: false })).toBeVisible();
      await shortSessions(page);
      await page.getByLabel(/^Session goal/).fill('G'.repeat(140));
      await page.getByRole('button', { name: 'Start focus' }).click();
      await expect(page.locator('.active-goal')).toContainText('G'.repeat(140));
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await page.clock.fastForward(60_000);
      await page.getByLabel(/^Reflection/).fill('Reflection with a little progress. '.repeat(15).slice(0, 500));
      await page.getByRole('radio', { name: 'Partially Completed', exact: true }).check();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await page.screenshot({ path: testInfo.outputPath(`${width}-${theme}.png`), fullPage: true });
      await page.locator('.session-panels').screenshot({ path: testInfo.outputPath(`${width}-${theme}-review.png`) });
      await page.getByRole('button', { name: 'Save reflection' }).click();
      await expect(page.locator('.session-history')).toContainText('Goal: Partially Completed');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await page.locator('.session-panels').screenshot({ path: testInfo.outputPath(`${width}-${theme}-saved.png`) });
    });
  }
}

for (const outcome of ['Completed', 'Partially Completed', 'Not Completed']) {
  test(`goal, pause/reload, completion, and ${outcome} review persist without duplicates`, async ({ page }) => {
    await open(page);
    await shortSessions(page);
    const goal = page.getByLabel(/^Session goal/);
    await expect(goal).toHaveAttribute('maxlength', '140');
    await goal.fill('  Read chapter one  ');
    await page.getByRole('button', { name: 'Start focus' }).click();
    await expect(goal).toHaveCount(0);
    await expect(page.locator('.active-goal')).toContainText('Read chapter one');
    await page.clock.fastForward(20_000);
    await page.getByRole('button', { name: 'Pause', exact: true }).click();
    await page.reload();
    await expect(page.locator('.active-goal')).toContainText('Read chapter one');
    await page.clock.fastForward(120_000);
    await page.getByRole('button', { name: 'Resume' }).click();
    await page.clock.fastForward(40_000);
    await expect(page.getByRole('button', { name: 'Start break' })).toBeVisible();
    await page.getByRole('button', { name: 'Save reflection' }).click();
    expect(await page.locator('.session-review').evaluate((form: HTMLFormElement) => form.checkValidity())).toBe(false);
    await page.getByRole('radio', { name: outcome, exact: true }).check();
    const reflection = page.getByLabel(/^Reflection/);
    await expect(reflection).toHaveAttribute('maxlength', '500');
    await reflection.fill('  Good progress; continue tomorrow.  ');
    await page.getByRole('button', { name: 'Save reflection' }).click();
    await expect(page.locator('.session-review')).toHaveCount(0);
    await expect(page.locator('.session-history')).toContainText(`Goal: ${outcome}`);
    await page.reload();
    await expect(page.locator('.session-list li')).toHaveCount(1);
    await expect(page.locator('.session-history')).toContainText('Good progress; continue tomorrow.');
    await expect(metric(page, 'Sessions completed')).toHaveText('1');
    const records = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).state.records, STORAGE_KEY);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ completed: true, goal: 'Read chapter one', durationMs: 60_000,
      completedAt: START.getTime() + 180_000, review: { outcome, reflection: 'Good progress; continue tomorrow.' } });
    await page.reload();
    await expect(page.locator('.session-list li')).toHaveCount(1);
  });
}

for (const goal of ['', '   ']) {
  test(`no-goal session ${JSON.stringify(goal)} permits a reflection without an outcome`, async ({ page }) => {
    await open(page);
    await shortSessions(page);
    await page.getByLabel(/^Session goal/).fill(goal);
    await page.getByRole('button', { name: 'Start focus' }).click();
    await expect(page.locator('.active-goal')).toContainText('No goal set');
    await page.clock.fastForward(60_000);
    await expect(page.locator('.session-review')).toContainText('No goal set');
    await expect(page.locator('.goal-outcomes')).toHaveCount(0);
    if (goal) await page.getByLabel(/^Reflection/).fill('A useful session.');
    await page.getByRole('button', { name: 'Save reflection' }).click();
    await page.reload();
    await expect(page.locator('.session-review')).toHaveCount(0);
    await expect(page.locator('.session-history')).toContainText(goal ? 'A useful session.' : 'No reflection added');
    await expect(page.locator('.session-list li')).toHaveCount(1);
    const record = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).state.records[0], STORAGE_KEY);
    expect(record.goal).toBeUndefined();
    expect(record.review.outcome).toBeNull();
  });
}

test('ready settings preserve goals while reset clears goals and excludes cancellations from history', async ({ page }) => {
  await open(page);
  await page.getByLabel(/^Session goal/).fill('Cancelled task');
  await shortSessions(page);
  await expect(page.getByLabel(/^Session goal/)).toHaveValue('Cancelled task');
  await page.reload();
  await expect(page.getByLabel(/^Session goal/)).toHaveValue('Cancelled task');
  await page.getByRole('button', { name: 'Reset timer' }).click();
  await expect(page.getByLabel(/^Session goal/)).toHaveValue('');
  await page.getByLabel(/^Session goal/).fill('Another cancelled task');
  await page.getByRole('button', { name: 'Start focus' }).click();
  await page.clock.fastForward(15_000);
  await page.getByRole('button', { name: 'Reset timer' }).click();
  await page.reload();
  await expect(page.locator('.session-list li')).toHaveCount(0);
  await expect(page.locator('.session-review')).toHaveCount(0);
  await expect(metric(page, 'Sessions completed')).toHaveText('0');
  await expect(page.locator('.session-history')).toContainText('Your completed focus sessions will appear here.');
  const records = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).state.records, STORAGE_KEY);
  expect(records).toHaveLength(1);
  expect(records[0]).toMatchObject({ completed: false, goal: 'Another cancelled task' });
  expect(records[0].review).toBeUndefined();
});

test('multiple deferred reviews survive later phases and reload and update their own records', async ({ page }) => {
  await open(page);
  await shortSessions(page);
  for (const goal of ['First goal', 'Second goal']) {
    await page.getByLabel(/^Session goal/).fill(goal);
    await page.getByRole('button', { name: 'Start focus' }).click();
    await page.clock.fastForward(60_000);
    await page.getByRole('button', { name: 'Start break' }).click();
    await page.clock.fastForward(60_000);
  }
  await page.reload();
  await expect(page.locator('.session-review')).toHaveCount(2);
  await expect(page.locator('.session-list li').first()).toContainText('Second goal');
  const first = page.locator('.session-review').filter({ hasText: 'First goal' });
  await first.getByRole('radio', { name: 'Not Completed', exact: true }).check();
  await first.getByLabel(/^Reflection/).fill('Try a smaller goal next time.');
  await first.getByRole('button', { name: 'Save reflection' }).click();
  await page.reload();
  await expect(page.locator('.session-review')).toHaveCount(1);
  await expect(page.locator('.session-review')).toContainText('Second goal');
  await expect(page.locator('.session-list li')).toHaveCount(2);
  await expect(page.locator('.session-history')).toContainText('Try a smaller goal next time.');
  await expect(metric(page, 'Sessions completed')).toHaveText('2');
});

test('legacy completed history is newest first, paginates, and never requests retroactive reviews', async ({ page }) => {
  await open(page);
  await page.evaluate(({ key, start }) => {
    const data = JSON.parse(localStorage.getItem(key)!);
    data.state.records = Array.from({ length: 12 }, (_, index) => ({ id: `legacy-${index}`, completed: true,
      durationMs: 60_000, intervals: [{ start: start - (12 - index) * 60_000, end: start - (11 - index) * 60_000 }] }));
    localStorage.setItem(key, JSON.stringify(data));
  }, { key: STORAGE_KEY, start: START.getTime() });
  await page.reload();
  await expect(page.locator('.session-review')).toHaveCount(0);
  await expect(page.locator('.session-list li')).toHaveCount(10);
  await expect(page.locator('.session-list li').first().getByRole('time')).toHaveAttribute('datetime', START.toISOString());
  await expect(page.locator('.session-history')).toContainText('No goal set');
  await expect(page.locator('.session-history')).toContainText('No reflection recorded');
  await page.getByRole('button', { name: 'Show older' }).click();
  await expect(page.locator('.session-list li')).toHaveCount(12);
  await expect(page.getByRole('button', { name: 'Show older' })).toHaveCount(0);
});

test('window focus recovers a missed deadline with a pending review exactly once', async ({ page }) => {
  await open(page);
  await shortSessions(page);
  await page.getByLabel(/^Session goal/).fill('Focus event recovery');
  await page.getByRole('button', { name: 'Start focus' }).click();
  await page.clock.setSystemTime(new Date(START.getTime() + 300_000));
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.locator('.session-review')).toHaveCount(1);
  await expect(page.locator('.session-review')).toContainText('Focus event recovery');
  await page.reload();
  await expect(page.locator('.session-list li')).toHaveCount(1);
});

test('keyboard users can set a goal and save an outcome and reflection', async ({ page }) => {
  await open(page);
  await shortSessions(page);
  await page.getByLabel(/^Session goal/).focus();
  await page.keyboard.type('Keyboard goal');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Start focus' })).toBeFocused();
  await page.keyboard.press('Enter');
  await page.clock.fastForward(60_000);
  await page.getByRole('radio', { name: 'Completed', exact: true }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Partially Completed', exact: true })).toBeChecked();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel(/^Reflection/)).toBeFocused();
  expect(await page.getByLabel(/^Reflection/).evaluate(element => getComputedStyle(element).outlineStyle)).toBe('solid');
  await page.keyboard.type('Steady progress.');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Save reflection' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('.session-history')).toContainText('Steady progress.');
});
