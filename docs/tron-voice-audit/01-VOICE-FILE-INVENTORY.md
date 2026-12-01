# Voice file inventory

The inventory contains **219 unique tracked text files**. Counts refer to targeted inspection at the depth relevant to voice, including contextual source, configuration, tests and release evidence. The repository-wide search covered capture, codecs, permissions, language, STT/TTS, player, provider, transport and deployment terms. Dependencies, generated output, bytecode, binary audio/screenshots and unrelated historical hits were excluded from the count.

| Layer | Count | Role |
|---|---:|---|
| Frontend runtime | 17 | Routes, auth gate, UI/state, browser recorder and playback, API |
| Spring runtime | 57 | HTTP, DTOs, language, session/data, AI, STT/TTS and clip storage |
| Optional voice workers | 9 | Faster Whisper and Supertonic |
| Configuration and deployment | 30 | Spring profiles, Vite/Vercel, host env templates, Compose/edge and workflows |
| Tests and diagnostics | 41 | Unit, mock integration, browser text flows and local provider drivers |
| Release evidence and runbooks | 65 | Previous verification and operating instructions |
| **Total** | **219** | |

## Active paths and older paths

- Active UI entry points are `/voice` and `/career/interview/setup` → `/career/interview/room`. `App.tsx` and `RequireAuth.tsx` guard both. `HistoryPage.tsx` can reopen an existing interview. A static SPA response on another URL establishes delivery of the shell only.
- `TronAudioRecorder` is shared. Each page implements its own analyser, VAD, turn controls and player. Browser speech synthesis is wired only in standalone mode. The application has no active Web Speech recognition, WebSocket voice stream or browser SSE audio stream. Gemini SSE ends at Spring.
- `InterviewRoomPage.stopAudioRecording` still calls the legacy-in-place standalone turn path for Manual preview. Interview Auto uses its dedicated endpoint. `submitAnswer` accepts an unused audio argument. `getVoiceNotice` has no call site and still describes the historical Japanese-only backend.
- The FastAPI full-app contract in `backend/docs/migration/` is historical. `backend/stt-worker` is a distinct optional FastAPI worker. Supertonic and VOICEVOX are optional fallbacks. Sample scripts and archived WAVs are verification artifacts.
- The governing production files are `backend-production.yml`, `deploy/scripts/backend-production.py`, installed Compose and the host env file. The legacy full-stack workflow, local Vite proxy and Nginx examples provide context for alternate topologies.

## Tracked files inspected

### Frontend runtime

- `frontend/src/App.tsx`
- `frontend/src/components/auth/RequireAuth.tsx`
- `frontend/src/components/layout/Sidebar.tsx`
- `frontend/src/config/api.ts`
- `frontend/src/context/AppContext.tsx`
- `frontend/src/main.tsx`
- `frontend/src/pages/HistoryPage.tsx`
- `frontend/src/pages/InterviewRoomPage.tsx`
- `frontend/src/pages/InterviewSetupPage.tsx`
- `frontend/src/pages/SettingsPage.tsx`
- `frontend/src/pages/VoiceModePage.tsx`
- `frontend/src/services/api.ts`
- `frontend/src/services/httpClient.ts`
- `frontend/src/types/interview.ts`
- `frontend/src/utils/audioRecorder.ts`
- `frontend/src/utils/browserSpeechFallback.ts`
- `frontend/src/utils/languageResolver.ts`

### Spring runtime

