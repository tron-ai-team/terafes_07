# TRON-INTERVIEW-COMPLETE-01 — Final Handover

Branch: `feature/tron-next-upgrade` · Date: 2026-11-30
Work is **uncommitted**. Nothing was pushed, merged or deployed.

## Status

`LOCAL IMPLEMENTATION + LIVE VERIFICATION COMPLETE — 5/12 PROVIDERS USABLE`

Real-provider testing, MySQL 8 runtime, Gotenberg PDF, browser E2E and voice STT/TTS were all
executed against the owner's temporary credentials on 2026-11-30. Five providers answered live
(Groq, Gemini, OpenRouter, Cerebras, Cohere); seven could not be used because of provider account
state (no credit, no payment method, or a missing Cloudflare account id), not because of code.
Full evidence: `docs/tron-interview-complete/evidence/LIVE-VERIFICATION-REPORT.md`.

The gate `READY FOR PRODUCTION` is **not** claimed: keys are temporary, run-time verification used
a local MySQL container, and nothing was pushed or deployed.

## What was delivered

### Backend

| Area | Key files |
|---|---|
| Three modes + routing | `interview/engine/InterviewDifficultyMode.java`, `InterviewTurnEngine.java` |
| Openings per mode | `interview/generator/InterviewQuestionGenerator.java` |
| Lifecycle, auth, quota, resume | `interview/service/InterviewService.java`, `InterviewController.java`, `InterviewProperties.java` |
| Evaluation + guidance | `InterviewAnalysisService.java`, `InterviewAnalysisResultDto.java`, `InterviewReportService.java` |
| Persistence | `InterviewAnalysisEntity.java`, `V25__interview_analysis_guidance.sql` |
| No internal leakage | `InterviewAnswerResponse`, `InterviewSummaryDto`, `InterviewDetailDto` |
| Tests | `InterviewDifficultyModeTest`, extended `InterviewEndpointTest`, extended `InterviewAnalysisServiceTest` |

### Frontend

| Area | Key files |
|---|---|
| Setup (modes, EN/JA, text/voice, remaining counter) | `InterviewSetupPage.tsx` |
| Room (resume, quota, text mode, limit errors) | `InterviewRoomPage.tsx` |
| History (server-authoritative, resume, delete) | `HistoryPage.tsx` |
| Contract | `types/interview.ts`, `services/api.ts`, `utils/languageResolver.ts` |

## Verification (actual)

- Backend compile PASS; focused pool/interview tests 25/25 PASS.
- Full suite: **473 run, 0 failures, 2 errors (pre-existing Rirekisho path tests), 3 skipped**.
- Frontend contract scripts + TypeScript + Vite production build PASS.
- **Flyway V1–V25 applied to a real MySQL 8.0 instance** (7.2 s, Hibernate `validate` PASS).
- **All 12 providers tested individually**: 5 OK, 6 billing-blocked, 1 missing Cloudflare
  account id, 1 balance-blocked with a transient timeout (`live-provider-matrix.json`).
- **Pools re-seeded from measured latency**; live failover observed (Cerebras 429 → Groq 400 →
  next entry) with `aiUnavailable=false` on all 15 interview turns.
- **Live interview E2E**: FRIENDLY/EN, PROFESSIONAL/JA, BOSS_BATTLE/EN — start, 5 answers each,
  AI analysis (different scores per session), PDF (137/183/117 KB, `%PDF`), resume-in-progress 200,
  quota 3→0 with 4th start 429, delete 200 then 404, rows persisted to MySQL.
- **Browser E2E**: scratch-to-feedback journey PASS (44 s) and 320–1440 px layout PASS.
- **Voice E2E**: real WAV → Groq Whisper 784 ms → AI turn 1133 ms → Gemini TTS 2795 ms →
  706 KB WAV fetched with RIFF header.

## Defects fixed during live verification

1. Analysis JSON truncated at 800 tokens → deterministic fallback scored every session alike;
   raised to 2600.
2. Follow-up turns repeated the question (prompt rule + question-ending guard in
   `InterviewTurnDecision`).
3. First `/interviews/quota` call returned 500 on MySQL (`Connection is read-only`); policy row is
   now seeded at startup by `UsagePolicyBootstrap`.
4. TTS storage failures were swallowed without a log.
5. Groq 403 at its edge without a `User-Agent`.

## Incomplete / residual items

1. **Seven providers unusable with these credentials** — Mistral, SambaNova, Z.ai, Requesty,
   Ollama Cloud and Routeway have no usable balance/payment method; Cloudflare has no account id.
   Reset `CLOUDFLARE_ACCOUNT_ID` and fund the accounts, then rerun
   `scripts/live-provider-matrix.py` to add them back to the pools.
2. **Groq Orpheus TTS** — the org must accept the model terms; Gemini TTS works today.
3. **Japanese voice recording** — STT/TTS JA routing is unit-tested but not exercised with a live
   Japanese audio sample.
4. **Physical mobile devices** — browser checks used desktop Chromium emulation (320–1440 px).
5. **Rate limiting** — quota + session ceiling + gateway queue exist; no separate per-IP
   limiter (needs owner approval because it changes shared security behaviour).
6. **Start idempotency** — a duplicate start POST consumes two sessions; not changed to keep
   the public contract stable.
7. **Owner policy decisions** — daily cap, reset timezone, guest policy and budget remain
   configurable and are listed in `docs/tron-next/DECISIONS-PENDING.md`.

## Next mission

1. Rotate the temporary provider keys and fund/enable the seven blocked providers; re-run the
   matrix and re-seed the pools with the resulting latency table.
2. Accept the Groq Orpheus model terms (or set `TTS_GEMINI_ENABLED=true`) for production voice.
3. Re-run the same live checks against the production MySQL instance before any release.
4. Review the uncommitted diff; commit, then request merge/deploy authorization separately.
