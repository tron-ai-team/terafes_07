import { test, expect, Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const evidenceDir = join('..', 'docs', 'tron-mobile-usage-evidence');
const allWidths = [320, 360, 375, 390, 414, 430, 768, 1024, 1440, 1920];
const publicRoutes = ['/', '/auth', '/about', '/help'];

test.beforeAll(() => {
  mkdirSync(evidenceDir, { recursive: true });
});

async function mockAuthenticatedSession(page: Page, role: 'USER' | 'ADMIN' = 'USER') {
  await page.route('**/api/v1/auth/refresh', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        accessToken: 'mock-access-token',
        expiresIn: 900,
        user: {
          id: role === 'ADMIN' ? 1 : 42,
          email: role === 'ADMIN' ? 'admin@tronai.tech' : 'user@tronai.tech',
          name: role === 'ADMIN' ? 'Admin Owner' : 'Mobile Tester',
          role,
        },
      }),
    });
  });

  await page.route('**/api/v1/auth/me', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: role === 'ADMIN' ? 1 : 42,
        email: role === 'ADMIN' ? 'admin@tronai.tech' : 'user@tronai.tech',
        name: role === 'ADMIN' ? 'Admin Owner' : 'Mobile Tester',
        role,
      }),
    });
  });

  await page.route('**/api/v1/chat/usage', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        feature: 'CHAT',
        limit: 30,
        used: 12,
        remaining: 18,
        credits: { limit: 60, used: 24, remaining: 36, unlimited: false },
        resetAt: '2026-12-18T00:00:00+09:00',
        unlimited: role === 'ADMIN',
        creditCosts: { QUICK: 1, BALANCED: 2, DEEP: 5, WEB_SEARCH: 2 },
        features: {
          CHAT: { limit: 30, used: 12, remaining: 18, resetAt: '2026-12-18T00:00:00+09:00', unlimited: false },
          VOICE: { limit: 15, used: 3, remaining: 12, resetAt: '2026-12-18T00:00:00+09:00', unlimited: false },
          INTERVIEW: { limit: 3, used: 1, remaining: 2, resetAt: '2026-12-18T00:00:00+09:00', unlimited: false },
          CV_AI: { limit: 5, used: 1, remaining: 4, resetAt: '2026-12-18T00:00:00+09:00', unlimited: false },
          PDF_EXPORT: { limit: 10, used: 2, remaining: 8, resetAt: '2026-12-18T00:00:00+09:00', unlimited: false },
        },
      }),
    });
  });

  await page.route('**/api/v1/chat/sessions', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
  });

  await page.route('**/api/v1/ai/pools', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        pools: [
          { id: 'QUICK', description: 'Fast everyday responses', available: true },
          { id: 'BALANCED', description: 'Balanced intelligence', available: true },
          { id: 'DEEP', description: 'Deep reasoning', available: true },
        ],
      }),
    });
  });

  if (role === 'ADMIN') {
    await page.route('**/api/v1/admin/dashboard', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          registeredUsers: 12,
          enabledUsers: 11,
          suspendedUsers: 1,
          onlineDevices: 0,
          aiUsageEventsLast24h: 45,
          hybrid: {},
          agentEngines: {},
          note: 'Mocked admin dashboard',
        }),
      });
    });
    await page.route('**/api/v1/admin/users', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { id: 1, email: 'admin@tronai.tech', role: 'OWNER', enabled: true },
          { id: 42, email: 'user@tronai.tech', role: 'USER', enabled: true },
        ]),
      });
    });
    await page.route('**/api/v1/admin/usage/policy', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          guestChatLimit: 5,
          guestResetScope: 'TRIAL_ONCE',
          guestChatEnabled: true,
          registeredChatDailyLimit: 30,
          registeredChatDailyCredits: 60,
          deepChatDailyLimit: 5,
          voiceDailyLimit: 15,
          interviewDailyLimit: 3,
          interviewMaxQuestions: 10,
          cvAiDailyLimit: 5,
          pdfExportDailyLimit: 10,
          webSearchDailyLimit: 10,
          creditCostQuick: 1,
          creditCostBalanced: 2,
          creditCostDeep: 5,
          creditCostWebSearch: 2,
          rateLimitChatPerMinute: 5,
          rateLimitApiPerMinute: 60,
          maxConcurrentAiPerUser: 1,
          aiEmergencyShutdown: false,
          quotaTimezone: 'Asia/Tokyo',
        }),
      });
    });
    await page.route('**/api/v1/admin/usage/overview', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          today: '2026-12-17',
          resetAt: '2026-12-18T00:00:00+09:00',
          aiEmergencyShutdown: false,
          featureTotalsToday: { CHAT: 12, CHAT_CREDITS: 24, VOICE: 3, INTERVIEW: 1, CV_AI: 1, PDF_EXPORT: 2 },
          activeUsersToday: 3,
          guestStats: { totalSessions: 4, exhaustedSessions: 1, totalRequestsUsed: 11 },
          overridesCount: 0,
          restrictedUsersCount: 0,
          globalDailyBudgetUsdCents: 500,
          spentCentsToday: 12,
          providerStats: [],
          poolBudgets: [],
        }),
      });
    });
    await page.route('**/api/v1/admin/usage/audit-logs*', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });
    await page.route('**/api/v1/admin/usage/user/*', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ override: null }) });
    });
  }
}

for (const width of allWidths) {
  test(`public routes have zero horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width < 768 ? 780 : 900 });
    for (const path of publicRoutes) {
      await page.goto(path);
      await page.waitForTimeout(250);
      const metrics = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(metrics.scrollWidth, `${path} overflowed at ${width}px`).toBeLessThanOrEqual(metrics.clientWidth + 1);
    }
  });
}

test('authenticated mobile chat displays real quota, credits, and stays usable with virtual keyboard', async ({ page }) => {
  await mockAuthenticatedSession(page, 'USER');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/chat');

  await expect(page.getByText(/チャット残り 18\/30|Chats: 18\/30/i)).toBeVisible();
  await expect(page.getByText(/クレジット 36\/60|Credits: 36\/60/i)).toBeVisible();
  await page.screenshot({ path: join(evidenceDir, 'mobile-chat-390.png') });

  // Simulate mobile virtual keyboard reducing viewport height to 460px
  await page.setViewportSize({ width: 390, height: 460 });
  const textarea = page.locator('textarea');
  await expect(textarea).toBeVisible();
  const box = await textarea.boundingBox();
  expect(box).not.toBeNull();
  expect((box?.y ?? 999) + (box?.height ?? 0)).toBeLessThanOrEqual(465);

  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
});

test('authenticated mobile voice, interview setup, and admin control center render cleanly at 390px', async ({ page }) => {
  await mockAuthenticatedSession(page, 'ADMIN');
  await page.setViewportSize({ width: 390, height: 844 });

  await page.goto('/voice');
  await expect(page.getByTestId('voice-mode-auto')).toBeVisible();
  await page.screenshot({ path: join(evidenceDir, 'mobile-voice-390.png') });

  await page.goto('/career/interview/setup');
  await expect(page.getByTestId('interview-wizard')).toBeVisible();
  await page.screenshot({ path: join(evidenceDir, 'mobile-interview-setup-390.png') });

  await page.goto('/admin');
  await expect(page.getByText('Usage Policy & Credit Management')).toBeVisible();
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1);
  await page.screenshot({ path: join(evidenceDir, 'mobile-admin-390.png') });
});
