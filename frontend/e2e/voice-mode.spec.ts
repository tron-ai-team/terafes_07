import { test, expect, Page } from '@playwright/test';

/**
 * Automated Browser E2E Regression Suite for TRON AI Bilingual Voice System.
 *
 * Uses Playwright route interception and deterministic browser audio/media mocks so
 * desktop (1440x900) and mobile (390x844) voice flows run hermetically against Vite preview.
 */

// Minimal valid 44-byte RIFF WAV (plus 16 zero PCM samples = 76 bytes > MIN_RECORDING_BYTES)
function makeFakeWavBase64(): string {
  const bytes = new Uint8Array(76);
  const str = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) bytes[offset + i] = s.charCodeAt(i);
  };
  const view = new DataView(bytes.buffer);
  str(0, 'RIFF');
  view.setUint32(4, 68, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 16000, true);
  view.setUint32(28, 32000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  str(36, 'data');
  view.setUint32(40, 32, true);
  return Buffer.from(bytes).toString('base64');
}

const FAKE_WAV_BUFFER = Buffer.from(makeFakeWavBase64(), 'base64');

async function installAuthenticatedRoutes(
  page: Page,
  options?: {
    voiceTurns?: Array<{
      transcript: string;
      reply: string;
      language: string;
      audioUrl?: string;
      browserSpeechFallback?: boolean;
    }>;
    interviewLang?: 'en' | 'ja';
    interviewMode?: 'manual' | 'auto';
    interviewDifficulty?: string;
    transcribeTexts?: string[];
  }
) {
  const seen = {
    voiceTurns: [] as Array<{ language: string | null; aiProfile: string | null; sessionId: string | null; filename: string }>,
    transcribeCalls: 0,
    interviewAnswers: [] as Array<{ questionIndex: number; answerText: string }>,
    interviewStarts: 0,
    voiceAudioFetches: 0,
    speakCalls: 0,
  };

  let voiceIdx = 0;
  let transcribeIdx = 0;
  let storedInterviewLang = options?.interviewLang || 'en';
  let storedInterviewMode = options?.interviewMode || 'manual';
  let storedDifficulty = options?.interviewDifficulty || 'PROFESSIONAL';
  let currentQ = 0;

  await page.route('**/*', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;

    // Allow Vite static assets / SPA routes
    if (!path.startsWith('/api/') && !path.startsWith('/demo/') && !path.startsWith('/health')) {
      await route.continue();
      return;
    }

    if (path === '/health' || path === '/health/ready') {
      await route.fulfill({ json: { status: 'ok', stt: 'reachable' } });
      return;
    }

    if (path === '/api/v1/auth/refresh' || path === '/api/v1/auth/login') {
      await route.fulfill({
        json: {
          accessToken: 'e2e-jwt-token',
          tokenType: 'Bearer',
          expiresIn: 900,
          user: { id: 42, email: 'voice-e2e@tronai.tech', displayName: 'Voice Tester', role: 'USER' },
        },
      });
      return;
    }

    if (path === '/api/v1/auth/me') {
      await route.fulfill({
        json: { id: 42, email: 'voice-e2e@tronai.tech', displayName: 'Voice Tester', role: 'USER' },
      });
      return;
    }

    if (path === '/api/v1/users/me/settings') {
      await route.fulfill({ json: { preferredLanguage: 'en', preferredAiProfile: 'BALANCED' } });
      return;
    }

    if (path === '/api/v1/ai/modes') {
      await route.fulfill({
        json: { rtxSmartModeEnabled: true, gtxFastModeEnabled: true, smartAvailable: false, fastAvailable: false, cloudAvailable: true },
      });
      return;
    }

    if (path === '/api/v1/ai/pools' || path === '/api/v1/ai-profiles') {
      await route.fulfill({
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
      return;
    }

    if (path === '/api/v1/chat/sessions' || path === '/api/v1/cv' || path === '/api/v1/interviews' || path === '/api/v1/career-center/company-analyses') {
      await route.fulfill({ json: [] });
      return;
    }

    if (path === '/api/v1/interviews/quota') {
      await route.fulfill({ json: { dailyLimit: 3, used: 0, remainingSessions: 3, resetAt: '2026-12-02T00:00:00Z' } });
      return;
    }

    if (path === '/api/v1/voice/turn') {
      const post = req.postDataBuffer()?.toString('utf8') || '';
      const extractField = (name: string) => {
        const m = new RegExp(`name="${name}"\\r\\n\\r\\n([^\\r\\n]+)`).exec(post);
        return m ? m[1] : null;
      };
      const fileMatch = /name="file"; filename="([^"]+)"/.exec(post);
      seen.voiceTurns.push({
        language: extractField('language'),
        aiProfile: extractField('aiProfile'),
        sessionId: extractField('session_id'),
        filename: fileMatch ? fileMatch[1] : '',
      });
      const turns = options?.voiceTurns || [
        { transcript: 'Hello turn one', reply: 'Reply turn one', language: extractField('language') || 'en', audioUrl: '/api/v1/voice/audio/clip-1' },
        { transcript: 'Hello turn two', reply: 'Reply turn two', language: extractField('language') || 'en', audioUrl: '/api/v1/voice/audio/clip-2' },
      ];
      const item = turns[Math.min(voiceIdx++, turns.length - 1)];
      await route.fulfill({
        json: {
          sessionId: extractField('session_id') || 'voice-e2e-1',
          transcript: item.transcript,
          reply: item.reply,
          content: item.reply,
          language: item.language,
          audio_url: item.audioUrl ?? '/api/v1/voice/audio/clip-1',
          audioContentType: 'audio/wav',
          speechSupported: item.audioUrl !== '',
          browserSpeechFallback: Boolean(item.browserSpeechFallback),
          aiProfile: extractField('aiProfile') || 'BALANCED',
          ttsProvider: item.browserSpeechFallback ? 'browser' : 'gemini-algenib',
          locked: true,
          latency_ms: { stt: 220, llm: 450, tts: 380, total: 1050 },
        },
      });
      return;
    }

    if (path.startsWith('/api/v1/voice/audio/')) {
      seen.voiceAudioFetches += 1;
      await route.fulfill({
        status: 200,
        contentType: 'audio/wav',
        body: FAKE_WAV_BUFFER,
      });
      return;
    }

    if (path === '/demo/voice/speak') {
      seen.speakCalls += 1;
      await route.fulfill({
        status: 200,
        contentType: 'audio/wav',
        body: FAKE_WAV_BUFFER,
      });
      return;
    }

    if (path === '/api/v1/chat') {
      const body = req.postDataJSON() as { language?: string };
      await route.fulfill({
        json: {
          sessionId: 'fallback-chat-1',
          reply: body?.language === 'ja' ? 'テキストフォールバック応答です。' : 'Text fallback reply ready.',
          language: body?.language || 'en',
        },
      });
      return;
    }

    if (path === '/api/v1/interviews/start') {
      seen.interviewStarts += 1;
      const body = (req.postDataJSON() || {}) as { language?: string; mode?: string; difficulty?: string };
      storedInterviewLang = body.language?.startsWith('en') ? 'en' : 'ja';
      storedInterviewMode = body.mode === 'auto' ? 'auto' : 'manual';
      storedDifficulty = body.difficulty || storedDifficulty;
      currentQ = 0;
      const q1 =
        storedInterviewLang === 'en'
          ? 'Please introduce yourself and your engineering experience.'
          : 'まずは簡単に自己紹介と、これまでの開発経験をお願いいたします。';
      await route.fulfill({
        json: {
          interviewId: 'e2e-iv-100',
          remainingSessions: 2,
          config: {
            companyName: 'TRON Corp',
            jobPosition: 'Software Engineer',
            type: 'technical',
            difficulty: storedDifficulty,
            mode: storedInterviewMode,
            answerMode: 'voice',
            language: storedInterviewLang === 'en' ? 'english' : 'japanese',
            questionCount: 2,
          },
          questions: [
            { id: 'q-1', questionNumber: 1, totalQuestions: 2, textJa: q1 },
            { id: 'q-2', questionNumber: 2, totalQuestions: 2, textJa: '' },
          ],
          currentQuestionIndex: 0,
          transcript: [{ id: 'ai-1', sender: 'ai', text: q1, timestamp: '10:00' }],
        },
      });
      return;
    }

    if (path === '/api/v1/interviews/e2e-iv-100/resume' || path === '/api/v1/interviews/e2e-iv-100') {
      const q1 =
        storedInterviewLang === 'en'
          ? 'Please introduce yourself and your engineering experience.'
          : 'まずは簡単に自己紹介と、これまでの開発経験をお願いいたします。';
      await route.fulfill({
        json: {
          id: 'e2e-iv-100',
          language: storedInterviewLang,
          currentQuestionIndex: currentQ,
          questionCount: 2,
          finished: false,
          config: {
            companyName: 'TRON Corp',
            jobPosition: 'Software Engineer',
            type: 'technical',
            difficulty: storedDifficulty,
            mode: storedInterviewMode,
            answerMode: 'voice',
            language: storedInterviewLang === 'en' ? 'english' : 'japanese',
            questionCount: 2,
          },
          transcript: [{ id: 'ai-1', sender: 'ai', text: q1, timestamp: '10:00' }],
        },
      });
      return;
    }

    if (path === '/api/v1/interviews/e2e-iv-100/voice-transcribe') {
      seen.transcribeCalls += 1;
      const list = options?.transcribeTexts || [
        storedInterviewLang === 'en' ? 'I built Java microservices for three years.' : '3年間Javaでマイクロサービスを開発しました。',
      ];
      const text = list[Math.min(transcribeIdx++, list.length - 1)];
      await route.fulfill({
        json: {
          interviewId: 'e2e-iv-100',
          transcript: text,
          language: storedInterviewLang,
          latency_ms: { stt: 180, llm: 0, tts: 0, total: 180 },
        },
      });
      return;
    }

    if (path === '/api/v1/interviews/e2e-iv-100/answers') {
      const body = (req.postDataJSON() || {}) as { questionIndex: number; answerText: string };
      seen.interviewAnswers.push(body);
      currentQ += 1;
      const nextQ =
        storedInterviewLang === 'en'
          ? 'Tell me about a difficult production incident you resolved.'
          : 'これまで解決した最も難しい障害対応について教えてください。';
      await route.fulfill({
        json: {
          userMessage: { id: `u-${currentQ}`, sender: 'user', text: body.answerText, timestamp: '10:01' },
          aiFollowUpMessage: { id: `a-${currentQ}`, sender: 'ai', text: nextQ, timestamp: '10:01', isFollowUp: true },
          nextQuestionIndex: currentQ,
          isFinished: false,
        },
      });
      return;
    }

    if (path === '/api/v1/interviews/e2e-iv-100/voice-answer') {
      currentQ += 1;
      const nextQ =
        storedInterviewLang === 'en'
          ? 'How do you monitor API latency in production?'
          : '本番環境のAPIレイテンシをどのように監視していますか？';
      await route.fulfill({
        json: {
          interviewId: 'e2e-iv-100',
          transcript: storedInterviewLang === 'en' ? 'Voice auto answer one' : '自動音声回答です',
          nextQuestionText: nextQ,
          nextQuestionIndex: currentQ,
          isFinished: false,
          audio_url: '',
          audioContentType: 'audio/wav',
          speechSupported: false,
          browserSpeechFallback: true,
          ttsProvider: 'browser',
          latency_ms: { stt: 210, llm: 410, tts: 0, total: 620 },
        },
      });
      return;
    }

    await route.fulfill({ json: {} });
  });

  return seen;
}

