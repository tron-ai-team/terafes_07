# 10 — Security Audit

**Method:** static, non-destructive review of source + configuration. No production system was contacted. No secret values are reproduced in this document (scans are reported as counts and masked patterns).

---

## 1. Summary

| Area | State |
|---|---|
| Authentication | JWT access token (15 min) + rotating refresh cookie; BCrypt; OAuth2 Google optional |
| Authorization | Route-level rules + `@PreAuthorize` on admin; per-user ownership checks in services |
| User data isolation | Strong: repository methods keyed by `userId`; spot-checked across chat, interview, CV, CV builder, company analysis, agent runs |
| CSRF | **Disabled**; cookie is `SameSite=Lax` (prod default) |
| Rate limiting | **None** |
| Secret handling | Prod startup validator enforces DB password/JWT/CORS/cookie; no committed secrets detected by heuristic scan |
| Dependency scan | `npm audit --omit=dev` → **0 vulnerabilities**; backend has no dependency scanner configured |
| SSRF | `SafeUrlFetcher` blocks private hosts on the initial URL, but follows redirects |
| Upload safety | MIME + size checks; no magic-byte validation |
| Desktop agent | Approval MACs, command policy, workspace guard; WS endpoint `permitAll` with device handshake |

---

## 2. Findings

| ID | Severity | Finding | Evidence | Mitigation |
|---|---|---|---|---|
| SEC-01 | **High** | No rate limiting or request throttling on any endpoint, including login, registration, AI generation and voice. | `grep -r RateLimit` over backend returns nothing; no bucket4j/spring-limiter dependency in `pom.xml`. | Add per-IP + per-user limits (login 5/min, AI 20/min, voice 10/min) at Nginx and/or a filter; return 429 (UI already handles 429). |
| SEC-02 | Medium | CSRF protection disabled while the refresh token travels in a cookie. | `SecurityConfig.java` `.csrf(csrf -> csrf.disable())`; `AuthService` sets `HttpOnly` refresh cookie with `SameSite=Lax`. | Keep `SameSite=Lax/Strict` in prod (validator enforces secure when `None`), require `Origin`/`Referer` check on `/auth/refresh` and `/auth/logout`, or add a CSRF token for cookie-bearing POSTs. |
| SEC-03 | Medium | `SafeUrlFetcher` validates the initial host but `Jsoup.connect(...).followRedirects(true)` is not re-validated, so a public URL can redirect to `127.0.0.1`/metadata IPs (SSRF). | `career/company/SafeUrlFetcher.java:18–29` (`validate` before connect; redirects allowed). | Disable redirects and follow manually with `validate()` on each hop; block link-local `169.254.169.254` explicitly; cap redirect count. |
| SEC-04 | Medium | Upload validation trusts client-declared `Content-Type`; no magic-byte/file-signature check. Photos restricted to jpeg/png/webp by header only; CV extractors key off filename/content type. | `CandidateProfileService.java:28,162–171`; `CvService.java:76–79`. | Sniff magic bytes, re-encode images, store outside web root and serve with `Content-Disposition: attachment` + `X-Content-Type-Options: nosniff`. |
| SEC-05 | Medium | Swagger UI and OpenAPI docs are public in every profile. | `SecurityConfig` permits `/v3/api-docs/**`, `/swagger-ui/**`; `application.yml` sets those paths. | Disable springdoc in `prod` or require ADMIN. |
| SEC-06 | Medium | Validation depends entirely on `ddl-auto=validate` succeeding at boot; this was **not** verifiable here (no MySQL). A schema/migration drift would surface only at deploy. | `application.yml` `ddl-auto: validate`; `deploy/tests/test_backend_migrations.py` exists but was not run. | Run migrations against a disposable MySQL in CI (already partially covered by `smoke_backend_production.py`) and gate release on it. |
| SEC-07 | Low | `/admin` SPA route is not behind `RequireAuth`; guests see the admin shell before the 403. | `App.tsx:236`; backend enforces role. | Wrap in `RequireAuth` + role gate for clean UX. |
| SEC-08 | Low | Development JWT fallback secret exists in `application.yml`. | `jwt.secret: ${JWT_SECRET:tron-ai-development-only-secret-key-…}`. | Acceptable because `ProductionStartupValidator` rejects short/blank secrets in `prod`; document that `prod` profile is mandatory. |
| SEC-09 | Low | Voice audio clips are public by UUID and cached `no-store`; UUIDs could leak via logs/referrer. | `SecurityConfig` permits `/api/v1/voice/audio/**`; `AudioStoreService` TTL 600 s, max 20. | Keep short TTL; consider signed URLs if audio becomes sensitive. |
| SEC-10 | Low | No account lockout/credential-stuffing defence beyond BCrypt. | `AuthService` login path. | Add lockout/backoff (ties to SEC-01). |
| SEC-11 | Low | Admin audit log exists but has no UI and is not surfaced to operators. | `GET /api/v1/admin/audit`, 0 FE references. | Expose read-only audit view. |
| SEC-12 | Info | Secret scan heuristic: 12 files match `sk-`/`ghp_` patterns, but all are false positives (`"task-"` substring, test fixtures like `SECRET = "sk-…"`, locale strings, binary media). No private keys or AWS keys found. | `git grep` masked output; `AKIA…` 0, `BEGIN PRIVATE KEY` 0. | Keep the CI secret heuristic; consider gitleaks for depth. |
| SEC-13 | Info | Frontend access token kept in memory only; refresh cookie `HttpOnly`; no token in localStorage. | `httpClient.ts` `inMemoryAccessToken`; `AuthService` cookie builder. | Preserve this design. |
| SEC-14 | Info | CORS rejects `*` with credentials and requires explicit origins in prod. | `CorsConfig.java`; `ProductionStartupValidator.java:45–47`. | Preserve. |
| SEC-15 | Info | Password reset, email verification and MFA are absent. | No endpoints/entities for reset/verification/MFA. | Out of scope for beta, but note for production hardening. |

