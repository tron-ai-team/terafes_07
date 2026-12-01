# Voice verification evidence and gaps

## Historical PASS results

| Evidence | What it exercised | Gap |
|---|---|---|
| English run, 30 November 2026 at 23:29 GMT | `scripts/live-voice-e2e.py` uploaded a Windows SAPI WAV to local authenticated `/voice-answer`. Recorded STT 784 ms, AI 1,133 ms, TTS 2,795 ms, and a 706,604-byte RIFF response. | Generated WAV bypassed microphone/MediaRecorder, and authenticated GET/header checks bypassed browser playback. One turn and the dedicated interview route only. [Evidence](../tron-interview-complete/evidence/live-voice-e2e.json) |
| Japanese run, 1 December 2026 at 09:55 GMT | `scripts/live-voice-ja-e2e.py` used Gemini-generated Japanese WAV, posted local `/voice-answer` and fetched WAV. STT 1,108 ms, AI 897 ms, TTS 2,879 ms, output 716,684 bytes. | The config says Manual, but script calls the Auto-style backend route directly. The opening-question field is empty in the report, and the script's PASS predicate does not require it. No audible output or physical mic. [Evidence](../tron-interview-release/evidence/live-voice-ja-e2e.json) |
| Interview text matrix | `scripts/live-interview-e2e.py` submits text through the progression engine with EN/JA and the three difficulties. | Coverage for progression only. [Evidence](../tron-interview-release/evidence/live-interview-e2e-remaining.json) |
| Browser interview | `frontend/e2e/interview-practice.spec.ts:25–124` uses a real local stack, typed answers and `/answers`. Includes local auth restoration and viewport sizing. The viewport test checks setup controls. | No microphone assertion, negotiated MIME, audible playback, production edge or device-specific checks. Browser local Vite proxies API traffic. |
| Standalone API smoke | `frontend/scripts/live-api-smoke.mjs:189–204` uploads a stored WAV. Valid HTTP is PASS and a handled 4xx is PASS_HONEST_CLIENT_ERROR. `scripts/v2-final-e2e-api.ps1` and historical phase-three scripts are HTTP-oriented checks. | This does not establish an accepted capture, multi-turn voice dialogue or playback. |
| Unit and service integration | VoiceEndpointTest, VoiceIntelligenceTest, InterviewVoiceAnswerTest, STT/TTS tests and Python worker tests use mocks, synthetic audio, fixtures or test responses. They cover important DTO/status/branch contracts, profile and locale hints, provider fallback, fixtures and clip expiry. | Real provider entitlement, browser recorder/format and audible playback remain outside these tests. Existing router tests only prove the specific fallback branches asserted. |
| Main CI and production deploy | CI Maven 521 tests (9 skipped), frontend build, disposable MySQL/Gotenberg/topology checks, attested image and health/rollback workflow. | No authenticated browser, on-device microphone, provider availability or audible voice gate. [Main CI](https://github.com/tron-ai-team/terafes_07/actions/runs/46639285054) · [Deploy](https://github.com/tron-ai-team/terafes_07/actions/runs/46639284933) |

Historical documents describe different checkpoints. The `tron-next` first handover lists voice as pending. Later progress and `tron-interview-complete` record English local HTTP and release follow-up records Japanese. `tron-production-release/PRODUCTION-VERIFICATION.md` lists STT/TTS pending and the mobile checklist is unchecked. The local checkout and matching merge tree have no `docs/tron-production-final/` directory.

## What remains uncovered

- Real English and Japanese transcription/synthesis were exercised locally using generated audio for the interview API only. No tracked result covers two real voices speaking through mobile browser capture.
- No inspected test proves complete standalone voice conversation or interview voice conversation with the released browser UI for three consecutive turns.
- No inspected test proves authorized production WAV upload, bearer refresh during voice, audible WAV playback via Cloudflare, denied or absent mic, iPhone AAC fallback, Auto/Manual switching, navigation while permission is pending, playback interruption or explicit replay after autoplay denial.
- Production TLS and CORS were checked with read-only probes during this audit. Authentication, provider availability/failover in production and physical-device playback remain open. See the [acceptance plan](09-FINAL-ACCEPTANCE-TESTS.md).

The two local speech scripts create test accounts and sessions and can write evidence/audio. This audit reviewed their code and outputs without executing them.
