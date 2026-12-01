# Cursor implementation plan

## Mandatory changes

### C1 · P1 · Verify production providers and configuration

- **Bugs** V-07, V-14–V-16, V-21, V-23.
- **Files** `deploy/ubuntu/config/tron-ai.env.example`, `deploy/.env.example`, `deploy/runtime.env.example` and `backend/backend-spring/src/main/resources/application-prod.yml` if binding changes prove necessary. Verify the installed env through the existing operator channel.
- **Change** Record effective flags, key presence, selected model/voice, provider readiness and local URL reachability without emitting keys. Confirm Groq model access, Gemini opt-in and the effective Gemini key source. Establish which provider serves each language. Confirm the production application can reach the provider without changing the current deployment during diagnosis.
- **Configuration** When the established production path lacks Gemini, use the existing `TTS_GEMINI_ENABLED`, `TTS_GEMINI_MODEL`, `TTS_GEMINI_VOICE` and usable plain key/slot 1; verify `STT_GROQ_ENABLED`, `STT_GROQ_MODEL` and a usable `GROQ_API_KEY`. Keep optional worker URLs blank unless reachable from Spring. If Orpheus is retained, verify model terms before relying on it. Avoid enabling unused services.
- **Dependencies and tests** Start first. Proceed with code changes in parallel with operator verification. Regression A07 and production P01 must show known provider identities and EN/JA audible output. Validate both template/profile combinations.

### C2 · P1 · Unify voice turn routing and language

- **Bugs** V-01, V-02, V-10, V-12, V-17, V-19.
- **Files** `frontend/src/pages/VoiceModePage.tsx`, `frontend/src/pages/InterviewRoomPage.tsx`, `frontend/src/pages/InterviewSetupPage.tsx`, `frontend/src/services/api.ts` and `frontend/src/utils/languageResolver.ts`. Backend `voice/VoiceService.java`, `interview/InterviewController.java` and `interview/service/InterviewService.java` under the Spring package tree. Update affected DTO/TS types if the response changes.
- **Change** Normalize EN/JA per voice session, independent of UI language. Snapshot language and profile before capture. Standalone Manual needs a same-session Record Next action. Interview manual submit, mic stop, VAD and Enter need explicit turn semantics and exactly one interview progression. Preserve editable transcript preview with an interview-owned transcription-only operation that calls the same STT router, followed by one text submission. Direct record-and-submit can use the existing voice-answer route. Preserve text inputs/drafts. Store the returned interview ID in the room URL and enable playback on resume. For existing sessions, retain their supported locked language and require a new session to switch it.
- **Configuration** Use C1's active STT and TTS routes. No frontend origin change is indicated.
- **Dependencies and tests** Coordinate the capture contract with C3 and validation with C5. A01–A04 and A08 require one authoritative turn, unchanged text experience, history restored on refresh, and correct language/profile.

### C3 · P1 · Repair shared recorder and multipart contract

- **Bugs** V-03, V-04, V-08, V-11, V-13, V-17, V-22.
- **Files** `frontend/src/utils/audioRecorder.ts`, `frontend/src/services/api.ts`, both room/voice pages, `stt/GroqWhisperSpeechToTextProvider.java`, `stt/RemoteWhisperSpeechToTextProvider.java` and `backend/stt-worker/app/transcriber.py` only if the existing MP4/M4A allowlist needs expansion.
- **Change** Negotiate WebM/Opus or supported MP4/AAC, and preserve a valid WAV path. Return actual MIME, duration and matching filename from capture. Wait for final recorder data, then close resources exactly once. Treat unsupported recording and empty capture as actionable errors. Apply absolute duration and byte limits, and prevent delayed permission work from leaking tracks. Use gesture-safe audio initialization for VAD and strip only MIME parameters when deriving the extension.
- **Configuration** Align the user-visible cap with Spring multipart and the 4 MiB/60-second worker allowance when it can be selected. Keep Cloudflare/proxy limits under observation.
- **Dependencies and tests** Pair with C2 and C4. Regression A05/A06 and physical D01/D02 must verify bytes, final data, MIME/extension match, delivery to both providers, and no live tracks after cancellation.

