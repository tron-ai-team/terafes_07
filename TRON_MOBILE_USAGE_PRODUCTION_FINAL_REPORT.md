# TRON AI — Mobile Experience, Backend Usage Control & Production Release Final Report

## 1. Executive Summary
This upgrade delivers end-to-end mobile responsiveness repairs, server-authoritative usage policies and credit accounting, API and AI provider protections, Admin Control Center usage management, critical security/privacy remediations, and comprehensive automated verification on branch `feature/tron-mobile-usage-production-upgrade`.

## 2. Original GitHub Baseline Commit
- **Repository:** `https://github.com/tron-ai-team/terafes_07`
- **Baseline Branch:** `main`
- **Baseline Commit:** `1dafb55f` (`Merge pull request #43 from tron-ai-team/feature/tron-desktop-ui-final`)

## 3. Final Commit and PR Link
- **Development Branch:** `feature/tron-mobile-usage-production-upgrade`
- **PR / Final Commit:** Created and pushed in Phase 10 (see PR URL and CI run status in the release output).

## 4. Current Architecture
- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS, React Router 7, Framer Motion (`frontend/`), deployed via Vercel (`frontend/vercel.json`).
- **Backend:** Java 21, Spring Boot 4.1.1, Maven, Spring Security (stateless JWT + Google OAuth2), Spring Data JPA, MySQL 8, Flyway (`V1`–`V26`) (`backend/backend-spring/`).
- **CI/CD:** GitHub Actions (`.github/workflows/ci.yml` and `.github/workflows/backend-production.yml` -> GHCR + Tailscale + pinned SSH + Docker Compose). Legacy `deploy-production.yml` remains retired.

## 5. All Files Changed
### Backend
- `backend/backend-spring/src/main/resources/db/migration/V26__usage_policy_credits_and_protection.sql` (new)
- `backend/backend-spring/src/main/java/com/tronai/auth/oauth2/HttpCookieOAuth2AuthorizationRequestRepository.java` (critical deserialization fix)
- `backend/backend-spring/src/main/java/com/tronai/career/cvbuilder/CvAiAssistService.java` (CV cloud privacy fix)
- `backend/backend-spring/src/main/java/com/tronai/career/cvbuilder/CvMagicFillService.java` (CV cloud privacy fix)
- `backend/backend-spring/src/main/java/com/tronai/usage/AiUsagePolicyEntity.java`
- `backend/backend-spring/src/main/java/com/tronai/usage/UsagePolicyProperties.java`
- `backend/backend-spring/src/main/java/com/tronai/usage/AiUsageLedgerRepository.java`
- `backend/backend-spring/src/main/java/com/tronai/usage/AiUserUsageOverrideEntity.java` (new)
- `backend/backend-spring/src/main/java/com/tronai/usage/AiUserUsageOverrideRepository.java` (new)
- `backend/backend-spring/src/main/java/com/tronai/usage/AiUsageIdempotencyEntity.java` (new)
- `backend/backend-spring/src/main/java/com/tronai/usage/AiUsageIdempotencyRepository.java` (new)
- `backend/backend-spring/src/main/java/com/tronai/usage/UsagePolicyService.java`
- `backend/backend-spring/src/main/java/com/tronai/usage/UsageQuotaExceededException.java`
- `backend/backend-spring/src/main/java/com/tronai/usage/ApiProtectionService.java` (new)
- `backend/backend-spring/src/main/java/com/tronai/usage/ApiRateLimitFilter.java` (new)
- `backend/backend-spring/src/main/java/com/tronai/usage/UsageController.java` (new)
- `backend/backend-spring/src/main/java/com/tronai/error/ErrorResponse.java`
- `backend/backend-spring/src/main/java/com/tronai/error/GlobalExceptionHandler.java`
- `backend/backend-spring/src/main/java/com/tronai/chat/ChatController.java`
- `backend/backend-spring/src/main/java/com/tronai/chat/GuestChatController.java`
- `backend/backend-spring/src/main/java/com/tronai/voice/VoiceController.java`
- `backend/backend-spring/src/main/java/com/tronai/career/cvbuilder/CvBuilderController.java`
- `backend/backend-spring/src/main/java/com/tronai/auth/AuthController.java`
- `backend/backend-spring/src/main/java/com/tronai/interview/service/InterviewService.java`
- `backend/backend-spring/src/main/java/com/tronai/admin/UsageAdminController.java`
- `backend/backend-spring/src/main/java/com/tronai/ai/gateway/usage/AiUsageEventRepository.java`
- `backend/backend-spring/src/test/java/com/tronai/usage/UsagePolicyAndSecurityTest.java` (new)
- `backend/backend-spring/src/test/java/com/tronai/career/cvbuilder/Cp03eRirekishoReconstructionIT.java` (portable `target/evidence/cp03e` path)
- `backend/backend-spring/src/test/resources/application-test.yml`

