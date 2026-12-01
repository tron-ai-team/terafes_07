# Release Checklist — Interview Practice

Owner approval is required before any step marked **OWNER**. This mission performed none of them:
nothing was pushed, merged, or deployed.

---

## A. Code and review

- [ ] Branch `feature/tron-next-upgrade` reviewed as a single PR against `main` (HEAD at the time of
      verification: `07ede197` plus the uncommitted mission changes).
- [ ] Diff reviewed with attention to: `AiPoolExecutor`, `AiBudgetService`, `InterviewRateLimitGuard`,
      `GroqGatewayProvider`, `InterviewTurnEngine`, `InterviewController`, `application.yml`,
      V23–V25, and `frontend/e2e/interview-practice.spec.ts`.
- [ ] No secret, key file, or local env file is included (`git status`; `temporary-provider-keys.env`
      stays untracked).
- [ ] PR CI (`ci.yml`) green: frontend build, backend tests, package, Docker build, Compose smoke.
- [ ] Required checks on protected `main` pass after merge (**OWNER**).

## B. Configuration (production)

- [ ] `SPRING_PROFILES_ACTIVE=prod`.
- [ ] `DB_PASSWORD`, `JWT_SECRET` (≥32 chars, not the dev value), `CORS_ALLOWED_ORIGINS` (no `*`).
- [ ] `COOKIE_SECURE=true` and `COOKIE_SAME_SITE` chosen for the real HTTPS origin.
- [ ] Five provider keys present: Groq, OpenRouter, Gemini, Cerebras, Cohere.
- [ ] `TTS_GEMINI_ENABLED=true`; `STT_GROQ_ENABLED=true`.
- [ ] Budgets agreed: `TRON_AI_GLOBAL_DAILY_BUDGET_USD_CENTS`, `TRON_AI_CENTS_PER_1K_TOKENS`.
- [ ] Quotas agreed: interview/day, guest chat, chat/day, timezone.
- [ ] Rate limits agreed: `TRON_INTERVIEW_RATE_LIMIT_PER_MINUTE`, `TRON_INTERVIEW_STARTS_PER_MINUTE`.
- [ ] `SPRINGDOC_API_DOCS_ENABLED=false`, `SPRINGDOC_SWAGGER_UI_ENABLED=false`.
- [ ] `MANAGEMENT_HEALTH_SHOW_DETAILS=never` (or the health endpoint restricted at the proxy).
- [ ] Proxy-level rate limit configured if more than one backend instance runs.
- [ ] `TRON_AI_SECRET_MASTER_KEY` set if encrypted credential slots will be used (otherwise use
      ENV/PROPERTY slots).

## C. Database

- [ ] Verified backup of the production schema, checksum recorded, restore rehearsal passed.
- [ ] Staging rehearsal of V22/V25 → latest completed (see `MIGRATION-VERIFICATION.md`).
- [ ] Maintenance window / writer freeze agreed if required by table size.
- [ ] Rollback plan reviewed (`ROLLBACK-PLAN.md`) and the previous image digest recorded.

## D. Deployment (**OWNER only**)

- [ ] `TRON_BACKEND_CD_ENABLED=true` only for the intended release; protected `main` confirmed.
- [ ] Run `backend-production.yml` in `release` mode; the attested digest matches the tested SHA.
- [ ] Confirm the startup log: migrations applied/up to date, Hibernate validation passed,
      `Production startup checks passed`.
- [ ] Frontend artifact deployed with `VITE_CORE_API_URL=""` (same-origin `/api`).

## E. Post-deployment smoke tests

Run in this order; stop and roll back on any failure.

| # | Check | Expected |
| --- | --- | --- |
| 1 | `GET /actuator/health` | 200, `UP`, no detailed internals |
| 2 | `GET /swagger-ui/index.html` | 404 |
| 3 | Register + login | 200, refresh cookie set, `/auth/me` 200 |
| 4 | Login from the real frontend origin | no CORS error, session restored after reload |
| 5 | Guest chat `GET /api/v1/chat/guest/session` | 200 |
| 6 | Guest chat 5 messages, then 6th | first five 200, sixth 429 |
| 7 | Interview quota | 3 remaining for a fresh user |
| 8 | Start FRIENDLY/EN, answer 5 turns | all 200, `aiUnavailable=false` |
| 9 | Analysis + PDF | 200, valid `%PDF`, non-trivial size |
| 10 | Resume in progress | 200 with transcript |
| 11 | Delete interview, then GET | 200 then 404 |
| 12 | Fourth interview start | 429 `QUOTA_EXCEEDED` |
| 13 | Japanese voice answer with a real WAV | 200, Japanese transcript, audio URL returns RIFF |
| 14 | Admin: list pools + credentials | 200, no secret material, five usable providers routable |
| 15 | Admin: non-admin token | 403 |
| 16 | Burst: 61 interview requests in a minute | 429 `RATE_LIMITED` with `Retry-After` |
| 17 | Send `Origin: https://evil.example` preflight | denied |
| 18 | Cross-user interview read with a second account | 404 |

Record the time, operator, digest, and results for each row in the change record.

## F. Sign-off

- [ ] Owner accepts the residual risks in `SECURITY-REVIEW.md` (Swagger/health are already listed as
      required settings).
- [ ] Owner accepts that mobile was verified by viewport emulation, not a physical device.
- [ ] Owner accepts that seven providers remain blocked and are not routed.
- [ ] Release record updated with evidence paths under `docs/tron-interview-release/evidence/`.
