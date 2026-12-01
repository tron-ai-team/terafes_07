# Migration Verification — V22 → V23 → V24 → V25

Date: 2026-12-01
Database: MySQL 8.0.46 (isolated container `tron-mysql-verify`, database `tron_ai_v22`)

---

## 1. Migrations under test

| Version | File | Change | Additive? |
| --- | --- | --- | --- |
| V23 | `V23__ai_pools_and_credential_slots.sql` | Creates `ai_credential_slots`, `ai_pool_entries` (+ indexes) | Yes — new tables only |
| V24 | `V24__usage_policy_and_ledger.sql` | Creates `ai_usage_policies`, `guest_sessions`, `ai_usage_ledger` | Yes — new tables only |
| V25 | `V25__interview_analysis_guidance.sql` | Adds nullable `suggestions_json`, `examples_json` to `interview_analysis` | Yes — nullable columns only |

No historical migration (V1–V22) was modified. No column is dropped, renamed, or made non-nullable.

## 2. Test

`backend/backend-spring/src/test/java/com/tronai/migration/FlywayV22ToLatestUpgradeIT.java`
(runs only when `TRON_IT_MYSQL_URL` is set; cleans its own isolated schema first).

Command used:

```bash
TRON_IT_MYSQL_URL='jdbc:mysql://127.0.0.1:3307/tron_ai_v22?useSSL=false&allowPublicKeyRetrieval=true' \
TRON_IT_MYSQL_USER=tronai TRON_IT_MYSQL_PASSWORD=tronai_pass \
./mvnw -B test -Dtest=FlywayV22ToLatestUpgradeIT
```

### Representative existing V22 data inserted

- 1 user (`legacy-v22@tron.local`)
- 1 interview session with `config_json` (`"companyName":"Legacy session"`), `question_count=5`,
  `current_question_index=1`, and V22 `engine_state_json`
- 2 interview messages (interviewer + candidate)
- 1 persisted analysis row (score 72, legacy feedback)

## 3. Results

| Step | Result |
| --- | --- |
| Clean isolated schema | OK |
| Migrate to V22 | 22 migrations applied, 8.0 s |
| Insert representative data | OK |
| Migrate to latest | **3 migrations applied, 0.34 s**, now at V25 |
| `flyway_schema_history` successful rows | **25** |
| User preserved | 1 |
| Session `config_json` preserved | contains `Legacy session` |
| Messages preserved | 2 |
| Analysis preserved | 1 |
| New tables exist | yes, and are empty |
| V25 columns on legacy row | readable; `suggestions_json` is NULL |
| Test outcome | `Tests run: 1, Failures: 0, Errors: 0` |

Independent check on the live MySQL schema: the application started with 25 migrations already
applied, `Successfully validated 25 migrations`, `Schema is up to date`, and Hibernate
`ddl-auto=validate` passed.

## 4. Compatibility analysis

- **Old application + new schema (V25):** safe. The old code ignores the new tables and nullable
  columns, so an application rollback does not require a database rollback.
- **New application + old schema:** not supported. The new code reads the pool/credential/ledger
  tables and the analysis guidance columns, so V23–V25 must be applied before the new jar starts.
  Flyway runs them automatically at startup.
- **Data deletion:** none. No migration deletes or rewrites business rows.
- **Character set / collation:** new tables inherit the database defaults (utf8mb4 in production).

## 5. Production migration plan

1. **Backup:** take a verified `mysqldump --single-transaction` (or storage snapshot) of `tron_ai`
   and record its checksum. Confirm an isolated restore of that dump succeeds.
2. **Dry run:** restore the dump into a staging schema and start the new jar there. Confirm
   `flyway_schema_history` reaches 25 and the staging smoke tests pass.
3. **Freeze:** pause background writers (interview starts) for the migration window if the owner
   requires a strict cutover. Flyway holds a schema-history lock, so concurrent app starts are safe.
4. **Deploy:** start the new image. Watch for `Successfully applied 3 migrations` (or "up to date")
   and `Production startup checks passed`.
5. **Verify:** run the post-deployment smoke tests in `RELEASE-CHECKLIST.md`, including one complete
   interview, PDF download, delete, and quota denial.
6. **Record:** store the Flyway output, `flyway_schema_history` dump, and smoke results in the
   change record.

Expected duration: the three migrations are DDL-only and completed in 0.34 s in this test. On a large
`interview_analysis` table, V25 is still two nullable `ADD COLUMN` operations; schedule the usual
maintenance window for InnoDB DDL on a large table.

## 6. Rollback implications

- Application rollback is safe without a schema rollback (additive migrations).
- If a destructive defect is ever found, restore the pre-migration dump instead of writing manual
  `DROP` statements. Data written after the cutover would be lost, so export it first.