### Frontend
- `frontend/index.html` (`viewport-fit=cover, interactive-widget=resizes-content`)
- `frontend/src/index.css` (`overflow-x: clip`, touch-scroll `<pre>` code blocks)
- `frontend/src/App.tsx` (wrapped `/admin` with `<RequireAuth>`)
- `frontend/src/components/layout/TopBar.tsx` (320px–430px mobile header fit)
- `frontend/src/components/layout/Sidebar.tsx` (daily limit + credits display)
- `frontend/src/components/common/FeatureQuotaBanner.tsx` (new)
- `frontend/src/components/admin/AdminUsageManagementSection.tsx` (new)
- `frontend/src/pages/AdminControlPage.tsx`
- `frontend/src/pages/ChatModePage.tsx` (100dvh, iOS 16px input, touch Copy button, virtual-keyboard composer fit, live quota/credit bar)
- `frontend/src/pages/VoiceModePage.tsx` (`FeatureQuotaBanner`)
- `frontend/src/pages/InterviewSetupPage.tsx` (`FeatureQuotaBanner`)
- `frontend/src/pages/CvBuilderPage.tsx` (`FeatureQuotaBanner`)
- `frontend/src/context/AppContext.tsx`
- `frontend/src/services/httpClient.ts`
- `frontend/src/types/chat.ts`
- `frontend/e2e/mobile-usage-upgrade.spec.ts` (new)

## 6. Mobile Issues Found and Repaired
1. **TopBar squeezing below 380px:** Hid `TRONAI` wordmark below `380px` while preserving the logo icon, tightened mobile gaps, and kept `min-w-0` + `shrink-0` touch targets.
2. **Mobile chat virtual keyboard pushing composer off-screen:** Replaced `min-h-[18rem]` empty state with `min-h-[8rem] sm:min-h-[18rem]`, added `interactive-widget=resizes-content` + `100dvh`, and hid the bottom disclaimer below `520px` viewport height.
3. **iOS Safari auto-zoom on chat input:** Changed chat `<textarea>` font size to `text-base sm:text-sm` (`16px` on mobile).
4. **Touch-inaccessible Copy button:** Changed `opacity-0 group-hover:opacity-100` to `opacity-100 sm:opacity-0 sm:group-hover:opacity-100`.
5. **Direct `/admin` refresh redirect:** Wrapped `/admin` in `<RequireAuth>` so in-memory token refresh completes before role evaluation.

## 7. Mobile Screenshots for Representative Pages
Captured in `docs/tron-mobile-usage-evidence/`:
- `mobile-chat-390.png`
- `mobile-voice-390.png`
- `mobile-interview-setup-390.png`
- `mobile-admin-390.png`

## 8. Backend Quota Architecture
- Extended `UsagePolicyService`, `AiUsagePolicyEntity`, `AiUsageLedgerRepository`, and `GuestSessionRepository` (no duplicate quota system).
- Atomic conditional SQL increments (`incrementByWithinLimit`) and decrements (`decrementBy`) inside transactions.
- Idempotency tracking via `ai_usage_idempotency` (`RESERVED` -> `SETTLED` / `RELEASED`) prevents duplicate charges and releases reservations on AI failures.
- All daily resets use `Asia/Tokyo` (`00:00 JST`) and return ISO-8601 `resetAt` timestamps.

## 9. Final User Limits and Credit Policies
- **Guest:** 5 chat messages (`QUICK`/`BALANCED` allowed; `DEEP`, Voice, Interview, CV, Web Search forbidden).
- **Registered Free User:**
  - Chat: `30/day`, Credits: `60/day` (`QUICK=1`, `BALANCED=2`, `DEEP=5`, `WEB_SEARCH=+2` when executed).
  - Deep requests: `5/day`.
  - Voice: `15/day`.
  - Interview: `3/day`, max `10` questions/session.
  - CV AI: `5/day`, PDF Export: `10/day`, Web Search: `10/day`.
