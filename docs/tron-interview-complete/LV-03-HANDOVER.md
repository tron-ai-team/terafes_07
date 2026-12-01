# LV-03 — Interview Frontend Handover

## Setup page (`frontend/src/pages/InterviewSetupPage.tsx`)

- Three difficulty cards: Friendly (hints), Pro (realistic), Boss (challenging).
- Legacy stored difficulty is normalized to the new three modes.
- Interview language selector limited to **日本語 / English**; no unsupported options.
- Answer method selector: **Text** or **Voice** (voice has text fallback).
- Company/role/CV/company-analysis/JD selectors preserved.
- Daily remaining counter fetched from `GET /api/v1/interviews/quota`; start is blocked with
  a clear message at zero. The AI-profile selector was removed because difficulty now owns
  routing and internal mode names must not be user-facing.

## Interview room (`frontend/src/pages/InterviewRoomPage.tsx`)

- `?interviewId=` resumes an interrupted session from MySQL (`/resume`) with restored
  transcript, question index and question cards.
- Remaining session count is shown after start.
- Daily-limit (`429`) starts show a specific message instead of a generic backend error.
- Text mode never requests microphone access and hides the mic button; the auto/manual
  toggle is shown only for voice interviews.
- Timer, progress `Q n / total`, AI state, loading states, pause, mute, transcript panel,
  end/cancel modal and text fallback remain connected to real backend calls.
- Internal model badge replaced by the user-facing difficulty label.

## History (`frontend/src/pages/HistoryPage.tsx`)

- MySQL list is authoritative; the legacy localStorage mirror is cleared, never merged.
- In-progress rows offer **Resume**; every row offers **Delete** (server + local cache).
- Existing feedback/repeat actions preserved.

## Verification

- `npm run build` → exit 0 (contract scripts, TypeScript, Vite production build).
- No browser E2E or viewport screenshots were run in this environment; UI is type-checked and
  built but not visually verified.
