import { expect, test, type Page } from '@playwright/test';

const user = { id: 42, email: 'chat-routing@example.test', displayName: 'Chat Tester', role: 'USER' };
const savedSessionId = 'saved-chat';

async function mockChat(page: Page, savedProfile?: string) {
  await page.addInitScript(() => {
    localStorage.setItem('tron_selected_ai_pool', 'QUICK');
    localStorage.setItem('tron_selected_language', 'en');
  });
  await page.route('**/*', async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/health/ready') {
      return route.fulfill({ json: { status: 'ready', database: 'reachable', storage: 'reachable' } });
    }
    if (!pathname.startsWith('/api/')) return route.continue();

    switch (pathname) {
      case '/api/v1/auth/refresh':
        return route.fulfill({ json: { accessToken: 'chat-routing-fixture', expiresIn: 900, user } });
      case '/api/v1/auth/me':
        return route.fulfill({ json: user });
      case '/api/v1/users/me/settings':
        return route.fulfill({ json: { preferredLanguage: 'en', preferredAiProfile: 'QUICK' } });
      case '/api/v1/ai/modes':
        return route.fulfill({ json: { gtxFastModeEnabled: true, fastAvailable: false, cloudAvailable: true } });
      case '/api/v1/chat/sessions':
        return route.fulfill({ json: savedProfile ? [{
          clientSessionId: savedSessionId, title: 'Saved conversation', aiProfile: savedProfile, locked: true,
          messages: [{ id: 1, role: 'assistant', content: 'Saved reply' }],
        }] : [] });
      case '/api/v1/chat': {
        const { aiProfile, messages } = route.request().postDataJSON();
        if (aiProfile === 'FAST') {
          return route.fulfill({ status: 503, json: { detail: 'Legacy FAST provider is unavailable.' } });
        }
        return route.fulfill({ json: {
          reply: 'Reply to ' + messages.at(-1).content,
          aiProfile: aiProfile === 'QUICK' ? 'FAST' : aiProfile,
        } });
      }
      default:
        return route.fulfill({ json: [] });
    }
  });
}

async function send(page: Page, text: string) {
  const composer = page.locator('main textarea');
  await composer.fill(text);
  const [request] = await Promise.all([
    page.waitForRequest((request) => new URL(request.url()).pathname === '/api/v1/chat' && request.method() === 'POST'),
    composer.press('Enter'),
  ]);
  return request.postDataJSON();
}

test('Quick keeps using the public pool after the backend replies with FAST metadata', async ({ page }) => {
  await mockChat(page);
  await page.goto('/chat');
  await expect(page.locator('main textarea')).toBeVisible();
  if (page.viewportSize()!.width < 768) {
    await page.getByRole('button', { name: 'Toggle navigation menu' }).click();
  }
  await page.getByRole('button', { name: 'New Chat', exact: true }).click();
  const first = await send(page, 'First turn');
  expect(first.aiProfile).toBe('QUICK');
  await expect(page.getByText('Reply to First turn', { exact: true })).toBeVisible();
  const second = await send(page, 'Second turn');
  expect(second).toMatchObject({ sessionId: first.sessionId, aiProfile: 'QUICK' });
  await expect(page.getByText('Reply to Second turn', { exact: true })).toBeVisible();
});

for (const [savedProfile, requestProfile] of [
  ['FAST', 'QUICK'],
  ['SMART', 'BALANCED'],
  ['ULTRA', 'DEEP'],
  ['QUALITY', 'QUALITY'],
  ['CLOUD', 'CLOUD'],
  ['AUTO', 'AUTO'],
]) {
  test(`resumes a chat locked to ${savedProfile} with the compatible request profile`, async ({ page }) => {
    await mockChat(page, savedProfile);
    await page.goto('/chat');
    await expect(page.locator('main').getByText('Saved conversation', { exact: true })).toBeVisible();
    const request = await send(page, 'Continue the chat');
    expect(request).toMatchObject({ sessionId: savedSessionId, aiProfile: requestProfile });
    await expect(page.getByText('Reply to Continue the chat', { exact: true })).toBeVisible();
  });
}
