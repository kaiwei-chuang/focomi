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
  await page.reload();
  await expect(metric(page, 'Sessions completed')).toHaveText('1');
});

test('reconciles on visibility change without relying on interval callbacks', async ({ page }) => {
  await open(page);
  await shortSessions(page);
  await page.getByRole('button', { name: 'Start focus' }).click();
  await page.clock.setSystemTime(new Date(START.getTime() + 65_000));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(metric(page, 'Sessions completed')).toHaveText('1');
  await expect(page.getByRole('button', { name: 'Start break' })).toBeVisible();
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

test('music links, theme, and provider selection persist; friend statuses require live presence', async ({ page }) => {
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
  await expect(page.getByText('Live friends', { exact: true })).toBeVisible();
  await expect(page.getByText('Demo data', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Alex Chen', { exact: true })).toHaveCount(0);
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
      await page.screenshot({ path: testInfo.outputPath(`${width}-${theme}.png`), fullPage: true });
    });
  }
}
