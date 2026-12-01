# Mission 02 — Three AI Pools (Quick / Balanced / Deep)

**Status:** IMPLEMENTED (backend), public UI wiring PARTIAL
**Depends on:** Mission 01

## Schema (additive, V23)

`ai_pool_entries`: `id, pool, position, provider, model_id, credential_alias, enabled, timeout_seconds, max_retries, cooldown_seconds, quota_group, daily_budget_cents, created_at, updated_at, version`.

`UNIQUE (pool, position)` prevents ambiguous ordering. No fixed key cap; entries are unbounded per pool.

## Behaviour

| Requirement | Implementation |
|---|---|
| Independent pools | `AiPool` enum + per-pool ordered query |
| Priority failover X→Y→Z | `AiPoolExecutor` iterates resolved routes in order |
| Disabled key/entry skipped | entry `enabled=false`; credential `enabled=false` |
| Cooldown + recovery | in-memory `openUntil` per entry id; cleared on success |
| Bounded attempts | `MAX_ATTEMPTS = 4`, entries bounded per request |
| No Deep→Quick downgrade | DEEP resolves only DEEP entries |
| Public payload hides provider/model | `/api/v1/ai/pools` returns id, description, available only |
| Legacy mode compatibility | `AiPool.fromString` maps FAST/SMART/QUALITY/CLOUD/ULTRA/AUTO |
| Per-request usage event | existing `AiUsageService` records provider/model/mode, never prompt text |
| Configurable model assignment | admin `PATCH /api/v1/admin/ai/pools/entries/{id}` |
| Budget guard | stored per entry (`daily_budget_cents`) but **not yet enforced** |

## Tests

`AiPoolServiceTest` (4) — order preserved, disabled skipped, local-only excludes cloud, reorder validation, unavailable without credential.
`AiPoolExecutorTest` (3) — failover order, honest exhaustion without provider names, auth failure marks credential and records failure.
All pass.

## Known gaps (honest)

1. **Frontend still sends legacy modes.** Authenticated chat continues to use `AiModelRouter`; pool routing is active for guest chat and available to callers that set `pool`. Wiring chat/interview to pools is the next slice.
2. Per-entry `timeoutSeconds` is stored but providers use the global `tron.ai.request-timeout-seconds`.
3. `daily_budget_cents` and `quota_group` are captured but no budget ledger accounts spend yet.
4. Streaming failover is not implemented (no streaming path in the gateway).

## Next safe step

Map chat request `mode` → pool in `ChatService.generateViaGateway` after a characterization test proving the legacy chain still passes.