async function installBrowserAudioAndMicMocks(
  page: Page,
  config?: {
    micErrorName?: 'NotAllowedError' | 'NotFoundError';
    autoplayBlocked?: boolean;
    simulateAutoSpeech?: boolean;
    preferredMime?: string;
  }
) {
  await page.addInitScript((cfg) => {
    const win = window as unknown as {
      __tronTracksStopped?: number;
      __tronAutoPlayCalls?: number;
      Audio: typeof Audio;
      MediaRecorder: typeof MediaRecorder;
    };
    win.__tronTracksStopped = 0;
    win.__tronAutoPlayCalls = 0;

    // Mock Audio so playback completes deterministically or triggers autoplay NotAllowedError
    let blockFirst = Boolean(cfg?.autoplayBlocked);
    class MockAudio {
      src: string;
      muted = false;
      currentTime = 0;
      preload = 'auto';
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      onplay: (() => void) | null = null;
      constructor(src = '') {
        this.src = src;
      }
      pause() {}
      async play() {
        win.__tronAutoPlayCalls = (win.__tronAutoPlayCalls || 0) + 1;
        if (blockFirst) {
          blockFirst = false;
          const err = new Error('play() failed because the user did not interact with the document first');
          err.name = 'NotAllowedError';
          throw err;
        }
        if (this.onplay) this.onplay();
        setTimeout(() => {
          if (this.onended) this.onended();
        }, 80);
      }
    }
    win.Audio = MockAudio as unknown as typeof Audio;

    // Mock SpeechSynthesis cleanly
    Object.defineProperty(window, 'speechSynthesis', {
      configurable: true,
      value: {
        cancel: () => {},
        speak: (utt: { onend?: () => void }) => {
          setTimeout(() => utt.onend?.(), 60);
        },
      },
    });
    (window as unknown as { SpeechSynthesisUtterance: unknown }).SpeechSynthesisUtterance = class {
      text: string;
      lang = 'en-US';
      rate = 1;
      onend?: () => void;
      onerror?: (ev: unknown) => void;
      constructor(text: string) {
        this.text = text;
      }
    };

    // Mock MediaRecorder + getUserMedia
    class MockMediaStreamTrack {
      enabled = true;
      stop() {
        win.__tronTracksStopped = (win.__tronTracksStopped || 0) + 1;
      }
    }
    class MockMediaStream {
      private tracks = [new MockMediaStreamTrack()];
      getTracks() {
        return this.tracks;
      }
      getAudioTracks() {
        return this.tracks;
      }
    }

    const mime = cfg?.preferredMime || 'audio/webm;codecs=opus';
    class MockMediaRecorder {
      static isTypeSupported(t: string) {
        if (cfg?.preferredMime) return t === cfg.preferredMime || t.startsWith(cfg.preferredMime.split(';')[0]);
        return t.includes('webm') || t.includes('mp4');
      }
      state: 'inactive' | 'recording' = 'inactive';
      mimeType: string;
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(_stream: MediaStream, opts?: { mimeType?: string }) {
        this.mimeType = opts?.mimeType || mime;
      }
      start() {
        this.state = 'recording';
      }
      requestData() {}
      stop() {
        this.state = 'inactive';
        const payload = new Uint8Array(128).fill(7);
        const blob = new Blob([payload], { type: this.mimeType });
        this.ondataavailable?.({ data: blob });
        setTimeout(() => this.onstop?.(), 10);
      }
    }
    win.MediaRecorder = MockMediaRecorder as unknown as typeof MediaRecorder;

    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: async () => {
          if (cfg?.micErrorName) {
            const e = new Error(cfg.micErrorName);
            e.name = cfg.micErrorName;
            throw e;
          }
          return new MockMediaStream();
        },
      },
    });

    // Deterministic AudioContext analyser energy for VAD Auto Mode tests
    let analyserTick = 0;
    class MockAudioContext {
      state: AudioContextState = 'running';
      sampleRate = 48000;
      destination = {};
      async resume() {}
      async close() {
        this.state = 'closed';
      }
      createMediaStreamSource() {
        return { connect: () => {} };
      }
      createAnalyser() {
        analyserTick = 0;
        return {
          fftSize: 64,
          frequencyBinCount: 32,
          getByteFrequencyData: (arr: Uint8Array) => {
            analyserTick += 1;
            if (!cfg?.simulateAutoSpeech) {
              arr.fill(4);
              return;
            }
            // Frames 1..42: quiet baseline (~4), 43..105: speech (~80 > 16), 106+: silence (~4)
            if (analyserTick >= 43 && analyserTick <= 105) {
              arr.fill(85);
            } else {
              arr.fill(4);
            }
          },
        };
      }
    }
    (window as unknown as { AudioContext: unknown }).AudioContext = MockAudioContext;
  }, config || {});
}

