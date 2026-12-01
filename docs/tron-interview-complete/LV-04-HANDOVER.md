# LV-04 — Language & Voice Handover

## Supported languages

Interview Practice officially supports **English and Japanese** only.

- Backend `InterviewService.startInterview` rejects any other parsed language with `400`
  (`Interview Practice supports English and Japanese only`).
- Frontend `InterviewLanguage` type is `japanese | english | ja | en`; the setup page renders
  only those two choices.
- `resolveInterviewLanguage()` now returns `japanese | english` and maps other global UI
  languages to English instead of sending unsupported values.
- Historical sessions stored with other languages are still readable; no user data deleted.

## Voice path

- Text answers use `POST /{id}/answers`.
- Voice answers use `POST /{id}/voice-answer`, which transcribes via the session language
  (`ja`/`en`) and the locked profile, then calls the same authoritative progression engine.
- TTS is attempted only for the next question; a TTS failure is swallowed so a successful
  answer turn is never destroyed. If synthesis is unavailable the client keeps text.
- Microphone permission denial shows a warning and the text input remains usable.
- Recording stop/release, analyser/`AudioContext` close, stream-track stop and speech-audio
  cleanup are handled by the existing `cleanupAudioSession`/`stopAudioRecordingOnly`.
- Text-only interviews never call `getUserMedia` and hide the microphone control.

## Not verified

Real English/Japanese STT and TTS provider calls (no credentials/services in this
environment). Unit/endpoint tests use the existing mocked STT provider.
