# Voice providers

## STT

| Provider | Application routing and language | Production evidence |
|---|---|---|
| Groq Whisper | `GroqWhisperSpeechToTextProvider` uses `GROQ_API_KEY`, `STT_GROQ_ENABLED` and `STT_GROQ_MODEL`. Defaults enabled and `whisper-large-v3-turbo`. Sends ISO-639-1 language explicitly and passes file bytes/filename as multipart. Both EN and JA appeared in prior local runs. | Credential and actual requests NOT VERIFIED. Provider documentation supports multipart WAV, WebM and MP4/M4A, subject to container and part handling. [Groq STT](https://console.groq.com/docs/speech-to-text) |
| Faster Whisper worker | `RemoteWhisperSpeechToTextProvider` calls `GET /health`, then `POST /v1/transcribe` on `STT_BASE_URL` with filename, language and profile. Python worker uses signature/container checks and decodes WAV, WebM/Opus, M4A/AAC and other allowlisted formats. `STT_PREFER_LOCAL=true` matters when worker URL and health are present. | Application production defaults to blank worker URL. Worker availability and private routing NOT VERIFIED. |
| Browser STT | No reachable browser recognition code. The browser records audio and Spring routes transcription. | No browser STT dependency. |

The local Spring adapter has a 4 MiB bound and the worker defaults to 4 MiB and 60 seconds. Groq adapter caps at 25 MiB, while Spring's global multipart max-file is 10 MB. Provider routing defaults to 30 seconds for local and 60 for Groq, with separate connection timeouts. The health probe is distinct from a transcription. See V-03, V-11, V-14 and V-23.

## TTS

| Order | Adapter | Language in application | Enablement and evidence |
|---:|---|---|---|
| 1 | `GeminiTextToSpeechProvider` | EN, JA | Requires `TTS_GEMINI_ENABLED=true` plus effective `GEMINI_API_KEY` or fallback `GEMINI_API_KEY_1`. Existing model `gemini-3.8-flash-lite-tts`, voice `Algenib`, 24 kHz audio. Uses Interactions SSE and wraps buffered PCM in WAV. Text language is inferred from the supplied text; the adapter gates accepted request languages. Historical local success in both. Effective production settings NOT VERIFIED. [Gemini speech generation](https://ai.google.dev/gemini-api/docs/speech-generation) |
| 2 | `SupertonicTextToSpeechProvider` | EN, JA | Disabled by default. Local profile opt-in `TTS_SUPERTONIC_ENABLED`; adapter calls a loopback worker at the configured port, default 7788. Worker lives in `tools/supertonic_m5.py`. No corresponding backend production Compose service. |
| 3 | `ElevenLabsTextToSpeechProvider` | EN, JA | Requires `TTS_ELEVENLABS_ENABLED=true` and `ELEVENLABS_API_KEY`. Existing `eleven_multilingual_v2`, default PCM output wrapped as WAV. Archived samples record both languages. Account/plan and effective production state NOT VERIFIED. |
| 4 | `VoicevoxTextToSpeechProvider` | JA | Optional `VOICEVOX_BASE_URL`, speaker 13 by default. Uses audio query and synthesis. Production profile default URL is empty. No need for VOICEVOX to serve EN or bilingual Gemini speech. |
| 4 | `GroqTextToSpeechProvider` | EN | `TTS_GROQ_ENABLED=true` by default plus `GROQ_API_KEY`. Uses `TTS_GROQ_MODEL_ENGLISH` and `TTS_GROQ_VOICE_ENGLISH`; defaults are `canopylabs/orpheus-v1-english` and `troy`. Historical account returned HTTP 400 pending acceptance of the model terms. Current account acceptance and runtime selection NOT VERIFIED. [Groq TTS](https://console.groq.com/docs/text-to-speech) · [Local verification](../tron-interview-complete/evidence/LIVE-VERIFICATION-REPORT.md) |
| 5 | `MultilingualTtsProvider` | EN/JA if deployed worker supports them | Optional `MULTILINGUAL_TTS_BASE_URL` with an HTTP synthesis endpoint. Blank by default. Runtime NOT VERIFIED. JA capability reporting can disagree with fallback routing. |
| Browser | `browserSpeechFallback.ts` | Locale mapping to EN/JA | Standalone only, when no server clip. OS voice inventory, autoplay and cancellation can affect outcome. No physical-device result yet. |

`SpeechSynthesisRouter.java:105–203` cascades on failure. Gemini uses a default 45-second read timeout and 30-second cooldown after an error. Orpheus defaults to 30 seconds and truncates lengthy input under its configured ceiling. Empty synthesis leads to a text/fallback result in standalone or a missing clip in Interview. The browser currently repeats synthesis on that Interview response. Cloud availability checks in code are mostly configuration checks. The older Groq terms failure establishes why Gemini was used locally. It does not reveal the organization attached to the production key.

**Smallest deployment path** Use the existing Groq Whisper and Gemini Algenib integrations if their effective credentials and production egress pass verification. Retain a checked optional local STT route and a functioning locale-matched browser/text fallback. Additional services are unnecessary for the first corrective release.
