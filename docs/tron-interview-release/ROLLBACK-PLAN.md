# Rollback Plan — Interview Practice Release

Date: 2026-12-01
Applies to: backend image, frontend artifact, and the V23–V25 migrations.

---

## 1. Rollback triggers

Roll back if any of these persists after a first investigation:

- `/actuator/health` not `UP`, or repeated restarts / OOM.
- Authentication broken (login, refresh, or session restore) above baseline.
- Interview start or answer 5xx above ~2% of requests for 10 minutes.
- Every provider in a pool failing (AI unavailable) for more than 5 minutes.
- PDF generation failing for all users.
- Database migration error or data loss signal.
- Any security regression (unauthorized cross-user access, secret exposure).

## 2. Preferred rollback: redeploy the previous image

The release pipeline publishes immutable images tagged `sha-<commit>` with an attested digest.

1. Stop further deploys (`TRON_BACKEND_CD_ENABLED=false`).
2. Identify the previous known-good digest from the release record / Actions summary.
3. Deploy that digest through the same forced-command path used by `backend-production.yml`
   (`deploy <sha> <digest>`); do not rebuild from an old branch.
4. Confirm the container is running the expected digest.
5. Run smoke tests 1–12 from `RELEASE-CHECKLIST.md`.
6. Record the rollback time, digest, reason, and smoke results.

**Database:** do **not** roll back the schema for an application rollback. V23–V25 are additive, so
the previous application runs correctly against the newer schema (unknown tables/columns are
ignored).

## 3. Frontend rollback

1. Redeploy the previous frontend artifact (same nginx image/digest as the release record).
2. Hard-refresh a browser and confirm the app loads and `/api` calls succeed.
3. The frontend and backend are independently deployable; a frontend rollback does not require a
   backend rollback unless the API contract changed (it did not in this mission).

## 4. Database restore (only for destructive failure)

Migrations in this release are additive, so a restore should not be needed. If a destructive defect
is confirmed:

1. Stop writers (stop the backend container) to freeze new data.
2. Export any data written after the cutover if it must be preserved.
3. Restore the pre-migration dump taken in the release checklist into `tron_ai`.
4. Verify row counts for `users`, `interview_sessions`, `interview_messages`, `interview_analysis`.
5. Start the previous application image and run smoke tests 1–12.
6. Record the restore, dump checksum, and data-loss window.

Never run manual `DROP TABLE` / `DROP COLUMN` statements against production.

## 5. Provider-side rollback

If one provider misbehaves, no deployment is required:

- Disable its pool entry: `PATCH /api/v1/admin/ai/pools/entries/{id}` with `{"enabled": false}`.
- Or reorder the pool so the next entry is primary: `POST /api/v1/admin/ai/pools/{pool}/reorder`.
- Or disable its credential: `PATCH /api/v1/admin/ai/credentials/{id}/enabled`.
- Set the global budget to `0` to stop spend immediately (the guard then no longer trips; use this
  only together with disabling entries) — safer: disable pool entries and set the budget to a low
  positive value so the guard fails closed.

Cooldowns (30 s rate limit, 10 min auth/payment) are automatic and require no operator action.

## 6. Verification after rollback

- Health `UP`, login works, one full interview completes, PDF downloads, quota denies the fourth
  start, delete returns 404 on GET.
- Logs show no secret material and no unhandled exception loop.
- Confirm the rolled-back digest and timestamp in the change record.
