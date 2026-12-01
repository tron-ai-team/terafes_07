# Voice architecture

## Standalone Voice Mode

1. `frontend/src/App.tsx:85–94` → authenticated `VoiceModePage`. `startVoiceSession` creates an in-memory conversation ID; the page captures a stream with `TronAudioRecorder.start` and its own Web Audio meter/VAD. Auto submits after detected speech and silence or via Send Now. Manual submits via Finish Speaking.
2. `VoiceModePage.tsx:417–579` → `services/api.ts:277–307` → authenticated multipart `POST /api/v1/voice/turn`. The body contains `file`, `session_id`, the captured `language` and `aiProfile`. `httpClient.ts:230–288` provides bearer auth, refresh cookie inclusion and browser multipart boundaries.
3. `VoiceController.java:33–67` → `VoiceService.handleVoiceTurn:118–326` → session/profile/language resolution → `RoutingSpeechToTextProvider` → filename, audio and language passed to local faster-whisper or Groq Whisper. The service builds a language-specific prompt, clips dialogue history to its configured maximum, may use controlled search, then calls `generateVoiceReply:355–464`. Routing can use the local model path or `AiGateway`, including the configured GTX-only FAST policy and cloud routing.
4. `SpeechSynthesisRouter.synthesizeBest` selects the first successful provider. `AudioStoreService.storeClip` validates a WAV signature and stores bytes in process memory. The response has transcript, reply, `sessionId`, `audio_url`, language, synthesis hints and timings. The page resolves the clip URL and plays it with `new Audio`. When the server returns no clip, standalone can try browser synthesis. A manual turn returns to active/idle without a record control.

## Interview Practice Voice Mode

1. `InterviewSetupPage.tsx:172–210,305–330,389–485` selects EN/JA, difficulty, Auto/Manual and voice/text. `POST /api/v1/interviews/start` → `InterviewController.startInterview` → `InterviewService.startInterview` → `InterviewQuestionGenerator` → stored interview session. The room reads the first transcript item or question and calls `playAiVoice`.
2. `InterviewRoomPage.playAiVoice:155–261` → `synthesizeSpeech` → authenticated JSON `POST /demo/voice/speak` → `VoiceController.demoSpeak` → `VoiceService.speak` → shared TTS router → binary WAV. Frontend constructs a Blob URL. The opening question has a user-gesture retry. Playback completion begins capture in Auto. Manual waits for the microphone button. Text configuration hides the microphone.
3. **Auto capture** → `handleAutoTriggerSubmit:806–969` → authenticated multipart `POST /api/v1/interviews/{id}/voice-answer` with `file` and `question_index`. `InterviewController.submitVoiceAnswer:82–179` reads the stored language/profile, invokes shared STT, then calls `InterviewService.submitAnswer`. The service guards the turn index/owner, runs `InterviewTurnEngine.decide` with the gateway and supported fallback decisions, and persists the turn. The controller attempts shared TTS for the continuing question and can return an in-memory clip. The room plays the clip or calls `playAiVoice` again.
4. **Manual capture and some Auto exits** → `stopAudioRecording:749–801` → standalone multipart route with `ja`. It uses only the transcript. Enter/Submit then sends JSON to `/{id}/answers` and plays the interview follow-up through direct binary TTS. The microphone button, Enter/Submit during recording and switching to Manual reach this branch. Auto mic-stop and VAD reach the dedicated route. Text answers use the same progression engine.
5. **Resume** → History → `room?interviewId=…` → authenticated `GET /{id}/resume` → restored session, config and transcript. The room returns before starting voice on resume. A fresh room URL has no interview ID and does a new start on reload. Finished turns in Auto skip server TTS and move to analysis.

## Transport and storage contract

| Interface | Released contract |
|---|---|
| Voice and interview turn audio | Multipart HTTP requests. Chrome/Edge/Android commonly produce WebM/Opus when available. Raw PCM capture is encoded to WAV. WebKit can produce MP4/AAC, so the negotiated MIME and actual container must agree. |
| Clip reference | Both Spring DTOs use `@JsonProperty("audio_url")`. Browser clients read `audio_url`; historical scripts accept either spelling. Relative clip paths resolve against `CORE_API_URL`. Direct TTS returns binary WAV. |
| Clip access | `GET /api/v1/voice/audio/{clipId}` is public by design of the current release, returns `audio/wav` and private-use short-lived links with `Cache-Control: no-store`. Missing or expired clips return 404. Uploads and direct TTS require authentication. |
| Storage | `AudioStoreService` uses per-process RAM, default 600 seconds and 20 clips. MySQL holds interviews and voice metadata. Standalone chat context is in process. MinIO and audio volumes are outside this clip path. |
| Error handling | `GlobalExceptionHandler` maps `VoiceException` and multipart size errors. An interview can commit a valid answer with an empty clip when synthesis fails. Standalone returns fallback hints with its text. |

The existing STT router, TTS router and interview engine are the integration points to retain. Share recorder, language mapping and playback lifecycle across the UI while keeping the interview and standalone conversation engines independent. [WebKit MediaRecorder format negotiation](https://webkit.org/blog/11353/mediarecorder-api/) · [Autoplay behaviour](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay)
