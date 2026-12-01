# Security Review — Interview Practice Release

Date: 2026-12-01
Scope: interview endpoints, AI gateway/pools, credential handling, quota, logging, dependencies,
production configuration.

Method: code review of the changed surface, targeted tests, live request checks, secret scans,
`npm audit`, and inspection of the production startup validator and CI workflows. No penetration
test and no production access.

---

## 1. Summary

No unresolved critical or high-severity issue was found in the interview surface. Seven items were
fixed during this mission (two dependency advisories, one PII log line, one missing budget control,
one missing burst limit, plus two provider robustness defects). Three residual items are configuration
or deployment responsibilities and are called out as release conditions in `RELEASE-CHECKLIST.md`.

---

## 2. Findings

| # | Area | Severity | Status | Detail |
| --- | --- | --- | --- | --- |
| S1 | Interview object ownership | High if broken | **Verified / enforced** | Detail, resume, PDF, repeat, and delete use `findByIdAndUserId`. Answer and analysis compare the session owner to the authenticated principal. Unauthorized access returns 404, not 403, so existence is not confirmed. |
| S2 | Anonymous interview access | High if broken | **Fixed/verified** | Answer and voice endpoints now require an authenticated principal; anonymous calls return 401. |
| S3 | Admin surface | High if broken | **Verified** | `/api/v1/admin/**` requires ADMIN or OWNER; every mutating pool/credential call additionally requires OWNER. |
| S4 | Credential exposure | High if broken | **Verified** | Secrets are never returned: lists expose alias, provider, source, `****last4`, status. No key material appears in tracked files, logs, or error bodies (grep for `gsk_`, `sk-`, `AIza`, `csk-`). |
| S5 | Dependency advisories | High | **Fixed** | `react-router`/`react-router-dom` 7.18.4 carried GHSA-2rq8-3rm6-2w8f (DoS) and GHSA-qhgm-jj2j-75wj (prototype pollution). Upgraded to 7.18.7; `npm audit --omit=dev` → 0 vulnerabilities; build and all 72 E2E tests pass. |
| S6 | PII in logs | Medium | **Fixed** | Session start logged the user's email. It now logs `userId` only. |
| S7 | Spend controls | Medium | **Fixed** | `dailyBudgetCents` and `globalDailyBudgetUsdCents` existed but were not enforced. A budget guard now fails closed on the global cap and skips entries over their own cap. |
| S8 | Burst abuse | Medium | **Fixed** | No short-window limit existed on AI-backed interview calls. New per-user guard: 60 requests/min, 10 starts/min, HTTP 429 with `Retry-After`. |
| S9 | Swagger/OpenAPI in production | Medium (config) | **Open — release condition** | `springdoc` is enabled by default (startup warning). Set `SPRINGDOC_API_DOCS_ENABLED=false` and `SPRINGDOC_SWAGGER_UI_ENABLED=false` in production. |
| S10 | Actuator health detail | Low/Medium (config) | **Open — release condition** | `/actuator/health` is public and `show-details: always`, exposing DB type and disk path. Set `MANAGEMENT_HEALTH_SHOW_DETAILS=never` publicly, or restrict the endpoint at the proxy. |
| S11 | Rate limiter scope | Low | **Accepted** | The guard is in-memory and per instance. A multi-instance deployment must also enable a reverse-proxy limit; documented in production configuration. |
| S12 | Provider credential status | Low | **Accepted** | A slot is seeded as `VALID` when the property exists, which means "present", not "live-verified". Admin UI should read it as presence; live verification is the provider matrix. |
| S13 | Ephemeral audio endpoint | Low | **Accepted** | `/api/v1/voice/audio/**` is public by design: cryptographically random UUID, 10-minute TTL, `Cache-Control: no-store`. |
| S14 | Error leakage | Low | **Verified** | Public AI failures return a generic 503 that does not name providers or models. Provider identity stays in admin/audit data and logs. |
| S15 | CORS / cookies | High if misconfigured | **Verified** | Wildcard is rejected when credentials are enabled. The prod profile validator rejects a missing/weak JWT secret, blank DB password, wildcard CORS, and `SameSite=None` without `Secure`. |

---

## 3. Secret handling

- Resolution order: encrypted slot (`TRON_AI_SECRET_MASTER_KEY`, AES-GCM) → `ENV` slot → `PROPERTY`
  slot (Spring property, including environment-backed properties).
- Rotation needs no code change: `POST /api/v1/admin/ai/credentials/{id}/secret` replaces a value;
  `ENV`/`PROPERTY` slots can be re-pointed without deploy.
- `temporary-provider-keys.env` is untracked and ignored (`.gitignore` covers
  `temporary-provider-keys.env`, `*.provider-keys.env`).
- The verification launcher reads values at runtime and never writes them into source.
- Logs redact provider error bodies to a 200-character snippet that contains no Authorization header.

## 4. Authentication and session model

- BCrypt password hashing.
- Short-lived access JWT (15 min default) held in memory by the SPA; refresh token in an HttpOnly
  cookie, rotated on refresh; logout revokes it.
- Stateful session creation is disabled (stateless filter chain).
- Refresh single-flight and retry-once logic in the client prevents loops.

## 5. Abuse protection

| Layer | Control |
| --- | --- |
| Guest chat | 5 messages per guest, server-side ledger, no client trust |
| Registered chat | configurable daily limit (0 = unlimited today) |
| Interview | 3 sessions/day, server-side conditional increment |
| Burst | 60 interview requests/min, 10 starts/min per user |
| Provider spend | global and per-entry daily caps, fail closed |
| Provider failures | per-entry cooldown, credential invalidation on 401/403 |

## 6. Residual risk and recommendations

1. Disable Swagger and detailed health in production (S9, S10) — release conditions.
2. Put a proxy-level rate limit in front of the API for multi-instance deployments (S11).
3. Move from token-estimated spend to provider-reported billing if invoices must reconcile exactly.
4. Re-run `mvn dependency-check` (or the CI `dependency-review-action`) once network access allows a
   full Maven advisory database refresh.
5. Add admin UI copy clarifying `VALID` means "credential present" (S12).