- `backend/backend-spring/src/main/java/com/tronai/ai/gateway/AiGateway.java`
- `backend/backend-spring/src/main/java/com/tronai/ai/gateway/AiGatewayProperties.java`
- `backend/backend-spring/src/main/java/com/tronai/ai/gateway/credential/AiGatewaySecretsBootstrap.java`
- `backend/backend-spring/src/main/java/com/tronai/ai/profile/AiProfileResolver.java`
- `backend/backend-spring/src/main/java/com/tronai/auth/AuthController.java`
- `backend/backend-spring/src/main/java/com/tronai/auth/JwtAuthenticationFilter.java`
- `backend/backend-spring/src/main/java/com/tronai/chat/LanguageService.java`
- `backend/backend-spring/src/main/java/com/tronai/config/CorsConfig.java`
- `backend/backend-spring/src/main/java/com/tronai/config/SecurityConfig.java`
- `backend/backend-spring/src/main/java/com/tronai/error/GlobalExceptionHandler.java`
- `backend/backend-spring/src/main/java/com/tronai/hybrid/HybridRoutingService.java`
- `backend/backend-spring/src/main/java/com/tronai/interview/InterviewController.java`
- `backend/backend-spring/src/main/java/com/tronai/interview/InterviewRateLimitGuard.java`
- `backend/backend-spring/src/main/java/com/tronai/interview/dto/InterviewAnswerResponse.java`
- `backend/backend-spring/src/main/java/com/tronai/interview/dto/InterviewConfigDto.java`
- `backend/backend-spring/src/main/java/com/tronai/interview/dto/InterviewDetailDto.java`
- `backend/backend-spring/src/main/java/com/tronai/interview/dto/InterviewStartResponse.java`
- `backend/backend-spring/src/main/java/com/tronai/interview/engine/InterviewTurnEngine.java`
- `backend/backend-spring/src/main/java/com/tronai/interview/generator/InterviewQuestionGenerator.java`
- `backend/backend-spring/src/main/java/com/tronai/interview/service/InterviewService.java`
- `backend/backend-spring/src/main/java/com/tronai/interview/session/InterviewSession.java`
- `backend/backend-spring/src/main/java/com/tronai/interview/session/InterviewSessionManager.java`
- `backend/backend-spring/src/main/java/com/tronai/language/ExperienceLanguage.java`
- `backend/backend-spring/src/main/java/com/tronai/stt/GroqWhisperSpeechToTextProvider.java`
- `backend/backend-spring/src/main/java/com/tronai/stt/RemoteWhisperSpeechToTextProvider.java`
- `backend/backend-spring/src/main/java/com/tronai/stt/RoutingSpeechToTextProvider.java`
- `backend/backend-spring/src/main/java/com/tronai/stt/SpeechToTextProvider.java`
- `backend/backend-spring/src/main/java/com/tronai/stt/SttProperties.java`
- `backend/backend-spring/src/main/java/com/tronai/stt/SttTranscriptionResult.java`
- `backend/backend-spring/src/main/java/com/tronai/tts/AudioStoreService.java`
- `backend/backend-spring/src/main/java/com/tronai/tts/ElevenLabsTextToSpeechProvider.java`
- `backend/backend-spring/src/main/java/com/tronai/tts/ElevenLabsTtsProperties.java`
- `backend/backend-spring/src/main/java/com/tronai/tts/GeminiTextToSpeechProvider.java`
- `backend/backend-spring/src/main/java/com/tronai/tts/GeminiTtsProperties.java`
- `backend/backend-spring/src/main/java/com/tronai/tts/GroqTextToSpeechProvider.java`
- `backend/backend-spring/src/main/java/com/tronai/tts/GroqTtsProperties.java`
- `backend/backend-spring/src/main/java/com/tronai/tts/MultilingualTtsProperties.java`
- `backend/backend-spring/src/main/java/com/tronai/tts/MultilingualTtsProvider.java`
- `backend/backend-spring/src/main/java/com/tronai/tts/RoboticVoiceProcessor.java`
- `backend/backend-spring/src/main/java/com/tronai/tts/SpeechLanguageCapability.java`
- `backend/backend-spring/src/main/java/com/tronai/tts/SpeechSynthesisRouter.java`
- `backend/backend-spring/src/main/java/com/tronai/tts/SupertonicTextToSpeechProvider.java`
- `backend/backend-spring/src/main/java/com/tronai/tts/SynthesisOutcome.java`
- `backend/backend-spring/src/main/java/com/tronai/tts/TextToSpeechProvider.java`
- `backend/backend-spring/src/main/java/com/tronai/tts/TtsProperties.java`
- `backend/backend-spring/src/main/java/com/tronai/tts/VoicevoxTextToSpeechProvider.java`
- `backend/backend-spring/src/main/java/com/tronai/tts/WavAudioSupport.java`
- `backend/backend-spring/src/main/java/com/tronai/voice/VoiceController.java`
- `backend/backend-spring/src/main/java/com/tronai/voice/VoiceException.java`
- `backend/backend-spring/src/main/java/com/tronai/voice/VoiceProperties.java`
- `backend/backend-spring/src/main/java/com/tronai/voice/VoiceService.java`
- `backend/backend-spring/src/main/java/com/tronai/voice/VoiceSessionEntity.java`
- `backend/backend-spring/src/main/java/com/tronai/voice/VoiceSessionRepository.java`
- `backend/backend-spring/src/main/java/com/tronai/voice/dto/SpeakRequest.java`
- `backend/backend-spring/src/main/java/com/tronai/voice/dto/V1VoiceAnswerResponse.java`
- `backend/backend-spring/src/main/java/com/tronai/voice/dto/V1VoiceTurnResponse.java`
- `backend/backend-spring/src/main/java/com/tronai/voice/dto/VoiceLatencyDto.java`

### Optional voice workers

- `backend/stt-worker/.env.example`
- `backend/stt-worker/STT_WORKER_README.md`
- `backend/stt-worker/app/config.py`
- `backend/stt-worker/app/errors.py`
- `backend/stt-worker/app/main.py`
- `backend/stt-worker/app/schemas.py`
- `backend/stt-worker/app/transcriber.py`
- `backend/stt-worker/requirements.txt`
- `tools/supertonic_m5.py`