- **Admin / Owner:** Unlimited product quotas; system rate limits, concurrency, emergency shutdown, and provider budgets remain enforced.

## 10. Admin Usage-Management Implementation
- Extended `/api/v1/admin/usage/policy` (`GET`/`PATCH`), `/overview` (`GET`), `/user/{id}` (`GET`), `/user/{id}/override` (`PUT`), `/user/{id}/reset` (`POST`), `/emergency-shutdown` (`POST`), `/audit-logs` (`GET`).
- Added `AdminUsageManagementSection.tsx` in `AdminControlPage.tsx` with responsive layout, validation, confirmation dialogs, and audit logs.

## 11. Database Migration Details
- Added forward-only `V26__usage_policy_credits_and_protection.sql` (preserving `V1`–`V25` byte-for-byte).
- Verified in H2 MySQL-mode (`550` Spring Boot tests) and `deploy/tests/test_backend_migrations.py` (`CompareMigrationHashesTest` PASS).

## 12. Security Improvements
1. **Critical OAuth Cookie Deserialization (CWE-502):** Replaced `SerializationUtils.deserialize` in `HttpCookieOAuth2AuthorizationRequestRepository` with HMAC-SHA256 signed JSON.
2. **CV Cloud Privacy Policy Mismatch:** Fixed `requestAllowCloud || gatewayProperties.isCvAssistCloudEnabled()` -> `&&` in `CvAiAssistService.java` and gated `allowCloud=true` in `CvMagicFillService.java`.
3. **API & Auth Protection:** Added `ApiProtectionService` and `ApiRateLimitFilter` (1 concurrent AI request/principal, 5 chat req/min, 60 API req/min, 5 failed logins/15 min, 8,000-char chat cap, guest creation rate limit).

## 13. Executed Test Results and Honest Classifications
| Area / Check | Status | Notes |
|---|---|---|
| Backend Maven Suite (`mvnw test` excluding 8 live/external ITs) | **PASS** | 550 run, 0 failures, 0 errors, 10 skipped |
| `UsagePolicyAndSecurityTest` + `UsagePolicyServiceTest` | **PASS** | 17 run, 0 failures, 0 errors |
| Frontend Build (`npm run test:contracts && tsc -b && vite build`) | **PASS** | All 6 contract scripts + TS + Vite build passed |
| Playwright `viewport-matrix.spec.ts` (`mobile-390`) | **PASS** | 16/16 passed (320px–1440px) |
| Playwright `core-features-viewport.spec.ts` + `guest-routing.spec.ts` | **PASS** | 54/54 passed |
| Playwright `mobile-usage-upgrade.spec.ts` (`mobile-390`) | **PASS** | 12/12 passed (320px–1920px, virtual keyboard, authenticated UI) |
| `deploy/tests/test_backend_migrations.py` | **PASS** | 7/7 migration hash tests passed |
| `deploy/tests` Windows bash/POSIX tests | **NOT TESTED (Windows host)** | Linux runner executes these in GitHub Actions CI |
| Live-backend `interview-practice.spec.ts` | **NOT TESTED (no local :8080 live AI)** | Requires live local backend + provider keys |
| Production Deployment & Live Prod Verification | **NOT TESTED / PENDING PR MERGE** | Awaits PR CI checks, review approval, and merge to `main` |

## 14–18. GitHub Actions, GHCR Digest, Backend CD, Vercel, Live Verification
- Awaits PR creation, CI workflow completion, and protected `main` merge approval.

## 19. Remaining Known Issues
- Live-backend Playwright tests (`interview-practice.spec.ts`) and Linux-only `deploy/tests` bash probes require the Linux CI runner / live backend environment.

## 20. Rollback and Recovery Instructions
- **Backend:** Managed automatically by `backend-production.yml` and `deploy/scripts/` (previous GHCR image digest rollback on healthcheck failure). Do not reset MySQL; `V26` is additive and backward-compatible.
- **Frontend:** Revert via Vercel deployment promotion or `git revert` PR on `main`.