### C4 · P1 · Share playback, interruptions and fallback

- **Bugs** V-05, V-06, V-08, V-12, V-13, V-15–V-20, V-22.
- **Files** Both voice pages, `frontend/src/services/api.ts`, `frontend/src/utils/browserSpeechFallback.ts`, and a shared frontend player utility or hook. Backend `interview/InterviewController.java`, `voice/dto/V1VoiceAnswerResponse.java` and relevant TS response interface if adding synthesis status.
- **Change** One active player with Play/Replay/Skip, one terminal callback, stable playback on user gesture, explicit blocked/failed status, and mic off during speech. Validate returned content or typed failure before playback. Reuse locale-matched browser fallback in both modes when available, with text/accessible status otherwise. Avoid an automatic repeat of the same provider cascade. Revoke owned Blob URLs. Make pause and mute affect actual resources and coordinate capture cancellation with C3.
- **Configuration** Use existing `audio_url` and HTTPS origin. Keep the current public short-lived clip contract intact unless a coordinated server/client change is justified.
- **Dependencies and tests** C1 and C2/C3 contracts. A06/A07, D02 and P01 cover real playback, denial/replay, silent/no-browser fallback, interruption, expiry/skip, overlap and one capture restart.

### C5 · P1 · Validate and bound server work

- **Bugs** V-09, V-14–V-18.
- **Files** Spring `voice/VoiceService.java`, `interview/InterviewController.java`, `interview/service/InterviewService.java`, `stt/RoutingSpeechToTextProvider.java`, `tts/SpeechSynthesisRouter.java`, `tts/AudioStoreService.java` and `tts/GeminiTextToSpeechProvider.java`. Adjust `error/GlobalExceptionHandler.java` only where typed voice statuses require it.
- **Change** Authorize owner and current turn before provider work. Serialize or safely deduplicate concurrent turns, end DB transactions before slow synthesis where practical and resync stale client state. Separate provider outages from bad input. Bound STT/AI/TTS together, expose result/failure stage and correct eviction on insertion. Validate SSE mode and consistent EN/JA TTS policy. Preserve readable text if synthesis fails. Declare what played through a typed result rather than presumed provider messages.
- **Configuration** Use a common total request budget approved against the real edge. Prefer tested cloud/worker failover over additional infrastructure.
- **Dependencies and tests** Align with C1, C2 and C4. A07/A08 validate outage, long calls, owner/current-turn policy, duplicate requests and clip capacity. Keep provider logs redacted.

### C6 · P3 · Clean up and establish a release gate

- **Bugs** V-19, V-20 and the release gaps described in report 07.
- **Files** The two voice pages, `frontend/src/utils/languageResolver.ts`, `frontend/src/services/api.ts`, relevant voice tests and a dedicated authenticated browser voice spec in `frontend/e2e/`. Update the current production mobile checklist and release runbook to reference the voice gate.
- **Change** Remove the unreachable notice and unused audio argument when callers are migrated. Align labels with actual language and player outcome. Add CI-safe fixture tests and an explicit authorized physical-device/production acceptance step.
- **Configuration** Run fixture tests without production credentials. Use approved QA accounts for the production read/write verification phase and report only redacted metadata.
- **Dependencies and tests** After C1–C5. Complete A01–A08, D01–D02 and P01 before closing the voice incident.

## Minimum edit set and deferred work

Begin with the two pages, shared recorder/API client, Spring voice/interview turn entry points, STT router/adapters, TTS router/clip store and canonical runtime template. Add a shared player. The current interview engine, AI gateway and provider integrations remain the basis of the fix. Evaluate persistent or shared audio storage only if running multiple backend instances or a longer replay requirement makes process-local clips insufficient. Consider streaming TTS to the browser only if measured latency after the bounded WAV flow warrants it.
