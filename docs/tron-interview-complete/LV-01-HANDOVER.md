# LV-01 — Backend Foundation Handover

## Inspected

`InterviewController`, `InterviewService`, `InterviewSessionManager`, `InterviewSession`,
`InterviewTurnEngine`, `InterviewQuestionGenerator`, `InterviewAnalysisService`,
entities/repositories (`interview_sessions`, `interview_messages`, `interview_analysis`),
DTOs, `SecurityConfig`, `UsagePolicyService`, Flyway V22.

## Implemented

1. **Login is mandatory.** `InterviewService.resolveCurrentUser()` now throws `401` when no
   principal exists and `403` for disabled/suspended accounts. The previous silent
   `guest@tron.ai` ownership fallback was removed (it bypassed quota and data isolation).
2. **Canonical difficulty.** New `InterviewDifficultyMode` (`FRIENDLY`, `PROFESSIONAL`,
   `BOSS_BATTLE`) canonicalizes legacy `beginner/intermediate/advanced` on start.
3. **Canonical language.** `start` stores `ja`/`en`, rejects every other language with `400`.
4. **Quota in start response.** `InterviewStartResponse` now carries `dailyLimit`,
   `remainingSessions`, `quotaResetAt` from the atomic ledger.
5. **Resume contract.** `GET /api/v1/interviews/{id}/resume` returns config + durable
   transcript + `currentQuestionIndex`; finished sessions return `409`.
6. **Quota contract.** `GET /api/v1/interviews/quota` returns limit/used/remaining/reset.
7. **Configurable limits.** New `InterviewProperties` (`tron.interview.*`): max/default
   questions, max duration, max answer characters.
8. **Lifecycle safety.** Answer text is length-checked (`422`); a session that exceeds the
   wall-clock limit closes gracefully with an analysis instead of erroring.
9. **No internal routing leakage.** `provider`/`modelId` are `@JsonIgnore`d on answer,
   summary and detail DTOs.
10. **Schema.** `V25__interview_analysis_guidance.sql` adds nullable guidance columns.

## API contract (interview)

| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/api/v1/interviews/start` | required | quota consumed in the same transaction |
| POST | `/api/v1/interviews/{id}/answers` | required | index checked against server |
| POST | `/api/v1/interviews/{id}/voice-answer` | required | shared progression engine |
| GET | `/api/v1/interviews/quota` | required | remaining sessions |
| GET | `/api/v1/interviews` | required | history summaries |
| GET | `/api/v1/interviews/{id}` | required | detail |
| GET | `/api/v1/interviews/{id}/resume` | required | unfinished only |
| GET | `/api/v1/interviews/{id}/analysis` | required | owner-only |
| GET | `/api/v1/interviews/{id}/report.pdf` | required | finished, owner-only |
| DELETE | `/api/v1/interviews/{id}` | required | owner-only |
| POST | `/api/v1/interviews/{id}/repeat` | required | consumes quota |

## Known limitations

- No client-supplied idempotency key for `start`; duplicate POSTs consume two sessions
  (documented, not changed because it alters an existing public contract).
- Optimistic concurrency uses the session lock plus `@Version`; no distributed lock.