### Configuration and deployment

- `.env.example`
- `.github/workflows/backend-production.yml`
- `.github/workflows/ci.yml`
- `.github/workflows/deploy-production.yml`
- `backend/backend-spring/.env.example`
- `backend/backend-spring/Dockerfile`
- `backend/backend-spring/src/main/resources/application-local.yml`
- `backend/backend-spring/src/main/resources/application-prod.yml`
- `backend/backend-spring/src/main/resources/application.yml`
- `deploy/.env.example`
- `deploy/cloudflare/ingress.example.yml`
- `deploy/compose.prod.yml`
- `deploy/nginx/private.conf`
- `deploy/nginx/tron-ai.conf`
- `deploy/runtime.env.example`
- `deploy/scripts/backend-production.py`
- `deploy/ubuntu/cloudflare/config.example.yml`
- `deploy/ubuntu/config/tron-ai-stt.env.example`
- `deploy/ubuntu/config/tron-ai.env.example`
- `deploy/ubuntu/nginx/tron-ai-api.conf`
- `deploy/ubuntu/systemd/tron-ai-core.service`
- `deploy/ubuntu/systemd/tron-ai-stt.service`
- `docker-compose.yml`
- `frontend/.env.example`
- `frontend/vercel.json`
- `frontend/vite.config.ts`
- `run.cmd`
- `scripts/Start-Tron.ps1`
- `scripts/Verify-Tron.ps1`
- `scripts/tron-local.env.ps1`

### Tests and diagnostics

- `backend/backend-spring/src/test/java/com/tronai/interview/InterviewEndpointTest.java`
- `backend/backend-spring/src/test/java/com/tronai/interview/InterviewQuestionGeneratorTest.java`
- `backend/backend-spring/src/test/java/com/tronai/interview/InterviewTurnEngineTest.java`
- `backend/backend-spring/src/test/java/com/tronai/interview/InterviewVoiceAnswerTest.java`
- `backend/backend-spring/src/test/java/com/tronai/interview/session/InterviewSessionManagerEngineStateTest.java`
- `backend/backend-spring/src/test/java/com/tronai/language/ExperienceLanguageTest.java`
- `backend/backend-spring/src/test/java/com/tronai/stt/GroqWhisperSpeechToTextProviderTest.java`
- `backend/backend-spring/src/test/java/com/tronai/stt/RemoteWhisperSpeechToTextProviderTest.java`
- `backend/backend-spring/src/test/java/com/tronai/stt/RoutingSpeechToTextProviderTest.java`
- `backend/backend-spring/src/test/java/com/tronai/tts/AudioStoreServiceTest.java`
- `backend/backend-spring/src/test/java/com/tronai/tts/ElevenLabsTextToSpeechProviderTest.java`
- `backend/backend-spring/src/test/java/com/tronai/tts/GeminiTextToSpeechProviderTest.java`
- `backend/backend-spring/src/test/java/com/tronai/tts/GroqTextToSpeechProviderTest.java`
- `backend/backend-spring/src/test/java/com/tronai/tts/RoboticVoiceProcessorTest.java`
- `backend/backend-spring/src/test/java/com/tronai/tts/SpeechSynthesisRouterCloudTest.java`
- `backend/backend-spring/src/test/java/com/tronai/tts/SupertonicTextToSpeechProviderTest.java`
- `backend/backend-spring/src/test/java/com/tronai/tts/VoicevoxTextToSpeechProviderTest.java`
- `backend/backend-spring/src/test/java/com/tronai/voice/VoiceEndpointTest.java`
- `backend/backend-spring/src/test/java/com/tronai/voice/VoiceIntelligenceTest.java`
- `backend/backend-spring/src/test/resources/application-test.yml`
- `backend/stt-worker/tests/test_health.py`
- `backend/stt-worker/tests/test_transcribe.py`
- `deploy/tests/smoke_backend_production.py`
- `deploy/tests/smoke_compose.py`
- `frontend/e2e/auth-chat.spec.ts`
- `frontend/e2e/interview-practice.spec.ts`
- `frontend/playwright.config.ts`
- `frontend/playwright.live.config.ts`
- `frontend/scripts/live-api-smoke.mjs`
- `frontend/scripts/phase3-live-verify.mjs`
- `frontend/scripts/phase3-retry-502.mjs`
- `frontend/src/services/__tests__/authLifecycle.test.ts`
- `frontend/src/services/__tests__/refreshSingleFlight.test.ts`
- `scripts/live-interview-e2e.py`
- `scripts/live-provider-matrix.py`
- `scripts/live-voice-e2e.py`
- `scripts/live-voice-ja-e2e.py`
- `scripts/make-voice-sample.ps1`
- `scripts/v2-final-e2e-api.ps1`
- `tools/elevenlabs_voice_test.py`
- `tools/selected_voice_test.py`

