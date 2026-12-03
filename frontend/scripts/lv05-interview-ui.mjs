/**
 * LV-05 Interview UI verification + screenshot evidence.
 *
 * Runs Playwright against a running Vite dev server with a MOCKED authenticated API
 * (clearly labelled mocked state — no real account, password or token is used).
 *
 *   npm run dev -- --host 127.0.0.1 --port 5191
 *   LV05_BASE=http://127.0.0.1:5191 node scripts/lv05-interview-ui.mjs
 *
 * Real backend integration is NOT covered here; that needs the Spring stack on :8080.
 */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const OUT = join('..', 'docs', 'tron-desktop-lv05', 'screenshots');
const BASE = process.env.LV05_BASE || 'http://127.0.0.1:5191';
mkdirSync(OUT, { recursive: true });

const user = {
  id: 42,
  email: 'owner@example.test',
  displayName: 'Nimal Perera',
  role: 'USER',
};

const INSTRUCTIONS =
  'Ask me about Java, Spring Boot, databases, teamwork and problem-solving. Ask follow-up questions based on my answers.';

async function mockApi(page, { lang = 'en', requests }) {
  await page.addInitScript((l) => {
    localStorage.setItem('tron_selected_ai_pool', 'BALANCED');
    localStorage.setItem('tron_selected_language', l);
    localStorage.setItem('tron_language', l);
    localStorage.setItem('tron_ui_language', l);
  }, lang);

  await page.route('**/*', async (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());

    if (pathname.startsWith('/api/') && request.method() === 'POST' && pathname.endsWith('/interviews/start')) {
      requests.push(JSON.parse(request.postData() || '{}'));
      return route.fulfill({
        json: {
          interviewId: 'lv05-mock-interview',
          config: { ...requests[requests.length - 1], aiProfile: 'SMART' },
          questions: Array.from({ length: 10 }, (_, index) => ({
            id: `q-${index + 1}`,
            questionNumber: index + 1,
            totalQuestions: 10,
            category: 'Self-Introduction',
            categoryJa: '自己紹介',
            textJa:
              index === 0
                ? '本日はお越しいただきありがとうございます。まずは自己紹介をお願いします。'
                : `質問 ${index + 1}: これまでのご経験について教えてください。`,
            difficulty: 'PROFESSIONAL',
          })),
          currentQuestionIndex: 0,
          transcript: [
            {
              id: 'ai-1',
              sender: 'ai',
              text: '本日はお越しいただきありがとうございます。まずは自己紹介をお願いします。',
              timestamp: '10:00',
            },
          ],
          dailyLimit: 3,
          remainingSessions: 2,
        },
      });
    }

    if (!pathname.startsWith('/api/')) {
      if (pathname === '/health/ready' || pathname === '/health') {
        return route.fulfill({
          json: { status: 'ready', database: 'reachable', storage: 'reachable' },
        });
      }
      return route.continue();
    }

    switch (pathname) {
      case '/api/v1/auth/refresh':
      case '/api/v1/auth/me':
      case '/api/v1/users/me':
        return route.fulfill({ json: pathname.endsWith('refresh')
          ? { accessToken: 'lv05-fixture', expiresIn: 900, user }
          : user });
      case '/api/v1/users/me/settings':
        return route.fulfill({ json: { preferredLanguage: lang, preferredAiProfile: 'BALANCED' } });
      case '/api/v1/ai/modes':
        return route.fulfill({
          json: {
            fastAvailable: true,
            smartAvailable: true,
            cloudAvailable: true,
            ultraAvailable: true,
            ultraEnabled: true,
            dailyUltraCredits: 5,
            gtxFastModeEnabled: false,
          },
        });
      case '/api/v1/ai/pools':
      case '/api/v1/ai-profiles':
        return route.fulfill({
          json: {
            pools: [
              { id: 'QUICK', available: true },
              { id: 'BALANCED', available: true },
              { id: 'DEEP', available: true },
            ],
            profiles: [],
            defaultProfile: 'BALANCED',
          },
        });
      case '/api/v1/ai/usage':
        return route.fulfill({ json: { dailyLimit: 5, remaining: 3, utcDay: '2026-12-03' } });
      case '/api/v1/chat/sessions':
        return route.fulfill({ json: [] });
      case '/api/v1/chat/usage':
        return route.fulfill({ json: { dailyLimit: 20, remaining: 14 } });
      case '/api/v1/interviews/quota':
        return route.fulfill({
          json: { dailyLimit: 3, used: 0, remainingSessions: 3, resetAt: '2026-12-04T00:00:00Z' },
        });
      case '/api/v1/cv':
        return route.fulfill({
          json: [
            {
              id: 7,
              filename: 'Nimal_Perera_CV_2026.pdf',
              sizeBytes: 248832,
              status: 'VERIFIED',
            },
          ],
        });
      case '/api/v1/cv/templates':
        return route.fulfill({ json: { templates: [{ id: 'standard', name: 'Standard Rirekisho' }] } });
      default:
        return route.fulfill({ json: {} });
    }
  });
}