---

## 3. Authentication and authorization review

**Correct behaviours verified in source**
- Access token validated and the **user reloaded from DB on every request**; suspended accounts are rejected even with a valid token (`JwtAuthenticationFilter`).
- Refresh tokens persisted (`refresh_tokens`) and revoked on logout; refresh cookie is `HttpOnly`, `Secure` configurable, `SameSite` configurable.
- OAuth2 success handler links identities via `user_identities` (provider + subject), preventing account duplication.
- Admin endpoints protected twice: path matcher `hasAnyRole("ADMIN","OWNER")` and class-level `@PreAuthorize`.
- Ownership checks use `findByIdAndUserId` / filters on the authenticated id, and 404 (not 403) to avoid enumeration.

**Gaps**
- No step-up auth for destructive admin actions (suspend/restore, platform control).
- Role is read from the DB row (good) but there is no role-management API; OWNER/ADMIN must be set directly in the database.
- Desktop device tokens: WS handshake is the only gate; HTTP path is `permitAll` (`SecurityConfig`). A stolen device token grants agent-task control until revoked — there is no rotation policy in code.

---

## 4. Desktop agent permission boundaries

Presence of boundary controls (source):
- `CommandPolicyEngine`, `WorkspaceGuard` (backend) with tests (`CommandPolicyEngineTest`, `WorkspaceGuardTest` passed).
- Approval MACs per action (`ApprovalTokens.mac(...)`, `ToolGatewayApprovalTest`), approval TTL 300 s, max actions 50, max file bytes 1 MB.
- `tron.agent.opencode.reject-core-workspace: true` prevents the server from targeting its own workspace.
- Browser cookies/credentials are documented as staying on the desktop (`V8` migration comment; `agent_browser_sessions` stores metadata only).

**Not verified:** actual sandboxing effectiveness on Windows, terminal command allowlist completeness, path traversal resistance at runtime. Live agent tests are excluded from CI.

---

## 5. AI tool-execution boundaries

- Cloud/local provider overrides are validated against an allowlisted model catalogue and blocked when `allowCloud=false`.
- Search results pass through `SearchResultSanitizer`; prompt-injection fixtures are unit-tested (`SearchDecisionPolicyTest` rejects prompts containing API keys).
- Interview prompts instruct the model not to invent experience.
- **Residual risk:** model output is rendered as Markdown; any HTML passed through `MarkdownContent` must be sanitised (component should be reviewed if raw HTML is enabled). No runtime XSS test exists.

---

## 6. Dependency posture

- Frontend production dependencies: `npm audit --omit=dev` → `{low:0, moderate:0, high:0, critical:0, total:0}` (evidence: `evidence/npm_audit.json`).
- Dev dependencies were not scanned (omitted intentionally to focus on shipped risk); run `npm audit` without `--omit=dev` before release.
- Backend: no OWASP dependency-check or Snyk step in CI. Versions are current majors (Spring Boot 4.1.1, JJWT 0.12.6, PDFBox 3.0.4, POI 5.4.0), but nothing enforces CVE monitoring.
- GitHub Actions pins third-party actions to full SHAs in release workflows (good); `ci.yml` uses tags for checkout/setup actions (acceptable, minor supply-chain difference).

---

## 7. Priority

1. **SEC-01** rate limiting (P0 for a public exhibition).
2. **SEC-03** SSRF redirect bypass (P1).
3. **SEC-02 / SEC-05** CSRF hardening + docs exposure (P1/P2).
4. **SEC-04** upload signature validation (P2).
5. Everything else is hardening (P3).
