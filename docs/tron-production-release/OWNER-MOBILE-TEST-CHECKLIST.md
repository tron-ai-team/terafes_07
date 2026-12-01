# Owner Mobile Test Checklist

**These URLs become valid for testing only after the deployment blocker is cleared.**

- Website: https://tronai.tech
- API: https://api.tronai.tech

## Before starting

1. Open the site in Safari (iPhone) or Chrome (Android) over mobile data or Wi-Fi —
   never over plain HTTP; the microphone requires HTTPS.
2. Sign in with an isolated test account.
3. Grant microphone permission when the browser asks.

## 1. Microphone permission

- [ ] Interview Practice → start a voice interview.
- [ ] The browser shows a microphone permission prompt exactly once.
- [ ] If denied, the page explains how to re-enable it instead of failing silently.
- [ ] After granting, the level/waveform indicator reacts to your voice.

## 2. English voice interview

- [ ] Choose English, Friendly difficulty, start the session.
- [ ] Speak a short self-introduction; your words appear as text.
- [ ] The interviewer replies with a grounded follow-up question.
- [ ] The question count advances and the session can be finished.

## 3. Japanese voice interview

- [ ] Choose 日本語, start a session.
- [ ] Speak a short 自己紹介; Japanese transcription appears.
- [ ] The interviewer replies in natural Japanese and does not repeat the same question.

## 4. AI voice playback

- [ ] The interviewer's reply is spoken aloud (TTS).
- [ ] Audio starts without a second tap.
- [ ] Muting playback / the mute control behaves as expected.

## 5. Difficulty modes

- [ ] **Friendly** — encouraging tone, simpler follow-ups.
- [ ] **Professional** — neutral, structured interview tone.
- [ ] **Boss Battle** — demanding, deeper follow-ups.
- [ ] Each mode produces a report with scores and feedback at the end.

## 6. Quota and history

- [ ] Starting a fourth interview on the same day is blocked with a clear message.
- [ ] Interview history lists the finished sessions.
- [ ] Resume opens the previous transcript.
- [ ] Delete removes the session from history.

## 7. AI selector on mobile

- [ ] The top navigation selector opens an opaque menu (nothing shows through).
- [ ] Quick, Balanced and Deep are the only options.
- [ ] The chat composer selector shows the same selection.
- [ ] Changing one changes the other.
- [ ] Deep returns a real answer; Quick returns the fastest answer.

## 8. Overall experience

- [ ] No horizontal scrolling at phone width.
- [ ] Keyboard does not cover the chat input.
- [ ] No console errors in mobile remote debugging.
- [ ] No unexpected 401/403/404/500 during a normal signed-in flow.

## Reporting

Note the device, browser, mode, language and the exact step where anything failed.
Physical-device microphone behaviour has **not** been verified by the agent — this
checklist is the owner's test, not a recorded result.
