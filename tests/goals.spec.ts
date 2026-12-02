import { test, expect, type Page } from '@playwright/test';
import { freshState, type AppState } from '../src/lib/storage';
import { MINUTE, transition } from '../src/features/timer/model';

test.use({ timezoneId: 'America/New_York' });

const STORAGE_KEY = 'study-grove:v1';
const START = new Date('2026-11-11T10:00:00-05:00');
const goal = (page: Page) => page.getByRole('region', { name: 'Weekly goal', exact: true });
const progress = (page: Page) => goal(page).getByRole('progressbar', { name: 'Weekly goal progress' });
const total = (page: Page, label: string) => goal(page).locator('dl > div').filter({ has: page.getByText(label, { exact: true }) }).locator('dd');

async function open(page: Page, now = START) {
  await page.clock.install({ time: new Date(now.getTime() - MINUTE) });
  await page.clock.pauseAt(now);
  await page.goto('/');
}

async function saveGoal(page: Page, hours: string) {
  await goal(page).getByLabel('Weekly goal in hours').fill(hours);
  await goal(page).getByRole('button', { name: 'Save weekly goal', exact: true }).click();
}

async function seed(page: Page, state: object) {
  await page.addInitScript(({ key, state }) => {
    if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify({ version: 1, state }));
  }, { key: STORAGE_KEY, state });
}

function history(now = START, goalHours: number | null = 1): AppState {
  return { ...freshState('dark'), music: 'apple', weeklyGoalHours: goalHours,
    records: [{ id: 'history', completed: true, durationMs: MINUTE, intervals: [{ start: now.getTime() - 2 * MINUTE, end: now.getTime() - MINUTE }] }] };
}

async function savedState(page: Page): Promise<AppState> {
  return page.evaluate(key => JSON.parse(localStorage.getItem(key)!).state, STORAGE_KEY);
}

