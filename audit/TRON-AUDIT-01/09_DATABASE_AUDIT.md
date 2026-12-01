# 09 — Database Audit

**Engine:** MySQL 8 (`utf8mb4_unicode_ci`), schema `tron_ai`, Flyway owns schema, Hibernate `ddl-auto=validate`.
**Not performed:** no database was created, migrated, reset or queried. No production database was contacted. All findings are from migration SQL and entity sources.

---

## 1. Migration inventory (22 files, forward-only)

| Version | File | Purpose |
|---|---|---|
| V1 | `V1__initial_schema.sql` | `users`, `user_settings` |
| V2 | `V2__auth_and_persistence.sql` | refresh tokens, chat sessions/messages, CV docs/profiles, interview sessions/messages/analysis, voice sessions, agent runs |
| V3 | `V3__agent_runs.sql` | agent runs/steps/results |
| V4 | `V4__ai_profiles.sql` | AI profile columns + session locking |
| V5 | `V5__provider_trace.sql` | provider/model trace on chat sessions |
| V6 | `V6__desktop_agent.sql` | devices, pairing, tasks, approvals, file-change metadata |
| V7 | `V7__experience_language.sql` | voice session language |
| V8 | `V8__task_thread_and_browser.sql` | task messages, browser session metadata |
| V9 | `V9__pairing_reconciliation.sql` | pairing conflict handling |
| V10 | `V10__user_identities_and_device_link.sql` | Google identities, device-link columns |
| V11 | `V11__device_link_public_request.sql` | opaque public request id + unique index |
| V12 | `V12__ai_gateway_usage_quota.sql` | usage events, quota reservations, provider health |
| V13 | `V13__agent_task_ai_profile.sql` | AI profile on tasks |
| V14 | `V14__v4_supervisor_admin_agent.sql` | supervisor plans/milestones/events, platform control, agent engine sessions, admin audit |
| V15 | `V15__v4c_agent_engine_device.sql` | engine session → device binding |
| V16 | `V16__career_center.sql` | jobs, matches, applications, CV enhancements, ops checkpoints |
| V17 | `V17__career_center_v1.sql` | candidate profiles, CV builder drafts/versions/suggestions, company analyses |
| V18 | `V18__career_center_v1_templates.sql` | CV templates |
| V19 | `V19__candidate_profile_master.sql` | structured personal/address fields |
| V20 | `V20__cv_builder_soft_delete.sql` | `deleted_at` + partial index |
| V21 | `V21__career_job_source_cache.sql` | shared job-source cache with expiry |
| V22 | `V22__interview_v2_memory.sql` | `engine_state_json` on interview sessions |

All migrations are additive (no destructive `DROP`), and several comments explicitly note H2 compatibility for tests. `baseline-on-migrate: true` is set.

---

## 2. Schema statistics

| Metric | Value |
|---|---|
| Tables created | 51 matched by `CREATE TABLE IF NOT EXISTS` (plus ALTER-only objects) |
| JPA entities | 50 |
| Foreign keys | 62 |
| Explicit indexes | 48 |
| Unique constraints/indexes | 20 |
| `ON DELETE` clauses | 60 (predominantly `CASCADE` on user-owned rows) |

---

## 3. Entity ↔ schema comparison

- **50 entities, 51 tables.** The only table with no entity is **`desktop_device_access`** (created for device-link access), which has **no Java reference** anywhere in `src/main/java`. It is either legacy or used only by raw SQL; treat as dead schema.
- Every entity declares an explicit `@Table(name=…)`; no entity points at a missing table, so `ddl-auto=validate` should pass **if** column mappings match. This could not be executed (no MySQL).
- Naming is consistent (`snake_case`), and migrations avoid MySQL-only `AFTER` clauses for H2 test parity.

---

## 4. Data model duplication (structural debt)

