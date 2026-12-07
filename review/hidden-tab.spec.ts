import { test, expect, type Browser } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const STORAGE_KEY = 'study-grove:v1';
const delay = (milliseconds: number) => new Promise(resolve => setTimeout(resolve, milliseconds));

// A separate connection must remain after Playwright disconnects, releasing its
// per-session focus emulation. No visibility properties or clocks are overridden.
class NativeCDP {
  private nextId = 0;
  constructor(private socket: WebSocket) {}

  static async connect(endpoint: string) {
    const socket = new WebSocket(endpoint);
    await new Promise<void>((resolve, reject) => {
      socket.addEventListener('open', () => resolve(), { once: true });
      socket.addEventListener('error', () => reject(new Error('Native CDP connection failed')), { once: true });
    });
    return new NativeCDP(socket);
  }

  send<T>(method: string, params: Record<string, unknown> = {}, sessionId?: string): Promise<T> {
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.socket.removeEventListener('message', receive);
        reject(new Error(`Native CDP timed out: ${method}`));
      }, 10_000);
      const receive = (event: MessageEvent) => {
        const message = JSON.parse(String(event.data)) as { id?: number; result: T; error?: { message: string } };
        if (message.id !== id) return;
        clearTimeout(timeout);
        this.socket.removeEventListener('message', receive);
        if (message.error) reject(new Error(`${method}: ${message.error.message}`));
        else resolve(message.result);
      };
      this.socket.addEventListener('message', receive);
      this.socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  }

  event(method: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.socket.removeEventListener('message', receive);
        reject(new Error(`Native CDP event timed out: ${method}`));
      }, 10_000);
      const receive = (event: MessageEvent) => {
        if (JSON.parse(String(event.data)).method !== method) return;
        clearTimeout(timeout);
        this.socket.removeEventListener('message', receive);
        resolve();
      };
      this.socket.addEventListener('message', receive);
    });
  }

  async evaluate<T>(expression: string, sessionId: string): Promise<T> {
    const response = await this.send<{ result: { value: T }; exceptionDetails?: unknown }>(
      'Runtime.evaluate', { expression, returnByValue: true }, sessionId);
    if (response.exceptionDetails) throw new Error(JSON.stringify(response.exceptionDetails));
    return response.result.value;
  }

  close() { this.socket.close(); }
}

interface VisibilityEvent { state: string; hidden: boolean; trusted: boolean; at: number }
interface RecordSnapshot {
  id: string;
  completed: boolean;
  durationMs: number;
  completedAt: number;
  goal: string;
  intervals: { start: number; end: number }[];
  review: null | { outcome: string; reflection: string };
}
interface SavedState { timer: { id: string; phase: string; status: string }; records: RecordSnapshot[] }
interface NativeSnapshot { visibility: string; hidden: boolean; at: number; events: VisibilityEvent[]; state: SavedState }

const snapshotExpression = `({
  visibility: document.visibilityState, hidden: document.hidden, at: Date.now(),
  events: JSON.parse(document.documentElement.dataset.verificationVisibilityEvents || '[]'),
  state: JSON.parse(localStorage.getItem('${STORAGE_KEY}')).state
})`;

