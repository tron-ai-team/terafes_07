import { test, expect } from '@playwright/test';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Authenticated Chat E2E against the public web origin.
 *
 * Local Vite preview cannot call api.tronai.tech from the browser
 * (Origin rejection → "Failed to fetch"). Use the deployed SPA origin.
 */
const WEB_ORIGIN = process.env.E2E_WEB_URL || 'https://www.tronai.tech';

function loadE2ECreds(): { email: string; password: string } | null {
  if (process.env.E2E_EMAIL && process.env.E2E_PASSWORD) {
    return { email: process.env.E2E_EMAIL, password: process.env.E2E_PASSWORD };
  }
  for (const p of [join('.env.e2e.local'), join('frontend', '.env.e2e.local')]) {
    if (!existsSync(p)) continue;
    const map: Record<string, string> = {};
    for (const line of readFileSync(p, 'utf8').split(/\r?\n/)) {
      const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
      if (m) map[m[1]] = m[2];
    }
    if (map.E2E_EMAIL && map.E2E_PASSWORD) {
      return { email: map.E2E_EMAIL, password: map.E2E_PASSWORD };
    }
  }
  return null;
}

const creds = loadE2ECreds();

test.describe('Authenticated chat (live web)', () => {
  test.use({ baseURL: WEB_ORIGIN, locale: 'en-US' });
  test.skip(!creds, 'Requires frontend/.env.e2e.local (E2E_EMAIL / E2E_PASSWORD)');

  test('sign in, send with Balanced and Quick, then reload the saved conversation', async ({ page }, testInfo) => {
    test.setTimeout(180_000);
    await page.goto('/auth?mode=signin&returnTo=%2Fchat');
    const form = page.locator('form');
    await form.getByRole('textbox', { name: /Email Address|メールアドレス/ }).fill(creds!.email);
    await form.locator('input[type="password"]').fill(creds!.password);
    const login = page.waitForResponse((response) =>
      new URL(response.url()).pathname === '/api/v1/auth/login' && response.request().method() === 'POST',
    );
    await form.getByRole('button', { name: /^(Sign in|ログイン)$/i }).click();
    expect((await login).status(), 'Production sign-in status').toBe(200);

    const composer = page.getByRole('textbox', { name: /^(Message|メッセージ)$/i });
    await expect(composer).toBeVisible();
    const results: Array<{ pool: string; status: number }> = [];

    for (const pool of ['Balanced', 'Quick'] as const) {
      if (page.viewportSize()!.width < 768) {
        await page.getByRole('button', { name: /Open navigation|ナビゲーションを開く/ }).click();
      }
      await page.getByRole('button', { name: /^(New chat|新規チャット)$/i }).click();
      await page.locator('#tron-global-ai-mode-selector-button').click();
      await page.getByRole('listbox', { name: /AI experience|AI体験/ })
        .getByRole('option', { name: new RegExp('^' + pool) }).click();

      const marker = 'TRON_SMOKE_' + pool.toUpperCase() + '_' + Date.now();
      const response = page.waitForResponse((result) =>
        new URL(result.url()).pathname === '/api/v1/chat' && result.request().method() === 'POST' &&
        (result.request().postData() || '').includes(marker), { timeout: 65_000 },
      );
      await composer.fill('Reply with exactly: ' + marker);
      await page.getByRole('button', { name: /^(Send|送信)$/i }).click();
      const reply = await response;
      expect(reply.request().postDataJSON().aiProfile).toBe(pool.toUpperCase());
      expect(reply.status(), pool + ' reply HTTP status').toBe(200);
      expect((await reply.json()).reply).toEqual(expect.any(String));
      await expect(page.getByRole('article', { name: 'TRON AI' })).toContainText(marker, { ignoreCase: true });
      results.push({ pool, status: reply.status() });
    }

    await page.reload();
    await expect(composer).toBeVisible();
    await expect(page.getByRole('article', { name: 'TRON AI' })).toContainText('TRON_SMOKE_QUICK_', { ignoreCase: true });
    writeFileSync(testInfo.outputPath('live-chat.json'), JSON.stringify(results, null, 2));
  });
});
