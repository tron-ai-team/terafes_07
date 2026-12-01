# Voice bug register

Confirmed findings are deterministic source behaviour or observed HTTP results. The three suspected findings describe production mechanisms that still need runtime evidence. See the [production evidence](06-PRODUCTION-ROOT-CAUSE.md) for blocked and unverified checks.

| Evidence status | P0 | P1 | P2 | P3 | Total |
|---|---:|---:|---:|---:|---:|
| Confirmed | 0 | 9 | 9 | 2 | 20 |
| High-confidence suspected | 0 | 3 | 0 | 0 | 3 |

P0 denotes a system-wide or language-wide loss. The confirmed loss of Manual functionality and other major failure branches are rated P1. Paths are relative to the release root. See the [Cursor tasks](08-CURSOR-IMPLEMENTATION-PLAN.md) and [acceptance checks](09-FINAL-ACCEPTANCE-TESTS.md).

## V-01 · P1 · CONFIRMED

**Scope** Interview Manual and Auto Enter/Submit during capture, EN/JA

**Evidence** [frontend/src/pages/InterviewRoomPage.tsx](../../frontend/src/pages/InterviewRoomPage.tsx#L749) (749–801, 1056–1084, 1138–1147, 1461–1474 · stopAudioRecording and callers) · [frontend/src/services/api.ts](../../frontend/src/services/api.ts#L133) (133–143, 277–307 · submitAnswer and submitVoiceTurn) · [backend/backend-spring/src/main/java/com/tronai/voice/VoiceService.java](../../backend/backend-spring/src/main/java/com/tronai/voice/VoiceService.java#L187) (187–293 · handleVoiceTurn)

**Observed and root cause** Every Manual recording requests Japanese STT from the standalone conversation endpoint. It generates an unused standalone AI reply/audio before the transcript is separately submitted to the interview engine. English is given the wrong transcription hint.

**Expected and recommended correction** Use locked interview language and run interview progression once. If preserving editable preview, add an interview-scoped STT-only route.

**Dependencies and acceptance** C2 after C1/C3. Check mic stop and Enter/Submit in EN and JA across all difficulties, with one progression and zero standalone calls. A02–A04.

## V-02 · P1 · CONFIRMED

**Scope** Standalone Manual, EN/JA

**Evidence** [frontend/src/pages/VoiceModePage.tsx](../../frontend/src/pages/VoiceModePage.tsx#L474) (474–484, 533–575, 665–667, 831–940 · resumeAfterSpeech and controls)

**Observed and root cause** After reply or failure the page returns to idle with the session active. The active controls provide no next recording. Ending and restarting replaces the conversation ID.

**Expected and recommended correction** Expose next-turn recording under the same session. Keep Auto restart tied to player completion or explicit skip.

**Dependencies and acceptance** C2/C4. Three Manual turns per language including one retry, same ID and context. A01, A06.

## V-03 · P1 · CONFIRMED

**Scope** Both, EN/JA

**Evidence** [frontend/src/utils/audioRecorder.ts](../../frontend/src/utils/audioRecorder.ts#L62) (62–79, 145–149 · MIME negotiation) · [frontend/src/services/api.ts](../../frontend/src/services/api.ts#L253) (253–257, 283–286 · filename mapping) · [backend/backend-spring/src/main/java/com/tronai/stt/GroqWhisperSpeechToTextProvider.java](../../backend/backend-spring/src/main/java/com/tronai/stt/GroqWhisperSpeechToTextProvider.java#L63) (63–109 · cloud multipart) · [backend/backend-spring/src/main/java/com/tronai/stt/RemoteWhisperSpeechToTextProvider.java](../../backend/backend-spring/src/main/java/com/tronai/stt/RemoteWhisperSpeechToTextProvider.java#L57) (57–88 · local multipart) · [backend/stt-worker/app/transcriber.py](../../backend/stt-worker/app/transcriber.py#L133) (133–151, 200–236 · signatures)

**Observed and root cause** The default MediaRecorder can return MP4/AAC. Clients name every non-WebM blob WAV. Spring adapters rebuild file parts without explicitly preserving the incoming MIME. The local worker then expects a WAV signature and rejects MP4 bytes.

**Expected and recommended correction** Carry the negotiated MIME and matching extension end to end, including a supported MP4/M4A name. Validate unknown or empty capture before upload.

**Dependencies and acceptance** C3. Use genuine WebM/Opus, MP4/AAC and WAV with both endpoints and provider branches. A05, D01.

## V-04 · P1 · CONFIRMED

**Scope** Both, EN/JA

**Evidence** [frontend/src/utils/audioRecorder.ts](../../frontend/src/utils/audioRecorder.ts#L22) (22–81, 84–150, 157–166 · start, stop and release) · [frontend/src/pages/InterviewRoomPage.tsx](../../frontend/src/pages/InterviewRoomPage.tsx#L815) (815–845 · handleAutoTriggerSubmit) · [frontend/src/pages/VoiceModePage.tsx](../../frontend/src/pages/VoiceModePage.tsx#L445) (445–450 · handleFinishUtterance)

**Observed and root cause** Start can succeed after both capture branches fail. Stop builds the backup Blob without waiting for final data/stop. Interview Auto stops tracks first. PCM uses an unresumed/deprecated ScriptProcessor path and fixed 16 kHz metadata without checking the actual sample rate.

**Expected and recommended correction** Await recorder finalization before releasing tracks. Check nonempty capture, verify/resample PCM and distinguish capture readiness from VAD readiness.

**Dependencies and acceptance** C3. Cover final-chunk ordering, suspended or unsupported AudioContext, short speech and physical handsets. A05, D01–D02.

## V-05 · P1 · CONFIRMED

**Scope** Both, EN/JA

**Evidence** [frontend/src/pages/VoiceModePage.tsx](../../frontend/src/pages/VoiceModePage.tsx#L486) (486–525 · server audio and browser fallback) · [frontend/src/pages/InterviewRoomPage.tsx](../../frontend/src/pages/InterviewRoomPage.tsx#L194) (194–288, 320–372, 1401–1417 · players and opening retry)

**Observed and root cause** Standalone and interview follow-up can silently discard failed playback and reopen the microphone. The interview gesture retry covers the opening/direct branch, with no replay control for returned clips.

**Expected and recommended correction** Share explicit Play/Replay and Skip. Hold mic until playback finishes or user skips. Handle every terminal signal once with observable recovery.

**Dependencies and acceptance** C4 with C3. Force autoplay rejection and media error. Verify replay, quiet microphone and no overlap. A06, D02.

## V-06 · P1 · CONFIRMED

**Scope** Interview, EN/JA

**Evidence** [backend/backend-spring/src/main/java/com/tronai/interview/InterviewController.java](../../backend/backend-spring/src/main/java/com/tronai/interview/InterviewController.java#L138) (138–179 · follow-up synthesis) · [frontend/src/pages/InterviewRoomPage.tsx](../../frontend/src/pages/InterviewRoomPage.tsx#L187) (187–258, 931–936 · missing audio fallback) · [frontend/src/utils/browserSpeechFallback.ts](../../frontend/src/utils/browserSpeechFallback.ts#L16) (16–59 · only used by standalone)

**Observed and root cause** An empty follow-up audio URL triggers another call to the same TTS router. Interview never uses the existing browser synthesis fallback. When the same provider fails again the UI offers text and can resume capture.

**Expected and recommended correction** Distinguish synthesis failure from playback failure. Use explicit retry or locale-matched browser speech/text and avoid an identical automatic cascade.

**Dependencies and acceptance** C4 with C1/C2. Fail all server TTS and verify one attempt policy, preserved turn and text/browser recovery. A06–A07, D02.

## V-07 · P1 · CONFIRMED

**Scope** Production packaging, EN/JA

**Evidence** [backend/backend-spring/src/main/resources/application-prod.yml](../../backend/backend-spring/src/main/resources/application-prod.yml#L59) (59–104 · speech defaults) · [deploy/.env.example](../../deploy/.env.example#L61) (61–76 · voice template) · [deploy/ubuntu/config/tron-ai.env.example](../../deploy/ubuntu/config/tron-ai.env.example#L62) (62–71, 93–96 · host template) · [deploy/runtime.env.example](../../deploy/runtime.env.example#L29) (29–38 · runtime template) · [deploy/compose.prod.yml](../../deploy/compose.prod.yml#L87) (87–91 · env injection) · [backend/backend-spring/src/main/java/com/tronai/tts/GeminiTextToSpeechProvider.java](../../backend/backend-spring/src/main/java/com/tronai/tts/GeminiTextToSpeechProvider.java#L55) (55–68 · configuration gate)

**Observed and root cause** Gemini TTS defaults off and the production templates omit its opt-in. TTS resolves the plain Gemini key or numbered slot 1. Slots 2–4 alone can support chat while leaving TTS without a credential.

**Expected and recommended correction** Declare intended enablement in the host template and runbook. Privately check the effective flag and usable credential source. Keep the existing model and voice.

**Dependencies and acceptance** C1. Verify redacted settings and audible EN/JA TTS, including a valid slot-1-only configuration. A07, P01.

## V-08 · P1 · CONFIRMED

**Scope** Both, EN/JA

**Evidence** [frontend/src/pages/VoiceModePage.tsx](../../frontend/src/pages/VoiceModePage.tsx#L339) (339–370, 445–508, 534–615 · capture, reply and cleanup) · [frontend/src/pages/InterviewRoomPage.tsx](../../frontend/src/pages/InterviewRoomPage.tsx#L375) (375–481, 664–714, 863–869, 990–1049, 1087–1121 · room lifecycle)

**Observed and root cause** Pending permission can resolve after End/navigation and reacquire the mic. Standalone can apply a late reply or restart timer to a newer turn. Interview guards the late Auto submission, while capture startup and manual answer handling lack equivalent checks.

**Expected and recommended correction** Guard capture and player ownership with a turn/session generation. Release late streams and cancel or ignore stale requests, timers and callbacks.

**Dependencies and acceptance** C3/C4. End, navigate and switch modes during permission, upload and playback. Verify no live track, late UI or overlap. A06, D02.

## V-09 · P1 · CONFIRMED

**Scope** Spring voice session validation, EN/JA

**Evidence** [backend/backend-spring/src/main/java/com/tronai/voice/VoiceService.java](../../backend/backend-spring/src/main/java/com/tronai/voice/VoiceService.java#L134) (134–185, 205–216 · session authorization) · [backend/backend-spring/src/main/java/com/tronai/interview/InterviewController.java](../../backend/backend-spring/src/main/java/com/tronai/interview/InterviewController.java#L89) (89–135 · pre-STT flow) · [backend/backend-spring/src/main/java/com/tronai/interview/service/InterviewService.java](../../backend/backend-spring/src/main/java/com/tronai/interview/service/InterviewService.java#L282) (282–322 · progression validation)

**Observed and root cause** Source review shows standalone session reuse lacks a principal ownership guard. Interview validates owner/index inside progression after STT, so a rejected turn can already consume provider work.

**Expected and recommended correction** Bind standalone session and memory to the authorized principal. Require owned current interview turn before provider use. Handle existing rows explicitly.

**Dependencies and acceptance** C5. Add defensive unit/integration assertions for owner scope and early rejection with mocked providers, without any provider call or state change on rejection. A08.

## V-10 · P2 · CONFIRMED

**Scope** Standalone, EN/JA and unsupported locale handling

**Evidence** [frontend/src/pages/VoiceModePage.tsx](../../frontend/src/pages/VoiceModePage.tsx#L43) (43–55, 449–450, 579 · language/profile closure) · [frontend/src/utils/languageResolver.ts](../../frontend/src/utils/languageResolver.ts#L39) (39–75, 107–113 · locale set) · [backend/backend-spring/src/main/java/com/tronai/voice/VoiceService.java](../../backend/backend-spring/src/main/java/com/tronai/voice/VoiceService.java#L124) (124–132, 142–163 · lock)

**Observed and root cause** The turn callback reads selectedLanguage and selectedProfile outside its dependencies. Standalone derives its voice language from wider UI locale choices and the service accepts the shared set. Omitted inputs default to Japanese.

**Expected and recommended correction** Provide an EN/JA voice selection independent of UI locale. Normalize aliases and snapshot voice language/profile on Start. Handle unsupported inputs explicitly.

**Dependencies and acceptance** C2. Profile change before Start, locale change in-session, EN/JA aliases and unsupported voice locale checks. A01–A02.

## V-11 · P2 · CONFIRMED

**Scope** Both, EN/JA

**Evidence** [frontend/src/pages/VoiceModePage.tsx](../../frontend/src/pages/VoiceModePage.tsx#L197) (197–270, 334–358 · calibration and timer) · [frontend/src/pages/InterviewRoomPage.tsx](../../frontend/src/pages/InterviewRoomPage.tsx#L38) (38–43, 510–658 · interview VAD) · [backend/backend-spring/src/main/resources/application.yml](../../backend/backend-spring/src/main/resources/application.yml#L49) (49–54 · multipart caps) · [backend/stt-worker/app/config.py](../../backend/stt-worker/app/config.py#L29) (29–30 · worker caps)

**Observed and root cause** The time cap starts only after detected speech. Silence, failed analyser startup and Manual can leave capture running indefinitely. Upload can exceed the 60-second/4-MiB local worker limit or Spring limits.

**Expected and recommended correction** Start an absolute timer with capture and enforce bounded byte/duration limits. Keep manual send available if VAD fails.

**Dependencies and acceptance** C3. Silence, noise, slow/short speech, long Manual and 413 recovery. A05, D02.

## V-12 · P2 · CONFIRMED

**Scope** Interview refresh/resume, EN/JA

**Evidence** [frontend/src/pages/InterviewSetupPage.tsx](../../frontend/src/pages/InterviewSetupPage.tsx#L172) (172–210 · room navigation) · [frontend/src/pages/InterviewRoomPage.tsx](../../frontend/src/pages/InterviewRoomPage.tsx#L390) (390–448 · resume/init) · [frontend/src/pages/HistoryPage.tsx](../../frontend/src/pages/HistoryPage.tsx#L207) (207–224 · resume entry)

**Observed and root cause** A new room URL has no ID and reload can start a new quota-consuming interview. Existing resume restores text and returns ahead of playback/capture setup.

**Expected and recommended correction** Put the returned ID in the room URL. Restore voice options and make current-question playback and capture available without starting a new interview.

**Dependencies and acceptance** C2/C4. Refresh EN and JA and verify same ID, question, answer mode and quota, with continuation. A03, D02.

## V-13 · P2 · CONFIRMED

**Scope** Both, EN/JA

**Evidence** [frontend/src/pages/VoiceModePage.tsx](../../frontend/src/pages/VoiceModePage.tsx#L340) (340–357, 618–625 · mute) · [frontend/src/pages/InterviewRoomPage.tsx](../../frontend/src/pages/InterviewRoomPage.tsx#L170) (170–176, 483–493, 1315–1330, 1461–1523 · pause, mute and mic controls)

**Observed and root cause** Standalone mute affects one stream and is lost when a new stream starts. Interview pause toggles the clock, mute does not stop current playback, and the mic remains available during pending work.

**Expected and recommended correction** Make both controls authoritative for current and upcoming resources. Serialize capture, playback and submission with explicit interrupt/retry.

**Dependencies and acceptance** C3/C4. Verify tracks and player state after mute across turns, pause, skip and resume. A06, D02.

## V-14 · P2 · CONFIRMED

**Scope** Shared STT, EN/JA

**Evidence** [backend/backend-spring/src/main/java/com/tronai/stt/RoutingSpeechToTextProvider.java](../../backend/backend-spring/src/main/java/com/tronai/stt/RoutingSpeechToTextProvider.java#L35) (35–66 · transcribe) · [backend/backend-spring/src/main/java/com/tronai/stt/RemoteWhisperSpeechToTextProvider.java](../../backend/backend-spring/src/main/java/com/tronai/stt/RemoteWhisperSpeechToTextProvider.java#L125) (125–150 · availability)

**Observed and root cause** Local-first retries cloud on any VoiceException including permanent input errors. Cloud-first directly returns its failure, even with a configured healthy local worker.

**Expected and recommended correction** Fail over on transient provider errors within a deadline. Preserve typed permanent invalid/no-speech errors and allow configured failover in both directions.

**Dependencies and acceptance** C1/C5. Mock outage and permanent errors separately, with one bounded fallback only for the outage. A07.

## V-15 · P2 · CONFIRMED

**Scope** Shared/Interview TTS, EN/JA with JA-specific guard

**Evidence** [frontend/src/services/api.ts](../../frontend/src/services/api.ts#L314) (314–330 · direct text cap) · [backend/backend-spring/src/main/java/com/tronai/interview/InterviewController.java](../../backend/backend-spring/src/main/java/com/tronai/interview/InterviewController.java#L145) (145–165 · Japanese script guard) · [backend/backend-spring/src/main/java/com/tronai/tts/SpeechSynthesisRouter.java](../../backend/backend-spring/src/main/java/com/tronai/tts/SpeechSynthesisRouter.java#L55) (55–99, 105–159, 166–203 · routing and capability) · [backend/backend-spring/src/main/java/com/tronai/tts/GeminiTextToSpeechProvider.java](../../backend/backend-spring/src/main/java/com/tronai/tts/GeminiTextToSpeechProvider.java#L125) (125–180 · stream flag and parser)

**Observed and root cause** Direct TTS slices text at 399 characters. Interview Auto skips Japanese synthesis when text lacks Japanese script, including technical words/names. JA capability can skip the generic multilingual route. Gemini accepts stream=false but still parses SSE.

**Expected and recommended correction** Share speech policy and make text limits visible. Apply any required script constraint inside the VOICEVOX adapter, align capability with actual order, and validate SSE-only configuration or support the configured format.

**Dependencies and acceptance** C1/C4/C5. Long questions, JA technical terms, multilingual fallback and stream-mode validation. A04, A07.

## V-16 · P2 · CONFIRMED

**Scope** Both, EN/JA

**Evidence** [frontend/src/services/api.ts](../../frontend/src/services/api.ts#L248) (248–330 · voice calls) · [frontend/src/services/httpClient.ts](../../frontend/src/services/httpClient.ts#L230) (230–288 · apiFetch) · [backend/backend-spring/src/main/java/com/tronai/voice/VoiceService.java](../../backend/backend-spring/src/main/java/com/tronai/voice/VoiceService.java#L118) (118–122, 187–293 · synchronous transaction) · [backend/backend-spring/src/main/java/com/tronai/interview/InterviewController.java](../../backend/backend-spring/src/main/java/com/tronai/interview/InterviewController.java#L103) (103–169 · serial stages) · [backend/backend-spring/src/main/java/com/tronai/tts/GeminiTextToSpeechProvider.java](../../backend/backend-spring/src/main/java/com/tronai/tts/GeminiTextToSpeechProvider.java#L148) (148–181, 193–254 · buffered SSE)

**Observed and root cause** No voice-specific client cancellation or total request deadline bounds the serial stages. Standalone holds a transaction through network calls. Gemini SSE is buffered before returning WAV.

**Expected and recommended correction** Use a total deadline with stage budgets and client cancel/retry. Keep DB transactions short and return readable text if synthesis runs out of budget.

**Dependencies and acceptance** C4/C5. Stall each stage and verify bounded recovery and no duplicate committed interview answer. A06–A08.

## V-17 · P2 · CONFIRMED

**Scope** Both, EN/JA

**Evidence** [frontend/src/pages/VoiceModePage.tsx](../../frontend/src/pages/VoiceModePage.tsx#L359) (359–413, 547–575 · mic and turn errors) · [frontend/src/pages/InterviewRoomPage.tsx](../../frontend/src/pages/InterviewRoomPage.tsx#L705) (705–714, 938–969, 974–1049 · errors, conflict and draft) · [frontend/src/services/api.ts](../../frontend/src/services/api.ts#L264) (264–270, 302–326 · error mapping)

**Observed and root cause** Missing hardware and denied permission are conflated. Standalone reports Started even when mic startup failed and has no in-session text input. Interview conflict preserves a stale index and failed text submission clears the draft.

**Expected and recommended correction** Use typed errors and truthful mic state. Keep the draft, resync authoritative turn after conflict and give the standalone page an explicit text fallback or chat entry.

**Dependencies and acceptance** C2/C3/C4. Denied, absent, offline and 409 each recover without losing the draft or duplicating a turn. A06, A08, D02.

## V-18 · P2 · CONFIRMED

**Scope** Shared clips and interview playback, EN/JA

**Evidence** [backend/backend-spring/src/main/java/com/tronai/tts/AudioStoreService.java](../../backend/backend-spring/src/main/java/com/tronai/tts/AudioStoreService.java#L26) (26–70 · store/load/purge) · [backend/backend-spring/src/main/java/com/tronai/tts/TtsProperties.java](../../backend/backend-spring/src/main/java/com/tronai/tts/TtsProperties.java#L8) (8–15 · TTL/cap) · [frontend/src/pages/InterviewRoomPage.tsx](../../frontend/src/pages/InterviewRoomPage.tsx#L187) (187–216, 300–322, 1087–1121 · URL lifecycle) · [frontend/src/services/api.ts](../../frontend/src/services/api.ts#L329) (329–330 · object URL)

**Observed and root cause** In-memory clips can expire or be evicted and disappear on restart. Capacity is enforced before insertion, leaving one excess entry. Interview does not revoke its direct TTS Blob URLs.

**Expected and recommended correction** Enforce cap on insertion and provide controlled replay or visible fallback on expiry. Revoke owned Blob URLs on replace or dispose.

**Dependencies and acceptance** C4/C5. Simulate eviction/restart, replay and repeated binary TTS with bounded resources. A06–A08.

## V-19 · P3 · CONFIRMED

**Scope** Voice maintenance, EN/JA

**Evidence** [frontend/src/utils/languageResolver.ts](../../frontend/src/utils/languageResolver.ts#L116) (116–133 · unused getVoiceNotice) · [frontend/src/services/api.ts](../../frontend/src/services/api.ts#L133) (133–143 · unused audio argument) · [frontend/src/pages/InterviewRoomPage.tsx](../../frontend/src/pages/InterviewRoomPage.tsx#L736) (736–775, 828–834, 990–997 · retained answer blob)

**Observed and root cause** The Japanese-only notice has no caller. Interview text accepts an audio parameter with no wire effect. The pages duplicate capture and player lifecycle.

**Expected and recommended correction** Remove obsolete code after turn contracts converge, then share the capture/player lifecycle.

**Dependencies and acceptance** C2/C4/C6. Check consumers and regress both interview answer modes. A02–A04.

## V-20 · P3 · CONFIRMED

**Scope** Voice labels, EN/JA

**Evidence** [frontend/src/pages/InterviewRoomPage.tsx](../../frontend/src/pages/InterviewRoomPage.tsx#L181) (181–189, 690–703, 1497–1530 · provider/language labels) · [frontend/src/pages/VoiceModePage.tsx](../../frontend/src/pages/VoiceModePage.tsx#L527) (527–532, 979–1013 · playback status)

**Observed and root cause** Interview announces Gemini before selection, says Japanese while recording English and displays Japanese placeholders for English voice answers. Standalone can announce fallback even when no audio played.

**Expected and recommended correction** Localize according to selected language and actual capture/provider/playback status.

**Dependencies and acceptance** C4/C6. Check EN/JA status for server audio, browser audio, text and failure. A04, A06, D02.

## V-21 · P1 · HIGH-CONFIDENCE SUSPECTED

**Scope** Production TTS, EN/JA

**Evidence** [backend/backend-spring/src/main/resources/application-prod.yml](../../backend/backend-spring/src/main/resources/application-prod.yml#L67) (67–104 · Gemini opt-in) · [docs/tron-interview-release/RELEASE-CHECKLIST.md](../../docs/tron-interview-release/RELEASE-CHECKLIST.md#L23) (23–28 · historical opt-in) · [docs/tron-interview-complete/evidence/LIVE-VERIFICATION-REPORT.md](../../docs/tron-interview-complete/evidence/LIVE-VERIFICATION-REPORT.md#L98) (98–112 · historical provider result)

**Observed and root cause** If the installed env follows the templates, Gemini is skipped. English may fall through to the historically terms-gated Groq model. Japanese needs another configured server provider. Effective production settings and provider selection are unavailable.

**Expected and recommended correction** Check effective flag, credential source and selection. Enable the existing Gemini model/voice with an authorized usable credential if missing.

**Dependencies and acceptance** C1. Correlate redacted settings with authenticated EN/JA synthesis and audible output. A07, P01.

## V-22 · P1 · HIGH-CONFIDENCE SUSPECTED

**Scope** Production mobile capture/playback, EN/JA

**Evidence** [frontend/src/utils/audioRecorder.ts](../../frontend/src/utils/audioRecorder.ts#L38) (38–79, 84–149 · capture fallback) · [frontend/src/services/api.ts](../../frontend/src/services/api.ts#L253) (253–256, 283–286 · filename) · [frontend/src/pages/InterviewRoomPage.tsx](../../frontend/src/pages/InterviewRoomPage.tsx#L229) (229–249, 355–369 · play failure) · [frontend/src/pages/VoiceModePage.tsx](../../frontend/src/pages/VoiceModePage.tsx#L486) (486–508 · standalone playback)

**Observed and root cause** An iPhone with MP4 fallback or autoplay rejection encounters the confirmed branches above. No physical-device trace establishes which branch users actually hit. Other browsers may also reject playback.

**Expected and recommended correction** Capture negotiated MIME and play-error class on devices. Fix shared capture, player and replay.

**Dependencies and acceptance** C3/C4. Verify Android Chrome and iPhone Safari including a fresh session with blocked autoplay. D01–D02, P01.

## V-23 · P1 · HIGH-CONFIDENCE SUSPECTED

**Scope** Production STT dependency, EN/JA

**Evidence** [backend/backend-spring/src/main/resources/application-prod.yml](../../backend/backend-spring/src/main/resources/application-prod.yml#L59) (59–65 · worker/cloud defaults) · [deploy/compose.prod.yml](../../deploy/compose.prod.yml#L84) (84–125 · container topology) · [deploy/ubuntu/config/tron-ai-stt.env.example](../../deploy/ubuntu/config/tron-ai-stt.env.example#L4) (4–5 · worker host bind) · [backend/backend-spring/src/main/java/com/tronai/stt/RoutingSpeechToTextProvider.java](../../backend/backend-spring/src/main/java/com/tronai/stt/RoutingSpeechToTextProvider.java#L35) (35–66 · routing)

**Observed and root cause** Production can lose STT if Groq credentials or egress fail with no functioning worker, or if a host loopback worker URL was copied into the backend container. Production defaults leave the worker blank and the live route is unknown.

**Expected and recommended correction** Verify Groq credentials/egress or a reachable private worker. Keep container loopback for in-container services.

**Dependencies and acceptance** C1. Check redacted effective route and provider identity for actual EN and JA transcription. A07, P01.