for (const pauseExecution of [false, true]) {
  const scenario = pauseExecution ? 'paused' : 'normal';
  test(`real native hidden tab: ${scenario} execution, deadline and durable review`, async ({ playwright, baseURL }, testInfo) => {
    const profile = await mkdtemp(join(tmpdir(), 'focomi-native-hidden-'));
    const executable = playwright.chromium.executablePath();
    // Launch native headed Chromium without Playwright's automation/throttling flags.
    const args = ['--remote-debugging-port=0', `--user-data-dir=${profile}`,
      '--no-first-run', '--no-default-browser-check', 'about:blank'];
    const native = spawn(executable, args, { stdio: 'ignore' });
    let browser: Browser | undefined;
    let cdp: NativeCDP | undefined;
    const startedAt = new Date().toISOString();
    try {
      let endpoint = '';
      for (let attempt = 0; attempt < 100; attempt++) {
        if (native.exitCode !== null) throw new Error(`Native Chromium exited: ${native.exitCode}`);
        try {
          const [port, path] = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).trim().split('\n');
          endpoint = `ws://127.0.0.1:${port}${path}`;
          break;
        } catch { await delay(100); }
      }
      expect(endpoint).not.toBe('');
      browser = await playwright.chromium.connectOverCDP(endpoint);
      const browserVersion = browser.version();
      const context = browser.contexts()[0];
      let page = context.pages()[0];
      await page.goto(baseURL!);
      await page.getByText('Adjust session lengths').click();
      await page.getByLabel('Focus minutes', { exact: true }).fill('1');
      await page.getByRole('button', { name: 'Save', exact: true }).click();
      const goal = `Native hidden-tab ${scenario} verification`;
      const reflection = `Persisted after real hidden-tab ${scenario} recovery.`;
      await page.getByLabel(/^Session goal/).fill(goal);
      const appSession = await context.newCDPSession(page);
      const appTarget = (await appSession.send('Target.getTargetInfo')).targetInfo.targetId;
      const other = await context.newPage();
      await other.goto('about:blank');
      const otherSession = await context.newCDPSession(other);
      const otherTarget = (await otherSession.send('Target.getTargetInfo')).targetInfo.targetId;
      await page.bringToFront();
      await page.evaluate(() => {
        const events: VisibilityEvent[] = [];
        document.addEventListener('visibilitychange', event => {
          events.push({ state: document.visibilityState, hidden: document.hidden, trusted: event.isTrusted, at: Date.now() });
          document.documentElement.dataset.verificationVisibilityEvents = JSON.stringify(events);
        });
      });
      await page.getByRole('button', { name: 'Start focus' }).click();
      const timer = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).state.timer, STORAGE_KEY);
      const deadline = timer.runningSince + timer.remainingMs;
      const sessionId = timer.id;
      await expect(page.getByRole('timer')).toHaveText('01:00');

      // connectOverCDP.close() detaches Playwright; the externally launched browser
      // and its disk-backed profile stay alive. This removes focus emulation.
      await browser.close();
      browser = undefined;
      cdp = await NativeCDP.connect(endpoint);
      const attached = await cdp.send<{ sessionId: string }>('Target.attachToTarget', { targetId: appTarget, flatten: true });
      const nativeSession = attached.sessionId;
      await cdp.send('Target.activateTarget', { targetId: otherTarget });
      let hidden = await cdp.evaluate<NativeSnapshot>(snapshotExpression, nativeSession);
      for (let attempt = 0; (!hidden.hidden || !hidden.events.some(event => event.state === 'hidden' && event.trusted)) && attempt < 50; attempt++) {
        await delay(100);
        hidden = await cdp.evaluate<NativeSnapshot>(snapshotExpression, nativeSession);
      }
      expect(hidden.visibility).toBe('hidden');
      expect(hidden.hidden).toBe(true);
      expect(hidden.at).toBeLessThan(deadline);
      expect(hidden.events.some(event => event.state === 'hidden' && event.hidden && event.trusted)).toBe(true);
      expect(hidden.state.records).toHaveLength(0);
      console.log(`${scenario}: native hidden=true before deadline; waiting on real wall time until ${new Date(deadline + 3000).toISOString()}`);

      if (pauseExecution) {
        await cdp.send('Debugger.enable', {}, nativeSession);
        const paused = cdp.event('Debugger.paused');
        await cdp.send('Debugger.pause', {}, nativeSession);
        await paused;
      }
      // Node's own timer waits outside the browser; no Date/timer/visibility mocks.
      while (Date.now() < deadline + 3000) {
        await delay(Math.min(30_000, deadline + 3000 - Date.now()));
        console.log(`${scenario}: wall time ${new Date().toISOString()}`);
      }
      let duringPause: SavedState | undefined;
      if (pauseExecution) {
        await cdp.send('DOMStorage.enable', {}, nativeSession);
        const storage = await cdp.send<{ entries: [string, string][] }>('DOMStorage.getDOMStorageItems', {
          storageId: { securityOrigin: baseURL!, isLocalStorage: true },
        }, nativeSession);
        duringPause = JSON.parse(storage.entries.find(([key]) => key === STORAGE_KEY)![1]).state;
        expect(duringPause!.records).toHaveLength(0);
        await cdp.send('Debugger.resume', {}, nativeSession);
      }
      const afterDeadlineHidden = await cdp.evaluate<NativeSnapshot>(snapshotExpression, nativeSession);
      expect(afterDeadlineHidden.hidden).toBe(true);
      expect(afterDeadlineHidden.visibility).toBe('hidden');
      expect(afterDeadlineHidden.at).toBeGreaterThan(deadline);
      await cdp.send('Target.activateTarget', { targetId: appTarget });
      let returned = await cdp.evaluate<NativeSnapshot>(snapshotExpression, nativeSession);
      // Native tab activation acknowledges before the renderer necessarily
      // processes its visibility event. Wait for the real event, not a mock.
      for (let attempt = 0; (returned.hidden || !returned.events.some(event => event.state === 'visible' && event.trusted && event.at >= deadline)) && attempt < 50; attempt++) {
        await delay(100);
        returned = await cdp.evaluate<NativeSnapshot>(snapshotExpression, nativeSession);
      }
      expect(returned.visibility).toBe('visible');
      expect(returned.hidden).toBe(false);
      expect(returned.events.some(event => event.state === 'visible' && !event.hidden && event.trusted && event.at >= deadline)).toBe(true);

      browser = await playwright.chromium.connectOverCDP(endpoint);
      page = browser.contexts()[0].pages().find(candidate => candidate.url().startsWith(baseURL!))!;
      await expect(page.getByRole('button', { name: 'Start break' })).toBeVisible();
      await expect(page.locator('.session-review')).toHaveCount(1);
      const completed = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).state as SavedState, STORAGE_KEY);
      expect(completed.records).toHaveLength(1);
      expect(completed.records[0]).toMatchObject({ id: sessionId, completed: true, durationMs: 60_000,
        goal, completedAt: deadline, review: null, intervals: [{ start: timer.runningSince, end: deadline }] });
      expect(completed.timer).toMatchObject({ phase: 'break', status: 'ready' });

      // Reload the pending review, submit through real UI, and reload twice more.
      await page.reload();
      await expect(page.locator('.session-review')).toHaveCount(1);
      await page.getByRole('radio', { name: 'Completed', exact: true }).check();
      await page.getByLabel(/^Reflection/).fill(reflection);
      await page.getByRole('button', { name: 'Save reflection' }).click();
      await expect(page.locator('.session-review')).toHaveCount(0);
      const reloads: SavedState[] = [];
      for (let reload = 0; reload < 2; reload++) {
        await page.reload();
        await expect(page.locator('.session-list li')).toHaveCount(1);
        await expect(page.locator('.session-history')).toContainText(reflection);
        await expect(page.locator('.session-review')).toHaveCount(0);
        const saved = await page.evaluate(key => JSON.parse(localStorage.getItem(key)!).state as SavedState, STORAGE_KEY);
        expect(saved.records).toHaveLength(1);
        expect(saved.records[0]).toEqual({ ...completed.records[0], review: { outcome: 'Completed', reflection } });
        reloads.push(saved);
      }
      await page.screenshot({ path: testInfo.outputPath(`${scenario}-history-after-reload.png`), fullPage: true });
      const evidence = { scenario, startedAt, finishedAt: new Date().toISOString(), browserVersion,
        executable, launchArguments: args.map(arg => arg.startsWith('--user-data-dir=') ? '--user-data-dir=<temporary isolated profile>' : arg),
        origin: baseURL, sessionId, deadline, deadlineISO: new Date(deadline).toISOString(),
        mockedClock: false, mockedVisibility: false, hidden, duringPause, afterDeadlineHidden, returned, completed, reloads };
      const evidencePath = join('review', 'verification-logs', `native-hidden-${scenario}.json`);
      await writeFile(evidencePath, JSON.stringify(evidence, null, 2) + '\n');
      await testInfo.attach('native-hidden-evidence', { body: JSON.stringify(evidence, null, 2), contentType: 'application/json' });
      console.log(`${scenario}: PASS deadline=${deadline}; record=${sessionId}; one saved review survives repeated reloads; evidence=${evidencePath}`);
    } finally {
      cdp?.close();
      if (browser) await browser.close();
      const exited = new Promise<void>(resolve => {
        if (native.exitCode !== null || native.signalCode !== null) resolve();
        else native.once('exit', () => resolve());
      });
      native.kill('SIGTERM');
      await exited;
      await rm(profile, { recursive: true, force: true });
    }
  });
}