### Release evidence and runbooks

- `backend/docs/migration/API_CONTRACT.md`
- `backend/docs/migration/ENDPOINT_MATRIX.md`
- `backend/docs/migration/SPRING_MIGRATION_CHECKLIST.md`
- `deploy/BACKEND_PRODUCTION_CD.md`
- `deploy/README.md`
- `deploy/ubuntu/docs/AI_NODE.md`
- `deploy/ubuntu/docs/CLOUDFLARE.md`
- `docs/AI_PROVIDER_CONFIGURATION.md`
- `docs/DEPLOYMENT.md`
- `docs/SUPERTONIC_M5_LOCAL.md`
- `docs/UBUNTU_PRODUCTION_DEPLOYMENT.md`
- `docs/tron-interview-complete/API-KEY-REQUIREMENTS.md`
- `docs/tron-interview-complete/FINAL-HANDOVER.md`
- `docs/tron-interview-complete/LV-01-HANDOVER.md`
- `docs/tron-interview-complete/LV-02-HANDOVER.md`
- `docs/tron-interview-complete/LV-03-HANDOVER.md`
- `docs/tron-interview-complete/LV-04-HANDOVER.md`
- `docs/tron-interview-complete/LV-05-HANDOVER.md`
- `docs/tron-interview-complete/LV-06-HANDOVER.md`
- `docs/tron-interview-complete/LV-07-HANDOVER.md`
- `docs/tron-interview-complete/LV-08-HANDOVER.md`
- `docs/tron-interview-complete/PROGRESS.md`
- `docs/tron-interview-complete/TEST-RESULTS.md`
- `docs/tron-interview-complete/evidence/LIVE-VERIFICATION-REPORT.md`
- `docs/tron-interview-complete/evidence/live-interview-e2e.json`
- `docs/tron-interview-complete/evidence/live-provider-matrix.json`
- `docs/tron-interview-complete/evidence/live-voice-e2e.json`
- `docs/tron-interview-complete/evidence/lv08-frontend-build.txt`
- `docs/tron-interview-complete/evidence/lv08-full-backend-suite.txt`
- `docs/tron-interview-complete/evidence/lv08-interview-focused.txt`
- `docs/tron-interview-release/FINAL-HANDOVER.md`
- `docs/tron-interview-release/FINAL-TEST-RESULTS.md`
- `docs/tron-interview-release/MIGRATION-VERIFICATION.md`
- `docs/tron-interview-release/PRODUCTION-CONFIGURATION.md`
- `docs/tron-interview-release/RELEASE-CHECKLIST.md`
- `docs/tron-interview-release/ROLLBACK-PLAN.md`
- `docs/tron-interview-release/SECURITY-REVIEW.md`
- `docs/tron-interview-release/evidence/live-groq-json-mode.json`
- `docs/tron-interview-release/evidence/live-interview-e2e-remaining.json`
- `docs/tron-interview-release/evidence/live-voice-ja-e2e.json`
- `docs/tron-next/DECISIONS-PENDING.md`
- `docs/tron-next/FINAL-HANDOVER.md`
- `docs/tron-next/PROGRESS.md`
- `docs/tron-next/RELEASE-CHECKLIST.md`
- `docs/tron-next/evidence/01-baseline.txt`
- `docs/tron-next/evidence/02-focused-tests.txt`
- `docs/tron-next/evidence/05-full-suite-before-quota-fix.txt`
- `docs/tron-next/evidence/06-full-suite.txt`
- `docs/tron-next/evidence/07-security-review.md`
- `docs/tron-next/handover/00-HANDOVER.md`
- `docs/tron-next/handover/01-HANDOVER.md`
- `docs/tron-next/handover/02-HANDOVER.md`
- `docs/tron-next/handover/03-HANDOVER.md`
- `docs/tron-next/handover/04-HANDOVER.md`
- `docs/tron-next/handover/06-HANDOVER.md`
- `docs/tron-production-release/CI-CD-RESULTS.md`
- `docs/tron-production-release/DATABASE-STATUS.md`
- `docs/tron-production-release/FINAL-HANDOVER.md`
- `docs/tron-production-release/FINAL-RELEASE-REPORT.md`
- `docs/tron-production-release/OWNER-MOBILE-TEST-CHECKLIST.md`
- `docs/tron-production-release/PRODUCTION-VERIFICATION.md`
- `docs/tron-production-release/UI-FIX-REPORT.md`
- `voice-samples/approved-algenib-robotic/README.md`
- `voice-samples/elevenlabs-tests/test-report.json`
- `voice-samples/selected-voice-tests/test-report.json`
