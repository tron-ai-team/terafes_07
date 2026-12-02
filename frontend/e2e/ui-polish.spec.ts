import { expect, test, type Page } from '@playwright/test';

const account = { id: 42, displayName: 'Alex Morgan', email: 'tester@example.test', role: 'USER', authProviders: ['GOOGLE'] };
const date = '2026-11-30T09:20:00Z';
const interview = {
  id: 'interview-1', companyName: 'TRON AI', jobPosition: 'Software Engineer', finished: false,
  startedAt: date, questionCount: 5, currentQuestionIndex: 0, difficulty: 'PROFESSIONAL',
};
const longLine = '長い質問と回答'.repeat(90);

async function mockApplication(page: Page, options: { guest?: boolean; language?: 'en' | 'ja'; remaining?: number } = {}) {
  let guest = options.guest ?? false;
  const messages: Array<{ id: number; role: string; content: string; createdAt: string }> = [];
  const sentPools: string[] = [];
  const preferences = { preferredLanguage: options.language ?? 'en', preferredAiProfile: 'BALANCED' };
  const sessionId = 'conversation-1';
  let remaining = options.remaining ?? 2;
  let interviewCount = 0;

  await page.addInitScript((language) => localStorage.setItem('tron_selected_language', language), preferences.preferredLanguage);
  await page.route('**/*', async (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const method = request.method();
    if (pathname === '/health/ready' || pathname === '/health') return route.fulfill({ json: { status: 'ok' } });
    if (!pathname.startsWith('/api/')) return route.continue();

    switch (pathname) {
      case '/api/v1/auth/refresh':
        return guest ? route.fulfill({ status: 401, json: { detail: 'Sign in' } })
          : route.fulfill({ json: { accessToken: 'browser-test-only', user: account, expiresIn: 900 } });
      case '/api/v1/auth/login':
        guest = false;
        return route.fulfill({ json: { accessToken: 'browser-test-only', user: account, expiresIn: 900 } });
      case '/api/v1/auth/providers':
        return route.fulfill({ json: { google: { enabled: true } } });
      case '/api/v1/auth/me':
      case '/api/v1/users/me':
        return route.fulfill({ json: account });
      case '/api/v1/users/me/settings':
        if (method === 'PATCH') Object.assign(preferences, request.postDataJSON());
        return route.fulfill({ json: preferences });
      case '/api/v1/interviews/quota':
        return route.fulfill({ json: { dailyLimit: 3, used: 3 - remaining, remainingSessions: remaining,
          resetsAt: '2031-12-02T00:00:00+09:00', timezone: 'Asia/Tokyo' } });
      case '/api/v1/interviews':
        if (method === 'POST') {
          remaining = Math.max(0, remaining - 1);
          interviewCount++;
          return route.fulfill({ json: { interviewId: interview.id, config: { language: 'english', answerMode: 'text' },
            remainingSessions: remaining, questions: [], transcript: [{ sender: 'ai', text: 'Tell me about your work.' }] } });
        }
        return route.fulfill({ json: [interview] });
      case '/api/v1/interviews/interview-1/resume':
        return route.fulfill({ json: { ...interview, config: { language: 'english', answerMode: 'text', mode: 'manual', difficulty: 'intermediate' },
          questions: [{ textJa: 'Tell me about your work.' }],
          transcript: [{ sender: 'ai', text: 'Tell me about your work.' }] } });
      case '/api/v1/interviews/interview-1/analysis':
        return route.fulfill({ json: { interviewId: interview.id, companyName: 'TRON AI', jobPosition: 'Software Engineer',
          overallScore: 80, japaneseScore: 78, technicalScore: 80, culturalScore: 81, durationMinutes: 4,
          aiOverallFeedback: 'Explain your decisions in more detail.', strengths: [], weaknesses: [], recommendations: [],
          transcript: [{ sender: 'ai', text: 'Tell me about your work.' }], radarData: [] } });
      case '/api/v1/interviews/interview-1/report.pdf':
        return route.fulfill({ contentType: 'application/pdf', body: '%PDF-1.7\n%%EOF' });
      case '/api/v1/chat/usage':
        return route.fulfill({ json: { unlimited: true } });
      case '/api/v1/chat/sessions':
        return route.fulfill({ json: messages.length ? [{ clientSessionId: sessionId, title: 'Conversation fixture',
          locked: true, aiProfile: sentPools[0], messageCount: messages.length }] : [] });
      case '/api/v1/chat/sessions/' + sessionId:
        if (method === 'DELETE') messages.length = 0;
        return route.fulfill({ json: { messages } });
      case '/api/v1/chat': {
        const body = request.postDataJSON();
        sentPools.push(body.aiProfile);
        if (body.messages.at(-1).content === 'quota') return route.fulfill({ status: 429, json: { detail: 'Limit reached' } });
        const reply = 'Reply fixture\n\n```text\n' + longLine + '\n```';
        messages.push({ id: messages.length + 1, role: 'user', content: body.messages.at(-1).content, createdAt: date },
          { id: messages.length + 2, role: 'assistant', content: reply, createdAt: date });
        return route.fulfill({ json: { reply, aiProfile: body.aiProfile, language: 'en',
          search: { mode: 'auto', status: 'skipped', performed: false, detail: 'general reasoning query' } } });
      }
      default:
        return route.fulfill({ json: [] });
    }
  });
  return { sentPools, preferences, interviewCount: () => interviewCount };
}

