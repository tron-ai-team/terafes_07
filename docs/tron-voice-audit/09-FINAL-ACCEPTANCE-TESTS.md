# Final acceptance tests

## Automated checks

| ID | Layer | Required pass |
|---|---|---|
| A01 | Browser fixture and Spring contract | Run three consecutive standalone turns in EN and JA, separately in Auto and Manual. Assert language/profile per upload, stable session ID and remembered first-turn detail, one accepted request per turn, readable captions and audible-player state verified by media events. |
| A02 | Browser/API with fixtures | Run interview Auto mic-submit, silence-submit, Manual record/preview/submit and Enter during capture. In EN/JA, verify the selected language reaches STT, preview uses no standalone AI/TTS work, answer progression occurs once and text entry still works. |
| A03 | Browser/API | Across all modes below, verify opening question, first spoken answer, audible follow-up, next turns and completion. Refresh mid-turn and resume the same interview ID, config, quota and question. |
| A04 | Spring and browser contract | Confirm supported EN/JA aliases, safe handling of unsupported voice languages, localized transcripts/prompted replies, technical Japanese phrases, text-only answers and truthful provider/playback labels. Test overlength input and avoid silent truncation. |
| A05 | Recorder unit/browser and Spring multipart | Use real fixture bytes for WAV/PCM, WebM/Opus and MP4/AAC. Assert MIME/extension/signature at browser and provider boundary, final chunk inclusion, zero-byte rejection, unsupported MIME, short utterance, silent expiry, maximum duration, 413 and no stuck microphone. |
| A06 | Browser failure injection | Deny/miss mic; delay permission, fetch, decode and play. Force autoplay rejection, interrupted or repeated callbacks, audio expiry and provider delays. Verify replay after a tap, skip, text fallback, explicit retry, no stale playback/mic on navigation, correct mute/pause, and no capture during speech. |
| A07 | Spring stub integration and approved live-provider smoke | Verify English/Japanese transcript and valid audible WAV with preferred providers; route based on flags and actual errors. Simulate STT 503, no speech, TTS failure, absent/invalid credentials, cooldown and both supported fallback directions where configured. Confirm time bounds, text response when TTS fails and stage diagnostics. |
| A08 | Spring defensive and state assertions | Verify authentication/refresh contract, owner/current-turn validation, clip expiry/eviction, repeated/concurrent submissions, 409 resync, preserved text draft and exactly one durable answer. Use fixtures/mocks for failure injection. |

Run production-independent cases in CI. Browser automation may verify media events or decode fixtures. Actual microphone capture, device audio policies and audible output require the physical checks below.

## Conversation matrix

Complete every row using the automated fixture suite and real microphone/speaker checks. Use the target combination for the exact release candidate.

| Journey | English | Japanese | Desktop Chrome | Android Chrome | iPhone Safari |
|---|---|---|---|---|---|
| Standalone Auto and Manual | Three turns per submode | Three turns per submode | D01 | D01 | D01 |
| Friendly Interview Auto and Manual | Opening and ≥3 turns plus completion | Opening and ≥3 turns plus completion | D01 | D01 | D01 |
| Professional Interview Auto and Manual | Opening and ≥3 turns plus completion | Opening and ≥3 turns plus completion | D01 | D01 | D01 |
| Boss Battle Interview Auto and Manual | Opening and ≥3 turns plus completion | Opening and ≥3 turns plus completion | D01 | D01 | D01 |

Use a current desktop Edge compatibility pass over D01 basic capture/playback. Run on physical phones with current supported OS/browser and note exact versions. Space out or provision approved QA accounts for interview daily quotas.

## Physical devices and production HTTPS

- **D01 · Audible conversations** Start at the actual HTTPS frontend and grant permission. Speak natural native-language prompts and answers, including short/quiet utterances and pauses. Confirm the actual container, audible reply/follow-up, correct spoken language, no feedback from speakers into STT and continuous turn history. For Interview, hear the opening question and two or more follow-ups. Complete the selected difficulty session.
- **D02 · Recovery** At least one EN and one JA journey per browser/device for mic denied, mic unavailable, slow connection, interrupted playback, touch/keyboard replay, text fallback, mute/pause, switching Auto/Manual and navigation mid-capture. On iPhone test a fresh tab, a second tap after autoplay rejection, background/foreground and an MP4/AAC fallback case. Compare microphone use indicator and application state.
- **P01 · Production canary** After authorized deployment, repeat D01 across the matrix on canonical production HTTPS. Repeat D02 recovery cases without manipulating production provider flags or deliberately disrupting real users. Exercise login→voice→refresh, exact API origin, authenticated multipart and a newly issued WAV response, plus public clip TTL and expected failure recovery using authorized fixtures. Capture deployment SHA, browser/version, expected versus actual transcript, instrumented provider/stage, container/size and actual playback. Store no credentials, authorization headers, cookies, reusable clip references or unnecessary user audio. Verify backend logs for the correlated requests through approved read-only access.

## Release gate

All four voice paths must record and produce audible English and Japanese replies. The interview paths must preserve progression across the three difficulty modes and refresh. A failure in microphone access, synthesis, playback or network must leave a usable text or retry route. Close the incident after provider/configuration verification and physical HTTPS acceptance are documented.
