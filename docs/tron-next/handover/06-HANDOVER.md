# Mission 06 — Usage Control

**Status:** PARTIAL (server enforcement + guest chat implemented; policy UI and registered chat cap wiring pending)
**Depends on:** Mission 02 (guest chat uses the pool executor)

## Schema (additive, V24)

- `ai_usage_policies` — single configurable row (provisional fixtures):
  guest 5 chat requests, `TRIAL_ONCE`, registered chat 0 = unlimited, interview 3/day, `Asia/Tokyo`.
- `ai_usage_ledger` — `(principal_type, principal_id, feature, usage_day)` unique, `used` counter.
- `guest_sessions` — random UUID guest id, `requests_used`, `revoked`, `linked_user_id` (transfer hook, unused).

## Enforcement

| Rule | Implementation |
|---|---|
| Guest 5 requests | Conditional `UPDATE ... WHERE used < limit` in `GuestSessionRepository.consumeOne` |
| Guest chat only | Only `/api/v1/chat/guest/**` is anonymous; all other product APIs still `authenticated()` |
| Registered interview 3/day | `InterviewService.startInterview` calls `consumeInterviewSession` inside the start transaction |
| Retry does not double charge | Failed start rolls the transaction back, so the ledger increment is undone |
| System failure refund | Guest call failure calls `refundGuest`; pool exhaustion is not charged |
| Atomicity | Single conditional increment; insert race caught via unique constraint then retried |
| Admin visibility | `GET /api/v1/admin/usage/policy`, `GET /user/{id}`, `POST /user/{id}/reset` |
| Client never decides quota | Responses carry `limit/used/remaining`; 429 carries `X-Quota-Limit` / `X-Quota-Remaining` |

## Tests (`UsagePolicyServiceTest`, H2 + Flyway)

| Test | Result |
|---|---|
| 1–3 interviews allowed, 4th denied | PASS |
| Per-user isolation | PASS |
| Guest 1–5 allowed, 6th requires sign-in | PASS |
| Guest refund restores one request | PASS |
| Admin reset clears today's interview usage | PASS |

Focused total: 5/5 pass.

## Honest gaps

1. **Guest chat UI is not built.** The API exists; the React chat page does not yet show remaining requests or the sign-in CTA.
2. **Registered chat daily cap is not enforced** because the owner has not chosen a value (0 = unlimited fixture). Enforcing an invented number would be worse than leaving it configurable.
3. Interview quota is per `startInterview` call; a duplicate submit of the same form charges again (no idempotency key yet).
4. Guest tokens are rotatable by clearing local storage; there is no IP/device abuse limit yet.
5. `guestResetScope=DAILY` is stored but the enforcement path only implements `TRIAL_ONCE`.
6. Policy values are explicitly provisional and must be approved before public launch.

## Next safe step

Add an idempotency key to interview start, then wire the guest quota response into `ChatPage` and the sign-in CTA.