| Concept | Implementations | Risk |
|---|---|---|
| CV documents | `cv_documents` + `cv_profiles` (uploaded/parsed) **and** `cv_builder_drafts` + `cv_builder_versions` + `cv_ai_suggestions` (structured) | Two sources of truth; profile sync copies data between them; delete semantics differ (documents hard-delete, drafts soft-delete via `deleted_at`) |
| Agent execution | `agent_runs`/`agent_steps`/`agent_results` (interview-prep), `agent_tasks`/`agent_task_steps`/`agent_task_messages` (desktop), `agent_engine_sessions` (native engines) | Three parallel models; only the first has a (hidden) UI |
| AI profiles | `ai_profiles` table + `AiProfile` enum + `user_settings.preferred_ai_profile` | Profile semantics can drift between enum, DB row and client string |
| Suggestions | `cv_ai_suggestions`, `company_cv_suggestions` | Similar shapes, separate lifecycles |
| Candidate data | `candidate_profiles` (structured + JSON sections) and `cv_profiles.raw_text_excerpt` | Duplicate candidate facts with different freshness |

---

## 5. Integrity and constraints

**Good**
- Every user-owned table carries `user_id` with FK → `users(id)` and `ON DELETE CASCADE`.
- Chat/interview child rows cascade from their session; unique `(user_id, client_session_id)` prevents duplicate chat sessions.
- Token hashes are indexed (`idx_refresh_token_hash`), enabling constant-time lookup.
- Soft delete on drafts is indexed: `(user_id, deleted_at)`.
- Job-source cache has an expiry index for cleanup.

**Risks**
| ID | Risk | Evidence | Impact |
|---|---|---|---|
| DB-01 | Large `LONGTEXT` JSON blobs (`engine_state_json`, `plan_json`, `steps_json`, `request_json`) with no schema validation | V14, V16, V22 | Corruption is silent; migrations cannot evolve the shape |
| DB-02 | Missing composite indexes for common orderings (`chat_messages(session_id)` only; no `(session_id, created_at)`) | V2 | Sorting long conversations requires filesort; fine at beta scale |
| DB-03 | Soft-deleted drafts are excluded by application queries only; no DB-level guarantee | V20 | A missed `deletedAt IS NULL` filter leaks deleted drafts |
| DB-04 | `desktop_device_access` unused | no Java reference | Confusing schema; possible orphaned rows |
| DB-05 | Role/OWNER assignment has no API/table constraints | `users.role` default `USER`; no admin role management | Operational risk (manual SQL) |
| DB-06 | No retention policy for `ai_usage_events`, `voice_sessions`, `admin_audit_logs`, `agent_*` history | schema | Unbounded growth |
| DB-07 | `ddl-auto=validate` unverified in this audit | no MySQL | A column mismatch would fail only at startup/deploy |

---

## 6. User data isolation

Spot-checked repository usage:

| Area | Isolation mechanism | Verdict |
|---|---|---|
| Chat | `findByUserIdAndClientSessionId`, `findByUserIdOrderByUpdatedAtDesc`, explicit `getUser().getId().equals(userId)` filter | Strong |
| Interview | `findByIdAndUserId` for detail/report/delete/repeat; `getAnalysis` verifies ownership when authenticated | Strong |
| CV | `findByIdAndUserId`, `listUserDocuments(userId)` | Strong |
| CV Builder | draft ownership checks in service; photo access through draft | Strong |
| Company analysis | `findByIdAndUser_Id` | Strong |
| Agent runs | `getUserRun(userId, runId)` | Strong |
| Job saves / applications | user-scoped repositories | Strong (no UI) |
| Voice | session keyed by user; audio clips are global UUIDs with TTL | Acceptable |
| Admin | role-gated, not user-scoped (by design) | Acceptable |

No endpoint was found that returns another user's row based on a client-supplied id without an ownership predicate.

---

## 7. Migration hygiene

- Named versions, no repeats, no `V0`, no gaps.
- `V22` is 2 lines and purely additive — good incremental style.
- `baseline-on-migrate: true` means an existing non-Flyway schema would be baselined silently; confirm production `flyway_schema_history` is authoritative before any migration work.
- CI includes `deploy/tests/test_backend_migrations.py` and a disposable MySQL smoke (`smoke_backend_production.py`), but this audit did not run them.
