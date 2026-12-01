# FINAL HANDOVER — TRON-INTERVIEW-FINAL-GATE-03

Date: 2026-12-01
Branch: `feature/tron-next-upgrade` (HEAD `07ede197`; all mission work is uncommitted)
Status: **INTERVIEW PRACTICE — READY FOR OWNER RELEASE APPROVAL**
Nothing was committed, pushed, merged, or deployed.

---

## 1. What was verified

| Gate | Result |
| --- | --- |
| Six interview combinations (3 difficulty × 2 language) | PASS — 30/30 real-AI turns, 6 analyses, 6 PDFs |
| Japanese STT + TTS with real audio | PASS — 54 Japanese chars, 1.1 s STT, 716 KB RIFF TTS |
| Formerly hard-coded Windows test paths | FIXED — portable evidence dir, assertions unchanged |
| Groq HTTP 400 during routing | FIXED — root cause reproduced live, 400 → 200 |
| Failover / retry / cooldown / tokens / budget / abuse | PASS — 13 executor tests, 5 budget tests, 5 rate-limit tests, live token ledger |
| Five working providers retained, blocked slots preserved | PASS — pools seeded only with usable providers |
| Auth, authorization, ownership, quota, rate limit | PASS — 401/404/403/429 behaviours and endpoint tests |
| Additive migrations with representative V22 data | PASS — V22 → V25, data preserved, 25 history rows |
| Desktop and mobile browser verification | PASS — 72 E2E tests; mobile is viewport emulation only |
| Regression: auth, chat, CV, admin, shared components | PASS — full backend and frontend suites |
| Full suites | Backend 493 run / 0 fail / 0 error / 3 skipped; frontend 72 passed / 1 skipped |
| Security, credentials, logging, dependencies | Reviewed; 7 defects fixed, 3 configuration conditions |
| Credentials replaceable without code change | PASS — DB slots (ENCRYPTED/ENV/PROPERTY) + admin rotation API |
| CI/CD inspected, release/rollback/smoke plan | Delivered in this folder |

## 2. Changes made in this mission

Backend

- `interview/engine/InterviewTurnEngine.java` — turn budget 700 → 1200 tokens (Japanese JSON was
  truncated, forcing template fallbacks).
- `ai/gateway/provider/GroqGatewayProvider.java` — JSON precondition instruction, one retry without
  `response_format` on `json_validate_failed`, Markdown fence stripping.
- `ai/budget/AiBudgetService.java` (new) — global and per-entry daily spend guard, fail closed.
- `ai/pool/AiPoolExecutor.java`, `AiPoolService.java` — budget wiring; `PoolRoute` carries the entry
  budget.
- `usage/RateLimitExceededException.java`, `interview/InterviewRateLimitGuard.java` (new) —
  per-user burst limit; `GlobalExceptionHandler` returns 429 with `Retry-After`.
- `interview/InterviewController.java` — guard on start/answer/voice.
- `interview/service/InterviewService.java` — session-start log uses `userId` instead of email.
- `ai/gateway/usage/AiUsageEventRepository.java`, `AiGatewayProperties.java`,
  `application.yml` — spend queries and documented environment bindings (budgets, rate limits,
  quota defaults).
- Tests: portable evidence paths, Groq JSON tests (6), budget tests (5), rate-limit tests (5),
  executor tests (7), Flyway V22 upgrade IT.

Frontend

- `e2e/interview-practice.spec.ts` — waits for each turn's 200 response and uses Enter-to-send, so a
  live provider delay cannot silently skip a turn.
- `react-router-dom` 7.18.4 → 7.18.7 (two high advisories fixed; `npm audit` clean).

Docs

- `docs/tron-interview-release/` — this handover, test results, security review, production
  configuration, migration verification, release checklist, rollback plan, and `evidence/`.

## 3. Evidence

| Evidence | Path |
| --- | --- |
| Provider matrix (12) | `docs/tron-interview-complete/evidence/live-provider-matrix.json` |
| Six interview combinations | `docs/tron-interview-complete/evidence/live-interview-e2e.json`, `docs/tron-interview-release/evidence/live-interview-e2e-remaining.json` |
| Japanese voice | `docs/tron-interview-release/evidence/live-voice-ja-e2e.json` |
| Groq 400 root cause/fix | `docs/tron-interview-release/evidence/live-groq-json-mode.json` |
| Backend suites | `logs/full-suite-final4.log`, `logs/full-suite-final3.log` |
| Migration IT | Maven output; test source `FlywayV22ToLatestUpgradeIT` |
| Browser screenshots | `docs/tron-core-polish-evidence/viewports/` |

## 4. Residual risks and owner actions

1. **Blocked providers (7):** Mistral, SambaNova, Z.ai, Requesty, Ollama Cloud, Routeway,
   Cloudflare. They need funding/payment/account configuration before they can be routed. Mistral and
   Cloudflare keep configured but unrouted slots; the other five have no adapter (external matrix
   candidates), so only their keys remain in the ignored key file. Nothing was deleted.
2. **Groq Orpheus TTS:** the organization must accept the model terms. Gemini TTS is the verified
   speech engine.
3. **Mobile:** viewport emulation only (320–430 px). A physical-device pass is recommended before a
   public launch.
4. **Budget accuracy:** spend is estimated from recorded tokens at a configurable rate, not from
   provider invoices.
5. **Rate limiting:** per-instance and in-memory. Add a proxy limit for horizontal scaling.
6. **Production hardening:** disable Swagger and detailed health before public exposure
   (`SPRINGDOC_API_DOCS_ENABLED=false`, `MANAGEMENT_HEALTH_SHOW_DETAILS=never`).
7. **Dependency scanning:** `npm audit` is clean; Maven advisory scanning must run in CI/network.

## 5. Recommended next steps

1. Review the uncommitted diff and open a PR from `feature/tron-next-upgrade`; let CI run.
2. Rotate the temporary provider keys after the owner supplies replacements (no code change needed).
3. Rehearse the release on staging using `MIGRATION-VERIFICATION.md` and `RELEASE-CHECKLIST.md`.
4. Obtain owner approval, then run the release and the post-deployment smoke tests.
5. Re-test the seven blocked providers when their accounts are funded, then re-seed pools from the
   live matrix.

## 6. Local state left for inspection

- Backend: `127.0.0.1:8080` (packaged jar, MySQL profile)
- Frontend: `127.0.0.1:5174` (registered preview)
- Docker: `tron-mysql-verify` (`127.0.0.1:3307`), `tron-gotenberg` (`127.0.0.1:3000`)
- Secrets: only in the untracked `temporary-provider-keys.env`

No production data or credentials were used, and no API spend beyond the bounded verification calls
described above.