async function installMediaMocks(page) {
  await page.addInitScript(() => {
    class MockAudio {
      constructor(src = '') {
        this.src = src;
      }
      pause() {}
      async play() {
        setTimeout(() => this.onended?.(), 60);
      }
    }
    window.Audio = MockAudio;

    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: { cancel: () => {}, speak: (utterance) => setTimeout(() => utterance.onend?.(), 40) },
    });
    window.SpeechSynthesisUtterance = class {
      constructor(text) {
        this.text = text;
        this.lang = 'ja-JP';
        this.rate = 1;
      }
    };

    class MockMediaRecorder {
      static isTypeSupported() {
        return true;
      }
      constructor() {
        this.state = 'inactive';
        this.mimeType = 'audio/webm;codecs=opus';
      }
      start() {
        this.state = 'recording';
      }
      requestData() {}
      stop() {
        this.state = 'inactive';
        this.ondataavailable?.({ data: new Blob([new Uint8Array(64)], { type: this.mimeType }) });
        setTimeout(() => this.onstop?.(), 10);
      }
    }
    window.MediaRecorder = MockMediaRecorder;

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: async () => ({
          getTracks: () => [{ stop() {}, enabled: true }],
          getAudioTracks: () => [{ stop() {}, enabled: true }],
        }),
      },
    });

    class MockAudioContext {
      constructor() {
        this.state = 'running';
        this.sampleRate = 48000;
        this.destination = {};
      }
      async resume() {}
      async close() {
        this.state = 'closed';
      }
      createMediaStreamSource() {
        return { connect: () => {} };
      }
      createAnalyser() {
        return { fftSize: 64, frequencyBinCount: 32, getByteFrequencyData: (arr) => arr.fill(4) };
      }
    }
    window.AudioContext = MockAudioContext;
  });
}

async function openPage(browser, { viewport = { width: 1440, height: 900 }, lang = 'en' } = {}) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const requests = [];
  await mockApi(page, { lang, requests });
  await installMediaMocks(page);
  return { context, page, requests };
}

async function assertNoOverflow(page, label) {
  const overflow = await page.evaluate(
    () => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth
  );
  assert.ok(overflow <= 1, `${label}: horizontal overflow of ${overflow}px`);
  return overflow;
}

async function shot(page, name, label) {
  await page.waitForTimeout(250);
  await page.screenshot({ path: join(OUT, name) });
  const overflow = await assertNoOverflow(page, label || name);
  console.log(`  saved ${name} (horizontal overflow ${overflow}px)`);
}

const binary = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch());
console.log('LV-05 UI check against', BASE);

