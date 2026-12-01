# Security review — new surfaces (this session)

Scope: only code added or changed in this session. Full-product review remains Mission 18.

## New public surface

| Endpoint | Exposure | Controls |
|---|---|---|
| `GET /api/v1/chat/guest/session` | anonymous | Server-issued random UUID; no PII; no logging of content |
| `POST /api/v1/chat/guest/messages` | anonymous | Requires guest token; 5-request atomic cap; 4,000-char message cap; DEEP blocked; provider failure refunds |
| `GET /api/v1/ai/pools` | anonymous | Returns id/description/availability only — **no provider or model names** |

Residual risk: a guest can obtain a new token by calling `/session` again; there is no IP or
device rate limit yet. This is recorded as a blocker for public traffic (Mission 18).

## Changed public payload

`GET /api/v1/ai/modes` no longer returns `fastProvider`, `fastModelId`, `smartProvider`,
`smartModelId`, `ultraProvider`, `ultraModelId`. This removes provider/model disclosure to
anonymous clients, matching Mission 02. Some frontend labels that consumed those fields will
now show their static defaults until Mission 08 rewires the selector.

## Admin surface

- All `/api/v1/admin/ai/**` and `/api/v1/admin/usage/**` require ADMIN or OWNER.
- Secret creation, rotation, enable/disable and all pool mutations are **OWNER only**.
- Secret values are write-only. Responses contain `maskedHint` (`****last4`) only.
- Every mutation writes to `admin_audit_logs` with field *names*, never values.
- Encrypted secrets require `TRON_AI_SECRET_MASTER_KEY` in the host environment; without it
  the API returns 409 (`SECRET_STORAGE_UNAVAILABLE`) instead of falling back to plaintext.
- No endpoint returns environment values, tokens or provider responses.

## Data handling

- Usage events and ledger rows contain ids, feature names, counts and timestamps only.
- Guest identifiers are random UUIDs, not emails, IPs or fingerprints.
- No prompt, answer or CV text is persisted by the new code.

## Not addressed (pre-existing)

Rate limiting, CSRF with cookie refresh, SSRF redirect validation, upload MIME verification,
public Swagger, admin 2FA.
