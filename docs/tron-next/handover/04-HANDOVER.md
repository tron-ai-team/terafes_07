# Mission 04 — Admin Foundation

**Status:** PARTIAL (backend API complete; admin UI not built)
**Depends on:** Missions 02–03

## Endpoints added

All under `/api/v1/admin/ai` (class-level `@PreAuthorize("hasAnyRole('ADMIN','OWNER')")`).

| Method | Path | Role | Purpose |
|---|---|---|---|
| GET | `/pools` | ADMIN/OWNER | Entries + per-pool summary + provider health |
| POST | `/pools/{pool}/entries` | OWNER | Add ordered entry |
| PATCH | `/pools/entries/{id}` | OWNER | Model/enabled/position/timeout/retry/cooldown/budget |
| DELETE | `/pools/entries/{id}` | OWNER | Remove entry |
| POST | `/pools/{pool}/reorder` | OWNER | Full-pool reorder, validates exact id set |
| GET | `/pools/{pool}/diagnose` | ADMIN/OWNER | Zero-cost routing diagnosis |
| GET | `/credentials` | ADMIN/OWNER | Masked slot list |
| POST | `/credentials` | OWNER | Add PROPERTY/ENV/ENCRYPTED slot (write-only secret) |
| POST | `/credentials/{id}/secret` | OWNER | Rotate secret |
| PATCH | `/credentials/{id}/enabled` | OWNER | Enable/disable local use |
| PATCH | `/credentials/{id}/position` | OWNER | Reorder |

Usage policy endpoints (Mission 06): `/api/v1/admin/usage/**`.

## Security properties

- Secret values are write-only; responses contain `maskedHint` only.
- Mutations are OWNER-only by default; read is ADMIN/OWNER.
- Every write appends to `admin_audit_logs` with action, target and field names (never values).
- No endpoint returns provider responses or prompts.
- Validation rejects unknown providers, unsupported models (allow-list from the provider), bad alias/ref formats and out-of-range settings.

## Tests

- Focused suite 15/15 pass (includes credential cipher and pool validation).
- `AdminAuthorizationTest` 3/3 pass (normal user still denied).

Admin UI (`AdminControlPage.tsx`) was **not** modified: adding a pool/credential panel is a substantial React change that needs its own layout review and was not verifiable here. The API is ready for it.

## Next safe step

Build the panel against the documented contracts, with masked hints, rotation modal and reorder controls; add a UI test that a non-owner never sees the credential tab.