test('goal is optional; fractional creation and edits persist through timer and preference changes', async ({ page }) => {
  await open(page);
  await expect(goal(page).getByText('No weekly goal yet.', { exact: false })).toBeVisible();
  await expect(progress(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Start focus' }).click();
  await page.clock.fastForward(20_000);
  const originalTimer = (await savedState(page)).timer;
  await saveGoal(page, '2.5');
  await expect(total(page, 'Weekly target')).toHaveText('2.5 hours');
  await expect(total(page, 'Studied this week')).toHaveText('0 min');
  await expect(total(page, 'Remaining study time')).toHaveText('2h 30m');
  await expect(progress(page)).toHaveAttribute('aria-valuenow', '0');
  await saveGoal(page, '0.75');
  await page.getByRole('button', { name: 'Switch to dark mode' }).click();
  await page.getByRole('radio', { name: 'Apple Music' }).check();
  await page.getByText('Adjust session lengths').click();
  await page.getByLabel('Focus minutes', { exact: true }).fill('30');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.reload();
  await expect(total(page, 'Weekly target')).toHaveText('0.75 hours');
  await expect(total(page, 'Remaining study time')).toHaveText('45 min');
  await expect(page.getByRole('timer')).toHaveText('24:40');
  await expect(page.getByRole('radio', { name: 'Apple Music' })).toBeChecked();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const saved = await savedState(page);
  expect(saved.timer).toEqual(originalTimer);
  expect(saved.settings.focus).toBe(30);
  expect(saved.weeklyGoalHours).toBe(0.75);
});

test('invalid input is associated with the field and never replaces the saved goal', async ({ page }) => {
  await open(page);
  await saveGoal(page, '1.5');
  const input = goal(page).getByLabel('Weekly goal in hours');
  for (const hours of ['', '0', '-1', '1e300', '1e-8']) {
    await saveGoal(page, hours);
    await expect(input).toHaveAttribute('aria-invalid', 'true');
    await expect(input).toHaveAttribute('aria-describedby', /weekly-goal-error/);
    await expect(goal(page).getByRole('alert')).toContainText('positive number');
    await expect(total(page, 'Weekly target')).toHaveText('1.5 hours');
    expect((await savedState(page)).weeklyGoalHours).toBe(1.5);
  }
  await input.fill('');
  await input.pressSequentially('e'); // A number input sanitizes incomplete/nonnumeric text to empty.
  await goal(page).getByRole('button', { name: 'Save weekly goal' }).click();
  await expect(goal(page).getByRole('alert')).toBeVisible();
  await saveGoal(page, '0.5');
  await expect(input).not.toHaveAttribute('aria-invalid');
  await expect(goal(page).getByRole('alert')).toHaveCount(0);
  await page.reload();
  await expect(input).toHaveValue('0.5');
});

test('completed and partial focus update progress once; active focus, pauses, and breaks contribute zero', async ({ page }) => {
  await open(page);
  await saveGoal(page, '0.025'); // 90 seconds.
  await page.getByText('Adjust session lengths').click();
  await page.getByLabel('Focus minutes', { exact: true }).fill('1');
  await page.getByLabel('Break minutes', { exact: true }).fill('1');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await page.getByRole('button', { name: 'Start focus' }).click();
  await page.clock.fastForward(30_000);
  await expect(progress(page)).toHaveAttribute('aria-valuenow', '0');
  await page.clock.fastForward(30_000);
  await expect(progress(page)).toHaveAttribute('aria-valuenow', '66');
  await expect(total(page, 'Remaining study time')).toHaveText('<1 min');
  await page.getByRole('button', { name: 'Start break' }).click();
  await page.clock.fastForward(MINUTE);
  await expect(progress(page)).toHaveAttribute('aria-valuenow', '66');
  await page.getByRole('button', { name: 'Start focus' }).click();
  await page.clock.fastForward(20_000);
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await page.clock.fastForward(5 * MINUTE);
  await page.reload();
  await expect(progress(page)).toHaveAttribute('aria-valuenow', '66');
  await page.getByRole('button', { name: 'Reset timer' }).click();
  await expect(progress(page)).toHaveAttribute('aria-valuenow', '88');
  await expect(goal(page).getByText('Weekly goal achieved!', { exact: false })).toHaveCount(0);
  await page.getByRole('button', { name: 'Reset timer' }).click();
  await expect(progress(page)).toHaveAttribute('aria-valuenow', '88');
  await page.getByRole('button', { name: 'Start focus' }).click();
  await page.clock.fastForward(10_000);
  await page.getByRole('button', { name: 'Reset timer' }).click();
  await expect(progress(page)).toHaveAttribute('aria-valuenow', '100');
  await expect(total(page, 'Remaining study time')).toHaveText('0 min');
  await expect(goal(page).getByText('Weekly goal achieved!', { exact: false })).toBeVisible();
  for (let index = 0; index < 2; index++) {
    await page.evaluate(() => {
      window.dispatchEvent(new Event('focus'));
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.clock.fastForward(MINUTE);
    await page.reload();
  }
  await expect(progress(page)).toHaveAttribute('aria-valuenow', '100');
  const saved = await savedState(page);
  expect(saved.records).toHaveLength(3);
  expect(saved.records.filter(record => record.completed)).toHaveLength(1);
  expect(saved.records.flatMap(record => record.intervals).reduce((sum, interval) => sum + interval.end - interval.start, 0)).toBe(90_000);
});

test('lowering and raising the goal recalculates achievement immediately and preserves uncapped study time', async ({ page }) => {
  const state = history();
  await seed(page, state);
  await open(page);
  await expect(progress(page)).toHaveAttribute('aria-valuenow', '1');
  await saveGoal(page, '0.01');
  await expect(progress(page)).toHaveAttribute('aria-valuenow', '100');
  await expect(total(page, 'Studied this week')).toHaveText('1 min');
  await expect(total(page, 'Remaining study time')).toHaveText('0 min');
  await expect(goal(page).getByText('Weekly goal achieved!', { exact: false })).toBeVisible();
  await saveGoal(page, '2');
  await expect(progress(page)).toHaveAttribute('aria-valuenow', '0');
  await expect(total(page, 'Remaining study time')).toHaveText('1h 59m');
  await expect(goal(page).getByText('Weekly goal achieved!', { exact: false })).toHaveCount(0);
  expect((await savedState(page)).records).toEqual(state.records);
});

test('idle progress rolls over at local Monday midnight within one second and preserves history/target', async ({ page }) => {
  const sunday = new Date('2026-11-08T23:59:59.500-05:00');
  const state = history(sunday);
  await seed(page, state);
  await open(page, sunday);
  await expect(total(page, 'Studied this week')).toHaveText('1 min');
  await page.clock.runFor(1000);
  await expect(progress(page)).toHaveAttribute('aria-valuenow', '0');
  await expect(total(page, 'Studied this week')).toHaveText('0 min');
  await expect(total(page, 'Remaining study time')).toHaveText('1h 0m');
  expect((await savedState(page)).records).toEqual(state.records);
  await page.reload();
  await expect(total(page, 'Weekly target')).toHaveText('1 hour');
  await expect(total(page, 'Studied this week')).toHaveText('0 min');
});

test('a focus spanning Sunday and Monday credits only the current-week interval after finalization', async ({ page }) => {
  await open(page, new Date('2026-11-08T23:50:00-05:00'));
  await saveGoal(page, '0.5');
  await page.getByRole('button', { name: 'Start focus' }).click();
  await page.clock.fastForward(10 * MINUTE);
  await expect(progress(page)).toHaveAttribute('aria-valuenow', '0');
  await page.clock.fastForward(15 * MINUTE);
  await expect(total(page, 'Studied this week')).toHaveText('15 min');
  await expect(progress(page)).toHaveAttribute('aria-valuenow', '50');
  await page.reload();
  await expect(progress(page)).toHaveAttribute('aria-valuenow', '50');
  const saved = await savedState(page);
  expect(saved.records).toHaveLength(1);
  expect(saved.records[0].intervals[0].end - saved.records[0].intervals[0].start).toBe(25 * MINUTE);
});

for (const resume of ['focus', 'visibilitychange', 'reload'] as const) {
  for (const active of [false, true]) {
    test(`suspended ${active ? 'active' : 'idle'} page reconciles the new week on ${resume}`, async ({ page }) => {
      const sunday = new Date('2026-11-08T23:50:00-05:00');
      const base = history(sunday);
      const state = active ? { ...base, ...transition(base, { type: 'start', now: sunday.getTime() }) } : base;
      await seed(page, state);
      await open(page, sunday);
      await expect(total(page, 'Studied this week')).toHaveText('1 min');
      // Move wall time without executing interval callbacks, as for a suspended page.
      await page.clock.setSystemTime(new Date('2026-11-09T00:20:00-05:00'));
      if (resume === 'reload') await page.reload();
      else await page.evaluate(event => {
        (event === 'focus' ? window : document).dispatchEvent(new Event(event));
      }, resume);
      await expect(total(page, 'Studied this week')).toHaveText(active ? '15 min' : '0 min');
      await expect(progress(page)).toHaveAttribute('aria-valuenow', active ? '25' : '0');
      const saved = await savedState(page);
      expect(saved.records).toHaveLength(active ? 2 : 1);
      expect(saved.records[0]).toEqual(base.records[0]);
      expect(saved.weeklyGoalHours).toBe(1);
    });
  }
}

for (const legacy of [true, false]) {
  test(`${legacy ? 'legacy data' : 'invalid goal-only data'} preserves history, timer, and preferences`, async ({ page }) => {
    const state = history();
    const stored: Record<string, unknown> = { ...state };
    if (legacy) delete stored.weeklyGoalHours;
    else stored.weeklyGoalHours = -1;
    await seed(page, stored);
    await open(page);
    await expect(goal(page).getByText('No weekly goal yet.', { exact: false })).toBeVisible();
    await expect(total(page, 'Studied this week')).toHaveText('1 min');
    await expect(page.getByRole('radio', { name: 'Apple Music' })).toBeChecked();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    if (legacy) await expect(page.getByRole('alert')).toHaveCount(0);
    else await expect(page.getByRole('alert')).toContainText('weekly goal was invalid');
    await saveGoal(page, '0.5');
    const saved = await savedState(page);
    expect(saved.records).toEqual(state.records);
    expect(saved.timer).toEqual(state.timer);
    await page.reload();
    await expect(progress(page)).toHaveAttribute('aria-valuenow', '3');
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
}

test('duplicate saved record IDs remain rejected', async ({ page }) => {
  const state = history();
  await seed(page, { ...state, records: [...state.records, ...state.records] });
  await open(page);
  await expect(page.getByRole('alert')).toContainText('could not be loaded');
  await expect(total(page, 'Studied this week')).toHaveText('0 min');
  await saveGoal(page, '1');
  await expect(progress(page)).toHaveAttribute('aria-valuenow', '0');
});

for (const failure of ['unavailable', 'quota']) {
  test(`goals remain usable with a persistence warning when storage is ${failure}`, async ({ page }) => {
    await page.addInitScript(failure => {
      if (failure === 'unavailable') Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Blocked', 'SecurityError'); } });
      else Storage.prototype.setItem = () => { throw new DOMException('Full', 'QuotaExceededError'); };
    }, failure);
    await open(page);
    await expect(page.getByRole('alert')).toBeVisible();
    await saveGoal(page, '1.5');
    await expect(total(page, 'Weekly target')).toHaveText('1.5 hours');
    await saveGoal(page, '0.5');
    await expect(total(page, 'Weekly target')).toHaveText('0.5 hours');
    await page.getByRole('button', { name: 'Start focus' }).click();
    await expect(page.getByRole('button', { name: 'Pause', exact: true })).toBeVisible();
  });
}

test('keyboard form submission exposes named numeric progress and accessible feedback', async ({ page }) => {
  await open(page);
  const input = goal(page).getByLabel('Weekly goal in hours');
  await input.focus();
  await input.fill('1.25');
  await page.keyboard.press('Tab');
  await expect(goal(page).getByRole('button', { name: 'Save weekly goal' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(goal(page).getByText('Weekly goal saved.', { exact: true })).toBeVisible();
  await expect(progress(page)).toHaveAttribute('aria-valuemin', '0');
  await expect(progress(page)).toHaveAttribute('aria-valuemax', '100');
  await expect(progress(page)).toHaveAttribute('aria-valuenow', '0');
  await expect(progress(page)).toHaveAttribute('aria-valuetext', /0%.*0 min studied of 1.25 hours/);
});

for (const width of [360, 768, 1440]) {
  for (const theme of ['light', 'dark'] as const) {
    test(`weekly goal at ${width}px in ${theme} theme`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width, height: 1000 });
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
      const state = { ...history(START, 1.5), theme };
      await seed(page, state);
      await open(page);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await expect(progress(page)).toBeVisible();
      await expect(total(page, 'Remaining study time')).toHaveText('1h 29m');
      const metrics = await page.getByRole('region', { name: 'Learning statistics' }).boundingBox();
      const panel = await goal(page).boundingBox();
      const chart = await page.getByRole('region', { name: 'Your study rhythm' }).boundingBox();
      expect(metrics!.y + metrics!.height).toBeLessThan(panel!.y);
      expect(panel!.y + panel!.height).toBeLessThan(chart!.y);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await page.screenshot({ path: testInfo.outputPath(`dashboard-${width}-${theme}.png`), fullPage: true });
      await goal(page).screenshot({ path: testInfo.outputPath(`weekly-goal-${width}-${theme}.png`) });
    });
  }
}

test('uses the browser timezone rather than UTC for the Monday reset', async ({ browser }) => {
  const context = await browser.newContext({ timezoneId: 'Asia/Taipei', baseURL: 'http://127.0.0.1:4173' });
  const page = await context.newPage();
  try {
    const sunday = new Date('2026-11-08T23:59:59.500+08:00');
    await seed(page, history(sunday));
    await open(page, sunday);
    await expect(total(page, 'Studied this week')).toHaveText('1 min');
    await page.clock.runFor(1000);
    await expect(total(page, 'Studied this week')).toHaveText('0 min');
    await expect(total(page, 'Weekly target')).toHaveText('1 hour');
  } finally {
    await context.close();
  }
});
