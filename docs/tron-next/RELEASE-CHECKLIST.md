# Release Checklist — MISSION 20 (PREPARATION ONLY)

**Status:** `RELEASE BLOCKED — NOT DEPLOYED`
**Reason:** the local release gate is not met (missions 05–19 incomplete, no live provider smoke, frontend not rebuilt against pool APIs).

## Local gate

| Check | Status |
|---|---|
| Branch is `feature/tron-next-upgrade` | PASS |
| No tracked file outside intended scope changed | PASS (see final status) |
| Compile (JDK 21) | PASS |
| New focused tests | PASS 15/15 |
| Regression slice | PASS 42/42 |
| Full Maven suite | 459 run, 0 failures, 2 errors (pre-existing hard-coded paths), 3 skipped — `evidence/06-full-suite.txt` |
| Frontend build / contracts | NOT RUN (no frontend files changed) |
| Secret scan of diff | PASS (no key material; slots store refs/ciphertext only) |
| Migrations additive only | PASS (V23, V24; V1–V22 untouched) |
| Live AI EN/JA smoke | BLOCKED — no authorized local credentials |
| Playwright journeys | NOT RUN |
| Owner decisions D1–D10 | OPEN |

## What a future PR would contain (not created)

- **Title:** `feat(ai): owner-managed Quick/Balanced/Deep pools, credential slots and server-side usage limits`
- **Files:** 2 migrations, `com.tronai.ai.pool` (8 classes), `com.tronai.usage` (5 classes), guest chat controller, 2 admin controllers, 4 tests, provider/gateway wiring, security + error handler edits, docs.
- **Known risks:** provider constructors gained an autowired credential dependency; admin mutations are OWNER-only; guest endpoints are new public surface; pool routing is not yet used by authenticated chat.
- **Rollback:** revert the code and leave V23/V24 in place (additive, unused by old code); no data loss.
- **Production secret names (names only):** existing provider env names, plus optional `TRON_AI_SECRET_MASTER_KEY` for encrypted slot storage.

## Operator steps that were NOT performed

No push, PR, merge, tag, workflow dispatch, SSH, Vercel action, production DB access or secret change.

## Future GPU activation

Remains a separate, owner-approved project. No GPU work was started.