test('AI picker uses the current theme and keyboard, follows global preferences and locks after send', async ({ page }) => {
  const fixture = await mockApplication(page);
  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
  const global = page.locator('#tron-global-ai-mode-selector-button');
  await page.getByRole('button', { name: 'Light', exact: true }).click();
  await global.press('ArrowDown');
  const picker = page.getByRole('listbox', { name: 'AI experience' });
  await expect(picker).toBeVisible();
  await expect(picker).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(picker.getByRole('option')).toHaveCount(3);
  await expect(picker.getByRole('option', { name: /Balanced/ })).toBeFocused();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await expect(global).toBeFocused();
  await expect(global).toHaveAccessibleName(/Deep/);
  await expect.poll(() => fixture.preferences.preferredAiProfile).toBe('DEEP');

  await page.getByRole('button', { name: 'Dark', exact: true }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Dark', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await global.click();
  await expect(picker).toHaveCSS('background-color', 'rgb(26, 43, 65)');
  await page.keyboard.press('Escape');
  await expect(picker).toBeHidden();
  await expect(global).toBeFocused();
  await page.getByRole('button', { name: 'System', exact: true }).click();
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).not.toHaveClass(/dark/);
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveClass(/dark/);
  await page.reload();
  await expect(page.getByRole('button', { name: 'System', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('html')).toHaveClass(/dark/);

  await page.goto('/chat');
  await expect(page.getByRole('heading', { name: 'TRON AI' })).toBeVisible();
  await expect(page.getByText(/Python \/ Algorithm Coding|FastAPI Backend Architecture|STAR Method Framing/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /AI experience · Deep/ })).toHaveCount(2);
  await page.getByRole('textbox', { name: 'Message' }).fill('Test a new conversation');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  const reply = page.getByText('Reply fixture', { exact: true });
  await expect(reply).toBeVisible();
  await expect(reply).toHaveCSS('color', 'rgb(233, 242, 255)');
  await expect(page.getByText(/general reasoning query|skipped/i)).toHaveCount(0);
  await expect.poll(() => fixture.sentPools).toEqual(['DEEP']);
  await global.click();
  await picker.getByRole('option', { name: /Quick/ }).click();
  await page.getByRole('textbox', { name: 'Message' }).fill('Keep this conversation’s pool');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect.poll(() => fixture.sentPools).toEqual(['DEEP', 'DEEP']);
  await expect(page.getByRole('log')).toContainText('Keep this conversation’s pool');
  await page.reload();
  await expect(page.getByRole('log')).toContainText('Test a new conversation');
});

test('white-first appearance renders before React and keeps first-visit chat surfaces white on a dark OS', async ({ page, context }, testInfo) => {
  const white = 'rgb(255, 255, 255)';
  await mockApplication(page);
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  const firstPaint = await context.newPage();
  await firstPaint.emulateMedia({ colorScheme: 'dark' });
  await firstPaint.route('**/*.js', (route) => route.abort());
  await firstPaint.goto('/chat');
  await expect(firstPaint.locator('html')).toHaveCSS('color-scheme', 'light');
  await expect(firstPaint.locator('html')).toHaveCSS('background-color', white);
  await firstPaint.close();

  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/chat');
  await expect(page.getByRole('heading', { name: 'TRON AI' })).toBeVisible();
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');
  for (const surface of ['html', 'body', '.tron-shell', 'main', '.tron-topbar', 'main form']) {
    await expect(page.locator(surface), surface).toHaveCSS('background-color', white);
  }
  expect(await page.evaluate(() => localStorage.getItem('tron_theme_explicit'))).toBeNull();
  await page.screenshot({ path: testInfo.outputPath('white-chat.png'), animations: 'disabled' });
  await page.locator('#tron-global-ai-mode-selector-button').click();
  await expect(page.getByRole('listbox', { name: 'AI experience' })).toHaveCSS('background-color', white);
  await page.screenshot({ path: testInfo.outputPath('white-ai-picker.png'), animations: 'disabled' });
  await page.keyboard.press('Escape');
  await page.getByRole('textbox', { name: 'Message' }).fill('Show a code sample');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  const answer = page.getByRole('article', { name: 'TRON AI' });
  await expect(answer.getByText('Reply fixture')).toHaveCSS('color', 'rgb(15, 23, 42)');
  await expect(answer.locator('div.bg-tron-raised')).toHaveCount(2);
  for (const surface of await answer.locator('div.bg-tron-raised').all()) {
    await expect(surface).toHaveCSS('background-color', white);
  }
  await expect(answer.getByRole('region', { name: 'Code block' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('white-chat-reply.png'), animations: 'disabled' });
  expect(errors).toEqual([]);
});

test('old implicit appearance recovers to Light and an explicit System choice syncs across tabs', async ({ page, context }) => {
  await mockApplication(page);
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/settings');
  await page.evaluate(() => localStorage.setItem('tron_theme', 'system'));
  await page.reload();
  await expect(page.getByRole('button', { name: 'Light', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');

  await page.evaluate(() => localStorage.setItem('tron_theme', 'dark'));
  await page.reload();
  await expect(page.getByRole('button', { name: 'Dark', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
  await page.evaluate(() => localStorage.setItem('tron_theme', 'light'));
  await page.reload();
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light');

  const other = await context.newPage();
  await mockApplication(other);
  await other.emulateMedia({ colorScheme: 'dark' });
  await other.goto('/settings');
  await expect(other.getByRole('button', { name: 'Light', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'System', exact: true }).click();
  await expect(other.getByRole('button', { name: 'System', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(other.locator('html')).toHaveCSS('color-scheme', 'dark');
  await other.emulateMedia({ colorScheme: 'light' });
  await expect(other.locator('html')).toHaveCSS('color-scheme', 'light');
});

test('white surfaces on the primary routes, shared menus, drawer and interview dialog', async ({ page }, testInfo) => {
  await mockApplication(page);
  await page.emulateMedia({ colorScheme: 'dark', reducedMotion: 'reduce' });
  const white = 'rgb(255, 255, 255)';
  for (const [name, route] of Object.entries({
    landing: '/', voice: '/voice', interview: '/career/interview', settings: '/settings',
    profile: '/profile', help: '/help', about: '/about',
  })) {
    await page.goto(route);
    await expect(page.locator('h1').first()).toBeVisible();
    await expect(page.locator(route === '/' ? '.tron-landing' : '.tron-shell')).toHaveCSS('background-color', white);
    await page.screenshot({ path: testInfo.outputPath(name + '.png'), animations: 'disabled' });
  }
  await page.getByRole('button', { name: /^Language ·/ }).click();
  await expect(page.getByRole('listbox', { name: 'Language', exact: true })).toHaveCSS('background-color', white);
  await page.screenshot({ path: testInfo.outputPath('language-menu.png'), animations: 'disabled' });
  await page.keyboard.press('Escape');
  if (page.viewportSize()!.width < 768) {
    await page.getByRole('button', { name: 'Open navigation' }).click();
    await expect(page.getByRole('dialog', { name: 'Navigation' })).toHaveCSS('background-color', white);
    await page.screenshot({ path: testInfo.outputPath('navigation-drawer.png'), animations: 'disabled' });
  }
  await page.getByRole('button', { name: /Account menu · Alex Morgan/ }).click();
  await expect(page.getByRole('group', { name: 'Account menu' })).toHaveCSS('background-color', white);
  await page.screenshot({ path: testInfo.outputPath('profile-menu.png'), animations: 'disabled' });
  await page.goto('/career/interview/room?interviewId=interview-1');
  await page.getByTestId('interview-end-btn').click();
  await expect(page.getByRole('dialog', { name: 'End interview session?' })).toHaveCSS('background-color', white);
  await page.screenshot({ path: testInfo.outputPath('interview-exit-dialog.png'), animations: 'disabled' });
});

test('Japanese About copy and candidate options use localized labels while retaining option values', async ({ page }, testInfo) => {
  await mockApplication(page, { language: 'ja' });
  await page.goto('/about');
  await expect(page.getByText('基本方針', { exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('japanese-about.png'), animations: 'disabled' });
  await page.goto('/career/profile');
  const gender = page.getByRole('combobox', { name: '性別（任意）' });
  await expect(gender.locator('option[value="Prefer not to say"]')).toHaveText('回答しない');
  await expect(gender).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  if (page.viewportSize()!.width < 1024) {
    await page.getByRole('combobox', { name: 'プロフィールの項目' }).selectOption('preferences');
  } else {
    await page.getByRole('button', { name: '希望条件', exact: true }).click();
  }
  await expect(page.getByRole('button', { name: 'バックエンドエンジニア', exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('japanese-candidate-profile.png'), animations: 'disabled' });
  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: '設定', exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('japanese-settings.png'), animations: 'disabled' });
  await page.getByRole('button', { name: 'ダーク', exact: true }).click();
  await page.locator('#tron-global-ai-mode-selector-button').click();
  await expect(page.getByRole('listbox', { name: 'AI体験' })).toHaveCSS('background-color', 'rgb(26, 43, 65)');
  await page.screenshot({ path: testInfo.outputPath('japanese-dark-ai-picker.png'), animations: 'disabled' });
});

test('account usage, exhausted interview quota, resume and Japanese preferences', async ({ page }) => {
  const fixture = await mockApplication(page, { remaining: 0 });
  await page.goto('/career/interview');
  await expect(page.getByText('You have used all of today’s interview sessions.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Start interview' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Resume interview' })).toHaveAttribute('href', /interviewId=interview-1/);
  await expect(page.getByRole('link', { name: /CV Builder/ }).filter({ hasText: /CV Builder/ })).toHaveCount(page.viewportSize()!.width >= 768 ? 1 : 0);

  if (page.viewportSize()!.width < 768) await page.getByRole('button', { name: 'Open navigation' }).click();
  const accountMenu = page.getByRole('button', { name: /Account menu · Alex Morgan/ });
  await expect(accountMenu).toContainText('0 / 3 left');
  await accountMenu.click();
  const menu = page.getByRole('group', { name: 'Account menu' });
  await expect(menu).toContainText('Unlimited');
  await expect(menu).toContainText('00:00');
  await menu.getByRole('link', { name: 'Settings' }).click();
  await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '日本語', exact: true }).click();
  await expect(page.getByRole('heading', { name: '設定', exact: true })).toBeVisible();
  await expect.poll(() => fixture.preferences.preferredLanguage).toBe('ja');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja');
  await expect(page.getByRole('heading', { name: '音声とマイク' })).toBeVisible();
  await page.getByRole('button', { name: '手動', exact: true }).click();
  await page.goto('/voice');
  await expect(page.getByTestId('voice-mode-manual')).toHaveAttribute('aria-pressed', 'true');
});

test('rate limit restores draft and leaves an unsent chat unlocked', async ({ page }) => {
  await mockApplication(page);
  await page.goto('/chat');
  const composer = page.getByRole('textbox', { name: 'Message' });
  await composer.fill('quota');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('You reached a usage limit.');
  await expect(composer).toHaveValue('quota');
  await expect(page.getByRole('button', { name: /AI experience · Balanced/ })).toHaveCount(2);
});

test('resumed interview exit dialog supports Escape and restores focus', async ({ page }, testInfo) => {
  await mockApplication(page);
  await page.goto('/career/interview');
  await page.getByRole('link', { name: 'Resume interview' }).click();
  const end = page.getByTestId('interview-end-btn');
  await expect(end).toBeVisible();
  await expect(page.getByText('Professional', { exact: true })).toBeVisible();
  await expect(page.getByText(/intermediate/i)).toHaveCount(0);
  await end.click();
  await expect(page.getByRole('dialog', { name: 'End interview session?' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('exit-dialog.png'), animations: 'disabled' });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'End interview session?' })).toBeHidden();
  await expect(end).toBeFocused();
});

test('interview results keep the PDF action and use a white keyboard-dismissable practice dialog', async ({ page }, testInfo) => {
  await mockApplication(page);
  await page.goto('/career/interview/feedback?interviewId=interview-1');
  await expect(page.getByText('Explain your decisions in more detail.')).toBeVisible();
  const [pdf] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download PDF' }).click(),
  ]);
  expect(pdf.suggestedFilename()).toBe('interview-report-interview-1.pdf');
  await page.getByRole('button', { name: /Interview transcript and question practice/ }).click();
  const trigger = page.getByRole('button', { name: 'Retry Question' });
  await trigger.click();
  const modal = page.getByRole('dialog', { name: 'Practice this question' });
  await expect(modal).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await expect(modal.getByRole('button', { name: 'Practice in interview room' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('interview-practice-dialog.png'), animations: 'disabled' });
  await page.keyboard.press('Escape');
  await expect(modal).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('supported routes and popup fit the requested viewport widths', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440', 'Matrix runs once with explicit viewport widths.');
  test.setTimeout(300_000);
  await mockApplication(page, { language: 'ja' });
  const routes = ['/', '/chat', '/voice', '/career/interview', '/career/interview/setup',
    '/career/interview/room?interviewId=interview-1', '/career/interview/feedback?interviewId=interview-1',
    '/career/history', '/career/cv-builder', '/profile', '/career/profile', '/settings', '/help', '/about'];
  const widths = [320, 360, 375, 390, 414, 430, 768, 1024, 1280, 1440, 1920, 2560];
  for (const width of widths) {
    await page.setViewportSize({ width, height: width < 768 ? 780 : 900 });
    for (const route of routes) {
      await page.goto(route, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('h1, h2').first(), route).toBeVisible();
      const dimensions = await page.evaluate(() => {
        const root = document.documentElement;
        const main = document.querySelector('main');
        return { root: root.scrollWidth - root.clientWidth, main: main ? main.scrollWidth - main.clientWidth : 0 };
      });
      expect(Math.max(dimensions.root, dimensions.main), route + ' at ' + width).toBeLessThanOrEqual(1);
    }
    await page.locator('#tron-global-ai-mode-selector-button').click();
    const rect = await page.getByRole('listbox', { name: 'AI体験' }).boundingBox();
    expect(rect?.x).toBeGreaterThanOrEqual(0);
    expect(rect!.x + rect!.width).toBeLessThanOrEqual(width);
  }
  await page.setViewportSize({ width: 667, height: 375 });
  await page.goto('/voice');
  await page.getByRole('button', { name: 'ナビゲーションを開く' }).click();
  await expect(page.getByRole('dialog', { name: 'ナビゲーション' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'ナビゲーション' })).toBeHidden();
});

test('sign-in remains usable at narrow widths with Google configured', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440', 'Matrix runs once with explicit viewport widths.');
  await mockApplication(page, { guest: true });
  for (const width of [320, 360, 375, 390, 414, 430, 768, 1024, 1280, 1440, 1920, 2560]) {
    await page.setViewportSize({ width, height: width < 768 ? 700 : 900 });
    await page.goto('/auth?mode=signin');
    await expect(page.getByRole('button', { name: 'Continue with Google' })).toBeEnabled();
    await expect(page.getByRole('textbox', { name: 'Email Address' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});