test.describe('TRON AI Bilingual Voice E2E (mocked audio/API)', () => {
  test('Standalone Voice English Manual supports repeated consecutive turns and replay', async ({ page }) => {
    await installBrowserAudioAndMicMocks(page, { preferredMime: 'audio/mp4' });
    const seen = await installAuthenticatedRoutes(page, {
      voiceTurns: [
        { transcript: 'First English question', reply: 'First English reply', language: 'en', audioUrl: '/api/v1/voice/audio/c1' },
        { transcript: 'Second English question', reply: 'Second English reply', language: 'en', audioUrl: '/api/v1/voice/audio/c2' },
      ],
    });

    await page.goto('/voice');
    await expect(page.getByTestId('voice-start-btn')).toBeVisible();

    await page.getByTestId('voice-lang-en').click();
    await page.getByTestId('voice-mode-manual').click();
    await page.getByTestId('voice-start-btn').click();

    // Turn 1
    await expect(page.getByTestId('voice-finish-btn')).toBeVisible();
    await page.getByTestId('voice-finish-btn').click();

    await expect(page.getByTestId('voice-captions')).toContainText('First English reply');
    await expect(page.getByTestId('voice-next-turn-btn')).toBeVisible();

    // Turn 2 (previously broken in V-02)
    await page.getByTestId('voice-next-turn-btn').click();
    await expect(page.getByTestId('voice-finish-btn')).toBeVisible();
    await page.getByTestId('voice-finish-btn').click();

    await expect(page.getByTestId('voice-captions')).toContainText('Second English reply');
    await expect(page.getByTestId('voice-next-turn-btn')).toBeVisible();

    expect(seen.voiceTurns.length).toBe(2);
    expect(seen.voiceTurns[0].language).toBe('en');
    expect(seen.voiceTurns[1].language).toBe('en');
    expect(seen.voiceTurns[0].sessionId).toBe(seen.voiceTurns[1].sessionId);
    expect(seen.voiceTurns[0].filename).toBe('mic.mp4');
    expect(seen.voiceTurns[0].aiProfile).toBe('BALANCED');
    expect(seen.voiceTurns[0].sessionId).toMatch(/^voice-[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i);

    // Replay reuses cached URL without firing another TTS/voice turn
    await page.getByTestId('voice-replay-btn').click();
    await expect(page.getByTestId('voice-next-turn-btn')).toBeVisible();
    expect(seen.voiceTurns.length).toBe(2);

    // End stops session cleanly and releases stream tracks
    await page.getByTestId('voice-end-btn').click();
    await expect(page.getByTestId('voice-start-btn')).toBeVisible();
    const stoppedCount = await page.evaluate(() => (window as unknown as { __tronTracksStopped: number }).__tronTracksStopped);
    expect(stoppedCount).toBeGreaterThanOrEqual(2);
  });

  test('Standalone Voice Autoplay blocked holds mic closed and recovers via Play/Skip', async ({ page }) => {
    await installBrowserAudioAndMicMocks(page, { autoplayBlocked: true });
    await installAuthenticatedRoutes(page, {
      voiceTurns: [
        { transcript: 'こんにちは', reply: 'こんにちは！ご質問をどうぞ。', language: 'ja', audioUrl: '/api/v1/voice/audio/j1' },
      ],
    });

    await page.goto('/voice');
    await page.getByTestId('voice-lang-ja').click();
    await page.getByTestId('voice-mode-auto').click();
    await page.getByTestId('voice-start-btn').click();

    await page.getByTestId('voice-finish-btn').click();
    await expect(page.getByTestId('voice-play-blocked-btn')).toBeVisible();
    await expect(page.getByTestId('voice-skip-audio-btn')).toBeVisible();

    // Mic must NOT be recording while autoplay is blocked
    await expect(page.getByTestId('voice-finish-btn')).toHaveCount(0);

    await page.getByTestId('voice-skip-audio-btn').click();
    await expect(page.getByTestId('voice-finish-btn')).toBeVisible();
  });

  test('Standalone Voice Mic Permission Denied shows recovery banner and text fallback speaks reply', async ({ page }) => {
    await installBrowserAudioAndMicMocks(page, { micErrorName: 'NotAllowedError' });
    const seen = await installAuthenticatedRoutes(page);

    await page.goto('/voice');
    await page.getByTestId('voice-lang-en').click();
    await page.getByTestId('voice-start-btn').click();

    await expect(page.getByTestId('voice-mic-error-banner')).toBeVisible();
    await expect(page.getByTestId('voice-text-fallback-input')).toBeVisible();

    await page.getByTestId('voice-text-fallback-input').fill('Explain clean architecture');
    await page.getByTestId('voice-text-fallback-input').press('Enter');

    await expect(page.getByTestId('voice-captions')).toContainText('Text fallback reply ready.');
    await expect.poll(() => seen.speakCalls).toBe(1);
  });

  test('Interview Practice English Manual uses STT-only voice-transcribe, persists interviewId, and resumes on refresh', async ({ page }) => {
    await installBrowserAudioAndMicMocks(page);
    const seen = await installAuthenticatedRoutes(page, {
      interviewLang: 'en',
      interviewMode: 'manual',
      interviewDifficulty: 'BOSS_BATTLE',
    });

    await page.goto('/career/interview/setup');
    await page.getByRole('button', { name: 'English', exact: true }).click();
    await page.getByRole('button', { name: /Boss/i }).click();
    await page.getByRole('button', { name: /Manual Mode/i }).click();
    await page.locator('main').getByRole('button', { name: /START INTERVIEW/i }).first().click();

    await expect(page).toHaveURL(/interviewId=e2e-iv-100/);
    await expect(page.getByTestId('interview-active-question')).toContainText('Please introduce yourself');

    // Record & Stop -> MUST call /voice-transcribe, NEVER /api/v1/voice/turn
    await page.getByTestId('interview-mic-btn').click();
    await page.getByTestId('interview-mic-btn').click();

    await expect(page.locator('#interview-answer-input')).toHaveValue('I built Java microservices for three years.');
    expect(seen.transcribeCalls).toBe(1);
    expect(seen.voiceTurns.length).toBe(0);

    // Submit answer once -> advances to Q2
    await page.locator('#interview-submit-btn').click();
    await expect(page.getByTestId('interview-active-question')).toContainText('difficult production incident');
    expect(seen.interviewAnswers.length).toBe(1);
    expect(seen.interviewStarts).toBe(1);

    // Browser reload MUST resume existing interviewId without starting a second session
    await page.reload();
    await expect(page).toHaveURL(/interviewId=e2e-iv-100/);
    await expect(page.getByTestId('interview-active-question')).toBeVisible();
    expect(seen.interviewStarts).toBe(1);

    // Check zero horizontal scroll overflow on viewport (critical on mobile-390!)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(2);
  });

  test('Interview Practice Auto Mode Japanese triggers browser fallback without breaking turn flow', async ({ page }) => {
    await installBrowserAudioAndMicMocks(page);
    const seen = await installAuthenticatedRoutes(page, {
      interviewLang: 'ja',
      interviewMode: 'auto',
    });

    await page.goto('/career/interview/setup');
    await page.getByRole('button', { name: '日本語', exact: true }).click();
    await page.getByRole('button', { name: /Auto Mode/i }).click();
    await page.locator('main').getByRole('button', { name: /START INTERVIEW/i }).first().click();

    await expect(page).toHaveURL(/interviewId=e2e-iv-100/);
    // Wait for Q1 audio to finish and Auto Mode mic to enter listening state
    await expect(page.getByTestId('interview-mic-btn')).toContainText('今すぐ送信');

    // Send voice answer via Auto button
    await page.getByTestId('interview-mic-btn').click();
    await expect(page.getByTestId('interview-active-question')).toContainText('APIレイテンシ');
    expect(seen.voiceTurns.length).toBe(0);
  });

  test('Standalone Voice Japanese Auto Mode completes two consecutive VAD turns and releases mic on navigation', async ({ page }) => {
    await installBrowserAudioAndMicMocks(page, { simulateAutoSpeech: true });
    const seen = await installAuthenticatedRoutes(page, {
      voiceTurns: [
        { transcript: 'こんにちは、一つ目の質問です。', reply: 'はい、どうぞ。', language: 'ja', audioUrl: '/api/v1/voice/audio/j-auto-1' },
        { transcript: '二つ目の質問です。', reply: '承知しました。', language: 'ja', audioUrl: '/api/v1/voice/audio/j-auto-2' },
      ],
    });

    await page.goto('/voice');
    await page.getByTestId('voice-lang-ja').click();
    await page.getByTestId('voice-mode-auto').click();
    await page.getByTestId('voice-start-btn').click();

    // Auto VAD submits turn 1, plays audio, reopens mic, and auto VAD submits turn 2
    await expect(page.getByTestId('voice-captions')).toContainText('はい、どうぞ。', { timeout: 15000 });
    await expect(page.getByTestId('voice-captions')).toContainText('承知しました。', { timeout: 15000 });

    expect(seen.voiceTurns.length).toBeGreaterThanOrEqual(2);
    expect(seen.voiceTurns[0].language).toBe('ja');
    expect(seen.voiceTurns[1].language).toBe('ja');
    expect(seen.voiceTurns[0].sessionId).toBe(seen.voiceTurns[1].sessionId);

    // Navigating away inside the SPA must trigger unmount cleanup and stop active media tracks
    await page.evaluate(() => {
      window.history.pushState({}, '', '/chat');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    await expect(page).toHaveURL(/\/chat$/);
    const stoppedCount = await page.evaluate(() => (window as unknown as { __tronTracksStopped: number }).__tronTracksStopped);
    expect(stoppedCount).toBeGreaterThanOrEqual(2);
  });

  test('Standalone Voice Missing Microphone shows device error and preserves text fallback', async ({ page }) => {
    await installBrowserAudioAndMicMocks(page, { micErrorName: 'NotFoundError' });
    await installAuthenticatedRoutes(page);

    await page.goto('/voice');
    await page.getByTestId('voice-lang-en').click();
    await page.getByTestId('voice-start-btn').click();

    await expect(page.getByTestId('voice-mic-error-banner')).toBeVisible();
    await expect(page.getByTestId('voice-text-fallback-input')).toBeVisible();
  });

  test('Interview Practice Japanese Manual submits ja transcription without standalone AI turn', async ({ page }) => {
    await installBrowserAudioAndMicMocks(page);
    const seen = await installAuthenticatedRoutes(page, {
      interviewLang: 'ja',
      interviewMode: 'manual',
    });

    await page.goto('/career/interview/setup');
    await page.getByRole('button', { name: '日本語', exact: true }).click();
    await page.getByRole('button', { name: /Manual Mode/i }).click();
    await page.locator('main').getByRole('button', { name: /START INTERVIEW/i }).first().click();

    await expect(page).toHaveURL(/interviewId=e2e-iv-100/);
    await page.getByTestId('interview-mic-btn').click();
    await page.getByTestId('interview-mic-btn').click();

    await expect(page.locator('#interview-answer-input')).toHaveValue('3年間Javaでマイクロサービスを開発しました。');
    expect(seen.transcribeCalls).toBe(1);
    expect(seen.voiceTurns.length).toBe(0);
  });
});