try {
  /* ------------------------------------------------------------------ LANDING */
  {
    const { context, page } = await openPage(binary, { lang: 'en' });
    await page.goto(`${BASE}/career/interview`, { waitUntil: 'networkidle' });
    await page.getByTestId('interview-landing').waitFor({ timeout: 30000 });

    const body = (await page.locator('body').innerText()).toLowerCase();
    assert.ok(body.includes('ai interview practice'), 'Landing heading missing');
    assert.ok(body.includes('how to get started'), 'English guide title missing');
    assert.ok(!body.includes('where should your journey begin'), 'Promotional heading still present');
    assert.ok(!body.includes('ask tron ai anything about japanese interviews'), 'Chat composer still present');
    assert.equal(await page.locator('[data-testid="interview-landing"] ol li').count(), 5, 'Guide must have five steps');
    assert.equal(await page.getByTestId('interview-start-btn').count(), 1, 'Exactly one Start button expected');

    await shot(page, '02-interview-landing-en.png', 'interview landing EN');

    await page.setViewportSize({ width: 1280, height: 800 });
    await shot(page, '26-interview-landing-1280x800.png', 'interview landing 1280');
    await page.setViewportSize({ width: 1920, height: 1080 });
    await shot(page, '27-interview-landing-1920x1080.png', 'interview landing 1920');
    await context.close();
  }

  {
    const { context, page } = await openPage(binary, { lang: 'ja' });
    await page.goto(`${BASE}/career/interview`, { waitUntil: 'networkidle' });
    await page.getByTestId('interview-landing').waitFor({ timeout: 30000 });
    const body = await page.locator('body').innerText();
    assert.ok(body.includes('AI面接練習'), 'Japanese landing heading missing');
    assert.ok(body.includes('面接練習の始め方'), 'Japanese guide title missing');
    assert.ok(body.includes('面接練習を開始'), 'Japanese start button missing');
    await shot(page, '03-interview-landing-ja.png', 'interview landing JA');
    await context.close();
  }

  /* ------------------------------------------------------------- WIZARD FLOW */
  {
    const { context, page, requests } = await openPage(binary, { lang: 'en' });
    await page.goto(`${BASE}/career/interview/setup`, { waitUntil: 'networkidle' });
    await page.getByTestId('interview-wizard').waitFor({ timeout: 30000 });

    // Required-field validation blocks advancement.
    await page.getByTestId('wizard-next-btn').click();
    const alert = page.getByRole('alert');
    await alert.waitFor({ timeout: 5000 });
    assert.match(await alert.innerText(), /select an industry/i, 'Industry validation message expected');
    assert.equal(await page.getByTestId('wizard-step-1').count(), 1, 'Validation must keep step 1 open');
    await shot(page, '04-step-01-career.png', 'wizard step 1');

    // Industry drives the job position list.
    await page.selectOption('[data-testid="industry-select"]', 'it-software');
    const positions = await page.locator('[data-testid="position-select"] option').allInnerTexts();
    assert.ok(positions.includes('Backend Engineer'), 'Backend Engineer must be offered');
    assert.ok(positions.includes('Software Engineer'), 'Software Engineer must be offered');
    assert.ok(!positions.includes('Data Scientist'), 'Positions must depend on the industry');
    await shot(page, '05-industry-dropdown.png', 'industry selected');

    await page.selectOption('[data-testid="position-select"]', 'Backend Engineer');
    assert.equal(await page.getByTestId('company-name-input').inputValue(), '', 'Company must stay empty by default');
    await shot(page, '06-job-position-dropdown.png', 'position selected');

    // Custom job position.
    await page.selectOption('[data-testid="position-select"]', 'custom');
    await page.getByTestId('custom-position-input').fill('Platform Reliability Engineer');
    await shot(page, '07-custom-job-position.png', 'custom position');

    // Custom industry keeps both free-text fields available.
    await page.selectOption('[data-testid="industry-select"]', 'other');
    await page.getByTestId('custom-industry-input').fill('Game development');
    await page.getByTestId('custom-position-input').fill('Gameplay Engineer');
    assert.equal(await page.getByTestId('custom-industry-input').inputValue(), 'Game development');
    await page.getByTestId('interview-wizard').screenshot({ path: join(OUT, '28-custom-industry.png') });
    console.log('  saved 28-custom-industry.png');

    // Back to the catalogue selection used for the real request.
    await page.selectOption('[data-testid="industry-select"]', 'it-software');
    await page.selectOption('[data-testid="position-select"]', 'Backend Engineer');

    // STEP 2 — instructions + CV, with state persistence across Back/Next.
    await page.getByTestId('wizard-next-btn').click();
    await page.getByTestId('wizard-step-2').waitFor();
    await page.getByTestId('instructions-input').fill(INSTRUCTIONS);
    await page.getByTestId('cv-none-option').click();
    await shot(page, '08-step-02-instructions.png', 'wizard step 2');

    await page.getByTestId('wizard-back-btn').click();
    await page.getByTestId('wizard-step-1').waitFor();
    assert.equal(
      await page.locator('[data-testid="industry-select"]').inputValue(),
      'it-software',
      'Industry must survive Back navigation'
    );
    await page.getByTestId('wizard-next-btn').click();
    await page.getByTestId('wizard-step-2').waitFor();
    assert.equal(
      await page.getByTestId('instructions-input').inputValue(),
      INSTRUCTIONS,
      'Instructions must survive Back/Next'
    );

    // STEP 3 — language, type, difficulty.
    await page.getByTestId('wizard-next-btn').click();
    await page.getByTestId('wizard-step-3').waitFor();
    await page.getByTestId('language-ja').click();
    await page.getByTestId('interview-type-technical').click();
    await page.getByTestId('difficulty-PROFESSIONAL').click();
    assert.equal(await page.getByTestId('language-ja').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.getByTestId('difficulty-PROFESSIONAL').getAttribute('aria-pressed'), 'true');
    await shot(page, '09-step-03-format.png', 'wizard step 3');

    // STEP 4 — answer method, voice control modes, question count.
    await page.getByTestId('wizard-next-btn').click();
    await page.getByTestId('wizard-step-4').waitFor();
    await page.getByTestId('answer-mode-text').click();
    await shot(page, '10-step-04-text.png', 'wizard step 4 (text)');

    await page.getByTestId('answer-mode-voice').click();
    await page.getByTestId('voice-control-auto').click();
    assert.equal(await page.getByTestId('voice-control-auto').getAttribute('aria-pressed'), 'true');
    await shot(page, '11-step-04-voice-auto.png', 'wizard step 4 (voice auto)');

    await page.getByTestId('voice-control-manual').click();
    await page.getByTestId('question-count-10').click();
    assert.equal(await page.getByTestId('question-count-10').getAttribute('aria-pressed'), 'true');
    await shot(page, '12-step-04-voice-manual.png', 'wizard step 4 (voice manual)');

    // STEP 5 — review uses real quota information and the chosen values.
    await page.getByTestId('wizard-next-btn').click();
    await page.getByTestId('wizard-step-5').waitFor();
    const summary = await page.getByTestId('wizard-step-5').innerText();
    for (const expected of [
      'IT & Software',
      'Backend Engineer',
      '日本語',
      'Technical',
      'Professional',
      'Voice',
      'Manual',
      '10 Questions',
      '3/3',
    ]) {
      assert.ok(summary.includes(expected), `Review summary missing "${expected}"`);
    }
    await shot(page, '13-step-05-review.png', 'wizard step 5');

    // Start — exactly one session creation, with the full request contract.
    await page.getByTestId('wizard-start-btn').click();
    await page.waitForURL(/interview\/room/, { timeout: 30000 });
    await page.locator('#interview-answer-input').waitFor({ timeout: 30000 });
    assert.equal(requests.length, 1, `Exactly one interview start request expected, got ${requests.length}`);
    const payload = requests[0];
    assert.equal(payload.industry, 'IT・ソフトウェア', 'Industry must follow the interview language');
    assert.equal(payload.jobPosition, 'バックエンドエンジニア', 'Position must follow the interview language');
    assert.equal(payload.companyName, '', 'Company must stay empty when not provided');
    assert.equal(payload.language, 'japanese', 'Interview language must be Japanese');
    assert.equal(payload.type, 'technical', 'Interview type must be Technical');
    assert.equal(payload.difficulty, 'PROFESSIONAL', 'Difficulty must be Professional');
    assert.equal(payload.answerMode, 'voice', 'Answer method must be Voice');
    assert.equal(payload.mode, 'manual', 'Control mode must be Manual');
    assert.equal(payload.questionCount, 10, 'Question count must be 10');
    assert.ok(payload.jobDescription.includes('Spring Boot'), 'Instructions must be sent to the backend');
    await shot(page, '14-interview-room.png', 'interview room');
    await context.close();
  }

  /* --------------------------------------------------------- JAPANESE WIZARD */
  {
    const { context, page } = await openPage(binary, { lang: 'ja' });
    await page.goto(`${BASE}/career/interview/setup`, { waitUntil: 'networkidle' });
    await page.getByTestId('interview-wizard').waitFor({ timeout: 30000 });
    const body = await page.locator('body').innerText();
    assert.ok(body.includes('AI面接の設定'), 'Japanese wizard title missing');
    assert.ok(body.includes('業界'), 'Japanese industry label missing');
    await page.selectOption('[data-testid="industry-select"]', 'it-software');
    await page.selectOption('[data-testid="position-select"]', 'Backend Engineer');
    await shot(page, '15-interview-setup-ja.png', 'wizard step 1 JA');

    await page.getByTestId('wizard-next-btn').click();
    await page.getByTestId('wizard-step-2').waitFor();
    const step2 = await page.locator('body').innerText();
    assert.ok(step2.includes('面接の希望内容（任意）'), 'Japanese instructions label missing');
    assert.ok(
      step2.includes('練習したい内容や質問してほしいことを入力してください。'),
      'Japanese instructions helper missing'
    );
    await context.close();
  }

  /* --------------------------------------- 1280 / 1920 interview setup layout */
  for (const [width, height, name] of [
    [1280, 800, '29-interview-setup-1280x800.png'],
    [1920, 1080, '30-interview-setup-1920x1080.png'],
  ]) {
    const { context, page } = await openPage(binary, { viewport: { width, height }, lang: 'en' });
    await page.goto(`${BASE}/career/interview/setup`, { waitUntil: 'networkidle' });
    await page.getByTestId('interview-wizard').waitFor({ timeout: 30000 });
    await page.selectOption('[data-testid="industry-select"]', 'it-software');
    await page.selectOption('[data-testid="position-select"]', 'Backend Engineer');
    await shot(page, name, name);
    await context.close();
  }

  /* ------------------------------------------------ AUTHENTICATION (guest state) */
  {
    const context = await binary.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    await page.addInitScript(() => {
      localStorage.setItem('tron_selected_language', 'en');
      localStorage.setItem('tron_language', 'en');
      localStorage.setItem('tron_ui_language', 'en');
    });
    await page.route('**/*', async (route) => {
      const { pathname } = new URL(route.request().url());
      if (!pathname.startsWith('/api/')) {
        if (pathname.startsWith('/health')) {
          return route.fulfill({ json: { status: 'ready', database: 'reachable' } });
        }
        return route.continue();
      }
      if (pathname.endsWith('/auth/providers')) {
        return route.fulfill({ json: { providers: ['PASSWORD'] } });
      }
      // Signed-out state: no session cookie and no access token.
      return route.fulfill({ status: 401, json: { detail: 'no session' } });
    });
    await page.goto(`${BASE}/auth?mode=signin`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    await shot(page, '17-authentication.png', 'authentication (guest)');
    await context.close();
  }

  /* ----------------------------------------------- FULL APPLICATION REGRESSION */
  {
    const { context, page } = await openPage(binary, { lang: 'en' });
    const pages = [
      ['/', '16-home.png'],
      ['/chat', '18-chat.png'],
      ['/voice', '20-voice.png'],
      ['/career/cv-builder', '21-cv-builder.png'],
      ['/profile', '22-profile.png'],
      ['/settings', '23-settings.png'],
      ['/help', '24-help.png'],
      ['/about', '25-about.png'],
    ];
    for (const [path, name] of pages) {
      await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' });
      await page.waitForTimeout(600);
      await shot(page, name, path);
    }

    // Chat with the shared AI experience selector open (white popup surface).
    await page.goto(`${BASE}/chat`, { waitUntil: 'networkidle' });
    const selector = page.locator('main button[aria-haspopup="listbox"]').first();
    if (await selector.count()) {
      await selector.click();
      await page.waitForTimeout(450);
    }
    await shot(page, '19-chat-ai-selector.png', 'chat AI selector');
    await context.close();
  }
} finally {
  await binary.close();
}

console.log(`\nLV-05 interview UI check passed. Screenshots: ${OUT}`);
