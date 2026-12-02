import { test, expect, type Page } from '@playwright/test';

/**
 * Interview Practice browser journey (LV-03/LV-04 UI) against a live local stack.
 *
 * Requires: backend on 127.0.0.1:8080 with working provider credentials, and the
 * Vite dev server on 127.0.0.1:5174 (E2E_BASE_URL) so /api is proxied.
 */

const PASSWORD = 'Temporary-Verify-2026!';
test.use({ locale: 'en-US' });
test.skip(!process.env.E2E_BASE_URL, 'Requires the proxy-enabled local frontend and live interview backend.');

async function signUp(page: Page): Promise<string> {
  const email = `e2e+${Date.now()}${Math.floor(Math.random() * 1000)}@tron.local`;
  await page.goto('/auth?mode=signup');
  await page.getByPlaceholder('Enter your full name').fill('E2E Runner');
  await page.getByPlaceholder('you@example.com').fill(email);
  await page.getByPlaceholder('Create a password (min. 8 characters)').fill(PASSWORD);
  await page.getByPlaceholder('Confirm your password').fill(PASSWORD);
  await page.getByRole('checkbox').first().check();
  await page.locator('form').getByRole('button', { name: /Create Account/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/auth'), { timeout: 45_000 });
  return email;
}

test('interviewee completes a scored interview in the browser', async ({ page }) => {
  test.setTimeout(240_000);
  await signUp(page);

  await page.goto('/career/interview/setup');
  // A full navigation drops the in-memory access token; the refresh cookie must restore
  // the session before the authenticated setup form renders.
  const company = page.getByPlaceholder(/LINE/);
  await expect(company).toBeVisible({ timeout: 45_000 });
  const startButton = page.getByRole('button', { name: /START INTERVIEW|面接を開始/ }).last();
  await company.fill('TRON AI Labs');
  await page.getByPlaceholder(/Backend Engineer/).fill('Backend Engineer');
  await startButton.click();

  await page.waitForURL(/interview\/room/, { timeout: 90_000 });
  const input = page.locator('#interview-answer-input');
  await expect(input).toBeVisible({ timeout: 90_000 });

  const answer =
    'I led a Spring Boot migration to modular services, owned the rollback plan, and cut p95 latency by 38 percent.';

  /**
   * Sends one turn. The room ignores submit until its session-active ref flips, so an
   * early click is a no-op; retry the click until the request is actually observed.
   * Each turn is a real provider call, and failover can take tens of seconds.
   */
  const submitTurn = async (): Promise<void> => {
    await expect(input).toBeEnabled({ timeout: 120_000 });
    await input.fill(answer);
    await expect(input).toHaveValue(answer);
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const pending = page
        .waitForResponse(
          (response) =>
            response.url().includes('/answers') &&
            response.request().method() === 'POST' &&
            // The client refreshes an expired in-memory token and retries once, so the
            // first response can legitimately be 401; wait for the authorised retry.
            response.status() === 200,
          { timeout: 60_000 },
        )
        .catch(() => null);
      // The room documents Enter-to-send; the keyboard path is not affected by an
      // overlay or a mid-render button replacement.
      await input.press('Enter');
      const turnResponse = await pending;
      if (turnResponse) {
        expect(turnResponse.status()).toBe(200);
        return;
      }
      if ((await input.inputValue()) === '') {
        await input.fill(answer);
      }
    }
    throw new Error('the interview turn was never accepted by the server');
  };

  for (let i = 0; i < 5; i += 1) {
    if (page.url().includes('/feedback')) {
      break;
    }
    await submitTurn();
    if (!page.url().includes('/feedback')) {
      await page.waitForFunction(
        () => {
          const button = document.querySelector('#interview-submit-btn') as HTMLButtonElement | null;
          return !button || !button.disabled;
        },
        { timeout: 120_000 },
      );
    }
  }

  await page.waitForURL(/interview\/feedback/, { timeout: 180_000 });
  const body = await page.locator('body').innerText();
  expect(body).toMatch(/\d{1,3}\s*(\/\s*100)?|score|スコア|評価/i);
  expect(body.length).toBeGreaterThan(200);
});

test('interview setup and room stay inside 320–1440 px viewports', async ({ page }) => {
  test.setTimeout(180_000);
  await signUp(page);
  await page.goto('/career/interview/setup');
  await expect(page.getByPlaceholder(/LINE/)).toBeVisible({ timeout: 45_000 });
  const startButton = page.getByRole('button', { name: /START INTERVIEW|面接を開始/ }).last();

  const widths = [320, 390, 768, 1024, 1440];
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    const overflow = await page.evaluate(() => {
      const doc = document.documentElement;
      return Math.max(doc.scrollWidth, document.body.scrollWidth) - window.innerWidth;
    });
    expect(overflow, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(1);

    const box = await startButton.boundingBox();
    expect(box, `start button visible at ${width}px`).not.toBeNull();
    expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
  }
});
