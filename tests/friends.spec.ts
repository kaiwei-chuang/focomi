import { test, expect } from '@playwright/test';

test('friends panel uses real presence, never fake demo statuses', async ({ page }) => {
  await page.route('**/api/presence/me', route => route.fulfill({
    status: 401, contentType: 'application/json', body: JSON.stringify({ error: 'Not connected.' }),
  }));
  await page.goto('/');
  await expect(page.getByText('Live friends', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Your private invite token')).toBeVisible();
  await expect(page.getByText('Alex Chen', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Demo data', { exact: true })).toHaveCount(0);
});

test('friend goes online only when an authenticated peer heartbeats', async ({ page }) => {
  let authenticated = false;
  let status: 'offline' | 'studying' | 'on-break' = 'offline';
  await page.route('**/api/presence/**', route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname.endsWith('/me')) {
      return route.fulfill({ status: authenticated ? 200 : 401, contentType: 'application/json',
        body: JSON.stringify(authenticated ? { user: { id: 'me', name: 'Me' } } : { error: 'Not connected' }) });
    }
    if (pathname.endsWith('/login')) {
      authenticated = true;
      return route.fulfill({ status: 200, contentType: 'application/json',
        body: JSON.stringify({ user: { id: 'me', name: 'Me' } }) });
    }
    if (pathname.endsWith('/heartbeat')) {
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
    }
    if (pathname.endsWith('/friends')) {
      return route.fulfill({ status: 200, contentType: 'application/json',
        body: JSON.stringify({ friends: [{ id: 'peer', name: 'Study Buddy', status }] }) });
    }
    if (pathname.endsWith('/logout')) {
      authenticated = false;
      return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
    }
    return route.fulfill({ status: 404, body: '' });
  });
  await page.goto('/');
  await page.getByLabel('Your private invite token').fill('a'.repeat(48));
  await page.getByRole('button', { name: 'Connect to friends' }).click();
  await expect(page.getByText('Connected as')).toBeVisible();
  await expect(page.getByText('Study Buddy')).toBeVisible();
  await expect(page.getByText('Offline', { exact: true })).toBeVisible();
  status = 'studying';
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.getByText('Studying', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Disconnect', exact: true }).click();
  await expect(page.getByLabel('Your private invite token')).toBeVisible();
  await expect(page.getByText('Study Buddy')).toHaveCount(0);
});
