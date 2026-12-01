# LV-07 — Access Control Handover

## Authentication & accounts

- `/career/interview/*` routes are wrapped in `RequireAuth`.
- `POST /interviews/start` requires a principal; guests are rejected (HTTP 401 at the security
  layer and again in `InterviewService`).
- Suspended or disabled accounts are rejected by `JwtAuthenticationFilter` (403) and by the
  service check.

## Daily quota

- Default policy: **3 interview sessions per user per day**, timezone `Asia/Tokyo`
  (`tron.usage.interview-daily-limit`, `tron.usage.quota-timezone`).
- Enforcement is a single conditional SQL increment (`incrementWithinLimit`) on
  `ai_usage_ledger` inside the start transaction, so simultaneous requests cannot both pass.
- If start fails after consumption, the transaction rolls the counter back; the admin reset
  endpoint and `refundInterviewSession` remain available.
- `GET /api/v1/interviews/quota` exposes limit/used/remaining/reset; the setup page and room
  show the remaining count and block at zero. `429` responses carry `X-Quota-Limit` /
  `X-Quota-Remaining` via the existing exception handler.
- Test profile raises the limit to 100 so the legacy endpoint suite is not quota-blocked;
  `UsagePolicyServiceTest` still verifies the 3/day fixture.

## Validation & abuse

- Language restricted to `ja`/`en` (400 otherwise).
- Difficulty validated against the three modes (400 otherwise).
- Answer text: non-empty and ≤ 4000 characters (422 otherwise).
- Question count: 1…15 (`tron.interview.max-questions`).
- Duration: 45 minutes (`tron.interview.max-duration-minutes`); exceeding it closes the
  session gracefully with analysis.
- Global active-session ceiling remains 1000 (`InterviewSessionManager`).

## Documented policy decisions (not blocking)

- Reset timezone, exact daily cap and whether abandoned sessions should be refunded remain
  owner decisions (`docs/tron-next/DECISIONS-PENDING.md`). They are configurable.
- Per-IP/per-user HTTP rate limiting is not implemented beyond quota, the session ceiling and
  the AI gateway queue; adding a limiter would change shared security behaviour and is left
  for owner approval.
